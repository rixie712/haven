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

const SKIP_PASSWORD: Record<Lang, RegExp> = {
  en: /\b(skip|no password|not now)\b/i,
  id: /\b(lewati|skip|tanpa kata sandi|nggak usah|tidak usah)\b/i,
  es: /\b(omitir|saltar|sin contraseña|ahora no)\b/i,
  hi: /\b(chhodiye|chhodo|skip|bina password|abhi nahi)\b|छोड़/i,
};

function detectLanguage(text: string): Lang | null {
  const t = text.toLowerCase();
  if (/(indonesia|bahasa)/.test(t)) return "id";
  if (/(español|espanol|spanish)/.test(t)) return "es";
  if (/(hindi|हिंदी|हिन्दी)/.test(t)) return "hi";
  if (/(english|inggris|inglés|ingles)/.test(t)) return "en";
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

  private timeCheck(): string | null {
    const minutes = (Date.now() - this.startedAt) / 60000;
    if (minutes >= 18 && !this.warnedTime && !this.crisis) {
      this.warnedTime = true;
      return SCRIPTS[this.lang].timeWarn;
    }
    return null;
  }

  async handle(rawText: string): Promise<Reply> {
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

    // Mid-call language switch, only while venting or choosing mode.
    if (this.state === "venting" || this.state === "mode") {
      const wanted = detectLanguage(text);
      const asksSwitch =
        /(ganti bahasa|switch|change language|cambiar idioma|bhasha badlo|dalam bahasa|in english|en español)/i.test(
          text
        );
      if (wanted && wanted !== this.lang && asksSwitch) {
        this.lang = wanted;
        return {
          text: SCRIPTS[this.lang].consent + " " + SCRIPTS[this.lang].modeAsk,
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
      if (this.night && YES[this.lang].test(text) && text.length < 40 && /(napas|breath|respir|saans|ya|yes|sí|haan)/i.test(text)) {
        return this.say("breathe");
      }
      if (/(berhenti|stop|alto|ruk)/i.test(text) && this.night && text.length < 40) {
        return this.say("breatheStop");
      }
      if (/(selesai|finish|done|terminé|termine|khatam|cukup)/i.test(text) && this.state === "venting") {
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
        if (/(lanjut|continue|continuar|aage|pichhli)/.test(t)) {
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
        if (YES[this.lang].test(text)) {
          this.state = "mode";
          return this.say("modeAsk");
        }
        if (NO[this.lang].test(text)) {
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
        this.history.push({ role: "user", content: text });
        const memorySummary =
          this.memory && this.memoryConsent !== false ? this.memory.summary : undefined;
        const { text: reply } = await askBrain(
          this.lang,
          this.mode,
          this.night,
          this.history,
          memorySummary
        );
        this.history.push({ role: "assistant", content: reply });
        const warn = this.timeCheck();
        return { text: warn ? warn + " " + reply : reply, lang: this.lang };
      }
      case "summaryAsk": {
        if (YES[this.lang].test(text) && !this.crisis) {
          this.pendingSummary = await summarize(this.lang, this.history);
          this.state = "memoryAsk";
          const summaryText = this.pendingSummary?.summary || "";
          return {
            text: (summaryText ? summaryText + " " : "") + SCRIPTS[this.lang].memoryAsk,
            lang: this.lang,
          };
        }
        this.state = "memoryAsk";
        return this.say("memoryAsk");
      }
      case "memoryAsk": {
        const wantsMemory = YES[this.lang].test(text) && !NO[this.lang].test(text);
        this.memoryConsent = wantsMemory;
        if (wantsMemory && this.callerNumber) {
          if (!this.pendingSummary) {
            this.pendingSummary = await summarize(this.lang, this.history);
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
          summary: this.pendingSummary?.summary || "",
          mood: this.pendingSummary?.mood || "",
          passwordHash: this.passwordSet,
        });
        this.state = "professionalAsk";
        return { text: ack + " " + SCRIPTS[this.lang].professionalAsk, lang: this.lang };
      }
      case "professionalAsk": {
        this.state = "ended";
        return this.say("closing", { endCall: true });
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
