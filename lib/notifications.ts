import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import dayjs from "dayjs";
import { getActiveSubscriptions, getMonthlySpendTotal } from "@/lib/metrics";
import { formatCurrency, getEffectiveRenewalDate } from "@/lib/utils";
import { getAuthenticatedSupabase, isSupabaseConfigured } from "@/lib/supabase";

const CHANNEL_ID = "renewal-reminders";

let isConfigured = false;
let serverPushActive = false;
let currentExpoPushToken: string | null = null;
let hasWarnedMissingProjectId = false;

export const isServerPushActive = (): boolean => serverPushActive;

const getEasProjectId = (): string | null => {
    const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
    return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
};

export const configureNotifications = async (): Promise<void> => {
    if (Platform.OS === "web" || isConfigured) return;
    isConfigured = true;

    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });

    if (Platform.OS === "android") {
        try {
            await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
                name: "Renewal Reminders",
                importance: Notifications.AndroidImportance.HIGH,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: "#EA7A53",
            });
        } catch {
            // Non-fatal in environments without channel support
        }
    }
};

export const ensureNotificationPermission = async (): Promise<boolean> => {
    if (Platform.OS === "web") return false;
    try {
        await configureNotifications();
        const existing = await Notifications.getPermissionsAsync();
        if (existing.status === "granted") return true;
        const requested = await Notifications.requestPermissionsAsync();
        return requested.status === "granted";
    } catch {
        return false;
    }
};

/**
 * Registers or refreshes the device's Expo Push Token in Supabase `user_push_tokens`.
 * Suppresses duplicate local OS schedules once server-side push is active.
 */
export const registerPushToken = async (): Promise<string | null> => {
    if (Platform.OS === "web" || !isSupabaseConfigured) return null;

    const auth = getAuthenticatedSupabase();
    if (!auth) return null;

    const granted = await ensureNotificationPermission();
    if (!granted) return null;

    const projectId = getEasProjectId();
    if (!projectId) {
        if (!hasWarnedMissingProjectId) {
            hasWarnedMissingProjectId = true;
            console.warn(
                "Expo EAS projectId is not configured in app.json (extra.eas.projectId). Keeping local notification scheduling as fallback."
            );
        }
        return null;
    }

    try {
        const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
        const token = tokenResponse.data;
        if (!token) return null;

        const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
        const { error } = await auth.client.from("user_push_tokens").upsert(
            {
                user_id: auth.userId,
                expo_push_token: token,
                platform,
                device_name: Constants.deviceName ?? null,
                is_active: true,
            },
            { onConflict: "expo_push_token" }
        );

        if (error) {
            console.warn("Failed to register Expo push token in Supabase:", error.message);
            return null;
        }

        currentExpoPushToken = token;
        serverPushActive = true;
        // Clear duplicate local renewal/weekly schedules now that Supabase Edge Functions handle push
        await Notifications.cancelAllScheduledNotificationsAsync();
        return token;
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn("Unable to obtain Expo push token:", message);
        return null;
    }
};

/**
 * Marks the current device's Expo Push Token inactive in Supabase on sign-out.
 */
export const unregisterPushToken = async (): Promise<void> => {
    const token = currentExpoPushToken;
    currentExpoPushToken = null;
    serverPushActive = false;

    if (!token || !isSupabaseConfigured) return;
    const auth = getAuthenticatedSupabase();
    if (!auth) return;

    try {
        const { error } = await auth.client
            .from("user_push_tokens")
            .update({ is_active: false })
            .eq("user_id", auth.userId)
            .eq("expo_push_token", token);
        if (error) {
            console.warn("Failed to deactivate Expo push token:", error.message);
        }
    } catch {
        // Non-fatal on sign-out
    }
};

interface NotificationPreferences {
    renewalReminders: boolean;
    weeklyDigest: boolean;
}

/**
 * Re-schedules all on-device OS pop-up notifications based on current subscriptions & preferences.
 * Works completely offline on iOS & Android.
 */
export const syncScheduledNotifications = async (
    subscriptions: Subscription[],
    prefs: NotificationPreferences
): Promise<boolean> => {
    if (Platform.OS === "web") return false;

    try {
        await configureNotifications();
        await Notifications.cancelAllScheduledNotificationsAsync();

        // When server-side Expo Push is registered, let Supabase Edge Functions send 7/5/3/1-day
        // reminders and weekly digests so users never receive duplicate notifications.
        if (serverPushActive) {
            return true;
        }

        if (!prefs.renewalReminders && !prefs.weeklyDigest) {
            return true;
        }

        const granted = await ensureNotificationPermission();
        if (!granted) {
            return false;
        }

        const activeSubs = getActiveSubscriptions(subscriptions);
        const now = dayjs();

        if (prefs.renewalReminders) {
            for (const sub of activeSubs) {
                const effectiveRenewal = dayjs(getEffectiveRenewalDate(sub));
                if (!effectiveRenewal.isValid()) continue;

                // Schedule 1 day before renewal at 9:00 AM local time
                let triggerDate = effectiveRenewal
                    .subtract(1, "day")
                    .hour(9)
                    .minute(0)
                    .second(0)
                    .millisecond(0);

                // If 1-day-before already passed but renewal itself is still ahead, nudge on renewal morning
                if (triggerDate.isBefore(now) && effectiveRenewal.isAfter(now)) {
                    triggerDate = effectiveRenewal.hour(9).minute(0).second(0).millisecond(0);
                    if (triggerDate.isBefore(now)) {
                        continue;
                    }
                }

                if (triggerDate.isBefore(now)) continue;

                const isTrial = Boolean(sub.isTrial);
                await Notifications.scheduleNotificationAsync({
                    content: {
                        title: isTrial
                            ? `${sub.name} free trial ending soon`
                            : `${sub.name} renews soon`,
                        body: isTrial
                            ? `Your trial ends ${effectiveRenewal.format("MMM D")}. Billing will be ${formatCurrency(sub.price)}.`
                            : `${formatCurrency(sub.price)} (${sub.billing}) is scheduled for ${effectiveRenewal.format("MMM D")}.`,
                        data: { subscriptionId: sub.id, type: "renewal_reminder" },
                    },
                    trigger: {
                        type: Notifications.SchedulableTriggerInputTypes.DATE,
                        channelId: CHANNEL_ID,
                        date: triggerDate.toDate(),
                    },
                });
            }
        }

        if (prefs.weeklyDigest && activeSubs.length > 0) {
            const monthlyTotal = getMonthlySpendTotal(subscriptions);
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: "SubsDue Weekly Digest",
                    body: `You have ${activeSubs.length} active ${activeSubs.length === 1 ? "subscription" : "subscriptions"} totaling ${formatCurrency(monthlyTotal)}/month.`,
                    data: { type: "weekly_digest" },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
                    channelId: CHANNEL_ID,
                    weekday: 1, // Sunday
                    hour: 9,
                    minute: 0,
                },
            });
        }

        return true;
    } catch {
        return false;
    }
};
