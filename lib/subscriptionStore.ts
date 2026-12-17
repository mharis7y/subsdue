import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { create } from "zustand";
import { HOME_SUBSCRIPTIONS } from "@/constants/data";
import { resolvePlatformIcon } from "@/constants/catalog";
import { getEffectiveRenewalDate } from "@/lib/utils";
import { syncScheduledNotifications } from "@/lib/notifications";
import { usePreferencesStore } from "@/lib/preferencesStore";
import { getAuthenticatedSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Database } from "@/lib/database.types";

const WEB_STORAGE_KEY = "subsdue_subscriptions_v2";
const LEGACY_WEB_STORAGE_KEY = "subsdue_subscriptions";
const NATIVE_FILE_NAME = "subsdue-subscriptions.json";

interface PersistedSubscriptionPayload {
    subscriptions: StoredSubscription[];
    pendingDeletes: string[];
    lastSyncedAt: string | null;
}

interface SubscriptionStore {
    subscriptions: Subscription[];
    pendingDeletes: string[];
    lastSyncedAt: string | null;
    isSyncing: boolean;
    isHydrated: boolean;
    hydrate: () => Promise<void>;
    addSubscription: (subscription: Subscription) => Promise<void>;
    updateSubscription: (
        id: string,
        updates: Partial<Omit<Subscription, "id">>
    ) => Promise<void>;
    cancelSubscription: (id: string) => Promise<void>;
    resumeSubscription: (id: string) => Promise<void>;
    deleteSubscription: (id: string) => Promise<void>;
    setSubscriptions: (subscriptions: Subscription[]) => Promise<void>;
    syncNow: (isOnline?: boolean) => Promise<void>;
}

let hydratePromise: Promise<void> | null = null;

const toStored = (items: Subscription[]): StoredSubscription[] =>
    items.map(({ icon: _icon, ...rest }) => rest);

const fromStored = (items: StoredSubscription[]): Subscription[] =>
    items.map((item) => ({
        ...item,
        status: item.status === "cancelled" ? "cancelled" : "active",
        billing: item.billing === "Yearly" ? "Yearly" : "Monthly",
        syncStatus: item.syncStatus ?? "synced",
        icon: resolvePlatformIcon(item.platformId),
    }));

type DbSubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type DbSubscriptionInsert = Database["public"]["Tables"]["subscriptions"]["Insert"];

const toDbRow = (sub: Subscription, userId: string): DbSubscriptionInsert => ({
    id: sub.id,
    user_id: userId,
    platform_id: sub.platformId ?? null,
    name: sub.name,
    plan: sub.plan ?? null,
    category: sub.category,
    status: sub.status === "cancelled" ? "cancelled" : "active",
    start_date: sub.startDate,
    price: Number(sub.price) || 0,
    billing: sub.billing === "Yearly" ? "Yearly" : "Monthly",
    renewal_date: sub.renewalDate,
    is_trial: Boolean(sub.isTrial),
    trial_days: sub.isTrial && sub.trialDays && sub.trialDays > 0 ? sub.trialDays : null,
    color: sub.color ?? null,
    updated_at: sub.updatedAt ?? new Date().toISOString(),
    deleted_at: null,
});

const fromDbRow = (row: DbSubscriptionRow): Subscription => ({
    id: row.id,
    platformId: row.platform_id ?? undefined,
    icon: resolvePlatformIcon(row.platform_id ?? undefined),
    name: row.name,
    plan: row.plan ?? undefined,
    category: row.category,
    status: row.status === "cancelled" ? "cancelled" : "active",
    startDate: row.start_date,
    price: Number(row.price) || 0,
    billing: row.billing === "Yearly" ? "Yearly" : "Monthly",
    renewalDate: row.renewal_date,
    isTrial: Boolean(row.is_trial),
    trialDays: row.trial_days ?? undefined,
    color: row.color ?? undefined,
    updatedAt: row.updated_at,
    syncStatus: "synced",
});

const persistPayload = async (
    items: Subscription[],
    pendingDeletes: string[],
    lastSyncedAt: string | null
): Promise<void> => {
    const payload: PersistedSubscriptionPayload = {
        subscriptions: toStored(items),
        pendingDeletes,
        lastSyncedAt,
    };
    const serialized = JSON.stringify(payload);
    try {
        if (Platform.OS === "web") {
            if (typeof window !== "undefined") {
                window.localStorage.setItem(WEB_STORAGE_KEY, serialized);
            }
        } else {
            const file = new File(Paths.document, NATIVE_FILE_NAME);
            if (!file.exists) {
                file.create({ overwrite: true });
            }
            await Promise.resolve(file.write(serialized));
        }
    } catch {
        // Keep in-memory state updated even if persistent storage fails
    }
};

