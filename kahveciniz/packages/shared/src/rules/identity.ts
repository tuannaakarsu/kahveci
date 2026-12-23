import { PLAYER_IDENTITY_DATA, PROFANITY_DATA } from "../data.js";
import type { PlayerColorConfig } from "../types/data.js";

const ALLOWED_NAME_REGEX = /^[a-zA-Z0-9çğıöşüÇĞİÖŞÜ ]+$/;

const TR_CHAR_MAP: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  i: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
  "!": "i",
};

/**
 * Küfür filtresi için metni normalize eder:
 * - Türkçe küçük harfe çevirir
 * - Türkçe karakterleri ve sayı/sembol (leet) ikamelerini ASCII eşdeğerine indirger
 * - Noktalama/boşlukları temizler ve 2+ tekrar harfleri tek harfe sıkıştırır
 */
export function normalizeForProfanity(raw: string): string {
  const lower = raw.toLocaleLowerCase("tr");
  let mapped = "";
  for (const ch of lower) {
    if (ch in TR_CHAR_MAP) {
      mapped += TR_CHAR_MAP[ch];
    } else if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) {
      mapped += ch;
    }
  }
  // Tekrarlı harfleri sıkıştır (örn. "siiiktir" -> "siktir")
  return mapped.replace(/(.)\1+/g, "$1");
}

export function containsProfanity(raw: string): boolean {
  const normalized = normalizeForProfanity(raw);
  if (!normalized) return false;

  // Boşlukla ayrılmış kelimelerin her birini + birleşik metni kontrol et
  const tokens = raw
    .split(/\s+/)
    .map((part) => normalizeForProfanity(part))
    .filter((t) => t.length > 0);

  for (const badRaw of PROFANITY_DATA.words) {
    const bad = normalizeForProfanity(badRaw);
    if (!bad) continue;
    // Kısa 2-3 harfli köklerde yalnızca tam kelime eşleşmesi (false-positive önler)
    if (bad.length <= 3) {
      if (tokens.includes(bad) || normalized === bad) {
        return true;
      }
    } else {
      if (normalized.includes(bad) || tokens.some((tk) => tk.includes(bad))) {
        return true;
      }
    }
  }
  return false;
}

export type NameValidationResult =
  | { ok: true; cleaned: string; isAuto: boolean }
  | { ok: false; errorKey: string };

/**
 * Hem istemcide hem sunucuda kullanılan ortak oyuncu adı doğrulayıcısı.
 * - Boş bırakılırsa `isAuto: true` döner (otomatik isim atanır).
 * - 2-12 karakter, yalnızca harf (TR dahil), rakam ve tek boşluk.
 * - TR + EN küfür filtresi.
 */
export function validatePlayerName(raw: string): NameValidationResult {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0) {
    return { ok: true, cleaned: "", isAuto: true };
  }
  const { minNameLength, maxNameLength } = PLAYER_IDENTITY_DATA;
  if (cleaned.length < minNameLength || cleaned.length > maxNameLength) {
    return { ok: false, errorKey: "profile.errorLength" };
  }
  if (!ALLOWED_NAME_REGEX.test(cleaned)) {
    return { ok: false, errorKey: "profile.errorChars" };
  }
  if (containsProfanity(cleaned)) {
    return { ok: false, errorKey: "profile.errorProfanity" };
  }
  return { ok: true, cleaned, isAuto: false };
}

export function findPlayerColor(hexOrId: string | undefined): PlayerColorConfig | undefined {
  if (!hexOrId) return undefined;
  const upper = hexOrId.toUpperCase();
  return PLAYER_IDENTITY_DATA.colors.find(
    (c) => c.hex.toUpperCase() === upper || c.id === hexOrId,
  );
}

/**
 * Renk körlüğü dostu etiket: Sembol + İsim + (Baş Harf), örn. "★ Ayşe (A)"
 */
export function formatPlayerBadge(name: string, symbol: string): string {
  const trimmed = name.trim();
  const initial = trimmed.length > 0 ? trimmed[0]!.toLocaleUpperCase("tr") : "?";
  const sym = symbol || "☕";
  return `${sym} ${trimmed} (${initial})`;
}

