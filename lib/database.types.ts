export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[];

export type DbSubscriptionCategory =
    | "Entertainment"
    | "AI Tools"
    | "Developer Tools"
    | "Design"
    | "Productivity"
    | "Cloud Storage"
    | "Other";

export type DbSubscriptionStatus = "active" | "cancelled";

export type DbSubscriptionBilling = "Monthly" | "Yearly";

export type DbPushPlatform = "ios" | "android" | "web";

export type DbNotificationType =
    | "renewal_7d"
    | "renewal_5d"
    | "renewal_3d"
    | "renewal_1d"
    | "weekly_digest"
    | "spending_alert";

export type DbNotificationChannel = "push" | "email";

export type DbNotificationStatus = "sent" | "failed";

export interface Database {
    public: {
        Tables: {
            profiles: {
                Row: {
                    id: string;
                    email: string | null;
                    first_name: string | null;
                    last_name: string | null;
                    date_of_birth: string | null;
                    avatar_url: string | null;
                    timezone: string;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id: string;
                    email?: string | null;
                    first_name?: string | null;
                    last_name?: string | null;
                    date_of_birth?: string | null;
                    avatar_url?: string | null;
                    timezone?: string;
                    created_at?: string;
                    updated_at?: string;
                };
                Update: {
                    id?: string;
                    email?: string | null;
                    first_name?: string | null;
                    last_name?: string | null;
                    date_of_birth?: string | null;
                    avatar_url?: string | null;
                    timezone?: string;
                    created_at?: string;
                    updated_at?: string;
                };
                Relationships: [];
            };
            subscriptions: {
                Row: {
                    id: string;
                    user_id: string;
                    platform_id: string | null;
                    name: string;
                    plan: string | null;
                    category: DbSubscriptionCategory;
                    status: DbSubscriptionStatus;
                    start_date: string;
                    price: number;
                    billing: DbSubscriptionBilling;
                    renewal_date: string;
                    is_trial: boolean;
                    trial_days: number | null;
                    color: string | null;
                    created_at: string;
                    updated_at: string;
                    deleted_at: string | null;
                };
                Insert: {
                    id: string;
                    user_id: string;
                    platform_id?: string | null;
                    name: string;
                    plan?: string | null;
                    category: DbSubscriptionCategory;
                    status?: DbSubscriptionStatus;
                    start_date: string;
                    price: number;
                    billing: DbSubscriptionBilling;
                    renewal_date: string;
                    is_trial?: boolean;
                    trial_days?: number | null;
                    color?: string | null;
                    created_at?: string;
                    updated_at?: string;
                    deleted_at?: string | null;
                };
                Update: {
                    id?: string;
                    user_id?: string;
                    platform_id?: string | null;
                    name?: string;
                    plan?: string | null;
                    category?: DbSubscriptionCategory;
                    status?: DbSubscriptionStatus;
                    start_date?: string;
                    price?: number;
                    billing?: DbSubscriptionBilling;
                    renewal_date?: string;
                    is_trial?: boolean;
                    trial_days?: number | null;
                    color?: string | null;
                    created_at?: string;
                    updated_at?: string;
                    deleted_at?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "subscriptions_user_id_fkey";
                        columns: ["user_id"];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: ["id"];
                    },
                ];
            };
            user_preferences: {
                Row: {
                    user_id: string;
                    renewal_reminders: boolean;
                    weekly_digest: boolean;
                    spending_alerts: boolean;
                    updated_at: string;
                };
                Insert: {
                    user_id: string;
                    renewal_reminders?: boolean;
                    weekly_digest?: boolean;
                    spending_alerts?: boolean;
                    updated_at?: string;
                };
                Update: {
                    user_id?: string;
                    renewal_reminders?: boolean;
                    weekly_digest?: boolean;
                    spending_alerts?: boolean;
                    updated_at?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "user_preferences_user_id_fkey";
                        columns: ["user_id"];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: ["id"];
                    },
                ];
            };
            user_push_tokens: {
                Row: {
                    id: string;
                    user_id: string;
                    expo_push_token: string;
                    platform: DbPushPlatform;
                    device_name: string | null;
                    is_active: boolean;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    expo_push_token: string;
                    platform: DbPushPlatform;
                    device_name?: string | null;
                    is_active?: boolean;
                    created_at?: string;
                    updated_at?: string;
                };
                Update: {
                    id?: string;
                    user_id?: string;
                    expo_push_token?: string;
                    platform?: DbPushPlatform;
                    device_name?: string | null;
                    is_active?: boolean;
                    created_at?: string;
                    updated_at?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "user_push_tokens_user_id_fkey";
                        columns: ["user_id"];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: ["id"];
                    },
                ];
            };
            notification_logs: {
                Row: {
                    id: string;
                    user_id: string;
                    subscription_id: string | null;
                    notification_type: DbNotificationType;
                    target_renewal_date: string;
                    channel: DbNotificationChannel;
                    status: DbNotificationStatus;
                    provider_receipt_id: string | null;
                    error_message: string | null;
                    sent_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    subscription_id?: string | null;
                    notification_type: DbNotificationType;
                    target_renewal_date: string;
                    channel?: DbNotificationChannel;
                    status: DbNotificationStatus;
                    provider_receipt_id?: string | null;
                    error_message?: string | null;
                    sent_at?: string;
                };
                Update: {
                    id?: string;
                    user_id?: string;
                    subscription_id?: string | null;
                    notification_type?: DbNotificationType;
                    target_renewal_date?: string;
                    channel?: DbNotificationChannel;
                    status?: DbNotificationStatus;
                    provider_receipt_id?: string | null;
                    error_message?: string | null;
                    sent_at?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "notification_logs_user_id_fkey";
                        columns: ["user_id"];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: ["id"];
                    },
                ];
            };
        };
        Views: Record<string, never>;
        Functions: Record<string, never>;
        Enums: Record<string, never>;
        CompositeTypes: Record<string, never>;
    };
}
