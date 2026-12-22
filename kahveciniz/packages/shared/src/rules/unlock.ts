import type { UnlockRequirements } from "../types/data.js";

export interface UnlockEvalContext {
  level: number;
}

export interface UnlockEvalResult {
  canUnlock: boolean;
  requiredLevel: number | null;
}

/**
 * R1: Seviye tabanlı kilit değerlendirme fonksiyonu (sunucu ve istemci aynı kuralı kullanır).
 */
export function evaluateUnlockRequirements(
  req: UnlockRequirements | null,
  ctx: UnlockEvalContext,
): UnlockEvalResult {
  if (!req) {
    return { canUnlock: true, requiredLevel: null };
  }
  const canUnlock = ctx.level >= req.minLevel;
  return {
    canUnlock,
    requiredLevel: canUnlock ? null : req.minLevel,
  };
}
