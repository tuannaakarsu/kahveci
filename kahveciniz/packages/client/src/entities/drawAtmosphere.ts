import type Phaser from "phaser";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

/**
 * F3: Ön Görünüm sıcak ışık katmanı (tek seferlik texture olarak önbelleklenir):
 * - Vitrin pencerelerinden vuran çapraz sabah güneş ışığı hüzmeleri
 * - Sarkıt lambalardan yayılan yumuşak altın ışık konileri
 * - Tezgah üstü/altı hafif derinlik gölgesi
 */
export function drawFrontAtmosphereOverlay(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;

  // Pencereden içeri vuran çapraz sabah güneş hüzmeleri
  g.fillStyle(PALETTE.sunbeam, 0.09);
  g.fillPoints(
    [
      { x: 64, y: 84 },
      { x: 256, y: 84 },
      { x: 396, y: 444 },
      { x: 180, y: 444 },
    ],
    true,
  );
  g.fillStyle(PALETTE.sunbeam, 0.07);
  g.fillPoints(
    [
      { x: 304, y: 84 },
      { x: 496, y: 84 },
      { x: 616, y: 444 },
      { x: 420, y: 444 },
    ],
    true,
  );

  // Sarkıt lambalardan katmanlı sıcak altın ışık hüzmeleri
  for (const lx of [180, 420, 738]) {
    g.fillStyle(PALETTE.lampGlow, 0.14);
    g.fillCircle(lx, 118, 42);
    g.fillStyle(PALETTE.lampGlow, 0.08);
    g.fillTriangle(lx - 86, 310, lx + 86, 310, lx, 108);
    g.fillStyle(PALETTE.lampGlow, 0.05);
    g.fillTriangle(lx - 130, 420, lx + 130, 420, lx, 108);
  }

  // Tavan ve tezgah altı hafif gölge bantları
  g.fillStyle(PALETTE.vignette, 0.1);
  g.fillRect(0, 68, w, 18);
  g.fillStyle(PALETTE.vignette, 0.12);
  g.fillRect(0, 540, w, 12);
}

/**
 * F3: Arka Görünüm sıcak ışık ve derinlik gölgeleri (tek seferlik texture):
 * - Endüstriyel sarkıt ve ray spot ışıkları
 * - Rafların ve tezgah kenarının alt gölgeleri
 */
export function drawBackAtmosphereOverlay(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;

  // Sarkıt & spot ışık hüzmeleri
  for (const lx of [210, 480, 820]) {
    g.fillStyle(PALETTE.lampGlow, 0.15);
    g.fillCircle(lx, 124, 44);
    g.fillStyle(PALETTE.lampGlow, 0.08);
    g.fillTriangle(lx - 96, 340, lx + 96, 340, lx, 114);
  }

  // Askılı rafların altına düşen hafif duvar gölgesi
  g.fillStyle(PALETTE.vignette, 0.1);
  g.fillRect(54, 232, 236, 12);
  g.fillRect(316, 232, 206, 12);

  // Tezgah altı derinlik gölgesi
  g.fillStyle(PALETTE.vignette, 0.12);
  g.fillRect(0, 540, w, 14);
}

/**
 * F3: Ekran kenarlarına yumuşak, sıcak kafe vinyeti (tek seferlik scrollFactor=0 texture).
 */
export function drawVignetteOverlay(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;
  const h = LAYOUT_METRICS.gameHeight;

  const bands = [
    { size: 48, alpha: 0.04 },
    { size: 28, alpha: 0.06 },
    { size: 14, alpha: 0.09 },
  ];

  for (const b of bands) {
    g.fillStyle(PALETTE.vignette, b.alpha);
    // Üst, alt, sol, sağ kenar çerçeveleri
    g.fillRect(0, 0, w, b.size);
    g.fillRect(0, h - b.size, w, b.size);
    g.fillRect(0, b.size, b.size, h - b.size * 2);
    g.fillRect(w - b.size, b.size, b.size, h - b.size * 2);
  }
}

