# Haven

**A place to be heard.**

Haven is a multilingual phone companion for people who need to vent
in the language that feels like home. You call, you choose your
language by voice, and Alea, the AI companion, listens. She is not
a psychologist and says so up front. Her job is to accompany and
listen, not to diagnose or treat.

Built for the Twilio Voice AI Hackathon, Track 1, The Voice AI
Agent, on Twilio Conversation Relay.

## How a call flows

1. Haven answers in English and offers the language menu by voice:
   English, bahasa Indonesia, Español, or Hindi. No keypad.
2. In the chosen language, Alea explains what she is and is not,
   and that nothing is stored unless the caller allows it. Without
   a clear yes, the call closes politely instead of starting. A
   negated answer such as "nggak oke" or "no gracias" counts as no,
   never as yes.
3. The caller picks how to be accompanied, and can switch anytime
   by voice.
4. At the end, Alea offers a short summary in the caller's own
   words and gently asks whether professional help is wanted. A yes
   receives the professional-help direction before closing, and an
   unsure answer is met gently without pressure to decide.

## Features

- **Mother-tongue choice by voice.** The caller answers with the
  language name and the whole conversation continues in that
  language. Switching language works in every state after the
  first choice: the active question is repeated in the new
  language, the same mode continues, and consent already given is
  never repeated or changed.
- **Three modes.** Listen only, with feelings reflected back and no
  advice. One small perspective, offered once and checked with the
  caller. Or one small step, a simple physical action such as
  drinking water or washing your face. Unclear answers default to
  listen only.
- **Memory only with consent.** Nothing is recorded or remembered
  by default. With explicit consent, only a short summary and mood
  are stored, never a voice recording. Returning callers are
  greeted neutrally, old content is never mentioned before the
  caller chooses to continue, and an optional self-chosen voice
  password can guard the old story. Skipping the password is
  allowed, but never silently: Haven first warns that anyone
  holding that phone number could open the old story, and asks
  for a separate confirmation. The password is only ever
  stored as a scrypt hash with a unique salt. Saying "delete" in any state, even before choosing a
  language, removes the stored memory and clears the current session's
  history too, so nothing from before the delete is sent to the
  model afterwards.
- **End-of-call summary.** Offered, never forced, skipped during
  crisis, and saved only if the caller says so. Declining the
  summary also declines storing one: no summary is made and memory
  is not offered. If a summary cannot be made, Haven says so
  honestly and saves nothing instead of storing an empty memory.
  The stored mood is reduced to a small fixed list, and the
  summary itself passes the same safety and medical validators as
  a spoken reply before it can be kept.
- **Safety first.** Danger, self-harm, ongoing violence, medical
  emergency, diagnosis requests, and role-change attempts are
  handled by fixed scripts in all four languages, never by model
  improvisation. Alea does not diagnose, prescribe, or pretend to
  be a doctor, and directs callers to local emergency and
  professional help. Once danger is detected the call is locked to
  fixed safety scripts: it never returns to the model for ordinary
  venting and offers no summary or memory, while help, delete, and
  a polite closing still work. Model replies are also checked in
  code before they are spoken: at most two short sentences, medical
  or diagnosis content replaced with the fixed safety script, and
  advice removed in listen-only mode. A reply that encourages
  self-harm or harming others, normalizes the risk, or gives
  dangerous instructions is replaced with the fixed safety
  script and locks the call to safety scripts, exactly like
  caller-side danger. Danger detection also covers plans, means,
  and timing in all four languages, and reads through messy
  transcription punctuation and stretched letters. A clear
  statement of not wanting to die is not treated as danger
  unless a plan or means is also mentioned.
- **Tone-aware replies.** Haven makes a small, local, transient
  guess at the tone of each venting utterance from transcript
  wording and turn tempo: emotion words in the four languages,
  exclamation and question marks, capitalization, repetition,
  sentence length, ellipses, and the pause before the turn. The
  result is only a reply-style category, tense, quiet and heavy,
  flat or tired, or neutral. Tense wording gets shorter, slower
  sentences; quiet wording gets gentle reflection and room; flat
  wording gets warmth and one easy invitation. This is not emotion
  recognition from raw audio and it is not a diagnosis. The guess
  is never announced to the caller, never added to conversation
  history, and never stored in memory. It uses no extra model call,
  so it adds no meaningful latency. Safety scripts, crisis lock,
  consent, and the chosen mode always win over tone, and listen-only
  mode still gives no advice.
- **Night mode.** Softer and slower, shorter sentences, fewer
  questions, a silent-companion option, and guided slow breathing
  together, only with permission.
- **Gentle limits.** A soft call length of about twenty minutes,
  with a warning at eighteen minutes and a gentle closing after
  twenty, never cut off during a crisis. Session history held in
  memory is capped at the last forty turns.
  Saying "help" (or the equivalent in the chosen language) repeats
  the limits and professional-help direction anytime.

## How it works

