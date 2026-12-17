import { useMemo } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@clerk/expo";
import type { Database } from "@/lib/database.types";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let hasWarnedMissingConfig = false;

const warnIfUnconfigured = (): void => {
    if (!isSupabaseConfigured && !hasWarnedMissingConfig) {
        hasWarnedMissingConfig = true;
        console.warn(
            "Supabase is not configured (set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY). Running in offline local-only mode."
        );
    }
};

export type TokenProvider = () => Promise<string | null>;

/**
 * Creates a typed Supabase client authenticated with Clerk Native Third-Party Auth.
 * Supabase validates the Clerk JWT on each request using the `accessToken` callback.
 */
export const createClerkSupabaseClient = (
    getToken: TokenProvider
): SupabaseClient<Database> | null => {
    if (!isSupabaseConfigured) {
        warnIfUnconfigured();
        return null;
    }

    return createClient<Database>(supabaseUrl, supabaseAnonKey, {
        accessToken: async () => (await getToken()) ?? null,
    });
};

let activeUserId: string | null = null;
let activeClient: SupabaseClient<Database> | null = null;

/**
 * Registers or clears the active authenticated Clerk user/token provider so
 * Zustand stores and background sync helpers outside React components can reach Supabase.
 */
export const setSupabaseAuthContext = (
    userId: string | null,
    getToken: TokenProvider | null
): void => {
    if (!userId || !getToken || !isSupabaseConfigured) {
        if (!isSupabaseConfigured && userId) {
            warnIfUnconfigured();
        }
        activeUserId = null;
        activeClient = null;
        return;
    }

    if (activeUserId === userId && activeClient) {
        return;
    }

    activeUserId = userId;
    activeClient = createClerkSupabaseClient(getToken);
};

export const getAuthenticatedSupabase = (): {
    client: SupabaseClient<Database>;
    userId: string;
} | null => {
    if (!isSupabaseConfigured || !activeUserId || !activeClient) {
        return null;
    }
    return { client: activeClient, userId: activeUserId };
};

export const useSupabaseClient = (): SupabaseClient<Database> | null => {
    const { getToken } = useAuth();
    return useMemo(() => createClerkSupabaseClient(getToken), [getToken]);
};
