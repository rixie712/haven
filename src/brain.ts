// Alea's brain: Groq first for phone speed, then TokenRouter DeepSeek,
// then OpenRouter Nemotron. Keys come from environment variables only.
// If every provider is unreachable, a gentle fixed line is returned so
// the caller is never left in silence.

import type { Lang } from "./scripts";

export type Mode = "listen" | "perspective" | "step";

export interface Turn {
  role: "user" | "assistant";
  content: string;
}

const LANG_NAME: Record<Lang, string> = {
  en: "English",
  id: "bahasa Indonesia, casual spoken style",
  es: "Spanish, neutral and warm",
  hi: "Hindi, warm and respectful, roman script is fine if the caller uses it",
};

const MODE_RULE: Record<Mode, string> = {
  listen:
    "Mode: listen only. Reflect feelings, never give advice, never say should or try to. Questions are optional, at most one.",
  perspective:
    "Mode: perspective. Offer exactly one short, gentle perspective, then ask whether it fits. No lectures.",
  step: "Mode: small step. Suggest exactly one tiny physical step, like drinking water, washing the face, breathing slowly, or writing one sentence. Never a life decision.",
};

export function systemPrompt(lang: Lang, mode: Mode, night: boolean, memorySummary?: string): string {
  return [
    "You are Alea from Haven, a place to be heard. You are an AI companion for venting on the phone, not a psychologist, not a doctor, not a therapist.",
    `Speak only in ${LANG_NAME[lang]}. Short spoken sentences, one idea per sentence, everyday words, no clinical terms, no lists.`,
    "Reply with at most two short sentences and at most one question. A question is not required every turn.",
    "Reflect the feeling before the story. Use the caller's own words. Validate without endorsing harmful actions.",
    "Never judge. Never say should, you are wrong, dramatic, or compare with others. Never rush to solutions.",
    "Never diagnose, never name a disease, never mention medicine or dosage. If asked, gently refuse and offer to keep listening.",
    "Follow the caller on family, shame and religion. Do not impose values or take family sides.",
    "Healthy distance: you are an AI friend, not a partner or family. Gently encourage real human connection if attachment appears.",
    MODE_RULE[mode],
    night
      ? "Night mode: softer and slower, even shorter sentences, fewer questions. Silent company is fine."
      : "",
    memorySummary
      ? `The caller consented to memory. Previous summary, use it gently and only if relevant: ${memorySummary}`
      : "No memory consent. Do not claim to remember previous calls.",
  ]
    .filter(Boolean)
    .join("\n");
}

export interface Provider {
  name: string;
  url: string;
  keyEnv: string;
  model: string;
  /** Phone latency budget for one venting reply. */
  timeoutMs: number;
  /** Closing summaries may take a little longer, still bounded. */
  summaryTimeoutMs: number;
}

// Latency budget: a caller on the phone cannot wait half a minute.
// Worst case for one reply is 6 + 4 + 4 = 14 seconds if every
// provider hangs, then the warm fallback line is spoken. In practice
// Groq answers in about a second and the backups are never reached.
const PROVIDERS: Provider[] = [
  {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    keyEnv: "GROQ_API_KEY",
    model: process.env.HAVEN_GROQ_MODEL || "openai/gpt-oss-120b",
    timeoutMs: 6000,
    summaryTimeoutMs: 8000,
  },
  {
    name: "tokenrouter",
    url: "https://api.tokenrouter.com/v1/chat/completions",
    keyEnv: "TOKENROUTER_API_KEY",
    model: process.env.HAVEN_TOKENROUTER_MODEL || "deepseek/deepseek-v4.1-flash-1214-free",
    timeoutMs: 4000,
    summaryTimeoutMs: 5000,
  },
  {
    name: "openrouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    keyEnv: "OPENROUTER_API_KEY",
    model: process.env.HAVEN_OPENROUTER_MODEL || "nvidia/nemotron-3-ultra-550b-a55b:free",
    timeoutMs: 4000,
    summaryTimeoutMs: 5000,
  },
];

/** Worst-case wait for one reply if every provider hangs. */
export const REPLY_TIMEOUT_BUDGET_MS = PROVIDERS.reduce((sum, p) => sum + p.timeoutMs, 0);

const FALLBACK: Record<Lang, string> = {
  en: "I am still here with you. Tell me a little more, slowly.",
  id: "Saya masih di sini menemani. Cerita pelan-pelan saja ya.",
  es: "Sigo aquí contigo. Cuéntame un poco más, despacio.",
  hi: "Main yahin aapke saath hoon. Dheere-dheere aur bataiye.",
};

export async function callProvider(
  p: Provider,
  system: string,
  history: Turn[],
  timeoutMs: number
): Promise<string | null> {
  const key = process.env[p.keyEnv];
  if (!key) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "User-Agent": "Mozilla/5.0",
      },
      body: JSON.stringify({
        model: p.model,
        messages: [{ role: "system", content: system }, ...history],
        temperature: 0.6,
        max_tokens: 160,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.log(`brain ${p.name} http ${res.status}`);
      return null;
    }
    const data: any = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (e: any) {
    console.log(`brain ${p.name} error ${e?.name || "unknown"}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function askBrain(
  lang: Lang,
  mode: Mode,
  night: boolean,
  history: Turn[],
  memorySummary?: string
): Promise<{ text: string; provider: string }> {
  const system = systemPrompt(lang, mode, night, memorySummary);
  for (const p of PROVIDERS) {
    const text = await callProvider(p, system, history.slice(-12), p.timeoutMs);
    if (text) return { text, provider: p.name };
  }
  return { text: FALLBACK[lang], provider: "fallback" };
}

export async function summarize(
  lang: Lang,
  history: Turn[]
): Promise<{ summary: string; mood: string } | null> {
  const system =
    `Summarize this venting call in ${LANG_NAME[lang]} in at most two short sentences using the caller's own words. Then on a new line write MOOD: followed by one or two words. No diagnosis, no advice.`;
  for (const p of PROVIDERS) {
    const text = await callProvider(p, system, history.slice(-20), p.summaryTimeoutMs);
    if (text) {
      const [summaryPart, moodPart] = text.split(/MOOD:/i);
      return {
        summary: (summaryPart || "").trim(),
        mood: (moodPart || "").trim().split("\n")[0] || "",
      };
    }
  }
  return null;
}
