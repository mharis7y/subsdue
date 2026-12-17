/**
 * Constant-time string comparison to avoid timing side-channels when verifying shared secrets.
 */
export const timingSafeEqual = (a: string, b: string): boolean => {
    const encoder = new TextEncoder();
    const aBytes = encoder.encode(a);
    const bBytes = encoder.encode(b);
    if (aBytes.length !== bBytes.length) return false;
    let diff = 0;
    for (let i = 0; i < aBytes.length; i += 1) {
        diff |= aBytes[i] ^ bBytes[i];
    }
    return diff === 0;
};

/**
 * Verifies the `Authorization: Bearer <CRON_SECRET>` header for scheduled Edge Functions.
 */
export const verifyCronSecret = (req: Request): boolean => {
    const expected = Deno.env.get("CRON_SECRET") ?? "";
    if (!expected) {
        console.error("CRON_SECRET is not configured in Edge Function secrets.");
        return false;
    }
    const authHeader = req.headers.get("authorization") ?? "";
    const prefix = "Bearer ";
    if (!authHeader.startsWith(prefix)) return false;
    const provided = authHeader.slice(prefix.length).trim();
    return timingSafeEqual(provided, expected);
};

export const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
