// Transient tone guess from transcript text and turn tempo.
//
// This is deliberately small and local: no extra model call, no new
// dependency, and no stored label. The result only shapes the style
// of the reply being written right now. It is never spoken back as
// a verdict, never added to history or memory, and safety checks in
// the session run before tone is ever considered.

import type { Lang } from "./scripts";

export type Tone = "tense" | "sadSlow" | "flatTired" | "neutral";

const TENSE_WORDS =
  /\b(panik|panicking|panic|anxious|anxiety|scared|afraid|angry|furious|stressed|overwhelmed|nervous|frustrated|cemas|takut|marah|kesal|frustrasi|kewalahan|ansioso|ansiosa|miedo|enojado|enojada|frustrado|frustrada|ghabrahat|pareshan|gussa)\b|घबराहट|डर|गुस्सा/i;
const SAD_WORDS =
  /\b(sedih|menangis|nangis|kesepian|sepi|hampa|sad|crying|lonely|empty|heartbroken|triste|llorando|vacío|vacio|udaas|rona|akela|akeli|khaali)\b|उदास|रोना|अकेला|अकेली/i;
const TIRED_WORDS =
  /\b(capek|lelah|ngantuk|datar|tired|exhausted|numb|flat|drained|cansado|cansada|agotado|agotada|entumecido|entumecida|thaka|thaki|sunn)\b|थका|थकी|सुन्न/i;

function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) || []).length;
}

function repeatedWord(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2);
  const counts = new Map<string, number>();
  for (const word of words) {
    const next = (counts.get(word) || 0) + 1;
    if (next >= 3) return true;
    counts.set(word, next);
  }
  return false;
}

/**
 * Guess only the conversational tone of this one utterance.
 * `gapMs` is the pause since the previous caller turn when the
 * session knows it; omit it when tempo is unavailable.
 */
export function analyzeTone(text: string, _lang: Lang, gapMs?: number): Tone {
  const clean = (text || "").trim();
  if (!clean) return "neutral";

  const words = clean.split(/\s+/).filter(Boolean);
  const letters = clean.replace(/[^\p{L}]/gu, "");
  const upper = clean.replace(/[^\p{Lu}]/gu, "");
  const capsRatio = letters.length ? upper.length / letters.length : 0;
  const exclamations = countMatches(clean, /!/g);
  const questions = countMatches(clean, /\?/g);
  const ellipses = countMatches(clean, /\.\.\.|…/g);
  const repeated = repeatedWord(clean);
  const longTurn = words.length >= 45;
  const shortTurn = words.length <= 5;
  const longPause = typeof gapMs === "number" && gapMs >= 20000;
  const quickTurn = typeof gapMs === "number" && gapMs >= 0 && gapMs <= 2500;

  let tense = 0;
  let sadSlow = 0;
  let flatTired = 0;

  if (TENSE_WORDS.test(clean)) tense += 2;
  if (SAD_WORDS.test(clean)) sadSlow += 2;
  if (TIRED_WORDS.test(clean)) flatTired += 2;

  if (exclamations >= 2) tense += 2;
  else if (exclamations === 1 && (longTurn || quickTurn)) tense += 1;
  if (letters.length >= 10 && capsRatio >= 0.6) tense += 2;
  if (questions >= 3) tense += 1;
  if (longTurn && (exclamations > 0 || quickTurn || TENSE_WORDS.test(clean))) tense += 1;
  if (repeated && (exclamations > 0 || TENSE_WORDS.test(clean))) tense += 1;

  if (ellipses > 0) sadSlow += 1;
  if (longPause && shortTurn) sadSlow += 1;
  if (repeated && SAD_WORDS.test(clean)) sadSlow += 1;

  if (longPause && shortTurn && !SAD_WORDS.test(clean)) flatTired += 1;
  if (shortTurn && ellipses > 0 && TIRED_WORDS.test(clean)) flatTired += 1;

  const best = Math.max(tense, sadSlow, flatTired);
  if (best < 2) return "neutral";
  if (tense === best) return "tense";
  if (sadSlow === best) return "sadSlow";
  return "flatTired";
}

export function toneStyleDirective(tone: Tone): string {
  const guard =
    "Tone adaptation is internal only. Never name, label, diagnose, or announce the caller's emotion or tone. The chosen mode and all safety rules still win.";
  switch (tone) {
    case "tense":
      return `${guard} The caller's wording sounds tense or rushed, so slow down: one short, calm sentence at a time, no pile of questions, and no advice unless the chosen mode explicitly allows it.`;
    case "sadSlow":
      return `${guard} The caller's wording sounds quiet and heavy, so reflect gently, leave room, and ask at most one soft question. Do not rush, cheerlead, or give advice unless the chosen mode explicitly allows it.`;
    case "flatTired":
      return `${guard} The caller's wording sounds flat or tired, so be warm and light, keep it brief, and invite with one easy question only if it fits. Do not push for a long story.`;
    default:
      return "";
  }
}
