import { SplashScreen, Stack, usePathname, useGlobalSearchParams } from "expo-router";
import "@/global.css";
import { Platform } from "react-native";
import { useFonts } from "expo-font";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClerkProvider, useAuth, useUser } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { resourceCache } from "@clerk/expo/resource-cache";
import { PostHogProvider } from "posthog-react-native";
import { posthog } from "@/src/config/posthog";
import AnimatedSplash from "@/components/AnimatedSplash";
import { useOnboardingStore } from "@/lib/onboardingStore";
import { usePreferencesStore } from "@/lib/preferencesStore";
import { useSubscriptionStore } from "@/lib/subscriptionStore";
import { useAuthCacheStore } from "@/lib/authCache";
import { useNetworkStore } from "@/lib/networkStore";
import { configureNotifications, registerPushToken } from "@/lib/notifications";
import { isSupabaseConfigured, setSupabaseAuthContext } from "@/lib/supabase";
import { syncUserProfile } from "@/lib/profileSync";

SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
    throw new Error("Add your Clerk Publishable Key to the .env file");
}

function RootLayoutContent() {
    const { isLoaded: authLoaded, isSignedIn, getToken } = useAuth();
    const { user } = useUser();
    const isOnline = useNetworkStore((state) => state.isOnline);
    const { isHydrated: isOnboardingHydrated, hydrate: hydrateOnboarding } = useOnboardingStore();
    const hydratePreferences = usePreferencesStore((state) => state.hydrate);
    const hydrateSubscriptions = useSubscriptionStore((state) => state.hydrate);
    const hydrateAuthCache = useAuthCacheStore((state) => state.hydrate);
    const saveAuthProfile = useAuthCacheStore((state) => state.saveProfile);
    const startNetworkListening = useNetworkStore((state) => state.startListening);

    const pathname = usePathname();
    const params = useGlobalSearchParams();
    const previousPathname = useRef<string | undefined>(undefined);
    const [splashDone, setSplashDone] = useState(false);
    const [authTimeoutReached, setAuthTimeoutReached] = useState(false);
    const handleSplashFinish = useCallback(() => setSplashDone(true), []);

    useEffect(() => {
        hydrateOnboarding();
        hydratePreferences();
        hydrateSubscriptions();
        hydrateAuthCache();
        void configureNotifications();
        return startNetworkListening();
    }, [
        hydrateOnboarding,
        hydratePreferences,
        hydrateSubscriptions,
        hydrateAuthCache,
        startNetworkListening,
    ]);

    // Prevent infinite splash deadlock on offline cold starts with empty auth cache
    useEffect(() => {
        if (authLoaded) return;
        const timer = setTimeout(() => setAuthTimeoutReached(true), 4000);
        return () => clearTimeout(timer);
    }, [authLoaded]);

    // Sync Supabase auth context, profile, subscriptions, and preferences when signed in
    useEffect(() => {
        if (!isSignedIn || !user) {
            setSupabaseAuthContext(null, null);
            return;
        }
        setSupabaseAuthContext(user.id, getToken);
        if (!isSupabaseConfigured || !isOnline) return;

        void (async () => {
            await syncUserProfile(user);
            await useSubscriptionStore.getState().syncNow(true);
            await usePreferencesStore.getState().syncNow(true);
            await registerPushToken();
        })();
    }, [isSignedIn, user, getToken, isOnline]);

    // Keep cached user profile fresh for seamless offline display
    useEffect(() => {
        if (!isSignedIn || !user) return;
        const email = user.emailAddresses[0]?.emailAddress;
        const displayName =
            user.firstName ||
            user.fullName ||
            user.username ||
            email?.split("@")[0] ||
            "User";
        void saveAuthProfile({
            id: user.id,
            displayName,
            email,
            imageUrl: user.imageUrl || undefined,
            createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : undefined,
        });
    }, [isSignedIn, user, saveAuthProfile]);

    useEffect(() => {
        if (previousPathname.current !== pathname) {
            // Filter route params to avoid leaking sensitive data
            const sanitizedParams = Object.keys(params).reduce((acc, key) => {
                const value = params[key];
                if (["id", "tab", "view"].includes(key) && value !== undefined) {
                    acc[key] = value;
                }
                return acc;
            }, {} as Record<string, string | string[]>);

            posthog.screen(pathname, {
                previous_screen: previousPathname.current ?? null,
                ...sanitizedParams,
            });
            previousPathname.current = pathname;
        }
    }, [pathname, params]);

    const [fontsLoaded] = useFonts({
        "sans-regular": require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
        "sans-bold": require("../assets/fonts/PlusJakartaSans-Bold.ttf"),
        "sans-medium": require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
        "sans-semibold": require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
        "sans-extrabold": require("../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
        "sans-light": require("../assets/fonts/PlusJakartaSans-Light.ttf"),
    });

    const isReady = fontsLoaded && isOnboardingHydrated && (authLoaded || authTimeoutReached);

    useEffect(() => {
        if (isReady) {
            SplashScreen.hideAsync();
        }
    }, [isReady]);

    if (!isReady) return null;

    return (
        <>
            <Stack screenOptions={{ headerShown: false }} />
            {!splashDone && <AnimatedSplash onFinish={handleSplashFinish} />}
        </>
    );
}

export default function RootLayout() {
    return (
        <PostHogProvider
            client={posthog}
            autocapture={{
                captureScreens: false,
                captureTouches: true,
                propsToCapture: ["testID"],
            }}
        >
            <ClerkProvider
                publishableKey={publishableKey}
                tokenCache={tokenCache}
                __experimental_resourceCache={Platform.OS !== "web" ? resourceCache : undefined}
            >
                <RootLayoutContent />
            </ClerkProvider>
        </PostHogProvider>
    );
}
