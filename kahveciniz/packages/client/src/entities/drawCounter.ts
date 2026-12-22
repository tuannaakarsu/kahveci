import type Phaser from "phaser";
import { ECONOMY_DATA } from "@kahveciniz/shared";
import { PALETTE } from "../theme/palette.js";

/**
 * Kafe tezgahını çizer.
 */
export function drawCounter(
  g: Phaser.GameObjects.Graphics,
  offsetX: number,
  offsetY: number,
): void {
  const { tileSize } = ECONOMY_DATA.cafeGrid;
  const { counterRow, counterStartCol, counterEndCol } = ECONOMY_DATA.layout;

  const x = offsetX + counterStartCol * tileSize + 4;
  const y = offsetY + counterRow * tileSize + 8;
  const w = (counterEndCol - counterStartCol + 1) * tileSize - 8;
  const h = tileSize - 12;

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.2);
  g.fillRoundedRect(x + 2, y + 6, w, h, 12);

  // Tezgah ön yüzü
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(x, y + 4, w, h, 12);

  // Tezgah üst tablası
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(x, y, w, h - 8, 10);

  // Ahşap kenar çizgisi
  g.lineStyle(2.5, PALETTE.outline, 0.9);
  g.strokeRoundedRect(x, y, w, h, 12);
}

/**
 * Tezgah üzerindeki kasa cihazını çizer.
 * Müşteri sipariş vermek için bekliyorsa vurgu halkası gösterir.
 */
export function drawRegister(
  g: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  hasOrderingCustomer: boolean,
): void {
  g.clear();

  if (hasOrderingCustomer) {
    g.lineStyle(3, PALETTE.gold, 0.95);
    g.strokeRoundedRect(centerX - 28, centerY - 26, 56, 52, 12);
  }

  // Kasa gövdesi
  g.fillStyle(PALETTE.registerBody, 1);
  g.fillRoundedRect(centerX - 20, centerY - 16, 40, 32, 7);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(centerX - 20, centerY - 16, 40, 32, 7);

  // Kasa ekranı
  g.fillStyle(hasOrderingCustomer ? PALETTE.success : PALETTE.registerScreen, 1);
  g.fillRoundedRect(centerX - 14, centerY - 11, 28, 12, 3);

  // Tuş takımı noktaları
  g.fillStyle(PALETTE.uiPanelBg, 0.85);
  for (let i = 0; i < 3; i += 1) {
    g.fillCircle(centerX - 8 + i * 8, centerY + 8, 2.2);
  }
}

