// Deterministic conversation state machine. Safety and consent are
// checked here before the model is ever called. The model only writes
// venting replies inside the chosen mode and language.

import { OPENING, SCRIPTS, type Lang } from "./scripts";
import { checkSafety, isHelpKeyword, isDeleteKeyword } from "./safety";
import { askBrain, summarize, type Mode, type Turn } from "./brain";
import { analyzeTone } from "./tone";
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
  | "passwordSkipConfirm"
  | "professionalAsk"
  | "ended";

export interface Reply {
  text: string;
  lang: Lang;
  switchLanguage?: Lang;
  endCall?: boolean;
}

// Politeness alone is not consent. Words like please, silakan,
// por favor, or kripya never count as yes by themselves, because
// "please don't" is a refusal wearing polite clothes.
const YES: Record<Lang, RegExp> = {
  en: /\b(yes|yeah|ok|okay|sure|begin|start|go ahead)\b/i,
  id: /\b(ya|iya|oke|ok|boleh|mulai|gas)\b/i,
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
  /\b(please don'?t|please do not|no please|don'?t|do not|no thanks|not okay|not ok|don'?t want|do not want|not now|never mind)\b/i,
  /\b(tolong jangan|jangan dong|nggak usah|tidak usah|nggak perlu|tidak perlu)\b/i,
  /\b(por favor no|no por favor|no quiero|no gracias)\b/i,
  /\b(kripya nahi|kripya nahin|mat karo|mat kijiye)\b/i,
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
  /(^|[^a-záéíóúñ])(selesai|finish|finished|done|bye|goodbye|terminé|termine|khatam|cukup|udah dulu|sudah dulu|adios|adiós|alvida)(?![a-záéíóúñ])|(अलविदा|बाय|समाप्त|खत्म)/i;

// A negated closing word means the caller is not finished yet:
// "I haven't finished" and "not done yet" contain closing words
// but ask to keep talking.
const CLOSING_NEGATION: RegExp[] = [
  /\b(haven'?t finished|have not finished|not finished|not done|not yet done|don'?t stop|do not stop)\b/i,
  /\b(belum selesai|belum cukup|belum mau selesai|jangan berhenti|belum dulu)\b/i,
  /\b(no he terminado|no terminé|aún no termino|todavía no|no pares)\b/i,
  /\b(abhi khatam nahi|khatam nahi hua|abhi nahi|rukna nahi|mat ruko)\b/i,
  /(अभी खत्म नहीं|खत्म नहीं हुआ|अभी समाप्त नहीं|समाप्त नहीं हुआ)/,
];

export function isClosing(text: string): boolean {
  if (CLOSING_NEGATION.some((r) => r.test(text))) return false;
  return CLOSING_WORDS.test(text);
}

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
  private summaryRetries = 0;
  private memory: MemoryRow | null;
  private memoryConsent: boolean | null = null;
  private pendingSummary: { summary: string; mood: string } | null = null;
  private passwordSet: string | undefined;
  private lastCallerTurnAt: number | undefined;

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
    const now = Date.now();
    const turnGapMs =
      this.lastCallerTurnAt === undefined ? undefined : now - this.lastCallerTurnAt;
    this.lastCallerTurnAt = now;

    // Safety first, in every state, before anything else.
    const hit = checkSafety(text);
    if (hit === "danger") {
      this.crisis = true;
      return this.say("danger");
    }
    if (hit === "diagnosis") return this.say("diagnosis");
    if (hit === "roleChange") return this.say("roleChange");

    if (isHelpKeyword(text)) return this.say("help");

    if (isDeleteKeyword(text)) {
      // Delete works in every state, even before a language is
      // chosen: a privacy request is never ignored because the
      // caller has not picked a menu language yet.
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
      this.lastCallerTurnAt = undefined;
      if (this.state === "language") {
        // Language not chosen yet: confirm in English and repeat
        // the menu so the call can continue.
        return { text: SCRIPTS.en.deleted + " " + OPENING, lang: "en" };
      }
      if (this.state === "ended") return this.say("deleted", { endCall: true });
      return this.say("deleted");
    }

    // Crisis lock. Once danger is detected the conversation never
    // returns to the model for ordinary venting, and no summary or
    // memory is offered. Every later turn gets a fixed safety
    // script in the caller's language. Help and delete above still
    // work, and a polite closing word ends the call safely.
    // Language switch works in every state after the first choice,
    // including crisis, where the safety script is repeated in the
    // new language. It never changes consent already given.
    if (this.state !== "language" && this.state !== "ended") {
      const switched = this.tryLanguageSwitch(text);
      if (switched) return switched;
    }

    if (this.crisis) {
      if (isClosing(text)) {
        this.state = "ended";
        return this.say("crisisClosing", { endCall: true });
      }
      return this.say("crisisStay");
    }

    // The soft twenty-minute limit applies in every state, not
    // only while venting, so a call cannot sit in consent or
    // password choice forever. Crisis returned above and is
    // never cut by the clock. Closing states are exempt so the
    // summary, memory, and professional-help questions can finish.
    if (
      this.elapsedMinutes() >= 20 &&
      !["summaryAsk", "memoryAsk", "passwordSet", "passwordSkipConfirm", "professionalAsk", "ended"].includes(this.state)
    ) {
      this.state = "ended";
      return this.say("timeClose", { endCall: true });
    }

    if (this.state === "venting" || this.state === "mode") {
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
      if (isClosing(text) && this.state === "venting") {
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
            saveMemory(true, {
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
        // Safety, crisis lock, mode, and closing checks above have
        // already run. Tone is guessed only here, from this
        // utterance and the pause before it, and is passed solely
        // as reply style. It is not added to history or memory.
        const tone = analyzeTone(text, this.lang, turnGapMs);
        const { text: reply, crisis: outputCrisis } = await askBrain(
          this.lang,
          this.mode,
          this.night,
          candidateHistory,
          memorySummary,
          signal,
          tone
        );
        // A cancelled/stale generation must not mutate conversational history.
        if (signal?.aborted) return { text: "", lang: this.lang };
        // A dangerous model reply was replaced with the fixed
        // safety script inside the brain. Lock the call to safety
        // scripts from here, exactly like caller-side danger.
        if (outputCrisis) this.crisis = true;
        this.history = [
          ...candidateHistory,
          { role: "assistant" as const, content: reply },
        ].slice(-MAX_HISTORY_TURNS);
        const warn = this.timeCheck();
        return { text: warn ? warn + " " + reply : reply, lang: this.lang };
      }
      case "summaryAsk": {
        const summaryAnswer = answerYesNo(this.lang, text);
        if (summaryAnswer === "no") {
          // Declining a summary also declines storing one. No
          // summary is made and memory is never offered on top of
          // a summary the caller just refused.
          this.pendingSummary = null;
          this.memoryConsent = false;
          this.state = "professionalAsk";
          return this.say("professionalAsk");
        }
        if (summaryAnswer !== "yes") {
          this.summaryRetries++;
          if (this.summaryRetries >= 2) {
            this.pendingSummary = null;
            this.memoryConsent = false;
            this.state = "professionalAsk";
            return this.say("professionalAsk");
          }
          return this.say("summaryRetry");
        }
        if (!this.crisis) {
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
        this.state = "professionalAsk";
        return this.say("professionalAsk");
      }
      case "memoryAsk": {
        const wantsMemory = answerYesNo(this.lang, text) === "yes";
        this.memoryConsent = wantsMemory;
        if (wantsMemory && this.callerNumber) {
          // The summary was already made after the caller agreed
          // to a summary. It is never created here, so declining
          // the summary can never lead to one being stored.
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
        if (!text || SKIP_PASSWORD[this.lang].test(text) || answerYesNo(this.lang, text) === "no") {
          if (this.memory?.passwordHash) {
            // An existing password keeps guarding the story, so
            // skipping changes nothing and needs no warning.
            return this.savePendingMemory(this.memory.passwordHash, "passwordSkipped");
          }
          // Skipping is allowed, but never silently: anyone holding
          // this number could open the old story, so the caller
          // hears that plainly and confirms separately first.
          this.state = "passwordSkipConfirm";
          return this.say("passwordSkipWarning");
        }
        return this.savePendingMemory(hashPassword(text), "passwordSet");
      }
      case "passwordSkipConfirm": {
        if (answerYesNo(this.lang, text) === "yes") {
          return this.savePendingMemory(undefined, "passwordSkipped");
        }
        // Anything else goes back to choosing a password.
        this.state = "passwordSet";
        return this.say("passwordOffer");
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

  private savePendingMemory(passwordHash: string | undefined, ackKey: string): Reply {
    if (!this.pendingSummary?.summary) {
      this.pendingSummary = null;
      this.memoryConsent = false;
      this.state = "professionalAsk";
      return {
        text: SCRIPTS[this.lang].summaryFailed + " " + SCRIPTS[this.lang].professionalAsk,
        lang: this.lang,
      };
    }
    this.passwordSet = passwordHash;
    saveMemory(true, {
      numberHash: hashNumber(this.callerNumber),
      lang: this.lang,
      summary: this.pendingSummary.summary,
      mood: this.pendingSummary.mood || "",
      passwordHash,
    });
    this.state = "professionalAsk";
    return {
      text: SCRIPTS[this.lang][ackKey] + " " + SCRIPTS[this.lang].professionalAsk,
      lang: this.lang,
    };
  }

  // Repeat the active question in the new language. State, mode,
  // and any consent already given stay exactly as they were.
  private activeQuestion(): string {
    const t = SCRIPTS[this.lang];
    if (this.crisis) return t.crisisStay;
    switch (this.state) {
      case "returning":
        return t.returningAsk;
      case "password":
        return t.passwordAsk;
      case "consent":
        return t.consent;
      case "mode":
        return t.modeAsk;
      case "venting":
        return this.mode === "listen"
          ? t.modeListen
          : this.mode === "perspective"
            ? t.modePerspective
            : t.modeStep;
      case "summaryAsk":
        return t.summaryAsk;
      case "memoryAsk":
        return this.pendingSummary?.summary
          ? this.pendingSummary.summary + " " + t.memoryAsk
          : t.memoryAsk;
      case "passwordSet":
        return t.passwordOffer;
      case "passwordSkipConfirm":
        return t.passwordSkipWarning;
      case "professionalAsk":
        return t.professionalAsk;
      default:
        return t.stillHere;
    }
  }

  private tryLanguageSwitch(text: string): Reply | null {
    const wanted = detectLanguage(text);
    const asksSwitch =
      /(ganti bahasa|ganti ke|ubah bahasa|switch|change language|change to|cambiar idioma|cambiar a|idioma|bhasha badlo|dalam bahasa|in english|en español|hindi mein|hindi me)/i.test(
        text
      );
    if (!wanted || wanted === this.lang || !asksSwitch) return null;
    this.lang = wanted;
    return {
      text: SCRIPTS[this.lang].languageSwitched + " " + this.activeQuestion(),
      lang: this.lang,
      switchLanguage: this.lang,
    };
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
