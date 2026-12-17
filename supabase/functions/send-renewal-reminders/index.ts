import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse, verifyCronSecret } from "../_shared/auth.ts";
import { sendExpoPushBatch, type ExpoPushMessage } from "../_shared/expoPush.ts";

const REMINDER_OFFSETS = [
    { days: 7, type: "renewal_7d" },
    { days: 5, type: "renewal_5d" },
    { days: 3, type: "renewal_3d" },
    { days: 1, type: "renewal_1d" },
] as const;

type ReminderType = (typeof REMINDER_OFFSETS)[number]["type"];

interface SubscriptionRow {
    id: string;
    user_id: string;
    name: string;
    price: number;
    billing: "Monthly" | "Yearly";
    renewal_date: string;
    is_trial: boolean;
}

const formatUtcDate = (date: Date): string => date.toISOString().slice(0, 10);

const addUtcDays = (base: Date, days: number): Date => {
    const next = new Date(base.getTime());
    next.setUTCDate(next.getUTCDate() + days);
    return next;
};

const formatCurrency = (amount: number): string => `$${Number(amount).toFixed(2)}`;

const formatShortDate = (isoDate: string): string => {
    const parsed = new Date(`${isoDate}T00:00:00Z`);
    return parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    });
};

Deno.serve(async (req: Request) => {
    if (req.method !== "POST" && req.method !== "GET") {
        return jsonResponse({ error: "Method not allowed" }, 405);
    }

    if (!verifyCronSecret(req)) {
        return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ error: "Missing Supabase service credentials" }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);

    const targetMap = new Map<string, { days: number; type: ReminderType }>();
    for (const offset of REMINDER_OFFSETS) {
        targetMap.set(formatUtcDate(addUtcDays(todayUtc, offset.days)), offset);
    }

    const windowStart = addUtcDays(todayUtc, 1).toISOString();
    const windowEnd = addUtcDays(todayUtc, 8).toISOString();

    const { data: subs, error: subsError } = await supabase
        .from("subscriptions")
        .select("id, user_id, name, price, billing, renewal_date, is_trial")
        .eq("status", "active")
        .is("deleted_at", null)
        .gte("renewal_date", windowStart)
        .lt("renewal_date", windowEnd);

    if (subsError) {
        return jsonResponse({ error: subsError.message }, 500);
    }

    const candidates = (subs as SubscriptionRow[] | null) ?? [];
    const matched = candidates
        .map((sub) => {
            const renewalDateKey = formatUtcDate(new Date(sub.renewal_date));
            const reminder = targetMap.get(renewalDateKey);
            return reminder ? { sub, renewalDateKey, reminder } : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

    if (matched.length === 0) {
        return jsonResponse({ processed: 0, sent: 0, skipped: 0, failed: 0, deactivatedTokens: 0 });
    }

    const userIds = Array.from(new Set(matched.map((m) => m.sub.user_id)));

    const [{ data: prefs }, { data: tokens }, { data: existingLogs }] = await Promise.all([
        supabase
            .from("user_preferences")
            .select("user_id, renewal_reminders")
            .in("user_id", userIds),
        supabase
            .from("user_push_tokens")
            .select("user_id, expo_push_token")
            .in("user_id", userIds)
            .eq("is_active", true),
        supabase
            .from("notification_logs")
            .select("user_id, subscription_id, notification_type, target_renewal_date")
            .in("user_id", userIds)
            .eq("channel", "push")
            .in(
                "notification_type",
                REMINDER_OFFSETS.map((o) => o.type)
            ),
    ]);

    const optedOutUsers = new Set(
        (prefs ?? [])
            .filter((p) => p.renewal_reminders === false)
            .map((p) => p.user_id as string)
    );

    const tokensByUser = new Map<string, string[]>();
    for (const row of tokens ?? []) {
        const uid = row.user_id as string;
        const list = tokensByUser.get(uid) ?? [];
        list.push(row.expo_push_token as string);
        tokensByUser.set(uid, list);
    }

    const sentKeys = new Set(
        (existingLogs ?? []).map(
            (l) => `${l.user_id}|${l.subscription_id}|${l.notification_type}|${l.target_renewal_date}`
        )
    );

    const messages: ExpoPushMessage[] = [];
    const dispatchMeta: {
        userId: string;
        subscriptionId: string;
        type: ReminderType;
        targetDate: string;
        tokenCount: number;
    }[] = [];

    let skipped = 0;

    for (const { sub, renewalDateKey, reminder } of matched) {
        if (optedOutUsers.has(sub.user_id)) {
            skipped += 1;
            continue;
        }
        const userTokens = tokensByUser.get(sub.user_id) ?? [];
        if (userTokens.length === 0) {
            skipped += 1;
            continue;
        }
        const dedupeKey = `${sub.user_id}|${sub.id}|${reminder.type}|${renewalDateKey}`;
        if (sentKeys.has(dedupeKey)) {
            skipped += 1;
            continue;
        }

        const dayLabel = reminder.days === 1 ? "tomorrow" : `in ${reminder.days} days`;
        const dateLabel = formatShortDate(renewalDateKey);
        const title = sub.is_trial
            ? `${sub.name} trial ends ${dayLabel}`
            : `${sub.name} renews ${dayLabel}`;
        const body = sub.is_trial
            ? `Your free trial ends on ${dateLabel}. Billing will be ${formatCurrency(sub.price)}.`
            : `${formatCurrency(sub.price)} (${sub.billing}) is scheduled for ${dateLabel}.`;

        for (const token of userTokens) {
            messages.push({
                to: token,
                title,
                body,
                sound: "default",
                channelId: "renewal-reminders",
                data: {
                    type: reminder.type,
                    subscriptionId: sub.id,
                    renewalDate: renewalDateKey,
                },
            });
        }
        dispatchMeta.push({
            userId: sub.user_id,
            subscriptionId: sub.id,
            type: reminder.type,
            targetDate: renewalDateKey,
            tokenCount: userTokens.length,
        });
    }

    const { tickets, invalidTokens } = await sendExpoPushBatch(messages);

    let cursor = 0;
    let sent = 0;
    let failed = 0;
    const logRows: Record<string, unknown>[] = [];

    for (const meta of dispatchMeta) {
        const slice = tickets.slice(cursor, cursor + meta.tokenCount);
        cursor += meta.tokenCount;

        const okTicket = slice.find((s) => s.ticket.status === "ok");
        if (okTicket) {
            sent += 1;
            logRows.push({
                user_id: meta.userId,
                subscription_id: meta.subscriptionId,
                notification_type: meta.type,
                target_renewal_date: meta.targetDate,
                channel: "push",
                status: "sent",
                provider_receipt_id: okTicket.ticket.id ?? null,
            });
        } else {
            failed += 1;
            const firstErr = slice[0]?.ticket.message ?? "Unknown Expo Push failure";
            logRows.push({
                user_id: meta.userId,
                subscription_id: meta.subscriptionId,
                notification_type: meta.type,
                target_renewal_date: meta.targetDate,
                channel: "push",
                status: "failed",
                error_message: firstErr,
            });
        }
    }

    if (logRows.length > 0) {
        await supabase.from("notification_logs").insert(logRows);
    }

    if (invalidTokens.length > 0) {
        await supabase
            .from("user_push_tokens")
            .update({ is_active: false })
            .in("expo_push_token", invalidTokens);
    }

    return jsonResponse({
        processed: matched.length,
        sent,
        skipped,
        failed,
        deactivatedTokens: invalidTokens.length,
    });
});