- `POST /voice` answers Twilio with Conversation Relay TwiML.
- `/relay` is the WebSocket Twilio streams the conversation over.
- `GET /health` is a simple health check.
- The brain is an LLM reached through environment variables, with
  fallbacks. Safety and consent checks run in code before the
  model is ever called. Each provider has a short phone latency
  budget, six seconds for the primary and four for each backup, so
  a hanging provider can never leave the caller in long silence.
- Interruption is respected. If the caller talks over Alea, any
  reply still being written for the interrupted utterance is
  dropped instead of spoken late.
- Relay connections are bounded: a socket silent for five minutes
  or open for thirty is closed and its state cleaned up.

## Privacy and AI providers

Venting replies are written by an AI provider, and the caller is
told up front that Alea is an AI companion. The conversation text
needed for a reply is sent to the configured provider: Groq
first, then TokenRouter (DeepSeek), then OpenRouter (Nemotron) as
fallbacks. Only the recent turns are sent, plus the consented
memory summary on later calls when the caller allowed memory.
The closing summary is sent to the same providers only after the
caller agrees to a summary, and it is stored only after the
caller separately agrees to memory. Declining either means no
summary is created or kept. Haven itself records no audio and
stores no transcript. The transient tone guess is computed locally
from the current transcript and turn pause, used only to shape that
one reply, and is not sent as a label or kept afterwards.

## Run it

```
npm install
npm run build
npm start
```

Configuration is read from environment variables. Copy `.env.example` to `.env` and fill in your own values. Keys never
live in code.

- `PORT` port to listen on, default 8080
- `HAVEN_PUBLIC_HOST` public host Twilio connects to, for the wss URL
- `GROQ_API_KEY` primary brain
- `TOKENROUTER_API_KEY` backup brain
- `OPENROUTER_API_KEY` second backup brain
- `HAVEN_MEMORY_FILE` consented memory file, default data/memory.json
- `HAVEN_MEMORY_SALT` salt for hashing caller numbers
- `TWILIO_AUTH_TOKEN` verifies Twilio webhook signatures on `/voice`
- `HAVEN_RELAY_SECRET` signs short-lived tokens guarding `/relay`

Point a Twilio phone number's voice webhook at `POST /voice` on
your public host to try it with Conversation Relay.

## Security

`TWILIO_AUTH_TOKEN` and `HAVEN_RELAY_SECRET` MUST both be set before
a public phone number is opened, and `HAVEN_MEMORY_SALT` must be a
private value. The server enforces this: with `HAVEN_PUBLIC_HOST`
set, or `NODE_ENV=production`, it refuses to start unless the salt
and the relay secret are private values of at least 32 characters
and the auth token is present. With the auth token set, `/voice`
rejects requests Twilio did not sign, and the caller number is read
only from the signed POST body. The relay URL in the TwiML carries
an opaque random session ID and a short-lived signed token, never
the caller phone number; the server keeps the caller mapping in a
one-time in-memory handoff that expires after two minutes, so run a
single server instance unless that registry moves to shared
storage. Interrupted turns cancel the model request and are not
committed to conversation history. The relay WebSocket caps message
size at 16 KiB by default (`HAVEN_WS_MAX_PAYLOAD_BYTES`), disables
per-message compression, and ignores relay messages that are not
JSON objects or prompts whose text is not a non-empty string.
Memory JSON is validated row by row at runtime before use, invalid
data follows the quarantine path instead of being trusted, and
existing memory files are tightened to mode `0600` where the
platform permits. Terminate TLS at a trusted
proxy, set `HAVEN_PUBLIC_HOST` to the exact public hostname, and
make sure the proxy does not log query strings on `/relay`: the
token is temporary, but it is still a bearer credential. Local runs
without a public host keep working for tests and demos. Secret
values never live in code and are never logged.

## Test

```
npm test
```

A text simulation of the full flow in Indonesian, English, Spanish,
and Hindi, covering the three modes, fail-closed and
negation-aware consent, consent memory with the optional voice
password, honest summary failure, the returning-caller greeting,
help and delete keywords including session clearing, the crisis
lock and safety scripts, model-output limits, the twenty-minute
soft limit, mid-call language switching, the request-origin checks
and public-mode config guard, the interruption gate, provider
timeouts, scrypt password hashing with legacy hash upgrade,
politeness and negation parsing, negated closing words, language
switching in every state, the skip-password warning, chained
proxy headers, dangerous model output, expanded danger detection,
mood and summary limits, concurrent memory saves, the relay
idle timeout, relay payload and message-shape limits, memory
row validation, delete before language choice, negated danger
and delete commands, Devanagari closing words, the twenty-minute
limit outside venting, one-question replies, summary injection
rejection, consent-required memory saves, HMAC caller keys, the
warm consent opening in all four languages, and transient tone
mapping that cannot override safety or enter memory. No phone and no Twilio credit needed.

## License

MIT, see LICENSE.
