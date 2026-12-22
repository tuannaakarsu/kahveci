import type Phaser from "phaser";
import type { SyncedPlacedDecor } from "../network/NetworkClient.js";
import { PALETTE } from "../theme/palette.js";
import { COUNTER_METRICS, COUNTER_WINDOW_RECT } from "./drawCounterView.js";

/**
 * Kuş bakışı plan (Dekorasyon Modu) üzerinde tek bir dekor eşyasını çizer.
 */
export function drawDecorItemTopDown(
  g: Phaser.GameObjects.Graphics,
  decorId: string,
  cx: number,
  cy: number,
): void {
  g.fillStyle(PALETTE.shadow, 0.16);
  g.fillEllipse(cx, cy + 14, 34, 12);

  switch (decorId) {
    case "potted_plant": {
      // Terracotta saksı + yapraklar
      g.fillStyle(0xc86d51, 1);
      g.fillCircle(cx, cy + 2, 13);
      g.fillStyle(0x52b788, 1);
      g.fillCircle(cx - 7, cy - 5, 9);
      g.fillCircle(cx + 8, cy - 4, 9);
      g.fillCircle(cx, cy - 10, 10);
      g.lineStyle(1.8, PALETTE.outline, 0.9);
      g.strokeCircle(cx, cy + 2, 13);
      break;
    }
    case "coffee_poster": {
      // Çerçeveli kahve posteri
      g.fillStyle(PALETTE.woodDark, 1);
      g.fillRoundedRect(cx - 16, cy - 18, 32, 36, 5);
      g.fillStyle(0xfff5e4, 1);
      g.fillRoundedRect(cx - 12, cy - 14, 24, 28, 3);
      g.fillStyle(PALETTE.coffeeLiquid, 1);
      g.fillCircle(cx, cy - 2, 7);
      g.lineStyle(1.8, PALETTE.outline, 0.9);
      g.strokeRoundedRect(cx - 16, cy - 18, 32, 36, 5);
      break;
    }
    case "warm_lamp": {
      // Sıcak parlayan kafe lambası
      g.fillStyle(PALETTE.gold, 0.25);
      g.fillCircle(cx, cy, 24);
      g.fillStyle(PALETTE.gold, 1);
      g.fillCircle(cx, cy, 13);
      g.fillStyle(0xfffdf9, 0.9);
      g.fillCircle(cx - 3, cy - 3, 5);
      g.lineStyle(2, PALETTE.outline, 0.9);
      g.strokeCircle(cx, cy, 13);
      break;
    }
    case "cozy_rug": {
      // Desenli halı
      g.fillStyle(0xb5654d, 0.92);
      g.fillRoundedRect(cx - 24, cy - 20, 48, 40, 8);
      g.fillStyle(0xf2cc8f, 0.9);
      g.fillRoundedRect(cx - 16, cy - 12, 32, 24, 5);
      g.lineStyle(1.8, PALETTE.outline, 0.85);
      g.strokeRoundedRect(cx - 24, cy - 20, 48, 40, 8);
      break;
    }
    case "armchair": {
      // Pofuduk koltuk
      g.fillStyle(0x2a9d8f, 1);
      g.fillRoundedRect(cx - 18, cy - 16, 36, 32, 10);
      g.fillStyle(0x21867a, 1);
      g.fillRoundedRect(cx - 18, cy - 18, 36, 11, 5);
      g.lineStyle(2, PALETTE.outline, 0.95);
      g.strokeRoundedRect(cx - 18, cy - 16, 36, 32, 10);
      break;
    }
    default: {
      g.fillStyle(PALETTE.woodMain, 1);
      g.fillRoundedRect(cx - 14, cy - 14, 28, 28, 6);
      break;
    }
  }
}

/**
 * Kuş bakışı planda yerleştirilen dekorları Tezgah Arkası görünümde doğal noktalara yansıtır:
 * - Saksı Bitkisi -> vitrin pervazı / köşeler
 * - Kahve Posteri -> sol ve sağ duvarlar
 * - Sıcak Lamba -> tavan sarkıtları arası ekstra ışıklar
 * - Desenli Halı -> iç zemin oturma alanı altı
 * - Rahat Koltuk -> arka oturma alanı yanı
 */
