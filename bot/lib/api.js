export class MalvoApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "MalvoApiError";
    this.status = status;
    this.data = data;
  }
}

const DEFAULT_BASE_URL = "https://malvo.eu/api/v1";
const DEFAULT_USER_AGENT = "MalvoCordBot/1.0 (+https://github.com/lukasrickes540-oss/malvo-plagin)";

/** Idempotency-Key allows 1-128 chars: letters, digits, ".", ":", "_" or "-". */
export function sanitizeIdempotencyKey(key) {
  if (key === undefined || key === null) return "";
  const cleaned = String(key).replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 128);
  return cleaned || "malvocord";
}

export class MalvoApi {
  constructor({ token, baseUrl = DEFAULT_BASE_URL, userAgent = DEFAULT_USER_AGENT, fetchImpl = globalThis.fetch } = {}) {
    if (!token) throw new Error("MalvoApi benötigt einen Bot-Token.");
    this.token = token;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.userAgent = userAgent;
    this.fetchImpl = fetchImpl;
  }

  async request(path, { method = "GET", body, headers = {}, timeoutMs = 15000 } = {}) {
    const requestHeaders = {
      Authorization: `Bot ${this.token}`,
      "User-Agent": this.userAgent,
      Accept: "application/json",
      ...headers
    };
    let payload;
    if (body !== undefined) {
      requestHeaders["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }

    let response;
    try {
      response = await this.fetchImpl(this.baseUrl + path, {
        method,
        headers: requestHeaders,
        body: payload,
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        throw new MalvoApiError(`Zeitüberschreitung bei ${method} ${path}`, 0, null);
      }
      throw new MalvoApiError(error?.message || `Netzwerkfehler bei ${method} ${path}`, 0, null);
    }

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!response.ok) {
      const message =
        (data && typeof data === "object" && (data.error || data.message || data.error_description)) ||
        (typeof data === "string" && data.trim().slice(0, 300)) ||
        `HTTP ${response.status}`;
      throw new MalvoApiError(String(message), response.status, data);
    }
    return data;
  }

  registerGlobalCommands(commands) {
    return this.request("/applications/@me/commands", { method: "PUT", body: commands, timeoutMs: 20000 });
  }

  getMe() {
    return this.request("/users/@me");
  }

  getGuilds() {
    return this.request("/guilds");
  }

  replyInteraction(interactionId, payload) {
    return this.request(`/interactions/${encodeURIComponent(interactionId)}/reply`, { method: "POST", body: payload });
  }

  deferInteraction(interactionId, ephemeral = true) {
    return this.request(`/interactions/${encodeURIComponent(interactionId)}/defer`, { method: "POST", body: { ephemeral } });
  }

  followupInteraction(interactionId, payload) {
    return this.request(`/interactions/${encodeURIComponent(interactionId)}/followup`, { method: "POST", body: payload });
  }

  sendMessage(channelId, payload, { idempotencyKey } = {}) {
    return this.request(`/channels/${encodeURIComponent(channelId)}/messages`, {
      method: "POST",
      body: payload,
      headers: idempotencyKey ? { "Idempotency-Key": sanitizeIdempotencyKey(idempotencyKey) } : {}
    });
  }

  createPoll(channelId, payload) {
    return this.request(`/channels/${encodeURIComponent(channelId)}/polls`, { method: "POST", body: payload });
  }

  sendPrivateMessage(channelId, userId, payload, { idempotencyKey } = {}) {
    return this.request(`/channels/${encodeURIComponent(channelId)}/private-messages`, {
      method: "POST",
      body: { user_id: userId, ...payload },
      headers: idempotencyKey ? { "Idempotency-Key": sanitizeIdempotencyKey(idempotencyKey) } : {}
    });
  }
}
