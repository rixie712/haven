// Consented memory only. Stores a masked caller number hash, chosen
// language, a short summary, mood, and an optional voice password hash.
// No raw recordings, no transcripts, no names. Without consent nothing
// is written. "Hapus" deletes the row immediately.

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname } from "path";
import type { Lang } from "./scripts";

export interface MemoryRow {
  numberHash: string;
  lang: Lang;
  summary: string;
  mood: string;
  passwordHash?: string;
  updatedAt: string;
}

const FILE = process.env.HAVEN_MEMORY_FILE || "data/memory.json";
const SALT = process.env.HAVEN_MEMORY_SALT || "haven-dev-salt-change-me";

function hash(value: string): string {
  return createHash("sha256").update(SALT + ":" + value).digest("hex");
}

export function hashNumber(phone: string): string {
  return hash(phone.replace(/[^\d+]/g, ""));
}

// Voice passwords are short and spoken, so they need a slow hash
// with a unique salt per password: scrypt from Node itself, stored
// as scrypt$N$r$p$salt$hash in base64. Rows saved before this change
// hold a plain salted SHA-256 hex digest; those still verify, and
// the session re-saves them in the new format after a correct entry.
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;

function normalizePassword(password: string): string {
  return password.toLowerCase().trim();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(normalizePassword(password), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

export function isLegacyPasswordHash(stored: string): boolean {
  return !stored.startsWith("scrypt$");
}

export function verifyPassword(password: string, stored: string): boolean {
  const normalized = normalizePassword(password);
  if (isLegacyPasswordHash(stored)) {
    const expected = Buffer.from(hash(normalized), "utf8");
    const actual = Buffer.from(stored, "utf8");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
  const parts = stored.split("$");
  if (parts.length !== 6) return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  try {
    const expected = Buffer.from(hashB64, "base64");
    const derived = scryptSync(normalized, Buffer.from(saltB64, "base64"), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function load(): MemoryRow[] {
  try {
    if (!existsSync(FILE)) return [];
    return JSON.parse(readFileSync(FILE, "utf8")) as MemoryRow[];
  } catch {
    return [];
  }
}

function save(rows: MemoryRow[]): void {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(rows, null, 2), { mode: 0o600 });
}

export function findMemory(phone: string): MemoryRow | null {
  const h = hashNumber(phone);
  return load().find((r) => r.numberHash === h) || null;
}

export function saveMemory(row: Omit<MemoryRow, "updatedAt">): void {
  const rows = load().filter((r) => r.numberHash !== row.numberHash);
  rows.push({ ...row, updatedAt: new Date().toISOString() });
  save(rows);
}

export function deleteMemory(phone: string): boolean {
  const h = hashNumber(phone);
  const rows = load();
  const kept = rows.filter((r) => r.numberHash !== h);
  if (kept.length === rows.length) return false;
  save(kept);
  return true;
}
