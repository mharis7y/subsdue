import { Image, Pressable, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '@clerk/expo';
import { usePostHog } from 'posthog-react-native';
import images from '@/constants/images';
import { useOnboardingStore } from '@/lib/onboardingStore';

const SafeAreaView = styled(RNSafeAreaView);

/**
 * Interactive SubsDue welcome screen matching design/Splash-Screen.png.
 */
const Onboarding = () => {
    const { isSignedIn, isLoaded } = useAuth();
    const { isHydrated, completeOnboarding } = useOnboardingStore();
    const router = useRouter();
    const posthog = usePostHog();

    if (!isLoaded || !isHydrated) {
        return null;
    }

    if (isSignedIn) {
        return <Redirect href="/(tabs)" />;
    }

    const handleGetStarted = async () => {
        posthog.capture('onboarding_get_started_tapped');
        await completeOnboarding();
        router.replace('/(auth)/sign-in');
    };

    return (
        <SafeAreaView className="onboarding-safe-area" edges={['top', 'bottom']}>
            <StatusBar style="light" />

            <View className="onboarding-pattern-wrap">
                <Image
                    source={images.splashPattern}
                    className="onboarding-pattern"
                    resizeMode="cover"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                />
            </View>

            <View className="onboarding-footer">
                <Text className="onboarding-title">Gain Financial Clarity</Text>
                <Text className="onboarding-subtitle">
                    Track, analyze and cancel with ease
                </Text>

                <Pressable
                    className="onboarding-cta"
                    accessibilityRole="button"
                    accessibilityLabel="Get Started"
                    style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
                    onPress={handleGetStarted}
                >
                    <Text className="onboarding-cta-text">Get Started</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
};

export default Onboarding;
