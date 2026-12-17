import type { ImageSourcePropType } from "react-native";

declare global {
    interface AppTab {
        name: string;
        title: string;
        icon: ImageSourcePropType;
    }

    interface TabIconProps {
        focused: boolean;
        icon: ImageSourcePropType;
    }

    type SubscriptionCategory =
        | "Entertainment"
        | "AI Tools"
        | "Developer Tools"
        | "Design"
        | "Productivity"
        | "Cloud Storage"
        | "Other";

    type SubscriptionBilling = "Monthly" | "Yearly";

    type SubscriptionStatus = "active" | "cancelled";

    type SubscriptionFilter = "all" | "active" | "cancelled";

    type SyncStatus = "synced" | "pending";

    interface SubscriptionPlatform {
        id: string;
        name: string;
        category: SubscriptionCategory;
        icon: ImageSourcePropType;
        logoPath: string;
        hasCustomLogo: boolean;
        color: string;
    }

    interface Subscription {
        id: string;
        platformId?: string;
        icon: ImageSourcePropType;
        name: string;
        plan?: string;
        category: SubscriptionCategory;
        status: SubscriptionStatus;
        startDate: string;
        price: number;
        billing: SubscriptionBilling;
        frequency?: SubscriptionBilling;
        renewalDate: string;
        isTrial?: boolean;
        trialDays?: number;
        color?: string;
        updatedAt?: string;
        syncStatus?: SyncStatus;
    }

    type StoredSubscription = Omit<Subscription, "icon">;

    interface SubscriptionCardProps extends Omit<Subscription, "id"> {
        expanded: boolean;
        onPress: () => void;
        onEditPress?: () => void;
        onToggleStatusPress?: () => void;
        onDeletePress?: () => void;
    }

    interface UpcomingSubscription {
        id: string;
        icon: ImageSourcePropType;
        name: string;
        price: number;
        daysLeft: number;
    }

    interface UpcomingSubscriptionCardProps
        extends Omit<UpcomingSubscription, "id"> {}

    interface ListHeadingProps {
        title: string;
        actionLabel?: string;
        onPress?: () => void;
    }

    interface InsightDailySpend {
        id: string;
        day: string;
        amount: number;
        count: number;
        isHighSpend: boolean;
    }

    interface InsightHistoryItem {
        id: string;
        subscriptionId: string;
        name: string;
        icon: ImageSourcePropType;
        dateLabel: string;
        price: number;
        billingLabel: string;
        color: string;
        isPaused: boolean;
        isTrial: boolean;
    }

    interface CachedUserProfile {
        id: string;
        displayName: string;
        email?: string;
        imageUrl?: string;
        createdAt?: string;
    }
}

export {};
