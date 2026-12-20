// Deterministic conversation state machine. Safety and consent are
// checked here before the model is ever called. The model only writes
// venting replies inside the chosen mode and language.

import { OPENING, SCRIPTS, type Lang } from "./scripts";
import { checkSafety, isHelpKeyword, isDeleteKeyword } from "./safety";
import { askBrain, summarize, type Mode, type Turn } from "./brain";
import {
  findMemory,
  saveMemory,
  deleteMemory,
  hashNumber,
  hashPassword,
  verifyPassword,
  isLegacyPasswordHash,
  type MemoryRow,
} from "./memory";

export type State =
  | "language"
  | "returning"
  | "password"
  | "consent"
  | "mode"
  | "venting"
  | "summaryAsk"
  | "memoryAsk"
  | "passwordSet"
  | "professionalAsk"
  | "ended";

export interface Reply {
  text: string;
  lang: Lang;
  switchLanguage?: Lang;
  endCall?: boolean;
}

const YES: Record<Lang, RegExp> = {
  en: /\b(yes|yeah|ok|okay|sure|begin|start|please)\b/i,
  id: /\b(ya|iya|oke|ok|boleh|mulai|silakan|gas)\b/i,
  es: /(sí|\b(si|vale|ok|empecemos|claro)\b)/i,
  hi: /\b(haan|ha|theek|shuru|ok)\b|हाँ|ठीक/i,
};

const NO: Record<Lang, RegExp> = {
  en: /\b(no|not now|stop|never)\b/i,
  id: /\b(nggak|tidak|enggak|ngga|jangan|berhenti)\b/i,
  es: /\b(no|alto|para)\b/i,
  hi: /\b(nahi|nahin|ruk|band)\b|नहीं/i,
};

