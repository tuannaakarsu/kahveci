import type Phaser from "phaser";
import { hexStringToNumber, PALETTE } from "../theme/palette.js";

/**
 * Oyuncu (barista) karakterini çizer: yuvarlak gövde, önlük, daire kafa ve elde kahve bardağı.
 */
export function drawPlayerCharacter(
  g: Phaser.GameObjects.Graphics,
  shirtColorHex: string,
  holdingRecipeId: string,
): void {
  g.clear();
  const shirtColor = hexStringToNumber(shirtColorHex, 0x2a9d8f);

  // Zemin gölgesi
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillEllipse(0, 18, 32, 12);

  // Gövde
  g.fillStyle(shirtColor, 1);
  g.fillRoundedRect(-14, -4, 28, 22, 10);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(-14, -4, 28, 22, 10);

  // Barista önlüğü
  g.fillStyle(PALETTE.apron, 1);
  g.fillRoundedRect(-9, 2, 18, 15, 5);
  g.lineStyle(1.5, PALETTE.outline, 0.7);
  g.strokeRoundedRect(-9, 2, 18, 15, 5);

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

