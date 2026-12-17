<p align="center">
  <img src="assets/images/logo-transparent.png" alt="SubsDue logo" width="96" />
</p>

<h1 align="center">SubsDue</h1>

<p align="center">
  A calm, offline-first mobile app for tracking recurring subscriptions, free trials, and upcoming renewals.
</p>

## About

SubsDue helps you keep all of your recurring bills and free trials in one place without connecting a bank account. You can pick from 20+ popular services with built-in icons or add your own custom plans, see your monthly spend at a glance, spot heavy renewal days, and receive push reminders 7, 5, 3, and 1 day before a charge goes through.

Everything stays saved locally on your phone so the app keeps working when you are offline. Once you reconnect, changes sync automatically to your account across devices.

## Features

- **Subscription and free trial tracking:** Toggle between a free trial (start date and duration presets) and a paid monthly or yearly plan, with a live renewal preview before saving.
- **20+ premade providers plus custom plans:** Quickly add Netflix, Spotify, ChatGPT, Claude, Adobe Creative Cloud, Canva, Figma, Notion, GitHub Pro, Dropbox, Medium, and more, or choose "Other" for any custom service.
- **Home dashboard:** View your active monthly total, next upcoming renewal date, a 7-day upcoming strip, and color-coded cards for your subscriptions.
- **Searchable library:** Filter plans by All, Active, or Cancelled, search by service or category, and expand any card to pause, resume, edit, or delete it.
- **Monthly insights:** Interactive weekday bar chart showing which days carry the heaviest renewals, monthly expense totals, billing history, and optional high-spend day alerts.
- **Timely push reminders and weekly digest:** Automated 7, 5, 3, and 1-day renewal reminders plus a Sunday weekly spend recap, backed by Supabase Edge Functions and `pg_cron`. Duplicate local schedules are suppressed when server push is active, while local notifications remain available as an offline fallback.
- **Offline-first sync:** Local Zustand persistence queues creates, edits, status changes, and soft-delete tombstones while offline, then reconciles them on sign-in, reconnect, and pull-to-refresh.
- **Authentication and password recovery:** Email and password sign-in, sign-up verification, and a 3-step email-code Forgot Password flow powered by Clerk.
- **Clean settings and synced preferences:** Account summary metrics, online sync status, and toggles for renewal reminders, weekly digests, and spending alerts that sync across devices.

## Screenshots

<table>
  <tr>
    <td align="center">
      <img src="screenshots/Splash-Screen.png" alt="Welcome screen" width="210" /><br />
      <sub><b>Welcome</b></sub>
    </td>
    <td align="center">
      <img src="screenshots/login.jpeg" alt="Sign In screen" width="210" /><br />
      <sub><b>Sign In</b></sub>
    </td>
    <td align="center">
      <img src="screenshots/Monthly%20Insights.png" alt="Monthly Insights screen" width="210" /><br />
      <sub><b>Monthly Insights</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="screenshots/home.png" alt="Home screen" width="210" /><br />
      <sub><b>Home</b></sub>
    </td>
    <td align="center" valign="top">
      <img src="screenshots/subs.png" alt="All Subscriptions screen" width="210" /><br />
      <sub><b>All Subscriptions</b></sub>
    </td>
    <td align="center" valign="top">
      <img src="screenshots/settings.png" alt="Settings screen" width="210" /><br />
      <sub><b>Settings</b></sub>
    </td>
  </tr>
</table>

## Tech Stack

- **Framework:** Expo (SDK 58), React Native 0.88, React 19, Expo Router
- **Language:** TypeScript (strict mode)
- **Styling:** NativeWind v5 and Tailwind CSS v4
- **State management:** Zustand v5 with local persistence (`expo-secure-store` and device storage)
- **Authentication:** Clerk (`@clerk/expo` v4) using Clerk Native Third-Party Auth with Supabase
- **Backend and database:** Supabase (PostgreSQL, Row Level Security, Vault, `pg_cron`, `pg_net`, and Deno Edge Functions)
- **Notifications:** Expo Notifications and Expo Push API
- **Analytics (optional):** PostHog (`posthog-react-native`), disabled automatically if no project token is configured
- **Dates and utilities:** Day.js, clsx, Lucide / Expo Vector Icons, React Native Reanimated

