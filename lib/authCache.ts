import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const STORAGE_KEY = "subsdue_cached_user_profile";

interface AuthCacheStore {
    profile: CachedUserProfile | null;
    isHydrated: boolean;
    hydrate: () => Promise<void>;
    saveProfile: (profile: CachedUserProfile) => Promise<void>;
    clearProfile: () => Promise<void>;
}

let hydratePromise: Promise<void> | null = null;

export const useAuthCacheStore = create<AuthCacheStore>((set, get) => ({
    profile: null,
    isHydrated: false,
    hydrate: async () => {
        if (get().isHydrated) return;
        if (hydratePromise) return hydratePromise;

        hydratePromise = (async () => {
            try {
                let raw: string | null = null;
                if (Platform.OS === "web") {
                    raw =
                        typeof window !== "undefined"
                            ? window.localStorage.getItem(STORAGE_KEY)
                            : null;
                } else {
                    raw = await SecureStore.getItemAsync(STORAGE_KEY);
                }

                if (raw) {
                    const parsed = JSON.parse(raw) as CachedUserProfile;
                    if (parsed && typeof parsed.id === "string") {
                        set({ profile: parsed, isHydrated: true });
                        return;
                    }
                }
                set({ isHydrated: true });
            } catch {
                set({ isHydrated: true });
            } finally {
                hydratePromise = null;
            }
        })();

        return hydratePromise;
    },
    saveProfile: async (profile) => {
        const existing = get().profile;
        if (
            existing &&
            existing.id === profile.id &&
            existing.displayName === profile.displayName &&
            existing.email === profile.email &&
            existing.imageUrl === profile.imageUrl &&
            existing.createdAt === profile.createdAt
        ) {
            return;
        }
        set({ profile });
        try {
            const payload = JSON.stringify(profile);
            if (Platform.OS === "web") {
                if (typeof window !== "undefined") {
                    window.localStorage.setItem(STORAGE_KEY, payload);
                }
            } else {
                await SecureStore.setItemAsync(STORAGE_KEY, payload);
            }
        } catch {
            // Keep in-memory cache even if storage write fails
        }
    },
    clearProfile: async () => {
        set({ profile: null });
        try {
            if (Platform.OS === "web") {
                if (typeof window !== "undefined") {
                    window.localStorage.removeItem(STORAGE_KEY);
                }
            } else {
                await SecureStore.deleteItemAsync(STORAGE_KEY);
            }
        } catch {
            // Ignore cleanup failure
        }
    },
}));
