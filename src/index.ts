// Haven server. Two doors:
// 1. POST /voice  - Twilio calls this when the phone rings. We answer
//    with TwiML that connects the call to Conversation Relay.
// 2. WS   /relay  - Conversation Relay streams caller speech as text;
//    we reply with text for Twilio to speak.
// GET /health answers "ok" so hosting checks pass.
// No recording is requested anywhere. Logs carry no venting content.

// Load a local .env file if present (hosting panels without custom
// environment variables). Values never leave this process.
import { readFileSync } from "fs";
import { randomUUID } from "crypto";
try {
  for (const line of readFileSync("haven.env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { Session, handleSafely } from "./session";
import { LANG_CODES, type Lang } from "./scripts";
import { validateTwilioSignature, makeRelayToken, verifyRelayToken, firstForwardedProto } from "./security";
import { ReplyGate } from "./generation";
import { publicConfigErrors } from "./config";

const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 35111);
const PUBLIC_HOST = process.env.HAVEN_PUBLIC_HOST || "";
// Origin checks. Both stay off while unset so local tests and demos
// keep working. In public mode the config guard below refuses to
// start unless both are set and the memory salt is private.
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
const RELAY_SECRET = process.env.HAVEN_RELAY_SECRET || "";
// Relay connection bounds. A call is about twenty minutes, so a
// socket silent for five minutes or open for thirty is finished,
// whatever state it is in. Both can be shortened for tests.
// Environment bounds are validated, never trusted raw: a negative,
// NaN, or overflowing timeout would silently break the limits.
function boundedEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    console.error(`Haven config: ${name} must be an integer between ${min} and ${max}`);
    process.exit(1);
  }
  return value;
}
const WS_IDLE_MS = boundedEnv("HAVEN_WS_IDLE_MS", 5 * 60 * 1000, 100, 30 * 60 * 1000);
const WS_MAX_MS = boundedEnv("HAVEN_WS_MAX_MS", 30 * 60 * 1000, 1000, 60 * 60 * 1000);
// Enforce a transport-level ceiling before JSON parsing. Twilio relay
// messages are small; keep this configurable for protocol changes.
const WS_MAX_PAYLOAD_BYTES = boundedEnv("HAVEN_WS_MAX_PAYLOAD_BYTES", 16 * 1024, 1024, 1024 * 1024);

// Public mode refuses to start half-armed. With a public host set,
// the memory salt must be private and both origin checks must be
// on. Local runs without a public host keep working for tests.
const configErrors = publicConfigErrors(process.env);
if (configErrors.length) {
  for (const error of configErrors) console.error(`Haven config: ${error}`);
  process.exit(1);
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c] as string
  );
}

const pendingSessions = new Map<string, { caller: string; expiresAt: number; claimed?: boolean }>();

function twiml(host: string, sessionId: string): string {
  let wsUrl = `wss://${host}/relay?sid=${encodeURIComponent(sessionId)}`;
  if (RELAY_SECRET) wsUrl += `&token=${encodeURIComponent(makeRelayToken(RELAY_SECRET, sessionId))}`;
  const languages = (Object.keys(LANG_CODES) as Lang[])
    .map((l) => `      <Language code="${LANG_CODES[l]}" />`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${escapeXml(wsUrl)}" language="en-US" interruptible="true">
${languages}
    </ConversationRelay>
  </Connect>
</Response>`;
}

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  if (url.pathname === "/voice" && req.method === "POST") {
    let body = "";
    let bodyBytes = 0;
    let tooLarge = false;
    // Count raw bytes, not UTF-16 characters, and stop reading the
    // moment the ceiling is crossed.
    req.setTimeout(10_000, () => req.destroy());
    req.on("data", (chunk: Buffer) => {
      bodyBytes += chunk.length;
      if (bodyBytes > 65536) {
        if (!tooLarge) {
          tooLarge = true;
          res.writeHead(413, { "Content-Type": "text/plain" });
          res.end("payload too large");
        }
        req.destroy();
        return;
      }
      body += chunk.toString("utf8");
    });
    req.on("end", () => {
      if (tooLarge) return;
      const params = new URLSearchParams(body);
      const caller = params.get("From") || "";
      const host = PUBLIC_HOST || req.headers.host || "localhost";
      if (!TWILIO_AUTH_TOKEN && (process.env.NODE_ENV === "production" || PUBLIC_HOST)) {
        res.writeHead(503, { "Content-Type": "text/plain" }); res.end("voice authentication unavailable"); return;
      }
      if (TWILIO_AUTH_TOKEN) {
        const proto = firstForwardedProto(req.headers["x-forwarded-proto"]);
        const fullUrl = `${proto}://${host}${req.url || "/voice"}`;
        const paramObj: Record<string, string> = {};
        params.forEach((v, k) => (paramObj[k] = v));
        const signature = (req.headers["x-twilio-signature"] as string) || "";
        if (!validateTwilioSignature(TWILIO_AUTH_TOKEN, signature, fullUrl, paramObj)) {
          res.writeHead(403, { "Content-Type": "text/plain" });
          res.end("forbidden");
          return;
        }
      }
      const sessionId = randomUUID();
      pendingSessions.set(sessionId, { caller, expiresAt: Date.now() + 2 * 60 * 1000 });
      // Bound the in-memory handoff registry and discard expired entries.
      for (const [id, item] of pendingSessions) if (item.expiresAt <= Date.now()) pendingSessions.delete(id);
      while (pendingSessions.size > 10000) pendingSessions.delete(pendingSessions.keys().next().value!);
      res.writeHead(200, { "Content-Type": "text/xml" });
      res.end(twiml(host, sessionId));
    });
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
});

