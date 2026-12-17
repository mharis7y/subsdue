import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { clsx } from 'clsx';
import dayjs from 'dayjs';
import { usePostHog } from 'posthog-react-native';
import ListHeading from '@/components/ListHeading';
import { icons } from '@/constants/icons';
import { colors } from '@/constants/theme';
import { useSubscriptionStore } from '@/lib/subscriptionStore';
import { usePreferencesStore } from '@/lib/preferencesStore';
import { useRefreshSync } from '@/lib/useRefreshSync';
import {
    getActiveSubscriptions,
    getMonthlySpendTotal,
    getRealHistoryItems,
    getWeeklySpendBreakdown,
} from '@/lib/metrics';
import { formatCurrency } from '@/lib/utils';

const SafeAreaView = styled(RNSafeAreaView);

const PLOT_HEIGHT = 152;
const GRID_DASHES = Array.from({ length: 22 }, (_, index) => index);

const formatBarTooltip = (amount: number): string => {
    if (amount === 0) return '$0';
    if (amount >= 100 || Number.isInteger(amount)) {
        return `$${Math.round(amount)}`;
    }
    return `$${amount.toFixed(0)}`;
};

const Insights = () => {
    const router = useRouter();
    const posthog = usePostHog();
    const { refreshing, onRefresh } = useRefreshSync();
    const { subscriptions } = useSubscriptionStore();
    const spendingAlerts = usePreferencesStore((state) => state.spendingAlerts);
    const [manualSelectedDayId, setManualSelectedDayId] = useState<string | null>(null);

    const activeSubs = useMemo(
        () => getActiveSubscriptions(subscriptions),
        [subscriptions]
    );

    const weeklyData = useMemo(
        () => getWeeklySpendBreakdown(subscriptions),
        [subscriptions]
    );

    const peakDay = useMemo(() => {
        let best = weeklyData[0];
        for (const item of weeklyData) {
            if (item.amount > best.amount) {
                best = item;
            }
        }
        return best;
    }, [weeklyData]);

    const selectedDayId = manualSelectedDayId ?? peakDay?.id ?? 'mon';

    const maxAmount = useMemo(
        () => Math.max(0, ...weeklyData.map((d) => d.amount)),
        [weeklyData]
    );

    const yTicks = useMemo(() => {
        if (maxAmount <= 45) {
            return [45, 35, 25, 5, 0];
        }
        const step = Math.ceil(maxAmount / 4 / 5) * 5;
        return [step * 4, step * 3, step * 2, step, 0];
    }, [maxAmount]);

    const effectiveChartMax = yTicks[0] || 45;

    const monthlyTotal = useMemo(
        () => getMonthlySpendTotal(subscriptions),
        [subscriptions]
    );

    const historyItems = useMemo(
        () => getRealHistoryItems(subscriptions),
        [subscriptions]
    );

    const highSpendDays = useMemo(
        () => weeklyData.filter((d) => d.isHighSpend),
        [weeklyData]
    );

    const currentMonthLabel = dayjs().format('MMMM YYYY');

    const handleSelectDay = (item: InsightDailySpend) => {
        setManualSelectedDayId(item.id);
        posthog.capture('insights_day_selected', {
            day: item.day,
            amount: item.amount,
        });
    };

    const handleResetToPeak = () => {
        setManualSelectedDayId(peakDay?.id ?? null);
    };

    return (
        <SafeAreaView className="insights-safe-area" edges={['top']}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.accent}
                        colors={[colors.accent, colors.primary]}
                        progressBackgroundColor={colors.card}
                    />
                }
            >
                {/* Header */}
                <View className="insights-header">
                    <Pressable
                        className="insights-icon-btn"
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        onPress={() => router.navigate('/(tabs)')}
                    >
                        <Image
                            source={icons.back}
                            className="insights-icon-glyph"
                            resizeMode="contain"
                        />
                    </Pressable>

                    <Text className="insights-header-title">Monthly Insights</Text>

                    <Pressable
                        className="insights-icon-btn"
                        accessibilityRole="button"
                        accessibilityLabel="Highlight peak spending day"
                        onPress={handleResetToPeak}
                    >
                        <Image
                            source={icons.menu}
                            className="insights-icon-glyph"
                            resizeMode="contain"
                        />
                    </Pressable>
                </View>

                {/* Upcoming Section */}
                <ListHeading
                    title="Upcoming"
                    onPress={() => router.navigate('/(tabs)/subscriptions')}
                />

                {/* Weekly Bar Chart Card */}
                <View className="insights-chart-card">
                    {activeSubs.length === 0 ? (
                        <View className="insights-empty-box">
                            <Text className="insights-empty-text">
                                Add an active subscription to see your weekday renewal breakdown.
                            </Text>
                        </View>
                    ) : (
                        <>
                            <View className="insights-chart-body">
                                {/* Y-Axis Labels */}
                                <View className="insights-y-axis">
                                    {yTicks.map((tick) => (
                                        <Text key={tick} className="insights-y-label">
                                            {tick}
                                        </Text>
                                    ))}
                                </View>

                                {/* Gridlines + Interactive Bars */}
                                <View className="insights-plot-area">
                                    <View className="insights-grid-layer" pointerEvents="none">
                                        {yTicks.map((tick) => (
                                            <View key={tick} className="insights-grid-line">
                                                {GRID_DASHES.map((dash) => (
                                                    <View key={dash} className="insights-grid-dash" />
                                                ))}
                                            </View>
                                        ))}
                                    </View>

                                    <View className="insights-bars-row">
                                        {weeklyData.map((item, idx) => {
                                            const isSelected = selectedDayId === item.id;
                                            const hasSpend = item.amount > 0;
                                            const barHeight = hasSpend
                                                ? Math.max(
                                                      14,
                                                      Math.round(
                                                          (item.amount / effectiveChartMax) *
                                                              PLOT_HEIGHT
                                                      )
                                                  )
                                                : 8;

                                            // Keep tooltip centered without clipping on Mon (idx 0) or Sun (idx 6)
                                            const tooltipHorizontal =
                                                idx === 0
                                                    ? { left: -6, right: -44 }
                                                    : idx === weeklyData.length - 1
                                                      ? { left: -44, right: -6 }
                                                      : { left: -28, right: -28 };

                                            return (
                                                <Pressable
                                                    key={item.id}
                                                    className="insights-bar-col"
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${item.day} ${formatCurrency(item.amount)}`}
                                                    onPress={() => handleSelectDay(item)}
                                                >
                                                    {isSelected && (
                                                        <View
                                                            className="insights-tooltip-wrap"
                                                            style={{
                                                                bottom: barHeight + 6,
                                                                ...tooltipHorizontal,
                                                            }}
                                                            pointerEvents="none"
                                                        >
                                                            <View className="insights-tooltip-pill">
                                                                <Text
                                                                    numberOfLines={1}
                                                                    className="insights-tooltip-text"
                                                                >
                                                                    {formatBarTooltip(item.amount)}
                                                                </Text>
                                                            </View>
                                                            <View className="insights-tooltip-caret" />
                                                        </View>
                                                    )}

                                                    {spendingAlerts &&
                                                        item.isHighSpend &&
                                                        !isSelected && (
                                                            <View className="insights-high-dot" />
                                                        )}

                                                    <View
                                                        className={clsx(
                                                            'insights-bar',
                                                            isSelected
                                                                ? 'insights-bar-active'
                                                                : hasSpend
                                                                  ? 'insights-bar-inactive'
                                                                  : 'insights-bar-zero'
                                                        )}
                                                        style={{ height: barHeight }}
                                                    />
                                                </Pressable>
                                            );
                                        })}
                                    </View>
                                </View>
                            </View>

                            {/* X-Axis Weekday Labels */}
                            <View className="insights-x-axis">
                                {weeklyData.map((item) => {
                                    const isSelected = selectedDayId === item.id;
                                    return (
                                        <Text
                                            key={item.id}
                                            className={clsx(
                                                'insights-x-label',
                                                isSelected && 'insights-x-label-active'
                                            )}
                                        >
                                            {item.day}
                                        </Text>
                                    );
                                })}
                            </View>
                        </>
                    )}
                </View>

                {/* Live Spending Alerts Callout (driven by Settings -> Spending alerts toggle) */}
                {spendingAlerts && highSpendDays.length > 0 && (
                    <View className="insights-alert-banner">
                        <Ionicons name="alert-circle-outline" size={18} color={colors.accent} />
                        <Text className="insights-alert-text">
                            High renewal {highSpendDays.length === 1 ? 'day' : 'days'}:{' '}
                            {highSpendDays
                                .map((d) => `${d.day} (${formatCurrency(d.amount)})`)
                                .join(', ')}
                        </Text>
                    </View>
                )}

                {/* Expenses Summary Card */}
                <View className="insights-expenses-card">
                    <View className="insights-expenses-row">
                        <Text className="insights-expenses-title">Expenses</Text>
                        <Text className="insights-expenses-amount">
                            -{formatCurrency(monthlyTotal)}
                        </Text>
                    </View>
                    <View className="insights-expenses-subrow">
                        <Text className="insights-expenses-date">{currentMonthLabel}</Text>
                        <Text className="insights-expenses-delta">
                            {activeSubs.length} active
                        </Text>
                    </View>
                </View>

                {/* History Section */}
                <ListHeading
                    title="History"
                    onPress={() => router.navigate('/(tabs)/subscriptions')}
                />

                <View className="insights-history-list">
                    {historyItems.length === 0 ? (
                        <Text className="home-empty-state">No subscription history yet.</Text>
                    ) : (
                        historyItems.map((item) => (
                            <Pressable
                                key={item.id}
                                className="insights-history-card"
                                style={{
                                    backgroundColor: item.color,
                                    opacity: item.isPaused ? 0.78 : 1,
                                }}
                                onPress={() => router.navigate('/(tabs)/subscriptions')}
                            >
                                <View className="insights-history-left">
                                    <View className="insights-history-icon-box">
                                        <Image
                                            source={item.icon}
                                            className="insights-history-icon"
                                            resizeMode="contain"
                                        />
                                    </View>
                                    <View className="insights-history-copy">
                                        <Text numberOfLines={1} className="insights-history-name">
                                            {item.name}
                                        </Text>
                                        <Text numberOfLines={1} className="insights-history-date">
                                            {item.isPaused
                                                ? `${item.dateLabel} • Paused`
                                                : item.dateLabel}
                                        </Text>
                                    </View>
                                </View>

                                <View className="insights-history-right">
                                    <Text className="insights-history-price">
                                        {formatCurrency(item.price)}
                                    </Text>
                                    <Text className="insights-history-billing">
                                        {item.billingLabel}
                                    </Text>
                                </View>
                            </Pressable>
                        ))
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

export default Insights;
