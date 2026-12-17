import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { clsx } from 'clsx';
import { colors } from '@/constants/theme';
import {
    formatBillingCycle,
    formatCardDateTime,
    formatCurrency,
    formatStatusLabel,
    formatSubscriptionDateTime,
    getEffectiveRenewalDate,
} from '@/lib/utils';

const SubscriptionCard = ({
    name,
    price,
    icon,
    billing,
    color,
    category,
    renewalDate,
    startDate,
    status,
    isTrial,
    trialDays,
    expanded,
    onPress,
    onEditPress,
    onToggleStatusPress,
    onDeletePress,
}: SubscriptionCardProps) => {
    const isPaused = status === 'cancelled';
    const effectiveRenewal = getEffectiveRenewalDate({
        status,
        renewalDate,
        billing,
        isTrial,
    });

    return (
        <Pressable
            onPress={onPress}
            className="sub-card"
            style={{
                backgroundColor: color || colors.card,
                opacity: isPaused && !expanded ? 0.85 : 1,
            }}
        >
            <View className="sub-head">
                <View className="sub-main">
                    <View className="sub-icon-box">
                        <Image source={icon} className="sub-icon" resizeMode="contain" />
                    </View>
                    <View className="sub-copy">
                        <View className="sub-title-row">
                            <Text numberOfLines={1} className="sub-title">
                                {name}
                            </Text>
                            {isPaused ? (
                                <View className="sub-badge sub-badge-paused">
                                    <Text className="sub-badge-text">Paused</Text>
                                </View>
                            ) : isTrial ? (
                                <View className="sub-badge sub-badge-trial">
                                    <Text className="sub-badge-text">
                                        {trialDays ? `Trial • ${trialDays}d` : 'Trial'}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                        <Text numberOfLines={1} ellipsizeMode="tail" className="sub-meta">
                            {formatCardDateTime(effectiveRenewal)}
                        </Text>
                    </View>
                </View>

                <View className="sub-price-box">
                    <Text className="sub-price">{formatCurrency(price)}</Text>
                    <Text className="sub-billing">{formatBillingCycle(billing)}</Text>
                </View>
            </View>

            {expanded && (
                <View className="sub-body">
                    <View className="sub-details">
                        <View className="sub-row">
                            <View className="sub-row-copy">
                                <Text className="sub-label">Category</Text>
                                <Text className="sub-value" numberOfLines={1}>
                                    {category || 'Other'}
                                </Text>
                            </View>
                        </View>

                        <View className="sub-row">
                            <View className="sub-row-copy">
                                <Text className="sub-label">Started</Text>
                                <Text className="sub-value" numberOfLines={1}>
                                    {formatSubscriptionDateTime(startDate)}
                                </Text>
                            </View>
                        </View>

                        <View className="sub-row">
                            <View className="sub-row-copy">
                                <Text className="sub-label">
                                    {isTrial ? 'Trial ends' : 'Renewal date'}
                                </Text>
                                <Text className="sub-value" numberOfLines={1}>
                                    {formatSubscriptionDateTime(effectiveRenewal)}
                                    {isPaused ? ' (Paused)' : ''}
                                </Text>
                            </View>
                        </View>

                        {isTrial && trialDays ? (
                            <View className="sub-row">
                                <View className="sub-row-copy">
                                    <Text className="sub-label">Trial duration</Text>
                                    <Text className="sub-value" numberOfLines={1}>
                                        {trialDays} {trialDays === 1 ? 'day' : 'days'}
                                    </Text>
                                </View>
                            </View>
                        ) : null}

                        <View className="sub-row">
                            <View className="sub-row-copy">
                                <Text className="sub-label">Status</Text>
                                <Text className="sub-value" numberOfLines={1}>
                                    {formatStatusLabel(status)}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View className="sub-actions">
                        {onToggleStatusPress && (
                            <Pressable
                                className={clsx(
                                    'sub-action-primary',
                                    isPaused ? 'sub-action-resume' : 'sub-action-cancel'
                                )}
                                accessibilityRole="button"
                                accessibilityLabel={
                                    isPaused ? `Resume ${name}` : `Cancel ${name}`
                                }
                                onPress={onToggleStatusPress}
                            >
                                <Ionicons
                                    name={isPaused ? 'play-outline' : 'pause-outline'}
                                    size={16}
                                    color={isPaused ? colors.primary : colors.background}
                                />
                                <Text
                                    numberOfLines={1}
                                    className={
                                        isPaused ? 'sub-action-text' : 'sub-action-text-light'
                                    }
                                >
                                    {isPaused ? 'Resume Subscription' : 'Cancel Subscription'}
                                </Text>
                            </Pressable>
                        )}

                        {(onEditPress || onDeletePress) && (
                            <View className="sub-actions-secondary">
                                {onEditPress && (
                                    <Pressable
                                        className="sub-action-secondary sub-action-edit"
                                        accessibilityRole="button"
                                        accessibilityLabel={`Edit ${name}`}
                                        onPress={onEditPress}
                                    >
                                        <Ionicons
                                            name="create-outline"
                                            size={16}
                                            color={colors.primary}
                                        />
                                        <Text numberOfLines={1} className="sub-action-text">
                                            Edit
                                        </Text>
                                    </Pressable>
                                )}

                                {onDeletePress && (
                                    <Pressable
                                        className="sub-action-secondary sub-action-delete-btn"
                                        accessibilityRole="button"
                                        accessibilityLabel={`Delete ${name}`}
                                        onPress={onDeletePress}
                                    >
                                        <Ionicons
                                            name="trash-outline"
                                            size={16}
                                            color={colors.destructive}
                                        />
                                        <Text
                                            numberOfLines={1}
                                            className="sub-action-text-destructive"
                                        >
                                            Delete
                                        </Text>
                                    </Pressable>
                                )}
                            </View>
                        )}
                    </View>
                </View>
            )}
        </Pressable>
    );
};

export default SubscriptionCard;
