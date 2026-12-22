import type { UnlockRequirements } from "../types/data.js";

export interface UnlockEvalContext {
  money: number;
  reputation: number;
  day: number;
  unlockedEquipment: readonly string[];
}

export interface UnlockEvalResult {
  canUnlock: boolean;
  missingEquipment: string[];
  needsReputation: number | null;
  needsDay: number | null;
  needsMoney: number | null;
}

/**
 * Ortak unlockRequirements değerlendirme fonksiyonu (sunucu ve istemci aynı kuralı kullanır).
 */
export function evaluateUnlockRequirements(
  req: UnlockRequirements | null,
  ctx: UnlockEvalContext,
): UnlockEvalResult {
  if (!req) {
    return {
      canUnlock: true,
      missingEquipment: [],
      needsReputation: null,
      needsDay: null,
      needsMoney: null,
    };
  }

  const missingEquipment = req.equipment.filter((eq) => !ctx.unlockedEquipment.includes(eq));
  const needsReputation = ctx.reputation < req.minReputation ? req.minReputation : null;
  const needsDay = ctx.day < req.minDay ? req.minDay : null;
  const needsMoney = ctx.money < req.cost ? req.cost : null;

  const canUnlock =
    missingEquipment.length === 0 &&
    needsReputation === null &&
    needsDay === null &&
    needsMoney === null;

  return {
    canUnlock,
    missingEquipment,
    needsReputation,
    needsDay,
    needsMoney,
  };
}

