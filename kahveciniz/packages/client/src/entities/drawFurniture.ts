import type Phaser from "phaser";
import { ECONOMY_DATA } from "@kahveciniz/shared";
import { PALETTE } from "../theme/palette.js";

/**
 * Kafe grid zeminini, dış duvar çerçevesini ve giriş paspasını çizer.
 */
export function drawCafeFloorAndWalls(
  g: Phaser.GameObjects.Graphics,
  offsetX: number,
  offsetY: number,
): void {
  const { cols, rows, tileSize } = ECONOMY_DATA.cafeGrid;
  const totalW = cols * tileSize;
  const totalH = rows * tileSize;

  // Dış duvar çerçevesi
  g.fillStyle(PALETTE.wallOuter, 1);
  g.fillRoundedRect(offsetX - 14, offsetY - 14, totalW + 28, totalH + 28, 18);

  // İç duvar üst şeridi
  g.fillStyle(PALETTE.wallInner, 1);
  g.fillRoundedRect(offsetX - 4, offsetY - 4, totalW + 8, totalH + 8, 12);

  // Dama desenli sıcak zemin karoları
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const isEven = (row + col) % 2 === 0;
      g.fillStyle(isEven ? PALETTE.floorLight : PALETTE.floorDark, 1);
      g.fillRect(offsetX + col * tileSize, offsetY + row * tileSize, tileSize, tileSize);
    }
  }

  // Hafif grid çizgileri
  g.lineStyle(1, PALETTE.floorGridLine, 0.55);
  for (let col = 0; col <= cols; col += 1) {
    const x = offsetX + col * tileSize;
    g.lineBetween(x, offsetY, x, offsetY + totalH);
  }
  for (let row = 0; row <= rows; row += 1) {
    const y = offsetY + row * tileSize;
    g.lineBetween(offsetX, y, offsetX + totalW, y);
  }

  // Kapı ve paspas (alt duvar)
  const door = ECONOMY_DATA.layout.doorTile;
  const doorX = offsetX + door.x * tileSize;
  const doorY = offsetY + (rows - 1) * tileSize;

  g.fillStyle(PALETTE.doorMat, 1);
  g.fillRoundedRect(doorX + 6, doorY + tileSize - 26, tileSize - 12, 22, 6);
  g.lineStyle(2, PALETTE.outline, 0.7);
  g.strokeRoundedRect(doorX + 6, doorY + tileSize - 26, tileSize - 12, 22, 6);

  // Kapı eşiği
  g.fillStyle(PALETTE.doorFrame, 1);
  g.fillRoundedRect(doorX + 2, offsetY + totalH - 4, tileSize - 4, 14, 4);
}

/**
 * Tek bir kafe masasını ve yanlarındaki sandalyeleri çizer.
 */
export function drawTable(
  g: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  seats: number,
): void {
  // Sandalyeler (sol ve sağ)
  const chairOffsets = seats >= 2 ? [-42, 42] : [-42];
  for (const dx of chairOffsets) {
    g.fillStyle(PALETTE.shadow, 0.16);
    g.fillCircle(centerX + dx, centerY + 6, 15);

    g.fillStyle(PALETTE.chairSeat, 1);
    g.fillRoundedRect(centerX + dx - 14, centerY - 14, 28, 28, 9);
    g.lineStyle(2, PALETTE.outline, 0.85);
    g.strokeRoundedRect(centerX + dx - 14, centerY - 14, 28, 28, 9);
  }

  // Masa gölgesi
  g.fillStyle(PALETTE.shadow, 0.18);
  g.fillRoundedRect(centerX - 30, centerY - 22, 60, 54, 14);

  // Masa gövdesi
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(centerX - 30, centerY - 26, 60, 52, 14);

  // Masa üst yüzeyi
  g.fillStyle(PALETTE.woodTop, 1);
  g.fillRoundedRect(centerX - 28, centerY - 28, 56, 48, 12);

  g.lineStyle(2.5, PALETTE.outline, 0.9);
  g.strokeRoundedRect(centerX - 28, centerY - 28, 56, 48, 12);
}

