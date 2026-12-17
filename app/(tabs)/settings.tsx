import { Alert, Image, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { useClerk, useUser } from '@clerk/expo';
import { usePostHog } from 'posthog-react-native';
import { Ionicons } from '@expo/vector-icons';
import { clsx } from 'clsx';
import dayjs from 'dayjs';
import images from '@/constants/images';
import { colors } from '@/constants/theme';
import { useSubscriptionStore } from '@/lib/subscriptionStore';
import { usePreferencesStore } from '@/lib/preferencesStore';
import { useNetworkStore } from '@/lib/networkStore';
import { useAuthCacheStore } from '@/lib/authCache';
import { useRefreshSync } from '@/lib/useRefreshSync';
import {
    getActiveSubscriptions,
    getMonthlySpendTotal,
    getNextRenewalInfo,
} from '@/lib/metrics';
import { syncScheduledNotifications, unregisterPushToken } from '@/lib/notifications';
import { formatCurrency } from '@/lib/utils';

const SafeAreaView = styled(RNSafeAreaView);

interface PreferenceToggleProps {
    value: boolean;
    onValueChange: (nextValue: boolean) => void;
    label: string;
}

const PreferenceToggle = ({ value, onValueChange, label }: PreferenceToggleProps) => (
    <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        onPress={() => onValueChange(!value)}
        className={clsx(
            'settings-toggle-track',
            value ? 'settings-toggle-track-on' : 'settings-toggle-track-off'
        )}
    >
        <View
            className={clsx(
                'settings-toggle-thumb',
                value ? 'settings-toggle-thumb-on' : 'settings-toggle-thumb-off'
            )}
        />
    </Pressable>
);

const Settings = () => {
    const { signOut } = useClerk();
    const { user } = useUser();
    const cachedProfile = useAuthCacheStore((state) => state.profile);
    const clearAuthProfile = useAuthCacheStore((state) => state.clearProfile);
    const isOnline = useNetworkStore((state) => state.isOnline);
    const router = useRouter();
    const posthog = usePostHog();
    const { refreshing, onRefresh } = useRefreshSync();

    const subscriptions = useSubscriptionStore((state) => state.subscriptions);
    const pendingDeletes = useSubscriptionStore((state) => state.pendingDeletes);
    const storeLastSyncedAt = useSubscriptionStore((state) => state.lastSyncedAt);

    const {
        renewalReminders,
        weeklyDigest,
        spendingAlerts,
        lastSyncedAt: prefLastSyncedAt,
        setPreference,
    } = usePreferencesStore();

    const handleTogglePreference = async (
        key: 'renewalReminders' | 'weeklyDigest' | 'spendingAlerts',
        value: boolean
    ) => {
        await setPreference(key, value);
        posthog.capture('settings_preference_updated', {
            preference: key,
            value,
        });

        if (key === 'renewalReminders' || key === 'weeklyDigest') {
            const nextPrefs = {
                renewalReminders: key === 'renewalReminders' ? value : renewalReminders,
                weeklyDigest: key === 'weeklyDigest' ? value : weeklyDigest,
            };
            const scheduled = await syncScheduledNotifications(subscriptions, nextPrefs);
            if (value && !scheduled && Platform.OS !== 'web') {
                Alert.alert(
                    'Notifications Disabled',
                    'Enable notifications in your device settings to receive renewal alerts and weekly recaps.'
                );
            }
        }
    };

    const handleSignOut = async () => {
        posthog.capture('user_signed_out');
        try {
            await unregisterPushToken();
            await signOut();
            await clearAuthProfile();
            // Only reset analytics after successful sign-out
            posthog.reset();
        } catch (error) {
            console.error('Sign-out failed:', error);
            // Don't reset analytics if sign-out failed
        }
    };

    const email = user?.emailAddresses[0]?.emailAddress || cachedProfile?.email;
    const displayName =
        user?.firstName ||
        user?.fullName ||
        user?.username ||
        email?.split('@')[0] ||
        cachedProfile?.displayName ||
        'User';
    const avatarUri = user?.imageUrl || cachedProfile?.imageUrl;

    const createdAtRaw = user?.createdAt ?? cachedProfile?.createdAt;
    const memberSinceLabel = createdAtRaw
        ? dayjs(createdAtRaw).format('MMMM D, YYYY')
        : 'N/A';

    const effectiveSyncTime = storeLastSyncedAt || prefLastSyncedAt;
    const lastSyncedLabel = dayjs(effectiveSyncTime).format('MMM D, h:mm A');

    const { activeCount, monthlySpend, nextRenewalLabel } = useMemo(() => {
        const activeSubs = getActiveSubscriptions(subscriptions);
        const monthly = getMonthlySpendTotal(subscriptions);
        const nextRenewal = getNextRenewalInfo(subscriptions);
        return {
            activeCount: activeSubs.length,
            monthlySpend: monthly,
            nextRenewalLabel: nextRenewal.label,
        };
    }, [subscriptions]);

    const pendingCount = useMemo(() => {
        const dirtySubs = subscriptions.filter((s) => s.syncStatus === 'pending').length;
        return dirtySubs + pendingDeletes.length;
    }, [subscriptions, pendingDeletes]);

    const syncStatusText = !isOnline
        ? 'Offline • Saved locally'
        : pendingCount > 0
          ? `Online • ${pendingCount} local ${pendingCount === 1 ? 'change' : 'changes'}`
          : 'Online • Synced';

    return (
        <SafeAreaView className="settings-safe-area" edges={['top']}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.accent}
                        colors={[colors.accent, colors.primary]}
                        progressBackgroundColor={colors.card}
                    />
                }
                contentContainerStyle={{
                    paddingHorizontal: 18,
                    paddingTop: 12,
                    paddingBottom: 120,
                    gap: 18,
                }}
            >
                {/* Header Card */}
                <View className="settings-hero-card">
                    <Text className="settings-kicker">ACCOUNT CENTER</Text>
                    <Text className="settings-title">Settings</Text>
                    <Text className="settings-subtitle">
                        Manage your profile, preferences, workspace defaults, and session access from one place.
                    </Text>
                </View>

                {/* User Profile Card */}
                <View className="settings-card">
                    <View className="settings-profile-row">
                        <Image
                            source={avatarUri ? { uri: avatarUri } : images.avatar}
                            className="settings-avatar"
                            accessibilityLabel={`${displayName} avatar`}
                        />
                        <View className="settings-profile-info">
                            <Text numberOfLines={1} className="settings-profile-name">
                                {displayName}
                            </Text>
                            {email && (
                                <Text numberOfLines={1} className="settings-profile-email">
                                    {email}
                                </Text>
                            )}
                        </View>
                    </View>

                    <View className="settings-meta-row">
                        <View className="settings-meta-box">
                            <Text className="settings-meta-label">MEMBER SINCE</Text>
                            <Text numberOfLines={1} className="settings-meta-value">
                                {memberSinceLabel}
                            </Text>
                        </View>
                        <View className="settings-meta-box">
                            <Text className="settings-meta-label">LAST SYNCED</Text>
                            <Text numberOfLines={1} className="settings-meta-value">
                                {lastSyncedLabel}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 3-Column Metrics Row */}
                <View className="settings-stats-row">
                    <View className="settings-stat-card">
                        <Text className="settings-stat-label">ACTIVE</Text>
                        <Text className="settings-stat-value">{activeCount}</Text>
                        <Text className="settings-stat-caption">Running right now</Text>
                    </View>

                    <View className="settings-stat-card">
                        <Text className="settings-stat-label">MONTHLY</Text>
                        <Text
                            className="settings-stat-value"
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {formatCurrency(monthlySpend)}
                        </Text>
                        <Text className="settings-stat-caption">Current active spend</Text>
                    </View>

                    <View className="settings-stat-card">
                        <Text className="settings-stat-label">{'NEXT\nRENEWAL'}</Text>
                        <Text className="settings-stat-value-compact">
                            {nextRenewalLabel}
                        </Text>
                        <Text className="settings-stat-caption">Based on upcoming schedule</Text>
                    </View>
                </View>

                {/* Preferences Card */}
                <View className="settings-card">
                    <Text className="settings-section-title">Preferences</Text>
                    <Text className="settings-section-sub">
                        Manage alerts, digests, and spending highlights across your devices.
                    </Text>

                    <View className="settings-list">
                        <View className="settings-row">
                            <View className="settings-row-icon">
                                <Ionicons
                                    name="notifications-outline"
                                    size={20}
                                    color={colors.primary}
                                />
                            </View>
                            <View className="settings-row-copy">
                                <Text className="settings-row-title">Renewal reminders</Text>
                                <Text className="settings-row-desc">
                                    Keep reminder nudges active before each renewal.
                                </Text>
                            </View>
                            <PreferenceToggle
                                value={renewalReminders}
                                onValueChange={(next) =>
                                    void handleTogglePreference('renewalReminders', next)
                                }
                                label="Toggle renewal reminders"
                            />
                        </View>

                        <View className="settings-row">
                            <View className="settings-row-icon">
                                <Ionicons name="mail-outline" size={20} color={colors.primary} />
                            </View>
                            <View className="settings-row-copy">
                                <Text className="settings-row-title">Weekly digest</Text>
                                <Text className="settings-row-desc">
                                    Bundle your subscription changes into a weekly recap.
                                </Text>
                            </View>
                            <PreferenceToggle
                                value={weeklyDigest}
                                onValueChange={(next) =>
                                    void handleTogglePreference('weeklyDigest', next)
                                }
                                label="Toggle weekly digest"
                            />
                        </View>

                        <View className="settings-row">
                            <View className="settings-row-icon">
                                <Ionicons name="wallet-outline" size={20} color={colors.primary} />
                            </View>
                            <View className="settings-row-copy">
                                <Text className="settings-row-title">Spending alerts</Text>
                                <Text className="settings-row-desc">
                                    Highlight unusually high renewal days in the app.
                                </Text>
                            </View>
                            <PreferenceToggle
                                value={spendingAlerts}
                                onValueChange={(next) =>
                                    void handleTogglePreference('spendingAlerts', next)
                                }
                                label="Toggle spending alerts"
                            />
                        </View>
                    </View>
                </View>

                {/* Workspace Card */}
                <View className="settings-card">
                    <Text className="settings-section-title">Workspace</Text>
                    <Text className="settings-section-sub">
                        Quick actions and connection details for the current account.
                    </Text>

                    <View className="settings-list">
                        <Pressable
                            className="settings-workspace-row"
                            accessibilityRole="button"
                            onPress={() => router.navigate('/(tabs)/subscriptions')}
                        >
                            <View className="settings-row-icon">
                                <Ionicons name="card-outline" size={20} color={colors.primary} />
                            </View>
                            <View className="settings-row-copy">
                                <Text className="settings-row-title">Manage subscriptions</Text>
                                <Text className="settings-row-desc">
                                    Search, filter, and review the full billing library.
                                </Text>
                            </View>
                            <Ionicons
                                name="chevron-forward"
                                size={18}
                                color={colors.mutedForeground}
                            />
                        </Pressable>

                        <Pressable
                            className="settings-workspace-row"
                            accessibilityRole="button"
                            onPress={() => router.navigate('/(tabs)/insights')}
                        >
                            <View className="settings-row-icon">
                                <Ionicons
                                    name="stats-chart-outline"
                                    size={20}
                                    color={colors.primary}
                                />
                            </View>
                            <View className="settings-row-copy">
                                <Text className="settings-row-title">Monthly insights</Text>
                                <Text className="settings-row-desc">
                                    Review upcoming spend trends and billing history.
                                </Text>
                            </View>
                            <Ionicons
                                name="chevron-forward"
                                size={18}
                                color={colors.mutedForeground}
                            />
                        </Pressable>
                    </View>

                    <View className="settings-connection-list">
                        <View className="settings-connection-row">
                            <Text className="settings-connection-label">Sync status</Text>
                            <View className="settings-status-pill">
                                <View
                                    className={
                                        isOnline
                                            ? 'settings-status-dot'
                                            : 'settings-status-dot-offline'
                                    }
                                />
                                <Text className="settings-connection-value">
                                    {syncStatusText}
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {/* Sign Out Button */}
                <Pressable
                    className="settings-signout-btn"
                    accessibilityRole="button"
                    accessibilityLabel="Sign Out"
                    onPress={handleSignOut}
                >
                    <Ionicons name="log-out-outline" size={20} color="#ffffff" />
                    <Text className="settings-signout-text">Sign Out</Text>
                </Pressable>

                {/* App Branding Footer */}
                <View className="settings-footer">
                    <Image
                        source={images.logo}
                        className="settings-footer-logo"
                        accessibilityLabel="SubsDue logo"
                        resizeMode="contain"
                    />
                    <Text className="settings-footer-text">SubsDue</Text>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

export default Settings;
