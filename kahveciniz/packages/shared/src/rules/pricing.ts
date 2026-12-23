import { ECONOMY_DATA } from "../data.js";

/**
 * N2b: Fiyat belirleme saf hesaplama fonksiyonları (sunucu ve istemci ortak kullanır).
 * Tüm katsayılar `economy.json -> pricing` içinden okunur.
 */

export function clampPriceMultiplier(raw: number): number {
  const cfg = ECONOMY_DATA.pricing;
  if (!Number.isFinite(raw)) return 1;
  const clamped = Math.max(cfg.minMultiplier, Math.min(cfg.maxMultiplier, raw));
  const steps = Math.round(clamped / cfg.step);
  return Math.round(steps * cfg.step * 100) / 100;
}

export function computeEffectivePrice(basePrice: number, multiplier: number): number {
  const m = clampPriceMultiplier(multiplier);
  return Math.max(1, Math.round(basePrice * m));
}

/**
 * Müşteri geliş akışı çarpanı (`flow(r, s)`).
 * Gelir indeksi `r * flow(r, s)` hiçbir müşteri tipinde uçta tepe yapmaz (~%108–125 bandı).
 */
export function computePriceFlowFactor(multiplier: number, sensitivity: number): number {
  const cfg = ECONOMY_DATA.pricing;
  const r = clampPriceMultiplier(multiplier);
  const s = Math.max(0.2, sensitivity);

  if (r <= 1.0) {
    const flow = 1 + (1 - r) * cfg.cheapFlowBonusRate * s;
    return Math.min(cfg.maxFlowFactor, flow);
  }
  const diff = r - 1;
  const flow = 1 - cfg.expensiveLinearDropRate * s * diff - cfg.expensiveQuadDropRate * s * diff * diff;
  return Math.max(cfg.minFlowFactor, flow);
}

/**
 * Fiyatın müşteri sabrına etkisi.
 */
export function computePricePatienceFactor(multiplier: number, sensitivity: number): number {
  const cfg = ECONOMY_DATA.pricing;
  const r = clampPriceMultiplier(multiplier);
  const s = Math.max(0.2, sensitivity);

  if (r > 1.0) {
    return Math.max(0.55, 1 - (r - 1) * cfg.expensivePatienceDropRate * s);
  }
  if (r < 1.0) {
    return Math.min(1.25, 1 + (1 - r) * cfg.cheapPatienceBonusRate * s);
  }
  return 1.0;
}

/**
 * Fiyatın bahşiş çarpanına etkisi (ek/eksiltme).
 */
export function computePriceTipDelta(multiplier: number, sensitivity: number): number {
  const cfg = ECONOMY_DATA.pricing;
  const r = clampPriceMultiplier(multiplier);
  const s = Math.max(0.2, sensitivity);

  if (r > 1.0) {
    return -(r - 1) * cfg.expensiveTipPenaltyRate * s;
  }
  if (r < 1.0) {
    return (1 - r) * cfg.cheapTipBonusRate * s;
  }
  return 0;
}

/**
 * Ortalama fiyat çarpanı için gün sonu raporunda gösterilecek i18n özet anahtarı.
 */
export function describePriceImpactKey(avgMultiplier: number): string {
  if (avgMultiplier <= 0.92) return "pricing.impactLow";
  if (avgMultiplier <= 1.05) return "pricing.impactBalanced";
  if (avgMultiplier <= 1.25) return "pricing.impactOptimal";
  return "pricing.impactHigh";
}

