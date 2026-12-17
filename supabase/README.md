# SubsDue Supabase Backend Setup

This directory contains the complete PostgreSQL schema, Row Level Security (RLS) policies, `pg_cron` schedules, and Deno Edge Functions for **SubsDue v2.0**.

## 1. Link Clerk Native Third-Party Auth

SubsDue uses **Clerk Native Supabase Third-Party Auth** (no legacy HS256 JWT template required). RLS policies isolate rows using `(SELECT auth.jwt() ->> 'sub')`.

1. In **Clerk Dashboard → Setup / Integrations → Supabase**, activate the Supabase integration and copy your **Clerk Domain** (e.g. `https://your-app.clerk.accounts.dev`).
2. In **Supabase Dashboard → Authentication → Third-Party Auth → Add provider**, choose **Clerk** and paste your Clerk domain.

## 2. Configure Mobile App Environment Variables

Add to your local `.env` (see `.env.example`):

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
```

> **Note:** Never put `SUPABASE_SERVICE_ROLE_KEY` in the mobile app's `.env`.

## 3. Push Database Migrations

```bash
supabase login
supabase link --project-ref <project-ref>
supabase db push
```

This creates:
- `public.profiles`
- `public.subscriptions` (composite PK `(user_id, id)` with soft-delete `deleted_at`)
- `public.user_preferences`
- `public.user_push_tokens`
- `public.notification_logs` (idempotent unique index for `7/5/3/1`-day reminders and weekly digests)
- RLS policies on all 5 tables
- `pg_cron` + `pg_net` schedules (`subsdue-renewal-reminders` daily 09:00 UTC, `subsdue-weekly-digest` Sunday 09:00 UTC)

## 4. Configure Edge Function Secrets & Vault

Generate a strong random `CRON_SECRET`, then store it in **both** Edge Function secrets and Supabase Vault:

```bash
supabase secrets set CRON_SECRET=<your-random-cron-secret>
supabase secrets set CLERK_WEBHOOK_SIGNING_SECRET=whsec_<from-clerk-webhook>
# Optional (if Expo Push security is enabled in your Expo dashboard):
supabase secrets set EXPO_ACCESS_TOKEN=<your-expo-access-token>
```

Run in **Supabase SQL Editor**:

```sql
SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
SELECT vault.create_secret('<your-random-cron-secret>', 'cron_secret');
```

## 5. Deploy Edge Functions

```bash
supabase functions deploy send-renewal-reminders --no-verify-jwt
supabase functions deploy send-weekly-digest --no-verify-jwt
supabase functions deploy sync-clerk-user --no-verify-jwt
```

*(Each function enforces its own authentication: `CRON_SECRET` Bearer token for cron jobs, Svix HMAC-SHA256 signature verification for `sync-clerk-user`.)*

## 6. Configure Clerk Webhook (Optional Backup Sync)

In **Clerk Dashboard → Webhooks → Add Endpoint**:
- **URL:** `https://<project-ref>.supabase.co/functions/v1/sync-clerk-user`
- **Events:** `user.created`, `user.updated`, `user.deleted`
- Copy the Signing Secret (`whsec_...`) into `CLERK_WEBHOOK_SIGNING_SECRET` above.

## 7. Enable Expo Push Notifications

To register real Expo Push Tokens in `user_push_tokens`, ensure your Expo project has an EAS `projectId` in `app.json` (`expo.extra.eas.projectId`). Until configured, `lib/notifications.ts` automatically falls back to local on-device scheduling without errors.
