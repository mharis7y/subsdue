-- SubsDue v2.0 Row Level Security (RLS) policies
-- Uses Clerk Native Supabase Third-Party Auth: (select auth.jwt() ->> 'sub') returns the Clerk user ID.
-- Scalar subquery wrapping lets Postgres evaluate the JWT claim once per statement (initPlan).

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_own"
    ON public.profiles FOR SELECT
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = id);

CREATE POLICY "profiles_insert_own"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = id);

CREATE POLICY "profiles_update_own"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = id)
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = id);

-- subscriptions
CREATE POLICY "subscriptions_select_own"
    ON public.subscriptions FOR SELECT
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "subscriptions_insert_own"
    ON public.subscriptions FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "subscriptions_update_own"
    ON public.subscriptions FOR UPDATE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id)
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "subscriptions_delete_own"
    ON public.subscriptions FOR DELETE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);

-- user_preferences
CREATE POLICY "user_preferences_select_own"
    ON public.user_preferences FOR SELECT
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "user_preferences_insert_own"
    ON public.user_preferences FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "user_preferences_update_own"
    ON public.user_preferences FOR UPDATE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id)
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

-- user_push_tokens
CREATE POLICY "user_push_tokens_select_own"
    ON public.user_push_tokens FOR SELECT
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "user_push_tokens_insert_own"
    ON public.user_push_tokens FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "user_push_tokens_update_own"
    ON public.user_push_tokens FOR UPDATE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id)
    WITH CHECK ((SELECT auth.jwt() ->> 'sub') = user_id);

CREATE POLICY "user_push_tokens_delete_own"
    ON public.user_push_tokens FOR DELETE
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);

-- notification_logs (read-only for authenticated users; writes are performed by Edge Functions via service_role)
CREATE POLICY "notification_logs_select_own"
    ON public.notification_logs FOR SELECT
    TO authenticated
    USING ((SELECT auth.jwt() ->> 'sub') = user_id);
