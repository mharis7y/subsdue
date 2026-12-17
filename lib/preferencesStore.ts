import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { getAuthenticatedSupabase, isSupabaseConfigured } from '@/lib/supabase';

const STORAGE_KEY = 'subsdue_preferences';

interface PreferencesValues {
    renewalReminders: boolean;
    weeklyDigest: boolean;
    spendingAlerts: boolean;
}

interface PreferencesStore extends PreferencesValues {
    lastSyncedAt: string;
    pendingSync: boolean;
    isHydrated: boolean;
    hydrate: () => Promise<void>;
    setPreference: <K extends keyof PreferencesValues>(
        key: K,
        value: PreferencesValues[K]
    ) => Promise<void>;
    syncNow: (isOnline?: boolean) => Promise<void>;
    markSynced: () => void;
}

const DEFAULT_PREFERENCES: PreferencesValues = {
    renewalReminders: true,
    weeklyDigest: true,
    spendingAlerts: false,
};

let hydratePromise: Promise<void> | null = null;

const persistPreferences = async (values: PreferencesValues): Promise<void> => {
    const payload = JSON.stringify(values);
    try {
        if (Platform.OS === 'web') {
            if (typeof window !== 'undefined') {
                window.localStorage.setItem(STORAGE_KEY, payload);
            }
        } else {
            await SecureStore.setItemAsync(STORAGE_KEY, payload);
        }
    } catch {
        // Keep in-memory state updated even if persistent storage fails
    }
};

export const usePreferencesStore = create<PreferencesStore>((set, get) => ({
    ...DEFAULT_PREFERENCES,
    lastSyncedAt: new Date().toISOString(),
    pendingSync: false,
    isHydrated: false,
    hydrate: async () => {
        if (get().isHydrated) return;
        if (hydratePromise) return hydratePromise;

        hydratePromise = (async () => {
            try {
                let raw: string | null = null;
                if (Platform.OS === 'web') {
                    raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
                } else {
                    raw = await SecureStore.getItemAsync(STORAGE_KEY);
                }

                if (raw) {
                    const parsed = JSON.parse(raw) as Partial<PreferencesValues>;
                    set({
                        renewalReminders:
                            typeof parsed.renewalReminders === 'boolean'
                                ? parsed.renewalReminders
                                : DEFAULT_PREFERENCES.renewalReminders,
                        weeklyDigest:
                            typeof parsed.weeklyDigest === 'boolean'
                                ? parsed.weeklyDigest
                                : DEFAULT_PREFERENCES.weeklyDigest,
                        spendingAlerts:
                            typeof parsed.spendingAlerts === 'boolean'
                                ? parsed.spendingAlerts
                                : DEFAULT_PREFERENCES.spendingAlerts,
                        lastSyncedAt: new Date().toISOString(),
                        isHydrated: true,
                    });
                } else {
                    set({ lastSyncedAt: new Date().toISOString(), isHydrated: true });
                }
            } catch {
                set({ lastSyncedAt: new Date().toISOString(), isHydrated: true });
            } finally {
                hydratePromise = null;
            }
        })();

        return hydratePromise;
    },
    setPreference: async (key, value) => {
        set({
            [key]: value,
            pendingSync: true,
            lastSyncedAt: new Date().toISOString(),
        } as Partial<PreferencesStore>);

        const current = get();
        await persistPreferences({
            renewalReminders: current.renewalReminders,
            weeklyDigest: current.weeklyDigest,
            spendingAlerts: current.spendingAlerts,
        });

        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    syncNow: async (isOnline = true) => {
        if (!isOnline || !isSupabaseConfigured) return;
        const auth = getAuthenticatedSupabase();
        if (!auth) return;

        const { client, userId } = auth;
        try {
            if (get().pendingSync) {
                const { renewalReminders, weeklyDigest, spendingAlerts } = get();
                const { error: upsertError } = await client
                    .from('user_preferences')
                    .upsert(
                        {
                            user_id: userId,
                            renewal_reminders: renewalReminders,
                            weekly_digest: weeklyDigest,
                            spending_alerts: spendingAlerts,
                        },
                        { onConflict: 'user_id' }
                    );
                if (upsertError) throw upsertError;
            }

            const { data, error: pullError } = await client
                .from('user_preferences')
                .select('*')
                .eq('user_id', userId)
                .maybeSingle();
            if (pullError) throw pullError;

            const nowIso = new Date().toISOString();
            if (data) {
                const nextValues: PreferencesValues = {
                    renewalReminders: Boolean(data.renewal_reminders),
                    weeklyDigest: Boolean(data.weekly_digest),
                    spendingAlerts: Boolean(data.spending_alerts),
                };
                set({
                    ...nextValues,
                    pendingSync: false,
                    lastSyncedAt: nowIso,
                });
                await persistPreferences(nextValues);
            } else {
                set({ pendingSync: false, lastSyncedAt: nowIso });
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.warn('Supabase preferences sync failed:', message);
        }
    },
    markSynced: () => {
        set({ lastSyncedAt: new Date().toISOString() });
    },
}));
