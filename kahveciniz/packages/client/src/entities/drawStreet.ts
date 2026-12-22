import type Phaser from "phaser";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CAFE_WINDOW_RECT: WindowRect = {
  x: 416,
  y: 268,
  w: 176,
  h: 112,
};

export const CAFE_DOOR_RECT: WindowRect = {
  x: 344,
  y: 288,
  w: 58,
  h: 122,
};

/**
 * Sokak arka planını (gökyüzü, bulutlar, kaldırım, yol) çizer.
 */
export function drawStreetBackdrop(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;
  const h = LAYOUT_METRICS.gameHeight;

  // Sabah gökyüzü
  g.fillStyle(0xd8eef8, 1);
  g.fillRect(0, 0, w, 420);

  // Bulutlar
  drawCloud(g, 140, 118, 1);
  drawCloud(g, 480, 102, 1.15);
  drawCloud(g, 810, 126, 0.9);

  // Kaldırım
  g.fillStyle(0xe8dfd1, 1);
  g.fillRect(0, 410, w, 110);
  g.lineStyle(3, 0xcabaa5, 1);
  g.lineBetween(0, 410, w, 410);
  g.lineBetween(0, 520, w, 520);

  // Kaldırım taş çizgileri
  g.lineStyle(1.5, 0xd8cbb8, 0.9);
  for (let x = 0; x < w; x += 64) {
    g.lineBetween(x, 410, x, 520);
  }

  // Cadde (asfalt)
  g.fillStyle(0x525760, 1);
  g.fillRect(0, 520, w, h - 520);

  // Kesikli yol çizgileri
  g.fillStyle(0xf6efe6, 0.75);
  for (let x = 24; x < w; x += 90) {
    g.fillRoundedRect(x, 576, 48, 8, 4);
  }
}

function drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
  g.fillStyle(0xffffff, 0.85);
  g.fillCircle(x, y, 22 * scale);
  g.fillCircle(x - 20 * scale, y + 6 * scale, 16 * scale);
  g.fillCircle(x + 22 * scale, y + 5 * scale, 18 * scale);
}

/**
 * Soldaki Fırın, ortadaki Kahveciniz ve sağdaki Berber dükkan binalarını çizer.
 */
export function drawStreetShops(g: Phaser.GameObjects.Graphics): void {
  // 1) SOL: FIRIN
  drawBuildingBase(g, 44, 174, 244, 236, 0xf6e6cf, 0xd97757);
  // Fırın vitrin penceresi
  g.fillStyle(0xfff5e4, 1);
  g.fillRoundedRect(68, 268, 196, 110, 10);
  g.lineStyle(3, PALETTE.outline, 0.9);
  g.strokeRoundedRect(68, 268, 196, 110, 10);
  // Ekmek rafı
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(82, 344, 168, 10, 4);

  // 2) ORTA: KAHVECİNİZ
  drawBuildingBase(g, 316, 156, 316, 254, 0xf5e9da, PALETTE.uiButtonPrimary);
  // Çizgili tente
  for (let i = 0; i < 6; i += 1) {
    g.fillStyle(i % 2 === 0 ? PALETTE.uiButtonPrimary : PALETTE.uiPanelBg, 1);
    g.fillRoundedRect(314 + i * 53, 214, 53, 26, 6);
  }
  g.lineStyle(2.5, PALETTE.outline, 0.9);
  g.strokeRoundedRect(314, 214, 318, 26, 6);

  // Kafe Kapısı
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(CAFE_DOOR_RECT.x, CAFE_DOOR_RECT.y, CAFE_DOOR_RECT.w, CAFE_DOOR_RECT.h, 8);
  g.fillStyle(0xdbeafe, 0.85);
  g.fillRoundedRect(CAFE_DOOR_RECT.x + 8, CAFE_DOOR_RECT.y + 10, CAFE_DOOR_RECT.w - 16, 52, 5);
  g.fillStyle(PALETTE.gold, 1);
  g.fillCircle(CAFE_DOOR_RECT.x + CAFE_DOOR_RECT.w - 12, CAFE_DOOR_RECT.y + 78, 4);
  g.lineStyle(2.5, PALETTE.outline, 0.95);
  g.strokeRoundedRect(CAFE_DOOR_RECT.x, CAFE_DOOR_RECT.y, CAFE_DOOR_RECT.w, CAFE_DOOR_RECT.h, 8);

  // Kafe Vitrin Camı (Cam silme mini oyunu alanı)
  g.fillStyle(0xcbe8f6, 0.92);
  g.fillRoundedRect(CAFE_WINDOW_RECT.x, CAFE_WINDOW_RECT.y, CAFE_WINDOW_RECT.w, CAFE_WINDOW_RECT.h, 10);
  g.lineStyle(3.5, PALETTE.outline, 0.95);
  g.strokeRoundedRect(CAFE_WINDOW_RECT.x, CAFE_WINDOW_RECT.y, CAFE_WINDOW_RECT.w, CAFE_WINDOW_RECT.h, 10);

  // 3) SAĞ: BERBER
  drawBuildingBase(g, 660, 174, 256, 236, 0xe8eff5, 0x457b9d);
  // Berber vitrin penceresi
  g.fillStyle(0xf0f7fb, 1);
  g.fillRoundedRect(692, 268, 198, 110, 10);
  g.lineStyle(3, PALETTE.outline, 0.9);
  g.strokeRoundedRect(692, 268, 198, 110, 10);
}

