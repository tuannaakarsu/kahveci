import type Phaser from "phaser";
import { hexStringToNumber, PALETTE } from "../theme/palette.js";

/**
 * Oyuncu (barista) karakterini çizer: yuvarlak gövde, önlük, daire kafa ve elde kahve bardağı.
 */
export function drawPlayerCharacter(
  g: Phaser.GameObjects.Graphics,
  apronColorHex: string,
  holdingRecipeId: string,
): void {
  g.clear();
  const apronColor = hexStringToNumber(apronColorHex, 0x2a9d8f);

  // Zemin gölgesi
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillEllipse(0, 18, 32, 12);

  // Nötr krem gömlek gövdesi
  g.fillStyle(PALETTE.apron, 1);
  g.fillRoundedRect(-14, -4, 28, 22, 10);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(-14, -4, 28, 22, 10);

  // N1e: Oyuncunun seçtiği renkte barista önlüğü (askılarıyla birlikte)
  g.fillStyle(apronColor, 1);
  g.fillRoundedRect(-10, 0, 20, 17, 5);
  g.fillRect(-7, -3, 3, 5);
  g.fillRect(4, -3, 3, 5);
  g.lineStyle(1.6, PALETTE.outline, 0.85);
  g.strokeRoundedRect(-10, 0, 20, 17, 5);

  // Kafa
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(0, -14, 13);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeCircle(0, -14, 13);

  // Gözler
  g.fillStyle(PALETTE.outline, 1);
  g.fillCircle(-4, -15, 2);
  g.fillCircle(4, -15, 2);

  // Elde kahve varsa küçük bardak çiz
  if (holdingRecipeId !== "") {
    drawCoffeeCupIcon(g, 18, 2);
  }
}

/**
 * Küçük, yuvarlak köşeli kahve bardağı ikonu.
 */
export function drawCoffeeCupIcon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
): void {
  g.fillStyle(PALETTE.uiPanelBg, 1);
  g.fillRoundedRect(x - 6, y - 7, 12, 14, 3);
  g.fillStyle(PALETTE.coffeeLiquid, 1);
  g.fillRect(x - 5, y - 2, 10, 5);
  g.lineStyle(1.8, PALETTE.outline, 0.95);
  g.strokeRoundedRect(x - 6, y - 7, 12, 14, 3);
}