export function drawDecorInCounterView(
  g: Phaser.GameObjects.Graphics,
  placedDecor: Map<string, SyncedPlacedDecor>,
): void {
  g.clear();

  const counts: Record<string, number> = {};
  placedDecor.forEach((item) => {
    counts[item.decorId] = (counts[item.decorId] ?? 0) + 1;
  });

  // 1) Desenli Halı (ön kafe zemini, net görünür konum)
  const rugs = Math.min(3, counts.cozy_rug ?? 0);
  const rugSpots = [
    { x: 650, y: 414 },
    { x: 310, y: 414 },
    { x: COUNTER_METRICS.seatTableX + 32, y: 416 },
  ];
  for (let i = 0; i < rugs; i += 1) {
    const p = rugSpots[i];
    if (!p) continue;
    g.fillStyle(0xb5654d, 0.9);
    g.fillEllipse(p.x, p.y, 164, 38);
    g.fillStyle(0xf2cc8f, 0.85);
    g.fillEllipse(p.x, p.y, 114, 22);
    g.lineStyle(2, PALETTE.outline, 0.8);
    g.strokeEllipse(p.x, p.y, 164, 38);
  }

  // 2) Kahve Posterleri (kara tahtanın sol ve sağ duvarında, vinyet/kenardan uzak)
  const posters = Math.min(3, counts.coffee_poster ?? 0);
  const posterSpots = [
    { x: 564, y: 186 },
    { x: 900, y: 186 },
    { x: 564, y: 256 },
  ];
  for (let i = 0; i < posters; i += 1) {
    const p = posterSpots[i];
    if (!p) continue;
    g.fillStyle(PALETTE.woodDark, 1);
    g.fillRoundedRect(p.x - 18, p.y - 26, 36, 52, 5);
    g.fillStyle(0xfff5e4, 1);
    g.fillRoundedRect(p.x - 14, p.y - 22, 28, 44, 3);
    g.fillStyle(PALETTE.coffeeLiquid, 1);
    g.fillCircle(p.x, p.y - 4, 8);
    g.fillStyle(PALETTE.woodMain, 1);
    g.fillRect(p.x - 9, p.y + 8, 18, 5);
    g.lineStyle(1.6, PALETTE.outline, 0.9);
    g.strokeRoundedRect(p.x - 18, p.y - 26, 36, 52, 5);
  }

  // 3) Sıcak Lambalar (mevcut sarkıtların arasında parlayan altın küre lambalar)
  const lamps = Math.min(3, counts.warm_lamp ?? 0);
  const lampXs = [296, 562, 832];
  for (let i = 0; i < lamps; i += 1) {
    const lx = lampXs[i];
    if (lx === undefined) continue;
    g.lineStyle(2.2, PALETTE.outline, 0.9);
    g.lineBetween(lx, 74, lx, 114);
    g.fillStyle(PALETTE.lampGlow, 0.28);
    g.fillCircle(lx, 122, 34);
    g.fillStyle(PALETTE.gold, 1);
    g.fillCircle(lx, 122, 13);
    g.fillStyle(0xfffdf9, 0.85);
    g.fillCircle(lx - 3, 118, 4.5);
    g.lineStyle(2, PALETTE.outline, 0.9);
    g.strokeCircle(lx, 122, 13);
  }

  // 4) Saksı Bitkileri (vitrin pervazı ve ön zemin köşeleri)
  const plants = Math.min(4, counts.potted_plant ?? 0);
  const plantSpots = [
    { x: COUNTER_WINDOW_RECT.x + 36, y: COUNTER_WINDOW_RECT.y + COUNTER_WINDOW_RECT.h + 12 },
    { x: COUNTER_WINDOW_RECT.x + COUNTER_WINDOW_RECT.w - 36, y: COUNTER_WINDOW_RECT.y + COUNTER_WINDOW_RECT.h + 12 },
    { x: 84, y: 404 },
    { x: 564, y: 392 },
  ];
  for (let i = 0; i < plants; i += 1) {
    const p = plantSpots[i];
    if (!p) continue;
    // Yapraklar
    g.fillStyle(0x52b788, 1);
    g.fillCircle(p.x - 11, p.y - 30, 13);
    g.fillCircle(p.x + 11, p.y - 28, 13);
    g.fillCircle(p.x, p.y - 38, 14);
    g.lineStyle(1.6, PALETTE.outline, 0.75);
    g.strokeCircle(p.x, p.y - 38, 14);
    // Saksı
    g.fillStyle(0xc86d51, 1);
    g.fillRoundedRect(p.x - 15, p.y - 18, 30, 22, 5);
    g.lineStyle(2, PALETTE.outline, 0.92);
    g.strokeRoundedRect(p.x - 15, p.y - 18, 30, 22, 5);
  }

  // 5) Rahat Koltuklar (oturma alanı yanı, sağ dönme okundan uzak)
  const chairs = Math.min(3, counts.armchair ?? 0);
  const chairSpots = [
    { x: 642, y: 374 },
    { x: 836, y: 374 },
    { x: 586, y: 396 },
  ];
  for (let i = 0; i < chairs; i += 1) {
    const p = chairSpots[i];
    if (!p) continue;
    g.fillStyle(0x21867a, 1);
    g.fillRoundedRect(p.x - 26, p.y - 26, 52, 30, 10);
    g.fillStyle(0x2a9d8f, 1);
    g.fillRoundedRect(p.x - 28, p.y - 6, 56, 24, 8);
    g.lineStyle(2, PALETTE.outline, 0.92);
    g.strokeRoundedRect(p.x - 28, p.y - 6, 56, 24, 8);
  }
}

