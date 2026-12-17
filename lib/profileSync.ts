import { getAuthenticatedSupabase } from "@/lib/supabase";

export interface ClerkUserLike {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    imageUrl?: string | null;
    emailAddresses?: { emailAddress: string }[];
    unsafeMetadata?: Record<string, unknown> | null;
}

const getLocalTimezone = (): string => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
        return "UTC";
    }
};

const extractIsoDob = (unsafeMetadata?: Record<string, unknown> | null): string | null => {
    const raw = unsafeMetadata?.dob;
    if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return raw;
    }
    return null;
};

/**
 * Upserts the signed-in Clerk user's profile into Supabase `profiles`.
 * Safe to call offline or when Supabase is unconfigured (never throws).
 */
export const syncUserProfile = async (user: ClerkUserLike | null | undefined): Promise<boolean> => {
    if (!user?.id) return false;

    const auth = getAuthenticatedSupabase();
    if (!auth || auth.userId !== user.id) return false;

    const email = user.emailAddresses?.[0]?.emailAddress ?? null;
    const { error } = await auth.client.from("profiles").upsert(
        {
            id: user.id,
            email,
            first_name: user.firstName ?? null,
            last_name: user.lastName ?? null,
            date_of_birth: extractIsoDob(user.unsafeMetadata),
            avatar_url: user.imageUrl || null,
            timezone: getLocalTimezone(),
        },
        { onConflict: "id" }
    );

    if (error) {
        console.warn("Failed to sync user profile to Supabase:", error.message);
        return false;
    }

    return true;
};
