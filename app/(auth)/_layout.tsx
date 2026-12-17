import { Stack, Redirect } from "expo-router";
import { useAuth } from '@clerk/expo';
import { useOnboardingStore } from '@/lib/onboardingStore';
import '@/global.css';

export default function AuthLayout() {
    const { isSignedIn, isLoaded } = useAuth();
    const { hasSeenOnboarding, isHydrated } = useOnboardingStore();

    // Wait for auth and onboarding persistence to load before rendering anything
    if (!isLoaded || !isHydrated) {
        return null;
    }

    // Redirect to home if user is already signed in
    if (isSignedIn) {
        return <Redirect href="/(tabs)" />;
    }

    // Show onboarding on first app launch before entering auth screens
    if (!hasSeenOnboarding) {
        return <Redirect href="/onboarding" />;
    }

    return <Stack screenOptions={{ headerShown: false }} />;
}
