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

/**
 * N0: Geniş ekranlar (iPhone 14 19.5:9, 21:9 vb.) için Ön Görünüm sol/sağ bleed (taşma) şeridi.
 * Tuğla duvar, tavan kirişi ve ön ahşap tezgahı kenarlara boşluksuz uzatır.
 */
export function drawFrontBleedStrip(g: Phaser.GameObjects.Graphics, stripW: number): void {
  const h = LAYOUT_METRICS.gameHeight;
  const counterY = 444;

  // Terakota tuğla duvar devamı
  g.fillStyle(PALETTE.brickBase, 1);
  g.fillRect(0, 0, stripW, counterY);
  for (let row = 0; row < 22; row += 1) {
    const by = row * 21;
    const off = row % 2 === 0 ? 18 : 36;
    for (let bx = 0; bx < stripW; bx += 42) {
      g.fillStyle((row + Math.floor(bx / 42)) % 3 === 0 ? PALETTE.brickAlt : PALETTE.brickHighlight, 0.45);
      g.fillRect(bx + 1, by + 1, 40, 19);
      g.lineStyle(1.2, PALETTE.brickMortar, 0.6);
      g.lineBetween(bx + (off % 42), by, bx + (off % 42), by + 21);
    }
    g.lineStyle(1.2, PALETTE.brickMortar, 0.6);
    g.lineBetween(0, by, stripW, by);
  }

  // Tavan kirişi devamı
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, 68, stripW, 12);

  // Ön ahşap tezgah devamı
  g.fillStyle(PALETTE.woodTop, 1);
  g.fillRect(0, counterY, stripW, 96);
  g.fillStyle(PALETTE.woodHighlight, 0.45);
  g.fillRect(0, counterY + 2, stripW, 8);
  g.lineStyle(1.5, PALETTE.woodMain, 0.45);
  g.lineBetween(0, counterY + 24, stripW, counterY + 24);
  g.lineBetween(0, counterY + 56, stripW, counterY + 56);
  g.lineBetween(0, counterY + 82, stripW, counterY + 82);
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(0, counterY + 96, stripW, 18);
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, counterY + 114, stripW, h - (counterY + 114));
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.lineBetween(0, counterY, stripW, counterY);
  g.lineBetween(0, counterY + 96, stripW, counterY + 96);
}

/**
 * N0: Geniş ekranlar için Depo / Arka Görünüm sol/sağ bleed (taşma) şeridi.
 */
export function drawBackBleedStrip(
  g: Phaser.GameObjects.Graphics,
  stripW: number,
  side: "left" | "right",
): void {
  const h = LAYOUT_METRICS.gameHeight;
  const counterY = 444;

  g.fillStyle(PALETTE.tileCream, 1);
  g.fillRect(0, 0, stripW, counterY);
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, 68, stripW, 14);
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(0, 82, stripW, 5);

  if (side === "left") {
    g.fillStyle(PALETTE.steelLight, 1);
    g.fillRect(0, counterY, stripW, 98);
    g.fillStyle(PALETTE.steelMid, 1);
    g.fillRect(0, counterY + 98, stripW, h - (counterY + 98));
  } else {
    g.fillStyle(PALETTE.woodTop, 1);
    g.fillRect(0, counterY, stripW, 98);
    g.fillStyle(PALETTE.woodMain, 1);
    g.fillRect(0, counterY + 98, stripW, 18);
    g.fillStyle(PALETTE.woodDark, 1);
    g.fillRect(0, counterY + 116, stripW, h - (counterY + 116));
  }
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.lineBetween(0, counterY, stripW, counterY);
}

