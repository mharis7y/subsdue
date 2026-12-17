const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100;

export interface ExpoPushMessage {
    to: string;
    title: string;
    body: string;
    sound?: "default" | null;
    channelId?: string;
    data?: Record<string, unknown>;
}

export interface ExpoPushTicket {
    status: "ok" | "error";
    id?: string;
    message?: string;
    details?: { error?: string };
}

export interface ExpoPushDispatchResult {
    tickets: { token: string; ticket: ExpoPushTicket }[];
    invalidTokens: string[];
}

/**
 * Dispatches Expo Push messages in chunks of up to 100 notifications per HTTP request.
 * Collects any `DeviceNotRegistered` tokens so callers can mark them inactive.
 */
export const sendExpoPushBatch = async (
    messages: ExpoPushMessage[]
): Promise<ExpoPushDispatchResult> => {
    if (messages.length === 0) {
        return { tickets: [], invalidTokens: [] };
    }

    const expoAccessToken = Deno.env.get("EXPO_ACCESS_TOKEN");
    const headers: Record<string, string> = {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
    };
    if (expoAccessToken) {
        headers.Authorization = `Bearer ${expoAccessToken}`;
    }

    const tickets: { token: string; ticket: ExpoPushTicket }[] = [];
    const invalidTokens = new Set<string>();

    for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
        const chunk = messages.slice(i, i + CHUNK_SIZE);
        const response = await fetch(EXPO_PUSH_URL, {
            method: "POST",
            headers,
            body: JSON.stringify(chunk),
        });

        if (!response.ok) {
            const errorText = await response.text();
            for (const msg of chunk) {
                tickets.push({
                    token: msg.to,
                    ticket: {
                        status: "error",
                        message: `Expo Push HTTP ${response.status}: ${errorText}`,
                    },
                });
            }
            continue;
        }

        const payload = (await response.json()) as { data?: ExpoPushTicket[] };
        const chunkTickets = payload.data ?? [];

        chunk.forEach((msg, index) => {
            const ticket: ExpoPushTicket = chunkTickets[index] ?? {
                status: "error",
                message: "Missing ticket in Expo Push response",
            };
            tickets.push({ token: msg.to, ticket });
            if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
                invalidTokens.add(msg.to);
            }
        });
    }

    return { tickets, invalidTokens: Array.from(invalidTokens) };
};
