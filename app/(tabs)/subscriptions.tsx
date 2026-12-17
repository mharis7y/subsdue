import { Alert, FlatList, Platform, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { styled } from 'nativewind';
import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { clsx } from 'clsx';
import { usePostHog } from 'posthog-react-native';
import SubscriptionCard from '@/components/SubscriptionCard';
import CreateSubscriptionModal from '@/components/CreateSubscriptionModal';
import { useSubscriptionStore } from '@/lib/subscriptionStore';
import { useRefreshSync } from '@/lib/useRefreshSync';
import { colors } from '@/constants/theme';

const SafeAreaView = styled(RNSafeAreaView);

const FILTER_OPTIONS: { key: SubscriptionFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'cancelled', label: 'Cancelled' },
];

const Subscriptions = () => {
    const posthog = usePostHog();
    const { refreshing, onRefresh } = useRefreshSync();
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<SubscriptionFilter>('all');
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [editingSubscription, setEditingSubscription] = useState<Subscription | null>(null);

    const {
        subscriptions,
        addSubscription,
        updateSubscription,
        cancelSubscription,
        resumeSubscription,
        deleteSubscription,
    } = useSubscriptionStore();

    const filteredSubscriptions = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return subscriptions.filter((subscription) => {
            const matchesStatus =
                statusFilter === 'all' || subscription.status === statusFilter;
            if (!matchesStatus) return false;
            if (!query) return true;
            return (
                subscription.name.toLowerCase().includes(query) ||
                subscription.category.toLowerCase().includes(query)
            );
        });
    }, [subscriptions, searchQuery, statusFilter]);

    const handleOpenCreate = () => {
        setEditingSubscription(null);
        setIsModalVisible(true);
    };

    const handleOpenEdit = (item: Subscription) => {
        setEditingSubscription(item);
        setIsModalVisible(true);
    };

    const handleSubmitSubscription = async (subscription: Subscription, isEdit: boolean) => {
        if (isEdit) {
            const { id, ...updates } = subscription;
            await updateSubscription(id, updates);
            posthog.capture('subscription_updated', {
                subscription_id: id,
                subscription_name: subscription.name,
                subscription_price: subscription.price,
                subscription_billing: subscription.billing,
                subscription_category: subscription.category,
                is_trial: Boolean(subscription.isTrial),
            });
        } else {
            await addSubscription(subscription);
            posthog.capture('subscription_created', {
                subscription_name: subscription.name,
                subscription_price: subscription.price,
                subscription_frequency: subscription.billing,
                subscription_category: subscription.category,
                is_trial: Boolean(subscription.isTrial),
            });
        }
    };

    const handleToggleStatus = async (item: Subscription) => {
        if (item.status === 'cancelled') {
            await resumeSubscription(item.id);
            posthog.capture('subscription_resumed', {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        } else {
            await cancelSubscription(item.id);
            posthog.capture('subscription_cancelled', {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        }
    };

    const handleDelete = (item: Subscription) => {
        const performDelete = async () => {
            await deleteSubscription(item.id);
            setExpandedId((current) => (current === item.id ? null : current));
            posthog.capture('subscription_deleted', {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        };

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            if (window.confirm(`Delete ${item.name}? This cannot be undone.`)) {
                performDelete();
            }
            return;
        }

        Alert.alert(
            'Delete Subscription',
            `Are you sure you want to remove ${item.name}?`,
            [
                { text: 'Keep', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: performDelete },
            ]
        );
    };

    return (
        <SafeAreaView className="subs-safe-area" edges={['top']}>
            <FlatList
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.accent}
                        colors={[colors.accent, colors.primary]}
                        progressBackgroundColor={colors.card}
                    />
                }
                data={filteredSubscriptions}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={
                    <View className="subs-header">
                        <Text className="subs-kicker">LIBRARY</Text>
                        <View className="subs-header-row">
                            <Text className="subs-title">All Subscriptions</Text>
                            <Pressable
                                className="subs-add-btn"
                                accessibilityRole="button"
                                accessibilityLabel="Add subscription"
                                onPress={handleOpenCreate}
                            >
                                <Ionicons name="add" size={22} color={colors.background} />
                            </Pressable>
                        </View>
                        <Text className="subs-subtitle">
                            Search by service or category, then narrow the list by status.
                        </Text>

                        <TextInput
                            className="subs-search-input"
                            placeholder="Search subscriptions"
                            placeholderTextColor={colors.mutedForeground}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />

                        <View className="subs-filter-row">
                            {FILTER_OPTIONS.map((option) => {
                                const isActive = statusFilter === option.key;
                                return (
                                    <Pressable
                                        key={option.key}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isActive }}
                                        onPress={() => setStatusFilter(option.key)}
                                        className={clsx(
                                            'subs-filter-chip',
                                            isActive && 'subs-filter-chip-active'
                                        )}
                                    >
                                        <Text
                                            className={clsx(
                                                'subs-filter-text',
                                                isActive && 'subs-filter-text-active'
                                            )}
                                        >
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text className="subs-count">
                            {filteredSubscriptions.length} of {subscriptions.length}{' '}
                            {subscriptions.length === 1 ? 'subscription' : 'subscriptions'}
                        </Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <SubscriptionCard
                        {...item}
                        expanded={expandedId === item.id}
                        onPress={() => setExpandedId(expandedId === item.id ? null : item.id)}
                        onEditPress={() => handleOpenEdit(item)}
                        onToggleStatusPress={() => handleToggleStatus(item)}
                        onDeletePress={() => handleDelete(item)}
                    />
                )}
                extraData={expandedId}
                ListEmptyComponent={
                    <Text className="home-empty-state">No matching subscriptions found.</Text>
                }
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, gap: 14 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
            />

            <CreateSubscriptionModal
                visible={isModalVisible}
                initialSubscription={editingSubscription}
                onClose={() => {
                    setIsModalVisible(false);
                    setEditingSubscription(null);
                }}
                onSubmit={handleSubmitSubscription}
            />
        </SafeAreaView>
    );
};

export default Subscriptions;
