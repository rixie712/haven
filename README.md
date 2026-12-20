# Haven, a place to be heard

Multilingual phone companion for venting in your mother tongue.
Built for the Twilio Voice AI Hackathon, Track 1, The Voice AI Agent.

Callers choose their language by voice, English, bahasa Indonesia,
Español, or Hindi. Alea, the AI companion, listens in one of three
modes: listen only, one small perspective, or one small step.
Memory is stored only with consent, as a short summary and mood,
never as a recording. Safety wording is fixed script, never model
improvisation. Alea is not a psychologist and says so up front.

## Run

```
npm install
npm run build
npm start
```

Environment variables, keys never live in code:

- `PORT` port to listen on, default 8080
- `HAVEN_PUBLIC_HOST` public host Twilio connects to, for the wss URL
- `GROQ_API_KEY` primary brain
- `TOKENROUTER_API_KEY` backup brain
- `OPENROUTER_API_KEY` second backup brain
- `HAVEN_MEMORY_FILE` consented memory file, default data/memory.json
- `HAVEN_MEMORY_SALT` salt for hashing caller numbers
- `TWILIO_AUTH_TOKEN` verifies Twilio webhook signatures on `/voice`
- `HAVEN_RELAY_SECRET` signs short-lived tokens guarding `/relay`

Twilio voice webhook: `POST /voice`, answers with Conversation Relay
TwiML. Relay WebSocket: `/relay`. Health check: `GET /health`.

## Security

`TWILIO_AUTH_TOKEN` and `HAVEN_RELAY_SECRET` MUST both be set before
a public phone number is opened. With the auth token set, `/voice`
rejects requests Twilio did not sign. With the relay secret set,
`/relay` only accepts the short-lived signed token this server puts
in its own TwiML. While either variable is missing its check stays
off so local tests and demos keep working, which is not safe for a
public number. Secret values never live in code and are never logged.

## Test

```
npm test
```

Text simulation of the full flow, no phone and no Twilio credit.

## License

MIT