const rescheduleNotifications = (subscriptions: Subscription[]) => {
    const { renewalReminders, weeklyDigest } = usePreferencesStore.getState();
    void syncScheduledNotifications(subscriptions, {
        renewalReminders,
        weeklyDigest,
    });
};

export const useSubscriptionStore = create<SubscriptionStore>((set, get) => ({
    subscriptions: HOME_SUBSCRIPTIONS,
    pendingDeletes: [],
    lastSyncedAt: new Date().toISOString(),
    isSyncing: false,
    isHydrated: false,
    hydrate: async () => {
        if (get().isHydrated) return;
        if (hydratePromise) return hydratePromise;

        hydratePromise = (async () => {
            try {
                let raw: string | null = null;
                if (Platform.OS === "web") {
                    if (typeof window !== "undefined") {
                        raw =
                            window.localStorage.getItem(WEB_STORAGE_KEY) ??
                            window.localStorage.getItem(LEGACY_WEB_STORAGE_KEY);
                    }
                } else {
                    const file = new File(Paths.document, NATIVE_FILE_NAME);
                    if (file.exists) {
                        raw = await file.text();
                    }
                }

                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) {
                        const hydrated = fromStored(parsed as StoredSubscription[]);
                        set({
                            subscriptions: hydrated,
                            pendingDeletes: [],
                            isHydrated: true,
                        });
                        rescheduleNotifications(hydrated);
                        return;
                    }
                    if (parsed && Array.isArray(parsed.subscriptions)) {
                        const hydrated = fromStored(
                            parsed.subscriptions as StoredSubscription[]
                        );
                        set({
                            subscriptions: hydrated,
                            pendingDeletes: Array.isArray(parsed.pendingDeletes)
                                ? parsed.pendingDeletes
                                : [],
                            lastSyncedAt:
                                typeof parsed.lastSyncedAt === "string"
                                    ? parsed.lastSyncedAt
                                    : get().lastSyncedAt,
                            isHydrated: true,
                        });
                        rescheduleNotifications(hydrated);
                        return;
                    }
                }
                set({ isHydrated: true });
                rescheduleNotifications(get().subscriptions);
            } catch {
                set({ isHydrated: true });
            } finally {
                hydratePromise = null;
            }
        })();

        return hydratePromise;
    },
    addSubscription: async (subscription) => {
        const stamped: Subscription = {
            ...subscription,
            updatedAt: new Date().toISOString(),
            syncStatus: "pending",
        };
        const next = [stamped, ...get().subscriptions];
        const pendingDeletes = get().pendingDeletes.filter((id) => id !== stamped.id);
        set({ subscriptions: next, pendingDeletes });
        await persistPayload(next, pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(next);
        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    updateSubscription: async (id, updates) => {
        const nowIso = new Date().toISOString();
        const next = get().subscriptions.map((sub) => {
            if (sub.id !== id) return sub;
            return {
                ...sub,
                ...updates,
                icon:
                    updates.icon ??
                    resolvePlatformIcon(updates.platformId ?? sub.platformId),
                updatedAt: nowIso,
                syncStatus: "pending" as const,
            };
        });
        set({ subscriptions: next });
        await persistPayload(next, get().pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(next);
        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    cancelSubscription: async (id) => {
        const nowIso = new Date().toISOString();
        // Freeze renewalDate untouched when moving subscription into paused/cancelled state
        const next = get().subscriptions.map((sub) =>
            sub.id === id
                ? {
                      ...sub,
                      status: "cancelled" as const,
                      renewalDate: sub.renewalDate,
                      updatedAt: nowIso,
                      syncStatus: "pending" as const,
                  }
                : sub
        );
        set({ subscriptions: next });
        await persistPayload(next, get().pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(next);
        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    resumeSubscription: async (id) => {
        const nowIso = new Date().toISOString();
        const next = get().subscriptions.map((sub) => {
            if (sub.id !== id) return sub;
            const reactivated: Subscription = {
                ...sub,
                status: "active",
            };
            return {
                ...reactivated,
                renewalDate: getEffectiveRenewalDate(reactivated),
                updatedAt: nowIso,
                syncStatus: "pending" as const,
            };
        });
        set({ subscriptions: next });
        await persistPayload(next, get().pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(next);
        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    deleteSubscription: async (id) => {
        const next = get().subscriptions.filter((sub) => sub.id !== id);
        const pendingDeletes = Array.from(new Set([...get().pendingDeletes, id]));
        set({ subscriptions: next, pendingDeletes });
        await persistPayload(next, pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(next);
        if (isSupabaseConfigured && getAuthenticatedSupabase()) {
            void get().syncNow(true);
        }
    },
    setSubscriptions: async (subscriptions) => {
        set({ subscriptions });
        await persistPayload(subscriptions, get().pendingDeletes, get().lastSyncedAt);
        rescheduleNotifications(subscriptions);
    },
    syncNow: async (isOnline = true) => {
        if (get().isSyncing) return;
        set({ isSyncing: true });
        try {
            const nowIso = new Date().toISOString();
            const auth = isOnline ? getAuthenticatedSupabase() : null;

            if (isSupabaseConfigured && auth) {
                const { client, userId } = auth;
                const deletesSnapshot = [...get().pendingDeletes];
                const dirtySnapshot = get().subscriptions.filter(
                    (sub) => sub.syncStatus === "pending"
                );
                const dirtyIds = new Set(dirtySnapshot.map((sub) => sub.id));

                try {
                    if (deletesSnapshot.length > 0) {
                        const { error: deleteError } = await client
                            .from("subscriptions")
                            .update({ deleted_at: nowIso, updated_at: nowIso })
                            .eq("user_id", userId)
                            .in("id", deletesSnapshot);
                        if (deleteError) throw deleteError;
                    }

                    if (dirtySnapshot.length > 0) {
                        const rows = dirtySnapshot.map((sub) => toDbRow(sub, userId));
                        const { error: upsertError } = await client
                            .from("subscriptions")
                            .upsert(rows, { onConflict: "user_id,id" });
                        if (upsertError) throw upsertError;
                    }

                    const { data: serverRows, error: pullError } = await client
                        .from("subscriptions")
                        .select("*")
                        .eq("user_id", userId)
                        .is("deleted_at", null)
                        .order("created_at", { ascending: false });
                    if (pullError) throw pullError;

                    const syncedFromServer = (serverRows ?? []).map((row) => {
                        const mapped = fromDbRow(row);
                        return {
                            ...mapped,
                            renewalDate: getEffectiveRenewalDate(mapped),
                        };
                    });

                    // Preserve any concurrent local pending edits created while sync was in-flight
                    const deletedSet = new Set(deletesSnapshot);
                    const serverIdSet = new Set(syncedFromServer.map((s) => s.id));
                    const inFlightPending = get().subscriptions.filter(
                        (sub) =>
                            sub.syncStatus === "pending" &&
                            !dirtyIds.has(sub.id) &&
                            !serverIdSet.has(sub.id)
                    );
                    const remainingDeletes = get().pendingDeletes.filter(
                        (id) => !deletedSet.has(id)
                    );

                    const merged = [...inFlightPending, ...syncedFromServer];
                    set({
                        subscriptions: merged,
                        pendingDeletes: remainingDeletes,
                        lastSyncedAt: nowIso,
                    });
                    await persistPayload(merged, remainingDeletes, nowIso);
                    rescheduleNotifications(merged);
                    return;
                } catch (err) {
                    const message = err instanceof Error ? err.message : String(err);
                    console.warn("Supabase subscription sync failed; retaining local pending queue:", message);
                    // Keep pending changes and tombstones intact for the next sync attempt
                    const reconciled = get().subscriptions.map((sub) => ({
                        ...sub,
                        renewalDate: getEffectiveRenewalDate(sub),
                    }));
                    set({ subscriptions: reconciled });
                    await persistPayload(reconciled, get().pendingDeletes, get().lastSyncedAt);
                    return;
                }
            }

            // Local-only mode (Supabase unconfigured) or offline reconciliation
            const reconciled = get().subscriptions.map((sub) => ({
                ...sub,
                renewalDate: getEffectiveRenewalDate(sub),
                syncStatus:
                    !isSupabaseConfigured && isOnline
                        ? ("synced" as const)
                        : sub.syncStatus ?? "pending",
            }));
            const nextDeletes =
                !isSupabaseConfigured && isOnline ? [] : get().pendingDeletes;
            const nextSyncedAt =
                !isSupabaseConfigured && isOnline ? nowIso : get().lastSyncedAt;

            set({
                subscriptions: reconciled,
                pendingDeletes: nextDeletes,
                lastSyncedAt: nextSyncedAt,
            });
            await persistPayload(reconciled, nextDeletes, nextSyncedAt);
            rescheduleNotifications(reconciled);
        } finally {
            set({ isSyncing: false });
        }
    },
}));
