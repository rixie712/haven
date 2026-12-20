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

import { createHmac, timingSafeEqual } from "crypto";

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

const RELAY_TOKEN_TTL_MS = 5 * 60 * 1000;

export function makeRelayToken(secret: string, caller: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: now + RELAY_TOKEN_TTL_MS, from: caller })
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + sig;
}

export function verifyRelayToken(
  secret: string,
  token: string,
  caller: string,
  now = Date.now()
): boolean {
  if (!secret || !token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(expected, sig)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof data.exp === "number" && data.exp > now && data.from === caller;
  } catch {
    return false;
  }
}
