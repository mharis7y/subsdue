-- Wrap auth.jwt() call directly in scalar subquery so Postgres 17 evaluates it once per statement (initPlan).
ALTER POLICY "profiles_select_own" ON public.profiles USING (((SELECT auth.jwt()) ->> 'sub') = id);
ALTER POLICY "profiles_insert_own" ON public.profiles WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = id);
ALTER POLICY "profiles_update_own" ON public.profiles USING (((SELECT auth.jwt()) ->> 'sub') = id) WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = id);

ALTER POLICY "subscriptions_select_own" ON public.subscriptions USING (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "subscriptions_insert_own" ON public.subscriptions WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "subscriptions_update_own" ON public.subscriptions USING (((SELECT auth.jwt()) ->> 'sub') = user_id) WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "subscriptions_delete_own" ON public.subscriptions USING (((SELECT auth.jwt()) ->> 'sub') = user_id);

ALTER POLICY "user_preferences_select_own" ON public.user_preferences USING (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "user_preferences_insert_own" ON public.user_preferences WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "user_preferences_update_own" ON public.user_preferences USING (((SELECT auth.jwt()) ->> 'sub') = user_id) WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);

ALTER POLICY "user_push_tokens_select_own" ON public.user_push_tokens USING (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "user_push_tokens_insert_own" ON public.user_push_tokens WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "user_push_tokens_update_own" ON public.user_push_tokens USING (((SELECT auth.jwt()) ->> 'sub') = user_id) WITH CHECK (((SELECT auth.jwt()) ->> 'sub') = user_id);
ALTER POLICY "user_push_tokens_delete_own" ON public.user_push_tokens USING (((SELECT auth.jwt()) ->> 'sub') = user_id);

ALTER POLICY "notification_logs_select_own" ON public.notification_logs USING (((SELECT auth.jwt()) ->> 'sub') = user_id);