const wss = new WebSocketServer({
  server,
  path: "/relay",
  maxPayload: WS_MAX_PAYLOAD_BYTES,
  perMessageDeflate: false,
  verifyClient: (info, done) => {
    const url = new URL(info.req.url || "/", "http://localhost");
    const sessionId = url.searchParams.get("sid") || "";
    const pending = pendingSessions.get(sessionId);
    if (!pending || pending.expiresAt <= Date.now() || pending.claimed) return done(false, 401, "unauthorized");
    if (RELAY_SECRET) {
      const token = url.searchParams.get("token") || "";
      if (verifyRelayToken(RELAY_SECRET, token) !== sessionId) return done(false, 401, "unauthorized");
    } else if (process.env.NODE_ENV === "production" || PUBLIC_HOST) return done(false, 401, "unauthorized");
    // Claim synchronously during the handshake, so two parallel
    // handshakes with the same one-time session cannot both pass
    // before the connection event deletes the entry.
    pending.claimed = true;
    return done(true);
  },
});

wss.on("connection", (ws: WebSocket, req) => {
  const url = new URL(req.url || "/", "http://localhost");
  const sessionId = url.searchParams.get("sid") || "";
  const pending = pendingSessions.get(sessionId);
  if (!pending || pending.expiresAt <= Date.now()) { ws.close(1008, "expired session"); return; }
  pendingSessions.delete(sessionId); // one-time handoff; token replay is rejected
  const caller = pending.caller;
  const session = new Session(caller);
  const gate = new ReplyGate();
  // Serialize state-machine mutations. A newer prompt invalidates queued older prompts.
  let messageQueue = Promise.resolve();
  let activeController: AbortController | null = null;
  let currentLang: Lang = "en";

  let idleTimer: NodeJS.Timeout | null = null;
  let maxTimer: NodeJS.Timeout | null = null;
  const closeRelay = () => {
    gate.interrupt();
    activeController?.abort();
    activeController = null;
    if (ws.readyState === WebSocket.OPEN) ws.close(1001, "relay timeout");
  };
  const armIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(closeRelay, WS_IDLE_MS);
    idleTimer.unref?.();
  };
  armIdleTimer();
  maxTimer = setTimeout(closeRelay, WS_MAX_MS);
  maxTimer.unref?.();

  const send = (obj: unknown) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  };

  const speak = (text: string, lang: Lang, last = true) => {
    if (lang !== currentLang) {
      currentLang = lang;
      send({ type: "language", ttsLanguage: LANG_CODES[lang], transcriptionLanguage: LANG_CODES[lang] });
    }
    send({ type: "text", token: text, last });
  };

  ws.on("message", (raw) => {
    armIdleTimer();
    let msg: unknown;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;
    const message = msg as Record<string, unknown>;
    if (message.type === "setup") {
      const opening = session.opening();
      speak(opening.text, opening.lang);
      return;
    }
    if (message.type === "prompt") {
      if (typeof message.voicePrompt !== "string") return;
      const text = message.voicePrompt.trim().slice(0, 8000);
      if (!text) return;
      const generation = gate.begin();
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      messageQueue = messageQueue.then(async () => {
        // Skip prompts superseded before their turn began.
        if (!gate.isCurrent(generation) || ws.readyState !== WebSocket.OPEN) return;
        const reply = await handleSafely(session, text, controller.signal);
        if (!gate.isCurrent(generation) || ws.readyState !== WebSocket.OPEN) return;
        speak(reply.text, reply.lang);
        if (reply.endCall) {
          setTimeout(() => {
            if (!gate.isCurrent(generation)) return;
            send({ type: "end" });
            ws.close();
          }, 4000);
        }
      }).catch(() => {
        // A stale generation never speaks, not even its error.
        if (gate.isCurrent(generation) && ws.readyState === WebSocket.OPEN)
          speak("Sorry, something went wrong. I am still here.", currentLang);
      });
      return;
    }
    if (message.type === "interrupt") {
      // Caller talked over Alea. Twilio stops her voice; the gate
      // makes sure a reply still being written for the interrupted
      // utterance is not sent afterwards.
      gate.interrupt();
      activeController?.abort();
      activeController = null;
      return;
    }
  });
  ws.on("close", () => {
    if (idleTimer) clearTimeout(idleTimer);
    if (maxTimer) clearTimeout(maxTimer);
    gate.interrupt();
    activeController?.abort();
    activeController = null;
  });
  ws.on("error", () => {
    if (idleTimer) clearTimeout(idleTimer);
    if (maxTimer) clearTimeout(maxTimer);
    activeController?.abort();
  });
});

server.listen(PORT, () => {
  console.log(`Haven listening on port ${PORT}`);
});