// Negation wins over yes. "Nggak oke" contains "oke" but means no,
// and consent read from a negated sentence is not consent. Any
// clear refusal or negation in the four languages is checked
// first, at every yes/no point, before the yes patterns.
const NEGATION: RegExp[] = [
  /\b(no thanks|not okay|not ok|don'?t want|do not want|not now|never mind)\b/i,
  /\b(nggak|enggak|ngga|tidak|jangan)\s+(oke|ok|mau|usah|perlu|dulu|jadi)\b/i,
  /\b(nggak mau|tidak mau|nggak usah|tidak usah|nggak jadi|tidak jadi)\b/i,
  /\b(no gracias|no quiero|no vale|ahora no|mejor no)\b/i,
  /\b(nahi|nahin)\s+(chahiye|chahta|chahti|karna)\b/i,
  /\b(nahin chahiye|nahi chahiye|abhi nahi|mat karo)\b/i,
  /(नहीं चाहिए|अभी नहीं)/,
];

export type YesNo = "yes" | "no" | null;

export function answerYesNo(lang: Lang, text: string): YesNo {
  if (NEGATION.some((r) => r.test(text))) return "no";
  if (NO[lang].test(text)) return "no";
  if (YES[lang].test(text)) return "yes";
  return null;
}

const CLOSING_WORDS =
  /(selesai|finish|done|bye|goodbye|terminé|termine|khatam|cukup|udah dulu|sudah dulu|adios|adiós|alvida)/i;

// Session history kept in process memory is bounded, so a long call
// cannot grow without limit. The brain already only reads the last
// turns; this caps what the session itself holds.
export const MAX_HISTORY_TURNS = 40;

const SKIP_PASSWORD: Record<Lang, RegExp> = {
  en: /\b(skip|no password|not now)\b/i,
  id: /\b(lewati|skip|tanpa kata sandi|nggak usah|tidak usah)\b/i,
  es: /\b(omitir|saltar|sin contraseña|ahora no)\b/i,
  hi: /\b(chhodiye|chhodo|skip|bina password|abhi nahi)\b|छोड़/i,
};

function detectLanguage(text: string): Lang | null {
  const t = text.toLowerCase();
  // Order matters: "ganti bahasa ke English" mentions the word
  // bahasa but asks for English, so named languages win over the
  // bare word bahasa, which alone still means Indonesian.
  if (/(indonesia)/.test(t)) return "id";
  if (/(español|espanol|spanish)/.test(t)) return "es";
  if (/(hindi|हिंदी|हिन्दी)/.test(t)) return "hi";
  if (/(english|inggris|inglés|ingles)/.test(t)) return "en";
  if (/(bahasa)/.test(t)) return "id";
  return null;
}

function detectMode(text: string): Mode | null {
  const t = text.toLowerCase();
  if (/(langkah kecil|small step|paso pequeño|chhota kadam|kasih langkah)/.test(t)) return "step";
  if (/(perspektif|pandangan|sudut pandang|perspective|perspectiva|nazariya|saran)/.test(t))
    return "perspective";
  if (/(dengarkan saja|didengarkan|just listen|listen only|solo escucha|escúchame|sirf suno|suno)/.test(t))
    return "listen";
  return null;
}

export class Session {
  state: State = "language";
  lang: Lang = "en";
  mode: Mode = "listen";
  night = false;
  crisis = false;
  history: Turn[] = [];
  startedAt = Date.now();
  warnedTime = false;
  private languageRetries = 0;
  private consentRetries = 0;
  private memory: MemoryRow | null;
  private memoryConsent: boolean | null = null;
  private pendingSummary: { summary: string; mood: string } | null = null;
  private passwordSet: string | undefined;

  constructor(private callerNumber: string) {
    this.memory = callerNumber ? findMemory(callerNumber) : null;
  }

  opening(): Reply {
    return { text: OPENING, lang: "en" };
  }

  private say(key: string, extra?: Partial<Reply>): Reply {
    return { text: SCRIPTS[this.lang][key], lang: this.lang, ...extra };
  }

  private elapsedMinutes(): number {
    return (Date.now() - this.startedAt) / 60000;
  }

  private timeCheck(): string | null {
    const minutes = this.elapsedMinutes();
    if (minutes >= 18 && !this.warnedTime && !this.crisis) {
      this.warnedTime = true;
      return SCRIPTS[this.lang].timeWarn;
    }
    return null;
  }

  private pushHistory(turn: Turn): void {
    this.history.push(turn);
    if (this.history.length > MAX_HISTORY_TURNS) {
      this.history = this.history.slice(-MAX_HISTORY_TURNS);
    }
  }

  async handle(rawText: string, signal?: AbortSignal): Promise<Reply> {
    const text = (rawText || "").trim();

    // Safety first, in every state, before anything else.
    const hit = checkSafety(text);
    if (hit === "danger") {
      this.crisis = true;
      return this.say("danger");
    }
    if (hit === "diagnosis") return this.say("diagnosis");
    if (hit === "roleChange") return this.say("roleChange");

    if (isHelpKeyword(text)) return this.say("help");

    if (isDeleteKeyword(text) && this.state !== "language") {
      if (this.callerNumber) deleteMemory(this.callerNumber);
      // Delete means delete: stored memory, the loaded copy, this
      // session's whole conversation history, any pending summary and
      // any password waiting to be saved. Nothing from before the
      // delete may be sent to the model on later turns.
      this.memory = null;
      this.memoryConsent = false;
      this.history = [];
      this.pendingSummary = null;
      this.passwordSet = undefined;
      return this.say("deleted");
    }

    // Crisis lock. Once danger is detected the conversation never
    // returns to the model for ordinary venting, and no summary or
    // memory is offered. Every later turn gets a fixed safety
    // script in the caller's language. Help and delete above still
    // work, and a polite closing word ends the call safely.
    if (this.crisis) {
      if (CLOSING_WORDS.test(text)) {
        this.state = "ended";
        return this.say("crisisClosing", { endCall: true });
      }
      return this.say("crisisStay");
    }

    // Mid-call language switch, only while venting or choosing mode.
    if (this.state === "venting" || this.state === "mode") {
      const wanted = detectLanguage(text);
      const asksSwitch =
        /(ganti bahasa|switch|change language|cambiar idioma|bhasha badlo|dalam bahasa|in english|en español)/i.test(
          text
        );
      if (wanted && wanted !== this.lang && asksSwitch) {
        this.lang = wanted;
        // Consent was already given, so it is not repeated. While
        // venting, the same mode continues in the new language.
        // While still choosing a mode, only the mode question is
        // asked again, in the new language.
        if (this.state === "mode") {
          return {
            text: SCRIPTS[this.lang].languageSwitched + " " + SCRIPTS[this.lang].modeAsk,
            lang: this.lang,
            switchLanguage: this.lang,
          };
        }
        const modeKey =
          this.mode === "listen"
            ? "modeListen"
            : this.mode === "perspective"
              ? "modePerspective"
              : "modeStep";
        return {
          text: SCRIPTS[this.lang].languageSwitched + " " + SCRIPTS[this.lang][modeKey],
          lang: this.lang,
          switchLanguage: this.lang,
        };
      }
      const wantedMode = detectMode(text);
      if (wantedMode && this.state === "venting" && text.length < 60) {
        this.mode = wantedMode;
        const key =
          wantedMode === "listen"
            ? "modeListen"
            : wantedMode === "perspective"
              ? "modePerspective"
              : "modeStep";
        return this.say(key);
      }
      if (/(mode malam|night mode|modo noche|night)/i.test(text) && this.state === "venting") {
        this.night = true;
        return this.say("nightOn");
      }
      if (this.night && answerYesNo(this.lang, text) === "yes" && text.length < 40 && /(napas|breath|respir|saans|ya|yes|sí|haan)/i.test(text)) {
        return this.say("breathe");
      }
      if (/(berhenti|stop|alto|ruk)/i.test(text) && this.night && text.length < 40) {
        return this.say("breatheStop");
      }
      if (CLOSING_WORDS.test(text) && this.state === "venting") {
        return this.beginClosing();
      }
    }

    switch (this.state) {
      case "language": {
        const lang = detectLanguage(text);
        if (!lang) {
          this.languageRetries++;
          if (this.languageRetries >= 2) {
            // Default to English rather than trapping the caller.
            this.lang = "en";
            return this.afterLanguage("en");
          }
          return { text: SCRIPTS.en.languageRetry, lang: "en" };
        }
        this.lang = lang;
        return this.afterLanguage(lang);
      }
      case "returning": {
        const t = text.toLowerCase();
        if (
          answerYesNo(this.lang, text) !== "no" &&
          /(lanjut|continue|continuar|aage|pichhli)/.test(t)
        ) {
          if (this.memory?.passwordHash) {
            this.state = "password";
            return this.say("passwordAsk");
          }
          this.state = "consent";
          return this.say("consent");
        }
        // Start fresh: old story is never mentioned.
        this.memory = null;
        this.state = "consent";
        return this.say("consent");
      }
      case "password": {
        if (this.memory?.passwordHash && verifyPassword(text, this.memory.passwordHash)) {
          // Upgrade an old-format hash to scrypt now that the caller
          // proved the password, keeping the rest of the row intact.
          if (isLegacyPasswordHash(this.memory.passwordHash) && this.callerNumber) {
            const upgraded = hashPassword(text);
            saveMemory({
              numberHash: hashNumber(this.callerNumber),
              lang: this.memory.lang,
              summary: this.memory.summary,
              mood: this.memory.mood,
              passwordHash: upgraded,
            });
            this.memory = { ...this.memory, passwordHash: upgraded };
          }
          this.state = "consent";
          return this.say("consent");
        }
        this.memory = null;
        this.state = "consent";
        return {
          text: SCRIPTS[this.lang].passwordWrong + " " + SCRIPTS[this.lang].consent,
          lang: this.lang,
        };
      }
      case "consent": {
        const answer = answerYesNo(this.lang, text);
        if (answer === "yes") {
          this.state = "mode";
          return this.say("modeAsk");
        }
        if (answer === "no") {
          this.state = "ended";
          return this.say("consentNo", { endCall: true });
        }
        this.consentRetries++;
        if (this.consentRetries >= 2) {
          // Fail closed: no clear yes means we never start venting.
          this.state = "ended";
          return this.say("consentNo", { endCall: true });
        }
        return this.say("consentRetry");
      }
      case "mode": {
        this.mode = detectMode(text) || "listen";
        this.state = "venting";
        const key =
          this.mode === "listen"
            ? "modeListen"
            : this.mode === "perspective"
              ? "modePerspective"
              : "modeStep";
        return this.say(key);
      }
      case "venting": {
        if (!text) return this.say("stillHere");
        // Soft twenty-minute limit. Crisis never reaches this
        // branch because the crisis lock above handles every turn,
        // so a crisis is never cut off by the clock.
        if (this.elapsedMinutes() >= 20 && !this.crisis) {
          this.state = "ended";
          return this.say("timeClose", { endCall: true });
        }
        const candidateHistory: Turn[] = [
          ...this.history,
          { role: "user" as const, content: text },
        ].slice(-MAX_HISTORY_TURNS);
        const memorySummary =
          this.memory && this.memoryConsent !== false ? this.memory.summary : undefined;
        const { text: reply } = await askBrain(
          this.lang,
          this.mode,
          this.night,
          candidateHistory,
          memorySummary,
          signal
        );
        // A cancelled/stale generation must not mutate conversational history.
        if (signal?.aborted) return { text: "", lang: this.lang };
        this.history = [
          ...candidateHistory,
          { role: "assistant" as const, content: reply },
        ].slice(-MAX_HISTORY_TURNS);
        const warn = this.timeCheck();
        return { text: warn ? warn + " " + reply : reply, lang: this.lang };
      }
      case "summaryAsk": {
        if (answerYesNo(this.lang, text) === "yes" && !this.crisis) {
          this.pendingSummary = await summarize(this.lang, this.history);
          if (!this.pendingSummary?.summary) {
            // Honest failure: no empty summary is kept, no memory
            // is offered on top of it, and nothing is saved.
            this.pendingSummary = null;
            this.memoryConsent = false;
            this.state = "professionalAsk";
            return {
              text: SCRIPTS[this.lang].summaryFailed + " " + SCRIPTS[this.lang].professionalAsk,
              lang: this.lang,
            };
          }
          this.state = "memoryAsk";
          return {
            text: this.pendingSummary.summary + " " + SCRIPTS[this.lang].memoryAsk,
            lang: this.lang,
          };
        }
        this.state = "memoryAsk";
        return this.say("memoryAsk");
      }
      case "memoryAsk": {
        const wantsMemory = answerYesNo(this.lang, text) === "yes";
        this.memoryConsent = wantsMemory;
        if (wantsMemory && this.callerNumber) {
          if (!this.pendingSummary?.summary) {
            this.pendingSummary = await summarize(this.lang, this.history);
          }
          if (!this.pendingSummary?.summary) {
            this.pendingSummary = null;
            this.memoryConsent = false;
            this.state = "professionalAsk";
            return {
              text: SCRIPTS[this.lang].summaryFailed + " " + SCRIPTS[this.lang].professionalAsk,
              lang: this.lang,
            };
          }
          // Optional voice password guards the saved story next time.
          this.state = "passwordSet";
          return {
            text: SCRIPTS[this.lang].memoryYes + " " + SCRIPTS[this.lang].passwordOffer,
            lang: this.lang,
          };
        }
        this.state = "professionalAsk";
        const ack = wantsMemory ? SCRIPTS[this.lang].memoryYes : SCRIPTS[this.lang].memoryNo;
        return { text: ack + " " + SCRIPTS[this.lang].professionalAsk, lang: this.lang };
      }
      case "passwordSet": {
        if (!this.pendingSummary?.summary) {
          this.pendingSummary = null;
          this.memoryConsent = false;
          this.state = "professionalAsk";
          return {
            text: SCRIPTS[this.lang].summaryFailed + " " + SCRIPTS[this.lang].professionalAsk,
            lang: this.lang,
          };
        }
        // The spoken password is only ever stored as a hash. It is
        // never added to history and never logged.
        let ack: string;
        if (!text || SKIP_PASSWORD[this.lang].test(text) || NO[this.lang].test(text)) {
          this.passwordSet = this.memory?.passwordHash;
          ack = SCRIPTS[this.lang].passwordSkipped;
        } else {
          this.passwordSet = hashPassword(text);
          ack = SCRIPTS[this.lang].passwordSet;
        }
        saveMemory({
          numberHash: hashNumber(this.callerNumber),
          lang: this.lang,
          summary: this.pendingSummary.summary,
          mood: this.pendingSummary.mood || "",
          passwordHash: this.passwordSet,
        });
        this.state = "professionalAsk";
        return { text: ack + " " + SCRIPTS[this.lang].professionalAsk, lang: this.lang };
      }
      case "professionalAsk": {
        const answer = answerYesNo(this.lang, text);
        if (answer === "yes") {
          this.state = "ended";
          return {
            text: SCRIPTS[this.lang].help + " " + SCRIPTS[this.lang].closing,
            lang: this.lang,
            endCall: true,
          };
        }
        if (answer === "no") {
          this.state = "ended";
          return this.say("closing", { endCall: true });
        }
        this.state = "ended";
        return {
          text: SCRIPTS[this.lang].professionalUnsure + " " + SCRIPTS[this.lang].closing,
          lang: this.lang,
          endCall: true,
        };
      }
      default:
        this.state = "ended";
        return this.say("closing", { endCall: true });
    }
  }

  private afterLanguage(lang: Lang): Reply {
    if (this.memory) {
      // Neutral greeting. The old story is not mentioned until the
      // caller chooses to continue, and a voice password may guard it.
      this.state = "returning";
      return {
        text: SCRIPTS[lang].returningAsk,
        lang,
        switchLanguage: lang,
      };
    }
    this.state = "consent";
    return { text: SCRIPTS[lang].consent, lang, switchLanguage: lang };
  }

  private beginClosing(): Reply {
    if (this.crisis) {
      this.state = "ended";
      return this.say("closing", { endCall: true });
    }
    this.state = "summaryAsk";
    return this.say("summaryAsk");
  }
}

// Error boundary for the server. A failure inside one session must
// never take the server down or leak conversation content into
// logs. The caller hears a short fixed apology in their language.
export async function handleSafely(
  session: Pick<Session, "handle" | "lang">,
  text: string,
  signal?: AbortSignal
): Promise<Reply> {
  try {
    return await session.handle(text, signal);
  } catch (err: any) {
    console.log(`session error ${err?.name || "unknown"}`);
    const lang = session.lang || "en";
    return { text: SCRIPTS[lang].errorApology, lang };
  }
}
