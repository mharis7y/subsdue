import dayjs from "dayjs";
import {
    formatBillingCycle,
    formatCardDateTime,
    getEffectiveRenewalDate,
} from "@/lib/utils";

const WEEKDAY_BUCKETS = [
    { id: "mon", day: "Mon", jsDay: 1 },
    { id: "tue", day: "Tue", jsDay: 2 },
    { id: "wed", day: "Wed", jsDay: 3 },
    { id: "thr", day: "Thr", jsDay: 4 },
    { id: "fri", day: "Fri", jsDay: 5 },
    { id: "sat", day: "Sat", jsDay: 6 },
    { id: "sun", day: "Sun", jsDay: 0 },
] as const;

export const normalizeMonthlyPrice = (sub: Subscription): number => {
    const billing = (sub.billing || sub.frequency || "").toLowerCase();
    if (billing.includes("year")) return sub.price / 12;
    return sub.price;
};

export const getActiveSubscriptions = (subscriptions: Subscription[]): Subscription[] =>
    subscriptions.filter((sub) => sub.status === "active");

export const getMonthlySpendTotal = (subscriptions: Subscription[]): number =>
    getActiveSubscriptions(subscriptions).reduce(
        (sum, sub) => sum + normalizeMonthlyPrice(sub),
        0
    );

export interface NextRenewalInfo {
    dateIso: string | null;
    daysLeft: number | null;
    label: string;
}

export const getNextRenewalInfo = (subscriptions: Subscription[]): NextRenewalInfo => {
    const activeSubs = getActiveSubscriptions(subscriptions);
    const today = dayjs().startOf("day");

    let closestDateIso: string | null = null;
    let minDays: number | null = null;

    for (const sub of activeSubs) {
        const effectiveRenewal = getEffectiveRenewalDate(sub);
        const parsed = dayjs(effectiveRenewal);
        if (!parsed.isValid()) continue;

        const diff = parsed.startOf("day").diff(today, "day");
        if (diff >= 0 && (minDays === null || diff < minDays)) {
            minDays = diff;
            closestDateIso = parsed.toISOString();
        }
    }

    let label = "No renewals";
    if (minDays === 0) {
        label = "Renews today";
    } else if (minDays === 1) {
        label = "Renews in 1 day";
    } else if (minDays !== null) {
        label = `Renews in ${minDays} days`;
    }

    return {
        dateIso: closestDateIso,
        daysLeft: minDays,
        label,
    };
};

export const getUpcomingRenewals = (
    subscriptions: Subscription[],
    windowDays = 7
): UpcomingSubscription[] => {
    const activeSubs = getActiveSubscriptions(subscriptions);
    const today = dayjs().startOf("day");
    const items: UpcomingSubscription[] = [];

    for (const sub of activeSubs) {
        const effectiveRenewal = getEffectiveRenewalDate(sub);
        const renewal = dayjs(effectiveRenewal).startOf("day");
        if (!renewal.isValid()) continue;
        const daysLeft = renewal.diff(today, "day");
        if (daysLeft >= 0 && daysLeft <= windowDays) {
            items.push({
                id: sub.id,
                icon: sub.icon,
                name: sub.name,
                price: sub.price,
                daysLeft,
            });
        }
    }

    return items.sort((a, b) => a.daysLeft - b.daysLeft);
};

/**
 * Groups all active subscriptions by their effective renewal weekday (Mon-Sun).
 * Flags unusually high renewal days (used when Settings -> Spending alerts is enabled).
 */
export const getWeeklySpendBreakdown = (
    subscriptions: Subscription[]
): InsightDailySpend[] => {
    const activeSubs = getActiveSubscriptions(subscriptions);
    const totals = new Map<number, { amount: number; count: number }>();

    for (const sub of activeSubs) {
        const effectiveRenewal = getEffectiveRenewalDate(sub);
        const parsed = dayjs(effectiveRenewal);
        const jsDay = parsed.isValid() ? parsed.day() : 4; // Fallback Thu
        const current = totals.get(jsDay) ?? { amount: 0, count: 0 };
        totals.set(jsDay, {
            amount: current.amount + normalizeMonthlyPrice(sub),
            count: current.count + 1,
        });
    }

    const activeDayAmounts = Array.from(totals.values())
        .map((v) => v.amount)
        .filter((amt) => amt > 0);
    const activeDayAverage =
        activeDayAmounts.length > 0
            ? activeDayAmounts.reduce((sum, v) => sum + v, 0) / activeDayAmounts.length
            : 0;
    const highThreshold = Math.max(activeDayAverage * 1.25, 35);

    return WEEKDAY_BUCKETS.map((bucket) => {
        const entry = totals.get(bucket.jsDay) ?? { amount: 0, count: 0 };
        const roundedAmount = Math.round(entry.amount * 100) / 100;
        return {
            id: bucket.id,
            day: bucket.day,
            amount: roundedAmount,
            count: entry.count,
            isHighSpend: roundedAmount > 0 && roundedAmount >= highThreshold,
        };
    });
};

export const getRealHistoryItems = (
    subscriptions: Subscription[]
): InsightHistoryItem[] => {
    const sorted = [...subscriptions].sort((a, b) => {
        const aTime = dayjs(getEffectiveRenewalDate(a)).valueOf() || 0;
        const bTime = dayjs(getEffectiveRenewalDate(b)).valueOf() || 0;
        return bTime - aTime;
    });

    return sorted.map((sub) => {
        const effectiveRenewal = getEffectiveRenewalDate(sub);
        return {
            id: `hist-${sub.id}`,
            subscriptionId: sub.id,
            name: sub.name,
            icon: sub.icon,
            dateLabel: formatCardDateTime(effectiveRenewal),
            price: sub.price,
            billingLabel: formatBillingCycle(sub.billing),
            color: sub.color ?? "#f6eecf",
            isPaused: sub.status === "cancelled",
            isTrial: Boolean(sub.isTrial),
        };
    });
};
