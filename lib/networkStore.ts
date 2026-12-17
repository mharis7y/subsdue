import { Platform } from "react-native";
import * as Network from "expo-network";
import { create } from "zustand";
import { useSubscriptionStore } from "@/lib/subscriptionStore";
import { usePreferencesStore } from "@/lib/preferencesStore";

interface NetworkStore {
    isOnline: boolean;
    isChecked: boolean;
    checkConnectivity: () => Promise<boolean>;
    startListening: () => () => void;
}

const evaluateOnline = (state: Network.NetworkState): boolean => {
    if (state.isConnected === false) return false;
    if (state.isInternetReachable === false) return false;
    return Boolean(state.isConnected ?? true);
};

export const useNetworkStore = create<NetworkStore>((set, get) => ({
    isOnline: true,
    isChecked: false,
    checkConnectivity: async () => {
        try {
            let online = true;
            if (Platform.OS === "web") {
                online =
                    typeof navigator !== "undefined" ? navigator.onLine : true;
            } else {
                const state = await Network.getNetworkStateAsync();
                online = evaluateOnline(state);
            }

            const wasOffline = get().isChecked && !get().isOnline;
            set({ isOnline: online, isChecked: true });

            if (wasOffline && online) {
                void useSubscriptionStore.getState().syncNow(true);
                void usePreferencesStore.getState().syncNow(true);
            }
            return online;
        } catch {
            set({ isChecked: true });
            return get().isOnline;
        }
    },
    startListening: () => {
        void get().checkConnectivity();

        if (Platform.OS === "web") {
            if (typeof window === "undefined") return () => {};
            const handleOnline = () => {
                const wasOffline = !get().isOnline;
                set({ isOnline: true, isChecked: true });
                if (wasOffline) {
                    void useSubscriptionStore.getState().syncNow(true);
                    void usePreferencesStore.getState().syncNow(true);
                }
            };
            const handleOffline = () => {
                set({ isOnline: false, isChecked: true });
            };
            window.addEventListener("online", handleOnline);
            window.addEventListener("offline", handleOffline);
            return () => {
                window.removeEventListener("online", handleOnline);
                window.removeEventListener("offline", handleOffline);
            };
        }

        const subscription = Network.addNetworkStateListener((event) => {
            const online = evaluateOnline(event);
            const wasOffline = get().isChecked && !get().isOnline;
            set({ isOnline: online, isChecked: true });
            if (wasOffline && online) {
                void useSubscriptionStore.getState().syncNow(true);
                void usePreferencesStore.getState().syncNow(true);
            }
        });

        return () => {
            subscription.remove();
        };
    },
}));
