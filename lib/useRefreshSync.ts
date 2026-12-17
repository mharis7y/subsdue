import { useCallback, useState } from "react";
import { useUser } from "@clerk/expo";
import { useNetworkStore } from "@/lib/networkStore";
import { useSubscriptionStore } from "@/lib/subscriptionStore";
import { usePreferencesStore } from "@/lib/preferencesStore";
import { syncUserProfile } from "@/lib/profileSync";

/**
 * Shared pull-to-refresh hook across all tab screens.
 * Re-checks connectivity, reconciles & persists subscriptions, and silently reloads Clerk user when online.
 */
export const useRefreshSync = () => {
    const [refreshing, setRefreshing] = useState(false);
    const { user } = useUser();
    const checkConnectivity = useNetworkStore((state) => state.checkConnectivity);
    const syncNow = useSubscriptionStore((state) => state.syncNow);
    const syncPreferences = usePreferencesStore((state) => state.syncNow);
    const markSynced = usePreferencesStore((state) => state.markSynced);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            const online = await checkConnectivity();
            if (online && user) {
                await syncUserProfile(user);
            }
            await syncNow(online);
            if (online) {
                await syncPreferences(true);
                markSynced();
                try {
                    await user?.reload();
                } catch {
                    // Ignore transient network failures during pull-to-refresh
                }
            }
        } finally {
            setRefreshing(false);
        }
    }, [checkConnectivity, syncNow, syncPreferences, markSynced, user]);

    return { refreshing, onRefresh };
};