## Project Structure

```text
.
├── app/                    # Expo Router screens and layouts
│   ├── (auth)/             # Sign in (with forgot password) and sign up
│   ├── (tabs)/             # Home, Subscriptions, Insights, and Settings tabs
│   ├── subscriptions/[id]  # Subscription detail route
│   ├── _layout.tsx         # Root providers, auth/sync wiring, splash handling
│   └── onboarding.tsx      # Welcome screen
├── assets/                 # App icons, fonts, images, and provider icons
├── components/             # Reusable cards, modals, animated splash, brand header
├── constants/              # Provider catalog, theme tokens, icons, static data
├── lib/                    # Zustand stores, Supabase client, sync, metrics, notifications
├── screenshots/            # App screenshots used in this README
├── src/config/             # PostHog configuration
├── supabase/               # PostgreSQL migrations, RLS, cron jobs, and Edge Functions
│   ├── functions/          # send-renewal-reminders, send-weekly-digest, sync-clerk-user
│   ├── migrations/         # Schema, RLS policies, initPlan fix, and pg_cron schedules
│   └── README.md           # Full Supabase deployment guide
├── app.config.js           # Dynamic Expo config (injects optional PostHog keys)
├── app.json                # Static Expo manifest and Android build properties
└── eas.json                # EAS Build profiles (development, preview, production)
```

## Getting Started

### Prerequisites

- Node.js 20 or newer (developed with Node 24) and npm
- Expo Go on a physical phone, or an Android emulator / iOS simulator
- A [Clerk](https://clerk.com) account (for authentication)
- A [Supabase](https://supabase.com) account (for cloud sync and push reminder Edge Functions)

### 1. Clone the repository

```bash
git clone https://github.com/mharis7y/subsdue.git
cd subsdue
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in the required values in `.env`:

```env
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...

EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...

# Optional: leave blank to disable analytics
POSTHOG_PROJECT_TOKEN=
POSTHOG_HOST=https://us.i.posthog.com
```

Never place a Supabase service role or secret key in the mobile app `.env` file.

### 4. Set up the Supabase backend

Follow [supabase/README.md](supabase/README.md) to:

1. Enable Clerk Native Third-Party Auth in Clerk and Supabase (no legacy JWT secret needed).
2. Link your Supabase project and push the migrations in `supabase/migrations/`.
3. Add `CRON_SECRET` and `project_url` to Supabase Vault and Edge Function secrets (plus optional `CLERK_WEBHOOK_SIGNING_SECRET` and `EXPO_ACCESS_TOKEN`).
4. Deploy the three Edge Functions (`send-renewal-reminders`, `send-weekly-digest`, and `sync-clerk-user`).

### 5. Run the app

```bash
npm start
```

Or launch directly on a target platform:

```bash
npm run android
npm run ios
npm run web
```

### Useful scripts

- `npm start` starts the Expo development server.
- `npm run lint` runs ESLint via `expo lint`.
- `npx tsc --noEmit` runs TypeScript type checking.

## Building an Android APK with EAS

Production builds are configured in `eas.json` and `app.json` with R8 code minification, resource shrinking, and `arm64-v8a` plus `armeabi-v7a` targeting.

1. Install and sign in to EAS CLI:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Add your `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY` variables to the `production` environment in your Expo project dashboard (or with `eas env:create`).
3. Start the build:
   ```bash
   eas build --platform android --profile production
   ```

## Planned Next

- Automated email reminders alongside push notifications for 7, 5, 3, and 1-day renewal alerts and weekly digests.
