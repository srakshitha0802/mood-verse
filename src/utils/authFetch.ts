import { auth } from "../firebase";

/**
 * Sends an authenticated API request attaching the current Firebase Auth
 * ID token as a Bearer header. Automatically refreshes the token once on HTTP 401.
 */
export async function authorizedFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in to use Moodverse AI features.");
  }

  const buildHeaders = async (forceRefresh: boolean): Promise<Headers> => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Requested-With", "XMLHttpRequest");
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return headers;
  };

  const firstHeaders = await buildHeaders(false);
  const res = await fetch(input, { ...init, headers: firstHeaders });

  if (res.status === 401) {
    const refreshedHeaders = await buildHeaders(true);
    return fetch(input, { ...init, headers: refreshedHeaders });
  }

  return res;
}

/**
 * Requests a short-lived, single-use HMAC ticket for upgrading to
 * the authenticated /api/live-voice WebSocket without exposing JWTs in URLs.
 */
export async function requestLiveVoiceTicket(): Promise<string> {
  const res = await authorizedFetch("/api/live-voice/ticket", {
    method: "POST",
  });
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: string;
    error?: string;
  };
  if (!res.ok || !data.ticket) {
    throw new Error(
      data.error || "Could not authorize your live voice session. Please sign in again."
    );
  }
  return data.ticket;
}
