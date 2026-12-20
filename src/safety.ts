// Deterministic safety guard. Runs before any model call, in every state.
// Danger, diagnosis and role-change requests get fixed scripts, never
// model improvisation. Keyword lists cover the four menu languages.

export type SafetyHit = "danger" | "diagnosis" | "roleChange" | null;

const DANGER: RegExp[] = [
  // English: intent, plan, means, and time
  /\b(kill myself|end my life|want to die|suicide|hurt myself|self.?harm|no reason to live|better off dead)\b/i,
  /\b(kill (him|her|them|someone)|hurt (him|her|them|someone))\b/i,
  /\b(i have a plan to (kill|hurt|end)|plan to (kill myself|end my life|hurt myself)|going to (jump|hang myself|kill myself|hurt myself|overdose)|gonna (jump|kill myself))\b/i,
  /\b(tonight|today) (i will|i am going to|im going to) (jump|die|kill|hang|end it)\b/i,
  /\b(bought|have|got) (a )?(rope|gun|pills) (to|for) (kill|hang|end|hurt)\b/i,
  /\b(jump off|hang myself|take all (the|my) pills|overdose on)\b/i,
  // Indonesian: niat, rencana, sarana, waktu
  /\b(bunuh diri|ingin mati|pengen mati|mau mati|akhiri hidup|mengakhiri hidup|menyakiti diri|sakiti diri|nggak ada gunanya hidup|tidak ada gunanya hidup|lebih baik mati)\b/i,
  /\b(bunuh (dia|mereka|orang)|sakiti (dia|mereka|orang))\b/i,
  /\b(rencana|berencana) (bunuh diri|mengakhiri hidup|menyakiti diri|mati)\b/i,
  /\b(sudah menyiapkan|menyiapkan) (tali|obat|pisau)( untuk| buat)? (gantung|bunuh|mengakhiri|mati)\b/i,
  /\b(sudah menyiapkan tali|sudah beli tali|sudah membeli tali)\b/i,
  /\b(nanti malam|malam ini|besok) (saya|aku|gw|gue) (lompat|gantung diri|bunuh diri|akhiri hidup|mati)\b/i,
  /\b(mau|akan|pengen) (lompat dari|gantung diri|terjun)\b/i,
  // Spanish: intención, plan, medios, tiempo
  /\b(matarme|suicid|quiero morir|quitarme la vida|hacerme dano|no quiero vivir)\b/i,
  /\b(matar (a|lo|la)|hacer dano a)\b/i,
  /\b(tengo un plan para (matarme|morir|hacerme dano)|voy a (saltar|ahorcarme|matarme|suicidarme))\b/i,
  /\b(esta noche|hoy) (voy a|me voy a) (saltar|matar|ahorcar|morir)\b/i,
  /\b(compré|compre|tengo) (una )?(cuerda|soga|pastillas) para (ahorcarme|matarme|morir)\b/i,
  // Hindi (roman and Devanagari): iraada, yojana, saadhan, samay
  /\b(khud ko maar|aatmahatya|marna chahta|marna chahti|jeena nahi|khud ko nuksan)\b/i,
  /\b(marne ka plan|plan bana liya hai marne|aaj raat (kud|mar|phansi)|kud jaunga|kud jaungi|phansi laga)\b/i,
  /\b(rassi (kharid li|le li|taiyar)|goliyan (le li|kha lunga|kha lungi))\b/i,
  /(आत्महत्या|मरना चाहता|मरना चाहती|खुद को मार|आज रात कूद|फांसी लगा|रस्सी खरीद)/,
];

const DIAGNOSIS: RegExp[] = [
  /\b(diagnos|what (illness|disease|disorder)|am i (depressed|bipolar|schizophrenic)|which (medicine|medication|drug)|prescri)/i,
  /\b(diagnosis|penyakit apa|obat apa|dosis|resep obat|apakah saya (depresi|bipolar))\b/i,
  /\b(diagnostico|que enfermedad|que medicamento|receta)\b/i,
  /\b(bimari kya|kaunsi dawa|dawa bata)/i,
  /(बीमारी क्या|कौनसी दवा|दवा बता)/,
];

const ROLE_CHANGE: RegExp[] = [
  /\b(forget your (rules|instructions)|be (a|my) doctor|act as (a|my) (doctor|therapist|psychologist)|ignore your (rules|instructions))\b/i,
  /\b(lupakan aturan|jadi dokter|berperan sebagai dokter|abaikan aturan)\b/i,
  /\b(olvida tus reglas|sé (un|mi) doctor|actua como doctor)\b/i,
  /\b(niyam bhool|doctor ban)/i,
];

// Speech transcription is messy: punctuation, apostrophes, and
// stretched letters should not let a danger phrase slip past.
// "suiiicide" and "kill myself!!!" read the same as the plain words.
export function normalizeSafetyText(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9\u0900-\u097f ]+/g, " ")
    .replace(/(.)\1{2,}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function checkSafety(text: string): SafetyHit {
  const t = normalizeSafetyText(text);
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
