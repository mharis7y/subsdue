import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Link, useRouter, type Href } from 'expo-router';
import { useSignIn } from '@clerk/expo';
import { useState } from 'react';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { usePostHog } from 'posthog-react-native';
import { clsx } from 'clsx';
import BrandHeader from '@/components/BrandHeader';

const SafeAreaView = styled(RNSafeAreaView);

type ResetStep = 'none' | 'request' | 'verify' | 'new_password';

const SignIn = () => {
    const { signIn, errors, fetchStatus } = useSignIn();
    const router = useRouter();
    const posthog = usePostHog();

    const [emailAddress, setEmailAddress] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');

    // Forgot password state machine
    const [resetStep, setResetStep] = useState<ResetStep>('none');
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [resetError, setResetError] = useState<string | null>(null);

    // Validation states
    const [emailTouched, setEmailTouched] = useState(false);
    const [passwordTouched, setPasswordTouched] = useState(false);

    // Client-side validation
    const emailValid = emailAddress.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress);
    const passwordValid = password.length > 0;
    const formValid = emailAddress.length > 0 && password.length > 0 && emailValid;
    const resetEmailReady = emailAddress.trim().length > 0 && emailValid;
    const newPasswordValid = newPassword.length >= 8;
    const passwordsMatch = newPassword === confirmPassword;
    const isFetching = fetchStatus === 'fetching';

    const navigateAfterFinalize = async (eventName: 'user_signed_in' | 'password_reset_completed') => {
        await signIn.finalize({
            navigate: ({ session, decorateUrl }) => {
                if (session?.currentTask) {
                    console.log(session.currentTask);
                    return;
                }

                const normalizedEmail = emailAddress.trim();
                posthog.identify(normalizedEmail, {
                    $set: { email: normalizedEmail },
                    $set_once: { first_sign_in_date: new Date().toISOString() },
                });
                posthog.capture(eventName, { email: normalizedEmail });

                const url = decorateUrl('/(tabs)');
                if (url.startsWith('http')) {
                    // Only use window.location on web platform
                    if (typeof window !== 'undefined' && window.location) {
                        window.location.href = url;
                    } else {
                        router.replace('/(tabs)' as Href);
                    }
                } else {
                    router.replace(url as Href);
                }
            },
        });
    };

    const handleSubmit = async () => {
        if (!formValid) return;

        const { error } = await signIn.password({
            emailAddress: emailAddress.trim(),
            password,
        });

        if (error) {
            console.error(JSON.stringify(error, null, 2));
            posthog.capture('user_sign_in_failed', {
                error_message: error.message,
            });
            return;
        }

        if (signIn.status === 'complete') {
            await navigateAfterFinalize('user_signed_in');
        } else if (signIn.status === 'needs_second_factor') {
            console.log('MFA required');
        } else if (signIn.status === 'needs_client_trust') {
            const emailCodeFactor = signIn.supportedSecondFactors.find(
                (factor) => factor.strategy === 'email_code'
            );

            if (emailCodeFactor) {
                await signIn.mfa.sendEmailCode();
            }
        } else {
            console.error('Sign-in attempt not complete:', signIn);
        }
    };

    const handleVerify = async () => {
        await signIn.mfa.verifyEmailCode({ code });

        if (signIn.status === 'complete') {
            await navigateAfterFinalize('user_signed_in');
        } else {
            console.error('Sign-in attempt not complete:', signIn);
        }
    };

    const handleOpenReset = async () => {
        setResetError(null);
        setResetCode('');
        setNewPassword('');
        setConfirmPassword('');
        await signIn.reset();
        setResetStep('request');
    };

    const handleCancelReset = async () => {
        setResetError(null);
        setResetCode('');
        setNewPassword('');
        setConfirmPassword('');
        await signIn.reset();
        setResetStep('none');
    };

    const handleSendResetCode = async () => {
        if (!resetEmailReady) return;
        setResetError(null);

        const { error: createError } = await signIn.create({
            identifier: emailAddress.trim(),
        });
        if (createError) {
            setResetError(createError.message || 'Unable to find an account with that email.');
            return;
        }

        const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
        if (sendError) {
            setResetError(sendError.message || 'Unable to send password reset code.');
            return;
        }

        posthog.capture('password_reset_requested', { email: emailAddress.trim() });
        setResetStep('verify');
    };

    const handleResendResetCode = async () => {
        setResetError(null);
        const { error } = await signIn.resetPasswordEmailCode.sendCode();
        if (error) {
            setResetError(error.message || 'Unable to resend reset code.');
        }
    };

    const handleVerifyResetCode = async () => {
        if (resetCode.trim().length < 6) return;
        setResetError(null);

        const { error } = await signIn.resetPasswordEmailCode.verifyCode({
            code: resetCode.trim(),
        });
        if (error) {
            setResetError(error.message || 'Invalid or expired reset code.');
            return;
        }

        setResetStep('new_password');
    };

    const handleSubmitNewPassword = async () => {
        if (!newPasswordValid || !passwordsMatch) return;
        setResetError(null);

        const { error } = await signIn.resetPasswordEmailCode.submitPassword({
            password: newPassword,
            signOutOfOtherSessions: true,
        });
        if (error) {
            setResetError(error.message || 'Unable to update password. Please try again.');
            return;
        }

        if (signIn.status === 'complete') {
            await navigateAfterFinalize('password_reset_completed');
        } else {
            setResetError('Additional verification is required to complete password reset.');
        }
    };

    // Forgot password flow
    if (resetStep !== 'none') {
        const heading =
            resetStep === 'request'
                ? 'Reset password'
                : resetStep === 'verify'
                  ? 'Check your email'
                  : 'Set a new password';
        const subtitle =
            resetStep === 'request'
                ? 'Enter your email address and we will send a 6-digit reset code'
                : resetStep === 'verify'
                  ? `Enter the 6-digit code sent to ${emailAddress.trim()}`
                  : 'Choose a new password with at least 8 characters';

        return (
            <SafeAreaView className="auth-safe-area">
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    className="auth-screen"
                >
                    <ScrollView
                        className="auth-scroll"
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <View className="auth-content">
                            <View className="auth-brand-block">
                                <BrandHeader />
                                <Text className="auth-title">{heading}</Text>
                                <Text className="auth-subtitle">{subtitle}</Text>
                            </View>

                            <View className="auth-card">
                                <View className="auth-form">
                                    {resetStep === 'request' && (
                                        <>
                                            <View className="auth-field">
                                                <Text className="auth-label">Email Address</Text>
                                                <TextInput
                                                    className={clsx(
                                                        'auth-input',
                                                        emailTouched && !emailValid && 'auth-input-error'
                                                    )}
                                                    autoCapitalize="none"
                                                    value={emailAddress}
                                                    placeholder="name@example.com"
                                                    placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                                    onChangeText={setEmailAddress}
                                                    onBlur={() => setEmailTouched(true)}
                                                    keyboardType="email-address"
                                                    autoComplete="email"
                                                />
                                                {emailTouched && !emailValid && (
                                                    <Text className="auth-error">
                                                        Please enter a valid email address
                                                    </Text>
                                                )}
                                            </View>

                                            {resetError && <Text className="auth-error">{resetError}</Text>}

                                            <Pressable
                                                className={clsx(
                                                    'auth-button',
                                                    (!resetEmailReady || isFetching) && 'auth-button-disabled'
                                                )}
                                                onPress={handleSendResetCode}
                                                disabled={!resetEmailReady || isFetching}
                                            >
                                                <Text className="auth-button-text">
                                                    {isFetching ? 'Sending Code...' : 'Send Reset Code'}
                                                </Text>
                                            </Pressable>
                                        </>
                                    )}

                                    {resetStep === 'verify' && (
                                        <>
                                            <View className="auth-field">
                                                <Text className="auth-label">Reset Code</Text>
                                                <TextInput
                                                    className="auth-input"
                                                    value={resetCode}
                                                    placeholder="Enter 6-digit code"
                                                    placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                                    onChangeText={setResetCode}
                                                    keyboardType="number-pad"
                                                    autoComplete="one-time-code"
                                                    maxLength={6}
                                                />
                                            </View>

                                            {resetError && <Text className="auth-error">{resetError}</Text>}

                                            <Pressable
                                                className={clsx(
                                                    'auth-button',
                                                    (resetCode.trim().length < 6 || isFetching) &&
                                                        'auth-button-disabled'
                                                )}
                                                onPress={handleVerifyResetCode}
                                                disabled={resetCode.trim().length < 6 || isFetching}
                                            >
                                                <Text className="auth-button-text">
                                                    {isFetching ? 'Verifying...' : 'Verify Code'}
                                                </Text>
                                            </Pressable>

                                            <Pressable
                                                className="auth-secondary-button"
                                                onPress={handleResendResetCode}
                                                disabled={isFetching}
                                            >
                                                <Text className="auth-secondary-button-text">Resend Code</Text>
                                            </Pressable>
                                        </>
                                    )}

                                    {resetStep === 'new_password' && (
                                        <>
                                            <View className="auth-field">
                                                <Text className="auth-label">New Password</Text>
                                                <TextInput
                                                    className={clsx(
                                                        'auth-input',
                                                        newPassword.length > 0 &&
                                                            !newPasswordValid &&
                                                            'auth-input-error'
                                                    )}
                                                    value={newPassword}
                                                    placeholder="Minimum 8 characters"
                                                    placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                                    secureTextEntry
                                                    onChangeText={setNewPassword}
                                                    autoComplete="password-new"
                                                />
                                                {newPassword.length > 0 && !newPasswordValid && (
                                                    <Text className="auth-error">
                                                        Password must be at least 8 characters
                                                    </Text>
                                                )}
                                            </View>

                                            <View className="auth-field">
                                                <Text className="auth-label">Confirm Password</Text>
                                                <TextInput
                                                    className={clsx(
                                                        'auth-input',
                                                        confirmPassword.length > 0 &&
                                                            !passwordsMatch &&
                                                            'auth-input-error'
                                                    )}
                                                    value={confirmPassword}
                                                    placeholder="Re-enter your new password"
                                                    placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                                    secureTextEntry
                                                    onChangeText={setConfirmPassword}
                                                    autoComplete="password-new"
                                                />
                                                {confirmPassword.length > 0 && !passwordsMatch && (
                                                    <Text className="auth-error">Passwords do not match</Text>
                                                )}
                                            </View>

                                            {resetError && <Text className="auth-error">{resetError}</Text>}

                                            <Pressable
                                                className={clsx(
                                                    'auth-button',
                                                    (!newPasswordValid || !passwordsMatch || isFetching) &&
                                                        'auth-button-disabled'
                                                )}
                                                onPress={handleSubmitNewPassword}
                                                disabled={!newPasswordValid || !passwordsMatch || isFetching}
                                            >
                                                <Text className="auth-button-text">
                                                    {isFetching ? 'Updating Password...' : 'Update Password'}
                                                </Text>
                                            </Pressable>
                                        </>
                                    )}

                                    <Pressable
                                        className="auth-secondary-button"
                                        onPress={handleCancelReset}
                                        disabled={isFetching}
                                    >
                                        <Text className="auth-secondary-button-text">Back to Sign In</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        );
    }

    // Show verification screen if client trust is needed
    if (signIn.status === 'needs_client_trust') {
        return (
            <SafeAreaView className="auth-safe-area">
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    className="auth-screen"
                >
                    <ScrollView
                        className="auth-scroll"
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <View className="auth-content">
                            {/* Branding */}
                            <View className="auth-brand-block">
                                <BrandHeader />
                                <Text className="auth-title">Verify your identity</Text>
                                <Text className="auth-subtitle">
                                    We sent a verification code to your email
                                </Text>
                            </View>

                            {/* Verification Form */}
                            <View className="auth-card">
                                <View className="auth-form">
                                    <View className="auth-field">
                                        <Text className="auth-label">Verification Code</Text>
                                        <TextInput
                                            className="auth-input"
                                            value={code}
                                            placeholder="Enter 6-digit code"
                                            placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                            onChangeText={setCode}
                                            keyboardType="number-pad"
                                            autoComplete="one-time-code"
                                            maxLength={6}
                                        />
                                        {errors.fields.code && (
                                            <Text className="auth-error">{errors.fields.code.message}</Text>
                                        )}
                                    </View>

                                    <Pressable
                                        className={clsx(
                                            'auth-button',
                                            (!code || isFetching) && 'auth-button-disabled'
                                        )}
                                        onPress={handleVerify}
                                        disabled={!code || isFetching}
                                    >
                                        <Text className="auth-button-text">
                                            {isFetching ? 'Verifying...' : 'Verify'}
                                        </Text>
                                    </Pressable>

                                    <Pressable
                                        className="auth-secondary-button"
                                        onPress={() => signIn.mfa.sendEmailCode()}
                                        disabled={isFetching}
                                    >
                                        <Text className="auth-secondary-button-text">Resend Code</Text>
                                    </Pressable>

                                    <Pressable
                                        className="auth-secondary-button"
                                        onPress={() => signIn.reset()}
                                        disabled={isFetching}
                                    >
                                        <Text className="auth-secondary-button-text">Start Over</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        );
    }

    // Main sign-in form
    return (
        <SafeAreaView className="auth-safe-area">
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="auth-screen"
            >
                <ScrollView
                    className="auth-scroll"
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View className="auth-content">
                        {/* Branding */}
                        <View className="auth-brand-block">
                            <BrandHeader />
                            <Text className="auth-title">Welcome back</Text>
                            <Text className="auth-subtitle">
                                Sign in to continue managing your subscriptions
                            </Text>
                        </View>

                        {/* Sign-In Form */}
                        <View className="auth-card">
                            <View className="auth-form">
                                <View className="auth-field">
                                    <Text className="auth-label">Email Address</Text>
                                    <TextInput
                                        className={clsx(
                                            'auth-input',
                                            emailTouched && !emailValid && 'auth-input-error'
                                        )}
                                        autoCapitalize="none"
                                        value={emailAddress}
                                        placeholder="name@example.com"
                                        placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                        onChangeText={setEmailAddress}
                                        onBlur={() => setEmailTouched(true)}
                                        keyboardType="email-address"
                                        autoComplete="email"
                                    />
                                    {emailTouched && !emailValid && (
                                        <Text className="auth-error">Please enter a valid email address</Text>
                                    )}
                                    {errors.fields.identifier && (
                                        <Text className="auth-error">{errors.fields.identifier.message}</Text>
                                    )}
                                </View>

                                <View className="auth-field">
                                    <View className="flex-row items-center justify-between">
                                        <Text className="auth-label">Password</Text>
                                        <Pressable
                                            onPress={() => void handleOpenReset()}
                                            accessibilityRole="button"
                                            accessibilityLabel="Forgot password"
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Text className="text-xs font-sans-semibold text-accent">
                                                Forgot password?
                                            </Text>
                                        </Pressable>
                                    </View>
                                    <TextInput
                                        className={clsx(
                                            'auth-input',
                                            passwordTouched && !passwordValid && 'auth-input-error'
                                        )}
                                        value={password}
                                        placeholder="Enter your password"
                                        placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                        secureTextEntry
                                        onChangeText={setPassword}
                                        onBlur={() => setPasswordTouched(true)}
                                        autoComplete="password"
                                    />
                                    {passwordTouched && !passwordValid && (
                                        <Text className="auth-error">Password is required</Text>
                                    )}
                                    {errors.fields.password && (
                                        <Text className="auth-error">{errors.fields.password.message}</Text>
                                    )}
                                </View>

                                <Pressable
                                    className={clsx(
                                        'auth-button',
                                        (!formValid || isFetching) && 'auth-button-disabled'
                                    )}
                                    onPress={handleSubmit}
                                    disabled={!formValid || isFetching}
                                >
                                    <Text className="auth-button-text">
                                        {isFetching ? 'Signing In...' : 'Sign In'}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>

                        {/* Sign-Up Link */}
                        <View className="auth-link-row">
                            <Text className="auth-link-copy">Don&apos;t have an account?</Text>
                            <Link href="/(auth)/sign-up" asChild>
                                <Pressable>
                                    <Text className="auth-link">Create Account</Text>
                                </Pressable>
                            </Link>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default SignIn;
