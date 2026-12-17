import dayjs from "dayjs";

export const formatCurrency = (value: number): string => {
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(value);
    } catch {
        return `$${value.toFixed(2)}`;
    }
};

export const formatSubscriptionDateTime = (value?: string): string => {
    if (!value) return "Not provided";
    const parsedDate = dayjs(value);
    return parsedDate.isValid() ? parsedDate.format("MM/DD/YYYY") : "Not provided";
};

export const formatCardDateTime = (value?: string): string => {
    if (!value) return "Not scheduled";
    const parsedDate = dayjs(value);
    return parsedDate.isValid() ? parsedDate.format("MMMM D, HH:mm") : "Not scheduled";
};

export const formatBillingCycle = (billing?: string): string => {
    const normalized = billing?.toLowerCase() ?? "";
    if (normalized.includes("year")) return "per year";
    return "per month";
};

export const formatStatusLabel = (status?: SubscriptionStatus | string): string => {
    if (status === "cancelled") return "Paused";
    if (!status) return "Active";
    return status.charAt(0).toUpperCase() + status.slice(1);
};

export const calculateRenewalDate = (
    startDateIso: string,
    billing: SubscriptionBilling,
    isTrial?: boolean,
    trialDays?: number
): string => {
    const start = dayjs(startDateIso).isValid() ? dayjs(startDateIso) : dayjs();
    if (isTrial && trialDays && trialDays > 0) {
        return start.add(trialDays, "day").toISOString();
    }
    return start.add(1, billing === "Yearly" ? "year" : "month").toISOString();
};

/**
 * Returns the effective renewal date for a subscription.
 * - Paused/cancelled subscriptions keep their renewalDate strictly frozen.
 * - Active recurring (non-trial) subscriptions roll forward to the next upcoming cycle if past due.
 */
export const getEffectiveRenewalDate = (sub: Pick<Subscription, "status" | "renewalDate" | "billing" | "isTrial">): string => {
    if (sub.status === "cancelled") {
        return sub.renewalDate;
    }

    const parsed = dayjs(sub.renewalDate);
    if (!parsed.isValid()) {
        return sub.renewalDate;
    }

    if (sub.isTrial) {
        return parsed.toISOString();
    }

    const today = dayjs().startOf("day");
    let next = parsed;
    const unit = sub.billing === "Yearly" ? "year" : "month";
    let guard = 0;
    while (next.startOf("day").isBefore(today) && guard < 120) {
        next = next.add(1, unit);
        guard += 1;
    }
    return next.toISOString();
};

export const formatDateInput = (raw: string): string => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

export const parseDateInput = (value: string): string | null => {
    const trimmed = value.trim();
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    if (!match) return null;

    const month = Number.parseInt(match[1], 10);
    const day = Number.parseInt(match[2], 10);
    const year = Number.parseInt(match[3], 10);

    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
    }

    const parsed = new Date(year, month - 1, day, 9, 0, 0, 0);
    if (
        parsed.getFullYear() !== year ||
        parsed.getMonth() !== month - 1 ||
        parsed.getDate() !== day
    ) {
        return null;
    }

    return parsed.toISOString();
};
