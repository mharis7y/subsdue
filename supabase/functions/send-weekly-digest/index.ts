import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse, verifyCronSecret } from "../_shared/auth.ts";
import { sendExpoPushBatch, type ExpoPushMessage } from "../_shared/expoPush.ts";

const formatUtcDate = (date: Date): string => date.toISOString().slice(0, 10);

const addUtcDays = (base: Date, days: number): Date => {
    const next = new Date(base.getTime());
    next.setUTCDate(next.getUTCDate() + days);
    return next;
};

const formatCurrency = (amount: number): string => `$${amount.toFixed(2)}`;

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
    const todayKey = formatUtcDate(todayUtc);
    const nextWeekIso = addUtcDays(todayUtc, 7).toISOString();

    const { data: activeTokens, error: tokensError } = await supabase
        .from("user_push_tokens")
        .select("user_id, expo_push_token")
        .eq("is_active", true);

    if (tokensError) {
        return jsonResponse({ error: tokensError.message }, 500);
    }

    const tokensByUser = new Map<string, string[]>();
    for (const row of activeTokens ?? []) {
        const uid = row.user_id as string;
        const list = tokensByUser.get(uid) ?? [];
        list.push(row.expo_push_token as string);
        tokensByUser.set(uid, list);
    }

    const userIds = Array.from(tokensByUser.keys());
    if (userIds.length === 0) {
        return jsonResponse({ processed: 0, sent: 0, skipped: 0, failed: 0, deactivatedTokens: 0 });
    }

    const [{ data: prefs }, { data: subs }, { data: existingLogs }] = await Promise.all([
        supabase
            .from("user_preferences")
            .select("user_id, weekly_digest")
            .in("user_id", userIds),
        supabase
            .from("subscriptions")
            .select("user_id, price, billing, renewal_date")
            .in("user_id", userIds)
            .eq("status", "active")
            .is("deleted_at", null),
        supabase
            .from("notification_logs")
            .select("user_id")
            .in("user_id", userIds)
            .eq("notification_type", "weekly_digest")
            .eq("target_renewal_date", todayKey)
            .eq("channel", "push"),
    ]);

    const optedOut = new Set(
        (prefs ?? []).filter((p) => p.weekly_digest === false).map((p) => p.user_id as string)
    );
    const alreadySent = new Set((existingLogs ?? []).map((l) => l.user_id as string));

    const statsByUser = new Map<string, { count: number; monthlyTotal: number; dueThisWeek: number }>();
    const todayIso = todayUtc.toISOString();

    for (const sub of subs ?? []) {
        const uid = sub.user_id as string;
        const current = statsByUser.get(uid) ?? { count: 0, monthlyTotal: 0, dueThisWeek: 0 };
        const price = Number(sub.price) || 0;
        const monthly = sub.billing === "Yearly" ? price / 12 : price;
        current.count += 1;
        current.monthlyTotal += monthly;
        const renewalIso = String(sub.renewal_date);
        if (renewalIso >= todayIso && renewalIso < nextWeekIso) {
            current.dueThisWeek += 1;
        }
        statsByUser.set(uid, current);
    }

    const messages: ExpoPushMessage[] = [];
    const dispatchMeta: { userId: string; tokenCount: number }[] = [];
    let skipped = 0;

    for (const userId of userIds) {
        if (optedOut.has(userId) || alreadySent.has(userId)) {
            skipped += 1;
            continue;
        }
        const stats = statsByUser.get(userId);
        if (!stats || stats.count === 0) {
            skipped += 1;
            continue;
        }

        const userTokens = tokensByUser.get(userId) ?? [];
        const subWord = stats.count === 1 ? "subscription" : "subscriptions";
        const duePart =
            stats.dueThisWeek > 0 ? ` ${stats.dueThisWeek} renewing in the next 7 days.` : "";

        for (const token of userTokens) {
            messages.push({
                to: token,
                title: "SubsDue Weekly Digest",
                body: `You have ${stats.count} active ${subWord} totaling ${formatCurrency(stats.monthlyTotal)}/month.${duePart}`,
                sound: "default",
                channelId: "renewal-reminders",
                data: { type: "weekly_digest", date: todayKey },
            });
        }
        dispatchMeta.push({ userId, tokenCount: userTokens.length });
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
                subscription_id: null,
                notification_type: "weekly_digest",
                target_renewal_date: todayKey,
                channel: "push",
                status: "sent",
                provider_receipt_id: okTicket.ticket.id ?? null,
            });
        } else {
            failed += 1;
            logRows.push({
                user_id: meta.userId,
                subscription_id: null,
                notification_type: "weekly_digest",
                target_renewal_date: todayKey,
                channel: "push",
                status: "failed",
                error_message: slice[0]?.ticket.message ?? "Unknown Expo Push failure",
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
        processed: userIds.length,
        sent,
        skipped,
        failed,
        deactivatedTokens: invalidTokens.length,
    });
});
