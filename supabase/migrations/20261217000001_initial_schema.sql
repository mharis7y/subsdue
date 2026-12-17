-- SubsDue v2.0 initial schema
-- Uses Clerk user IDs (TEXT) aligned with Clerk Native Supabase Third-Party Auth (auth.jwt() ->> 'sub').

-- Reusable updated_at trigger function (SECURITY INVOKER with pinned empty search_path)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 1. User profiles (synced from Clerk on sign-in/sign-up/webhook)
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY,
    email TEXT,
    first_name TEXT,
    last_name TEXT,
    date_of_birth DATE,
    avatar_url TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. User subscriptions (composite PK allows client-generated & shared catalog seed IDs per user)
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    platform_id TEXT,
    name TEXT NOT NULL,
    plan TEXT,
    category TEXT NOT NULL CHECK (
        category IN (
            'Entertainment',
            'AI Tools',
            'Developer Tools',
            'Design',
            'Productivity',
            'Cloud Storage',
            'Other'
        )
    ),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
    start_date TIMESTAMPTZ NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    billing TEXT NOT NULL CHECK (billing IN ('Monthly', 'Yearly')),
    renewal_date TIMESTAMPTZ NOT NULL,
    is_trial BOOLEAN NOT NULL DEFAULT false,
    trial_days INTEGER CHECK (trial_days IS NULL OR trial_days > 0),
    color TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, id)
);

-- 3. User notification & alert preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
    user_id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    renewal_reminders BOOLEAN NOT NULL DEFAULT true,
    weekly_digest BOOLEAN NOT NULL DEFAULT true,
    spending_alerts BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Registered Expo push tokens per device
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    expo_push_token TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
    device_name TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Idempotent notification delivery log (supports push now and email in v2.1+)
CREATE TABLE IF NOT EXISTS public.notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    subscription_id TEXT,
    notification_type TEXT NOT NULL CHECK (
        notification_type IN (
            'renewal_7d',
            'renewal_5d',
            'renewal_3d',
            'renewal_1d',
            'weekly_digest',
            'spending_alert'
        )
    ),
    target_renewal_date DATE NOT NULL,
    channel TEXT NOT NULL DEFAULT 'push' CHECK (channel IN ('push', 'email')),
    status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
    provider_receipt_id TEXT,
    error_message TEXT,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for query performance & reminder batch scans
CREATE INDEX IF NOT EXISTS subscriptions_active_renewal_idx
    ON public.subscriptions (user_id, status, renewal_date)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS subscriptions_renewal_date_idx
    ON public.subscriptions (renewal_date)
    WHERE status = 'active' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS subscriptions_user_updated_idx
    ON public.subscriptions (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS user_push_tokens_user_active_idx
    ON public.user_push_tokens (user_id)
    WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS notification_logs_idempotency_idx
    ON public.notification_logs (
        user_id,
        COALESCE(subscription_id, '__digest__'),
        notification_type,
        target_renewal_date,
        channel
    );

CREATE INDEX IF NOT EXISTS notification_logs_user_sent_idx
    ON public.notification_logs (user_id, sent_at DESC);

-- updated_at triggers
DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER set_subscriptions_updated_at
    BEFORE UPDATE ON public.subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER set_user_preferences_updated_at
    BEFORE UPDATE ON public.user_preferences
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_user_push_tokens_updated_at ON public.user_push_tokens;
CREATE TRIGGER set_user_push_tokens_updated_at
    BEFORE UPDATE ON public.user_push_tokens
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
