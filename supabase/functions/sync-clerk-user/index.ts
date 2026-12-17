import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse, timingSafeEqual } from "../_shared/auth.ts";

const TOLERANCE_SECONDS = 300; // 5 minutes

const base64ToBytes = (b64: string): Uint8Array => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

const bytesToBase64 = (bytes: Uint8Array): string => {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
};

/**
 * Verifies a Clerk/Svix webhook signature using Web Crypto HMAC-SHA256.
 */
const verifySvixSignature = async (req: Request, rawBody: string, secret: string): Promise<boolean> => {
    const svixId = req.headers.get("svix-id");
    const svixTimestamp = req.headers.get("svix-timestamp");
    const svixSignature = req.headers.get("svix-signature");
    if (!svixId || !svixTimestamp || !svixSignature) return false;

    const timestampSec = Number.parseInt(svixTimestamp, 10);
    if (!Number.isFinite(timestampSec)) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestampSec) > TOLERANCE_SECONDS) return false;

    const cleanSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
    const keyBytes = base64ToBytes(cleanSecret);
    const cryptoKey = await crypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    );

    const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
    const signatureBuffer = await crypto.subtle.sign(
        "HMAC",
        cryptoKey,
        new TextEncoder().encode(signedContent)
    );
    const expectedSig = bytesToBase64(new Uint8Array(signatureBuffer));

    const candidates = svixSignature.split(" ");
    for (const candidate of candidates) {
        const [version, sig] = candidate.split(",");
        if (version === "v1" && sig && timingSafeEqual(sig, expectedSig)) {
            return true;
        }
    }
    return false;
};

interface ClerkWebhookEvent {
    type: string;
    data: {
        id: string;
        first_name?: string | null;
        last_name?: string | null;
        image_url?: string | null;
        primary_email_address_id?: string | null;
        email_addresses?: { id: string; email_address: string }[];
        unsafe_metadata?: Record<string, unknown> | null;
    };
}

Deno.serve(async (req: Request) => {
    if (req.method !== "POST") {
        return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const signingSecret = Deno.env.get("CLERK_WEBHOOK_SIGNING_SECRET") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!signingSecret || !supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ error: "Missing webhook or Supabase configuration" }, 500);
    }

    const rawBody = await req.text();
    const isValid = await verifySvixSignature(req, rawBody, signingSecret);
    if (!isValid) {
        return jsonResponse({ error: "Invalid webhook signature" }, 401);
    }

    const event = JSON.parse(rawBody) as ClerkWebhookEvent;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    if (event.type === "user.created" || event.type === "user.updated") {
        const primaryEmail =
            event.data.email_addresses?.find((e) => e.id === event.data.primary_email_address_id)
                ?.email_address ??
            event.data.email_addresses?.[0]?.email_address ??
            null;

        const rawDob = event.data.unsafe_metadata?.dob;
        const dob = typeof rawDob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDob) ? rawDob : null;

        const { error } = await supabase.from("profiles").upsert(
            {
                id: event.data.id,
                email: primaryEmail,
                first_name: event.data.first_name ?? null,
                last_name: event.data.last_name ?? null,
                avatar_url: event.data.image_url ?? null,
                date_of_birth: dob,
            },
            { onConflict: "id" }
        );

        if (error) {
            return jsonResponse({ error: error.message }, 500);
        }
        return jsonResponse({ ok: true, action: "upserted", userId: event.data.id });
    }

    if (event.type === "user.deleted") {
        const { error } = await supabase.from("profiles").delete().eq("id", event.data.id);
        if (error) {
            return jsonResponse({ error: error.message }, 500);
        }
        return jsonResponse({ ok: true, action: "deleted", userId: event.data.id });
    }

    return jsonResponse({ ok: true, action: "ignored", type: event.type });
});
