import "@/global.css";
import {
    Alert,
    FlatList,
    Image,
    Platform,
    Pressable,
    RefreshControl,
    Text,
    View,
} from "react-native";
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";
import { styled } from "nativewind";
import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { useUser } from "@clerk/expo";
import { usePostHog } from "posthog-react-native";
import dayjs from "dayjs";
import images from "@/constants/images";
import { icons } from "@/constants/icons";
import { colors } from "@/constants/theme";
import { formatCurrency } from "@/lib/utils";
import {
    getMonthlySpendTotal,
    getNextRenewalInfo,
    getUpcomingRenewals,
} from "@/lib/metrics";
import ListHeading from "@/components/ListHeading";
import UpcomingSubscriptionCard from "@/components/UpcomingSubscriptionCard";
import SubscriptionCard from "@/components/SubscriptionCard";
import CreateSubscriptionModal from "@/components/CreateSubscriptionModal";
import { useSubscriptionStore } from "@/lib/subscriptionStore";
import { useAuthCacheStore } from "@/lib/authCache";
import { useRefreshSync } from "@/lib/useRefreshSync";

const SafeAreaView = styled(RNSafeAreaView);

export default function App() {
    const { user } = useUser();
    const cachedProfile = useAuthCacheStore((state) => state.profile);
    const router = useRouter();
    const posthog = usePostHog();
    const { refreshing, onRefresh } = useRefreshSync();
    const [expandedSubscriptionId, setExpandedSubscriptionId] = useState<string | null>(null);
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

    const monthlyTotal = useMemo(
        () => getMonthlySpendTotal(subscriptions),
        [subscriptions]
    );

    const nextRenewal = useMemo(
        () => getNextRenewalInfo(subscriptions),
        [subscriptions]
    );

    const upcomingSubscriptions = useMemo(
        () => getUpcomingRenewals(subscriptions, 7),
        [subscriptions]
    );

    const handleSubscriptionPress = (item: Subscription) => {
        const isExpanding = expandedSubscriptionId !== item.id;
        setExpandedSubscriptionId((currentId) => (currentId === item.id ? null : item.id));
        posthog.capture(isExpanding ? "subscription_expanded" : "subscription_collapsed", {
            subscription_name: item.name,
            subscription_id: item.id,
        });
    };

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
            posthog.capture("subscription_updated", {
                subscription_id: id,
                subscription_name: subscription.name,
                subscription_price: subscription.price,
                subscription_billing: subscription.billing,
                subscription_category: subscription.category,
                is_trial: Boolean(subscription.isTrial),
            });
        } else {
            await addSubscription(subscription);
            posthog.capture("subscription_created", {
                subscription_name: subscription.name,
                subscription_price: subscription.price,
                subscription_frequency: subscription.billing,
                subscription_category: subscription.category,
                is_trial: Boolean(subscription.isTrial),
            });
        }
    };

    const handleToggleStatus = async (item: Subscription) => {
        if (item.status === "cancelled") {
            await resumeSubscription(item.id);
            posthog.capture("subscription_resumed", {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        } else {
            await cancelSubscription(item.id);
            posthog.capture("subscription_cancelled", {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        }
    };

    const handleDelete = (item: Subscription) => {
        const performDelete = async () => {
            await deleteSubscription(item.id);
            setExpandedSubscriptionId((current) => (current === item.id ? null : current));
            posthog.capture("subscription_deleted", {
                subscription_id: item.id,
                subscription_name: item.name,
            });
        };

        if (Platform.OS === "web" && typeof window !== "undefined") {
            if (window.confirm(`Delete ${item.name}? This cannot be undone.`)) {
                performDelete();
            }
            return;
        }

        Alert.alert(
            "Delete Subscription",
            `Are you sure you want to remove ${item.name}?`,
            [
                { text: "Keep", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: performDelete },
            ]
        );
    };

    const avatarUri = user?.imageUrl || cachedProfile?.imageUrl;
    const displayName =
        user?.firstName ||
        user?.fullName ||
        user?.emailAddresses[0]?.emailAddress ||
        cachedProfile?.displayName ||
        "User";

    return (
        <SafeAreaView className="flex-1 bg-background p-5" edges={["top"]}>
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
                ListHeaderComponent={() => (
                    <>
                        <View className="home-header">
                            <View className="home-user">
                                <Image
                                    source={avatarUri ? { uri: avatarUri } : images.avatar}
                                    className="home-avatar"
                                />
                                <Text className="home-user-name">{displayName}</Text>
                            </View>

                            <Pressable onPress={handleOpenCreate}>
                                <Image source={icons.add} className="home-add-icon" />
                            </Pressable>
                        </View>

                        <View className="home-balance-card">
                            <Text className="home-balance-label">Monthly Balance</Text>

                            <View className="home-balance-row">
                                <Text className="home-balance-amount">
                                    {formatCurrency(monthlyTotal)}
                                </Text>
                                <Text className="home-balance-date">
                                    {nextRenewal.dateIso
                                        ? dayjs(nextRenewal.dateIso).format("MM/DD")
                                        : "--/--"}
                                </Text>
                            </View>
                        </View>

                        <View className="mb-5">
                            <ListHeading
                                title="Upcoming"
                                onPress={() => router.navigate("/(tabs)/subscriptions")}
                            />

                            <FlatList
                                data={upcomingSubscriptions}
                                renderItem={({ item }) => <UpcomingSubscriptionCard {...item} />}
                                keyExtractor={(item) => item.id}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                ListEmptyComponent={
                                    <Text className="home-empty-state">
                                        No upcoming renewals in the next 7 days.
                                    </Text>
                                }
                            />
                        </View>

                        <ListHeading
                            title="All Subscriptions"
                            onPress={() => router.navigate("/(tabs)/subscriptions")}
                        />
                    </>
                )}
                data={subscriptions}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <SubscriptionCard
                        {...item}
                        expanded={expandedSubscriptionId === item.id}
                        onPress={() => handleSubscriptionPress(item)}
                        onEditPress={() => handleOpenEdit(item)}
                        onToggleStatusPress={() => handleToggleStatus(item)}
                        onDeletePress={() => handleDelete(item)}
                    />
                )}
                extraData={expandedSubscriptionId}
                ItemSeparatorComponent={() => <View className="h-4" />}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <Text className="home-empty-state">No subscriptions yet.</Text>
                }
                contentContainerClassName="pb-30"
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
}
