import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Link, useRouter, type Href } from 'expo-router';
import { useSignUp, useAuth } from '@clerk/expo';
import { useState } from 'react';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { usePostHog } from 'posthog-react-native';
import { clsx } from 'clsx';
import BrandHeader from '@/components/BrandHeader';

const SafeAreaView = styled(RNSafeAreaView);

const SignUp = () => {
    const { signUp, errors, fetchStatus } = useSignUp();
    const { isSignedIn } = useAuth();
    const router = useRouter();
    const posthog = usePostHog();

    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [emailAddress, setEmailAddress] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [submitError, setSubmitError] = useState<string | null>(null);

    // Validation states
    const [firstNameTouched, setFirstNameTouched] = useState(false);
    const [lastNameTouched, setLastNameTouched] = useState(false);
    const [emailTouched, setEmailTouched] = useState(false);
    const [passwordTouched, setPasswordTouched] = useState(false);

    // Client-side validation
    const firstNameTrimmed = firstName.trim();
    const lastNameTrimmed = lastName.trim();
    const firstNameValid = firstNameTrimmed.length > 0;
    const lastNameValid = lastNameTrimmed.length > 0;
    const emailValid = emailAddress.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress);
    const passwordValid = password.length === 0 || password.length >= 8;
    const formValid =
        firstNameValid &&
        lastNameValid &&
        emailAddress.length > 0 &&
        password.length >= 8 &&
        emailValid;

    const handleSubmit = async () => {
        if (!formValid) return;
        setSubmitError(null);

        const { error } = await signUp.password({
            emailAddress: emailAddress.trim(),
            password,
            firstName: firstNameTrimmed,
            lastName: lastNameTrimmed,
        });

        if (error) {
            setSubmitError(error.message || 'Unable to create account. Please try again.');
            console.error(JSON.stringify(error, null, 2));
            posthog.capture('user_sign_up_failed', {
                error_message: error.message,
            });
            return;
        }

        // Send verification email
        await signUp.verifications.sendEmailCode();
    };

    const handleVerify = async () => {
        await signUp.verifications.verifyEmailCode({
            code,
        });

        if (signUp.status === 'complete') {
            await signUp.finalize({
                navigate: ({ session, decorateUrl }) => {
                    if (session?.currentTask) {
                        console.log(session?.currentTask);
                        return;
                    }

                    posthog.identify(emailAddress, {
                        $set: {
                            email: emailAddress,
                            first_name: firstNameTrimmed,
                            last_name: lastNameTrimmed,
                        },
                        $set_once: { sign_up_date: new Date().toISOString() },
                    });
                    posthog.capture('user_signed_up', { email: emailAddress });

                    const url = decorateUrl('/(tabs)');
                    if (url.startsWith('http')) {
                        // Only use window.location on web platform
                        if (typeof window !== 'undefined' && window.location) {
                            window.location.href = url;
                        } else {
                            // On native, just use router navigation
                            router.replace('/(tabs)' as Href);
                        }
                    } else {
                        router.replace(url as Href);
                    }
                },
            });
        } else {
            console.error('Sign-up attempt not complete:', signUp);
        }
    };

    // Don't show anything if already signed in or sign-up is complete
    if (signUp.status === 'complete' || isSignedIn) {
        return null;
    }

    // Show verification screen if email needs verification
    if (
        signUp.status === 'missing_requirements' &&
        signUp.unverifiedFields.includes('email_address') &&
        signUp.missingFields.length === 0
    ) {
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
                                <Text className="auth-title">Verify your email</Text>
                                <Text className="auth-subtitle">
                                    We sent a verification code to {emailAddress}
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
                                        className={`auth-button ${(!code || fetchStatus === 'fetching') && 'auth-button-disabled'}`}
                                        onPress={handleVerify}
                                        disabled={!code || fetchStatus === 'fetching'}
                                    >
                                        <Text className="auth-button-text">
                                            {fetchStatus === 'fetching' ? 'Verifying...' : 'Verify Email'}
                                        </Text>
                                    </Pressable>

                                    <Pressable
                                        className="auth-secondary-button"
                                        onPress={() => signUp.verifications.sendEmailCode()}
                                        disabled={fetchStatus === 'fetching'}
                                    >
                                        <Text className="auth-secondary-button-text">Resend Code</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        );
    }

    // Main sign-up form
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
                            <Text className="auth-title">Create your account</Text>
                            <Text className="auth-subtitle">
                                Start tracking your subscriptions and never miss a payment
                            </Text>
                        </View>

                        {/* Sign-Up Form */}
                        <View className="auth-card">
                            <View className="auth-form">
                                <View className="auth-row">
                                    <View className="auth-field-half">
                                        <Text className="auth-label">First Name</Text>
                                        <TextInput
                                            className={clsx('auth-input', firstNameTouched && !firstNameValid && 'auth-input-error')}
                                            value={firstName}
                                            placeholder="Jane"
                                            placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                            onChangeText={setFirstName}
                                            onBlur={() => setFirstNameTouched(true)}
                                            autoCapitalize="words"
                                            autoComplete="given-name"
                                        />
                                        {firstNameTouched && !firstNameValid && (
                                            <Text className="auth-error">First name is required</Text>
                                        )}
                                        {errors.fields.firstName && (
                                            <Text className="auth-error">{errors.fields.firstName.message}</Text>
                                        )}
                                    </View>

                                    <View className="auth-field-half">
                                        <Text className="auth-label">Last Name</Text>
                                        <TextInput
                                            className={clsx('auth-input', lastNameTouched && !lastNameValid && 'auth-input-error')}
                                            value={lastName}
                                            placeholder="Doe"
                                            placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                            onChangeText={setLastName}
                                            onBlur={() => setLastNameTouched(true)}
                                            autoCapitalize="words"
                                            autoComplete="family-name"
                                        />
                                        {lastNameTouched && !lastNameValid && (
                                            <Text className="auth-error">Last name is required</Text>
                                        )}
                                        {errors.fields.lastName && (
                                            <Text className="auth-error">{errors.fields.lastName.message}</Text>
                                        )}
                                    </View>
                                </View>

                                <View className="auth-field">
                                    <Text className="auth-label">Email Address</Text>
                                    <TextInput
                                        className={clsx('auth-input', emailTouched && !emailValid && 'auth-input-error')}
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
                                    {errors.fields.emailAddress && (
                                        <Text className="auth-error">{errors.fields.emailAddress.message}</Text>
                                    )}
                                </View>

                                <View className="auth-field">
                                    <Text className="auth-label">Password</Text>
                                    <TextInput
                                        className={clsx('auth-input', passwordTouched && !passwordValid && 'auth-input-error')}
                                        value={password}
                                        placeholder="Create a strong password"
                                        placeholderTextColor="rgba(0, 0, 0, 0.4)"
                                        secureTextEntry
                                        onChangeText={setPassword}
                                        onBlur={() => setPasswordTouched(true)}
                                        autoComplete="password-new"
                                    />
                                    {passwordTouched && !passwordValid && (
                                        <Text className="auth-error">Password must be at least 8 characters</Text>
                                    )}
                                    {errors.fields.password && (
                                        <Text className="auth-error">{errors.fields.password.message}</Text>
                                    )}
                                    {!passwordTouched && (
                                        <Text className="auth-helper">Minimum 8 characters required</Text>
                                    )}
                                </View>

                                {submitError && (
                                    <Text className="auth-error">{submitError}</Text>
                                )}

                                <Pressable
                                    className={clsx('auth-button', (!formValid || fetchStatus === 'fetching') && 'auth-button-disabled')}
                                    onPress={handleSubmit}
                                    disabled={!formValid || fetchStatus === 'fetching'}
                                >
                                    <Text className="auth-button-text">
                                        {fetchStatus === 'fetching' ? 'Creating Account...' : 'Create Account'}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>

                        {/* Sign-In Link */}
                        <View className="auth-link-row">
                            <Text className="auth-link-copy">Already have an account?</Text>
                            <Link href="/(auth)/sign-in" asChild>
                                <Pressable>
                                    <Text className="auth-link">Sign In</Text>
                                </Pressable>
                            </Link>
                        </View>

                        {/* Required for Clerk's bot protection */}
                        <View nativeID="clerk-captcha" />
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default SignUp;