function drawBuildingBase(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  wallColor: number,
  roofColor: number,
): void {
  // Bina gövdesi
  g.fillStyle(wallColor, 1);
  g.fillRoundedRect(x, y, w, h, 14);
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.strokeRoundedRect(x, y, w, h, 14);

  // Çatı / tabela şeridi
  g.fillStyle(roofColor, 1);
  g.fillRoundedRect(x - 4, y - 6, w + 8, 56, 12);
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.strokeRoundedRect(x - 4, y - 6, w + 8, 56, 12);
}

/**
 * Soldaki fırıncının ekmek dizme ve sağdaki berberin müşteri tıraş etme animasyonlarını çizer.
 */
export function drawNeighborActivities(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
): void {
  g.clear();
  const wave = Math.sin(timeSec * 3.2);
  const fastWave = Math.sin(timeSec * 6.5);

  // --- FIRINCI (Solda ekmek diziyor) ---
  const bx = 132;
  const by = 320;

  // Fırıncı gövde & önlük
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(bx - 13, by - 4, 26, 26, 8);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(bx - 13, by - 4, 26, 26, 8);

  // Kafa & aşçı şapkası
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(bx, by - 14, 11);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeCircle(bx, by - 14, 11);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(bx - 5, by - 26, 7);
  g.fillCircle(bx + 5, by - 26, 7);
  g.fillCircle(bx, by - 29, 8);

  // Hareketli ekmek dizen kol + tepsideki ekmek
  const loafX = bx + 28 + wave * 14;
  const loafY = by + 12 - Math.abs(wave) * 6;
  g.lineStyle(3.5, PALETTE.skin, 1);
  g.lineBetween(bx + 10, by + 4, loafX, loafY);

  // Dizilmiş ekmekler (rafta)
  for (let i = 0; i < 4; i += 1) {
    drawBreadLoaf(g, 102 + i * 36, 338);
  }
  // Fırıncının elindeki ekmek
  drawBreadLoaf(g, loafX, loafY);

  // --- BERBER (Sağda müşteri tıraş ediyor) ---
  // Dönen berber direği
  const poleX = 674;
  const poleY = 278;
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(poleX - 7, poleY, 14, 54, 6);
  const stripeOffset = (timeSec * 24) % 18;
  for (let sy = 0; sy < 46; sy += 18) {
    const yPos = poleY + 4 + ((sy + stripeOffset) % 44);
    g.fillStyle(0xe63946, 1);
    g.fillRect(poleX - 5, yPos, 10, 5);
    g.fillStyle(0x457b9d, 1);
    g.fillRect(poleX - 5, Math.min(poleY + 46, yPos + 7), 10, 4);
  }
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(poleX - 7, poleY, 14, 54, 6);

  // Berber koltuğunda oturan müşteri
  const cx = 772;
  const cy = 334;
  g.fillStyle(0x3b4252, 1);
  g.fillRoundedRect(cx - 18, cy + 8, 36, 20, 6);
  // Örtü (cape)
  g.fillStyle(0xf1faee, 1);
  g.fillRoundedRect(cx - 14, cy - 4, 28, 22, 8);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.strokeRoundedRect(cx - 14, cy - 4, 28, 22, 8);
  // Müşteri kafası
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(cx, cy - 14, 10);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeCircle(cx, cy - 14, 10);

  // Berber (müşterinin yanında makasla çalışıyor)
  const barberX = 824;
  const barberY = 324;
  g.fillStyle(0x457b9d, 1);
  g.fillRoundedRect(barberX - 12, barberY - 4, 24, 26, 8);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(barberX - 12, barberY - 4, 24, 26, 8);
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(barberX, barberY - 14, 11);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeCircle(barberX, barberY - 14, 11);

  // Makas kolu hareketi
  const handX = cx + 16 + wave * 5;
  const handY = cy - 16 + fastWave * 4;
  g.lineStyle(3.5, PALETTE.skin, 1);
  g.lineBetween(barberX - 10, barberY + 2, handX, handY);
  // Makas
  g.lineStyle(2, 0xcbd5e1, 1);
  g.lineBetween(handX, handY, handX - 9, handY - 4 - Math.abs(fastWave) * 3);
  g.lineBetween(handX, handY, handX - 9, handY + 3 + Math.abs(fastWave) * 3);
}

function drawBreadLoaf(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0xd99b52, 1);
  g.fillEllipse(x, y, 22, 12);
  g.lineStyle(1.5, PALETTE.outline, 0.85);
  g.strokeEllipse(x, y, 22, 12);
}

/**
 * Yoldan geçen basit arka plan NPC'si çizer.
 */
export function drawStreetWalker(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  shirtColor: number,
  bobOffset: number,
): void {
  // Gölge
  g.fillStyle(PALETTE.shadow, 0.18);
  g.fillEllipse(x, y + 16, 22, 8);

  const yy = y + bobOffset;
  g.fillStyle(shirtColor, 1);
  g.fillRoundedRect(x - 10, yy - 4, 20, 17, 7);
  g.lineStyle(1.8, PALETTE.outline, 0.9);
  g.strokeRoundedRect(x - 10, yy - 4, 20, 17, 7);

  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(x, yy - 13, 9.5);
  g.lineStyle(1.8, PALETTE.outline, 0.9);
  g.strokeCircle(x, yy - 13, 9.5);
}

