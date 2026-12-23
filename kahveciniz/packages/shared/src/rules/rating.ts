import { LEVELS_DATA, REVIEWS_DATA } from "../data.js";

export interface RatingHistorySample {
  happyCount: number;
  neutralCount: number;
  angryCount: number;
  lostCount: number;
}

/**
 * N2c: Kafe yıldız puanını (1.0 - 5.0, 0.5 adımlı) ayrı bir sayı tutmadan türetir.
 * - İtibar bileşeni `reputation/100` yerine mevcut seviyenin hedef itibarına göre normalize edilir.
 * - Son günlerin (varsayılan 5 gün) müşteri memnuniyet ortalaması ile birleştirilir.
 */
export function computeCafeStars(
  reputation: number,
  level: number,
  history: RatingHistorySample[],
): number {
  const cfg = REVIEWS_DATA.rating;
  const nextLvl = LEVELS_DATA.find((l) => l.level === level + 1);
  const curLvl = LEVELS_DATA.find((l) => l.level === level);
  const targetRep = Math.max(
    cfg.minTargetReputation,
    nextLvl?.minReputation ?? curLvl?.minReputation ?? 35,
  );
  const repScore = Math.max(0, Math.min(1, reputation / targetRep));

  const recent = history.slice(-cfg.recentDaysWindow);
  let weightedHappy = 0;
  let totalCustomers = 0;
  for (const d of recent) {
    weightedHappy += d.happyCount + d.neutralCount * 0.5;
    totalCustomers += d.happyCount + d.neutralCount + d.angryCount + d.lostCount;
  }
  const happyRatio =
    totalCustomers > 0
      ? Math.max(0, Math.min(1, weightedHappy / totalCustomers))
      : cfg.defaultHappyRatio;

  const combined = cfg.reputationWeight * repScore + cfg.satisfactionWeight * happyRatio;
  const rawStars = 1 + 4 * combined;
  const roundedHalf = Math.round(rawStars * 2) / 2;
  return Math.max(1, Math.min(5, roundedHalf));
}

/** Örn. 4.0 -> "★★★★☆", 3.5 -> "★★★★☆" */
export function formatStarIcons(stars: number): string {
  const full = Math.max(1, Math.min(5, Math.round(stars)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

