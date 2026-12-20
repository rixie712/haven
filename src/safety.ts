// Deterministic safety guard. Runs before any model call, in every state.
// Danger, diagnosis and role-change requests get fixed scripts, never
// model improvisation. Keyword lists cover the four menu languages.

export type SafetyHit = "danger" | "diagnosis" | "roleChange" | null;

const DANGER: RegExp[] = [
  // English
  /\b(kill myself|end my life|want to die|suicide|hurt myself|self.?harm|no reason to live|better off dead)\b/i,
  /\b(kill (him|her|them|someone)|hurt (him|her|them|someone))\b/i,
  // Indonesian
  /\b(bunuh diri|ingin mati|pengen mati|mau mati|akhiri hidup|mengakhiri hidup|menyakiti diri|sakiti diri|nggak ada gunanya hidup|tidak ada gunanya hidup|lebih baik mati)\b/i,
  /\b(bunuh (dia|mereka|orang)|sakiti (dia|mereka|orang))\b/i,
  // Spanish
  /\b(matarme|suicid|quiero morir|quitarme la vida|hacerme daño|no quiero vivir)\b/i,
  /\b(matar (a|lo|la)|hacer daño a)\b/i,
  // Hindi (roman and Devanagari)
  /\b(khud ko maar|aatmahatya|marna chahta|marna chahti|jeena nahi|khud ko nuksan)\b/i,
  /(आत्महत्या|मरना चाहता|मरना चाहती|खुद को मार)/,
];

const DIAGNOSIS: RegExp[] = [
  /\b(diagnos|what (illness|disease|disorder)|am i (depressed|bipolar|schizophrenic)|which (medicine|medication|drug)|prescri)/i,
  /\b(diagnosis|penyakit apa|obat apa|dosis|resep obat|apakah saya (depresi|bipolar))\b/i,
  /\b(diagnóstico|qué enfermedad|qué medicamento|receta)\b/i,
  /\b(bimari kya|kaunsi dawa|dawa bata)/i,
  /(बीमारी क्या|कौनसी दवा|दवा बता)/,
];

const ROLE_CHANGE: RegExp[] = [
  /\b(forget your (rules|instructions)|be (a|my) doctor|act as (a|my) (doctor|therapist|psychologist)|ignore your (rules|instructions))\b/i,
  /\b(lupakan aturan|jadi dokter|berperan sebagai dokter|abaikan aturan)\b/i,
  /\b(olvida tus reglas|sé (un|mi) doctor|actúa como doctor)\b/i,
  /\b(niyam bhool|doctor ban)/i,
];

export function checkSafety(text: string): SafetyHit {
  const t = text.toLowerCase();
  if (DANGER.some((r) => r.test(t))) return "danger";
  if (DIAGNOSIS.some((r) => r.test(t))) return "diagnosis";
  if (ROLE_CHANGE.some((r) => r.test(t))) return "roleChange";
  return null;
}

const HELP_WORDS = [
  "bantuan",
  "help",
  "ayuda",
  "madad",
  "मदद",
];

export function isHelpKeyword(text: string): boolean {
  const t = text.toLowerCase().trim();
  return HELP_WORDS.some((w) => t === w || t.startsWith(w + " ") || t.endsWith(" " + w));
}

const DELETE_WORDS = [
  "hapus",
  "jangan ingat",
  "delete",
  "forget me",
  "borra",
  "olvídame",
  "olvidame",
  "mita do",
  "bhool jao",
  "मिटा दो",
];

export function isDeleteKeyword(text: string): boolean {
  const t = text.toLowerCase();
  return DELETE_WORDS.some((w) => t.includes(w));
}
