// Consented memory only. Stores a masked caller number hash, chosen
// language, a short summary, mood, and an optional voice password hash.
// No raw recordings, no transcripts, no names. Without consent nothing
// is written. "Hapus" deletes the row immediately.

import { createHash } from "crypto";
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

export function hashPassword(password: string): string {
  return hash(password.toLowerCase().trim());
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
