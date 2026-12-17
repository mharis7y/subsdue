import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

const STORAGE_KEY = 'subsdue_has_seen_onboarding';

interface OnboardingStore {
    hasSeenOnboarding: boolean;
    isHydrated: boolean;
    hydrate: () => Promise<void>;
    completeOnboarding: () => Promise<void>;
}

let hydratePromise: Promise<void> | null = null;

export const useOnboardingStore = create<OnboardingStore>((set, get) => ({
    hasSeenOnboarding: false,
    isHydrated: false,
    hydrate: async () => {
        if (get().isHydrated) return;
        if (hydratePromise) return hydratePromise;

        hydratePromise = (async () => {
            try {
                let value: string | null = null;
                if (Platform.OS === 'web') {
                    value = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
                } else {
                    value = await SecureStore.getItemAsync(STORAGE_KEY);
                }
                set({ hasSeenOnboarding: value === 'true', isHydrated: true });
            } catch {
                set({ hasSeenOnboarding: false, isHydrated: true });
            } finally {
                hydratePromise = null;
            }
        })();

        return hydratePromise;
    },
    completeOnboarding: async () => {
        set({ hasSeenOnboarding: true });
        try {
            if (Platform.OS === 'web') {
                if (typeof window !== 'undefined') {
                    window.localStorage.setItem(STORAGE_KEY, 'true');
                }
            } else {
                await SecureStore.setItemAsync(STORAGE_KEY, 'true');
            }
        } catch {
            // Keep in-memory state updated even if persistent storage fails
        }
    },
}));
