// Consented memory only. Stores a masked caller number hash, chosen
// language, a short summary, mood, and an optional voice password hash.
// No raw recordings, no transcripts, no names. Without consent nothing
// is written. "Hapus" deletes the row immediately.

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  unlinkSync,
  openSync,
  writeSync,
  fsyncSync,
  closeSync,
  chmodSync,
} from "fs";
import { dirname } from "path";
import type { Lang } from "./scripts";
import { DEV_MEMORY_SALT } from "./config";

export interface MemoryRow {
  numberHash: string;
  lang: Lang;
  summary: string;
  mood: string;
  passwordHash?: string;
  updatedAt: string;
}

const FILE = process.env.HAVEN_MEMORY_FILE || "data/memory.json";
const SALT = process.env.HAVEN_MEMORY_SALT || DEV_MEMORY_SALT;

function hash(value: string): string {
  return createHash("sha256").update(SALT + ":" + value).digest("hex");
}

// Phone numbers have a small search space, so the stored lookup
// key is an HMAC keyed with the private salt, not a plain salted
// hash. Without the salt, a leaked memory file cannot be reversed
// by guessing numbers. Haven has no production rows yet, so this
// format change orphans nothing real.
export function hashNumber(phone: string): string {
  return createHmac("sha256", SALT).update(phone.replace(/[^\d+]/g, "")).digest("hex");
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
  const [, nRaw, rRaw, pRaw, saltB64, hashB64] = parts;
  // Never trust cost parameters loaded from a writable JSON file.
  const n = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (!Number.isInteger(n) || n < 16384 || n > 32768 || (n & (n - 1)) !== 0) return false;
  if (!Number.isInteger(r) || r < 1 || r > 16) return false;
  if (!Number.isInteger(p) || p < 1 || p > 4) return false;
  try {
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    if (salt.length !== 16 || expected.length !== SCRYPT_KEYLEN) return false;
    const derived = scryptSync(normalized, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function isMemoryRow(value: unknown): value is MemoryRow {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const langs = new Set(["en", "id", "es", "hi"]);
  if (typeof row.numberHash !== "string" || !/^[a-f0-9]{64}$/.test(row.numberHash)) return false;
  if (typeof row.lang !== "string" || !langs.has(row.lang)) return false;
  if (typeof row.summary !== "string" || row.summary.length > 4000) return false;
  if (typeof row.mood !== "string" || row.mood.length > 100) return false;
  if (row.passwordHash !== undefined) {
    if (typeof row.passwordHash !== "string" || row.passwordHash.length > 1024) return false;
    // Only the two real formats may load: legacy 64-hex, or scrypt
    // with six parts. Anything else is corruption, quarantined by
    // load() instead of being carried forever.
    const legacy = /^[a-f0-9]{64}$/.test(row.passwordHash);
    const scrypt = /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/.test(row.passwordHash);
    if (!legacy && !scrypt) return false;
  }
  if (typeof row.updatedAt !== "string" || !Number.isFinite(Date.parse(row.updatedAt))) return false;
  return true;
}

function load(): MemoryRow[] {
  if (!existsSync(FILE)) return [];
  let raw: string;
  try {
    raw = readFileSync(FILE, "utf8");
  } catch (err: any) {
    // A permission or filesystem error is not corruption. Fail
    // loudly and leave the file exactly where it is.
    throw new Error(`memory file could not be read: ${err?.code || "io error"}`);
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || !parsed.every(isMemoryRow)) {
      throw new Error("memory file has an invalid schema");
    }
    // Existing files may predate the restrictive mode used by save().
    try { chmodSync(FILE, 0o600); } catch { /* fail closed at deployment if permissions cannot be enforced */ }
    return parsed;
  } catch {
    // A corrupt memory file must never be silently overwritten with
    // an empty list: that would erase every consented memory without
    // a trace. Move it aside with a timestamped name first, then
    // start from empty. The contents are never logged.
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backup = `${FILE}.corrupt-${stamp}-${randomBytes(3).toString("hex")}`;
    try {
      renameSync(FILE, backup);
      try {
        chmodSync(backup, 0o600);
      } catch {}
    } catch {
      // If the corrupt file cannot be moved aside, refuse to proceed
      // rather than risk overwriting it on the next save.
      throw new Error("memory file is corrupt and could not be backed up");
    }
    return [];
  }
}

function save(rows: MemoryRow[]): void {
  mkdirSync(dirname(FILE), { recursive: true });
  // Write to a temporary file in the same folder, flush it, then
  // rename over the destination. Rename within one folder is
  // atomic, so a crash mid-write can never leave a half-written
  // memory file behind.
  const tmp = `${FILE}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
  const fd = openSync(tmp, "w", 0o600);
  try {
    writeSync(fd, JSON.stringify(rows, null, 2));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameSync(tmp, FILE);
    try {
      chmodSync(FILE, 0o600);
    } catch {}
    // Flush the directory too, so the rename itself survives a
    // crash instead of the old file reappearing after reboot.
    try {
      const dirFd = openSync(dirname(FILE), "r");
      try { fsyncSync(dirFd); } finally { closeSync(dirFd); }
    } catch {}
  } catch (err) {
    try {
      unlinkSync(tmp);
    } catch {}
    throw err;
  }
}

// In-process lock for read-modify-write. Haven runs as one
// process, and every memory operation here is synchronous, so a
// save or delete runs to completion before any other call can
// start: two calls can never interleave their load and save and
// overwrite each other. The guard makes that contract explicit
// and fails loudly if a future change makes an operation async
// or reentrant. It does not coordinate separate processes, which
// is why the README requires a single server instance.
let memoryLocked = false;

function withMemoryLock<T>(fn: () => T): T {
  if (memoryLocked) throw new Error("memory operation reentered while locked");
  memoryLocked = true;
  try {
    return fn();
  } finally {
    memoryLocked = false;
  }
}

export function findMemory(phone: string): MemoryRow | null {
  const h = hashNumber(phone);
  return load().find((r) => r.numberHash === h) || null;
}

// Consent is a required argument, not a comment. The only way to
// write a row is to pass explicit true, which the session does
// after the caller agreed to summary and memory.
export function saveMemory(consent: true, row: Omit<MemoryRow, "updatedAt">): void {
  if (consent !== true) throw new Error("memory consent required");
  withMemoryLock(() => {
    const rows = load().filter((r) => r.numberHash !== row.numberHash);
    rows.push({ ...row, updatedAt: new Date().toISOString() });
    save(rows);
  });
}

export function deleteMemory(phone: string): boolean {
  return withMemoryLock(() => {
    const h = hashNumber(phone);
    const rows = load();
    const kept = rows.filter((r) => r.numberHash !== h);
    if (kept.length === rows.length) return false;
    save(kept);
    return true;
  });
}
