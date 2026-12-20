// Request-origin checks for the two public doors.
//
// /voice: Twilio signs every webhook with the account auth token
// (HMAC-SHA1 over the full URL plus sorted POST parameters, sent in
// the X-Twilio-Signature header). When TWILIO_AUTH_TOKEN is set we
// verify it and reject anything else.
//
// /relay: the WebSocket URL we hand to Twilio in the TwiML carries a
// short-lived token signed with HAVEN_RELAY_SECRET, so random
// internet clients cannot open a relay session. When the secret is
// set, connections without a valid, unexpired token are refused.
//
// Both checks stay off while their environment variable is missing,
// so local tests and demos keep working. Both variables MUST be set
// before a public phone number is opened. Secret values are never
// logged or returned.

import { createHmac, timingSafeEqual, randomBytes } from "crypto";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function validateTwilioSignature(
  authToken: string,
  signature: string,
  url: string,
  params: Record<string, string>
): boolean {
  if (!authToken || !signature) return false;
  let data = url;
  for (const key of Object.keys(params).sort()) {
    data += key + params[key];
  }
  const expected = createHmac("sha1", authToken).update(data).digest("base64");
  return safeEqual(expected, signature);
}

const RELAY_TOKEN_TTL_MS = 2 * 60 * 1000;

// The token contains only an opaque session id, never a phone number.
export function makeRelayToken(secret: string, sessionId: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ exp: now + RELAY_TOKEN_TTL_MS, sid: sessionId, nonce: randomBytes(16).toString("hex") })).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + sig;
}

export function verifyRelayToken(secret: string, token: string, now = Date.now()): string | null {
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(expected, sig)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.exp !== "number" || data.exp <= now || typeof data.sid !== "string" || !/^[a-f0-9-]{36}$/i.test(data.sid) || typeof data.nonce !== "string") return null;
    return data.sid;
  } catch { return null; }
}

// Behind chained proxies X-Forwarded-Proto can arrive as
// "https,http". Twilio signed the original https URL, so only the
// first value may be used to rebuild it, or every signature fails.
export function firstForwardedProto(header: string | string[] | undefined): string {
  const raw = Array.isArray(header) ? header[0] || "" : header || "";
  const first = raw.split(",")[0].trim().toLowerCase();
  return first === "http" || first === "https" ? first : "https";
}
