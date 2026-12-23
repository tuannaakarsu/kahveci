import type Phaser from "phaser";
import { VIEW_LAYOUT_DATA } from "@kahveciniz/shared";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

export const COUNTER_WINDOW_RECT = {
  x: 42,
  y: 78,
  w: 504,
  h: 222,
} as const;

export const COUNTER_METRICS = {
  counterTopY: VIEW_LAYOUT_DATA.mainView.counterTopY,
  registerX: VIEW_LAYOUT_DATA.mainView.register.x,
  registerY: VIEW_LAYOUT_DATA.mainView.register.y,
  serveTrayX: VIEW_LAYOUT_DATA.mainView.serveTray.x,
  serveTrayY: VIEW_LAYOUT_DATA.mainView.serveTray.y,
  frontTrashX: VIEW_LAYOUT_DATA.mainView.trashBin.x,
  frontTrashY: VIEW_LAYOUT_DATA.mainView.trashBin.y,
  ingredientsX: 726,
  ingredientsY: 486,
  seatTableX: VIEW_LAYOUT_DATA.mainView.seatTable.x,
  seatTableY: VIEW_LAYOUT_DATA.mainView.seatTable.y,
} as const;

export const COUNTER_EQUIPMENT_SLOTS: Record<string, { x: number; y: number }> = {
  filter_brewer: { x: 298, y: 464 },
  turkish_stove: { x: 384, y: 468 },
  espresso_machine: { x: 470, y: 464 },
  chocolate_machine: { x: 554, y: 466 },
  ice_machine: { x: 628, y: 464 },
  pastry_case: { x: 702, y: 468 },
};

/**
 * Vitrin camının arkasından görünen sokak manzarası:
 * - Gökyüzü, bulutlar, kaldırım
 * - Solda Fırın (ekmek dizen fırıncı)
 * - Sağda Berber (dönen direk + müşteri tıraş eden berber)
 * Mevcut StreetScene estetiğini tezgah arkası perspektifine uyarlar.
 */
export function drawWindowStreetBackground(
  g: Phaser.GameObjects.Graphics,
  timeSec: number,
): void {
  const { x, y, w, h } = COUNTER_WINDOW_RECT;
  const wave = Math.sin(timeSec * 3.2);
  const fastWave = Math.sin(timeSec * 6.5);

  // Sabah gökyüzü
  g.fillStyle(0xd8eef8, 1);
  g.fillRect(x, y, w, h);

  // Bulutlar
  const cloudDrift = (timeSec * 6) % (w + 120);
  drawSoftCloud(g, x + ((140 + cloudDrift) % (w - 40)), y + 34, 0.8);
  drawSoftCloud(g, x + ((520 + cloudDrift * 0.7) % (w - 40)), y + 28, 0.95);

  // Karşı kaldırım ve yol
  const sidewalkY = y + h - 46;
  g.fillStyle(0xe8dfd1, 1);
  g.fillRect(x, sidewalkY, w, 46);
  g.lineStyle(2, 0xcabaa5, 1);
  g.lineBetween(x, sidewalkY, x + w, sidewalkY);

  // --- SOL KARŞI DÜKKAN: FIRIN ---
  const bakX = x + 14;
  const bakY = y + 48;
  const bakW = 208;
  const bakH = sidewalkY - bakY;

  g.fillStyle(0xf6e6cf, 1);
  g.fillRoundedRect(bakX, bakY, bakW, bakH, 10);
  g.fillStyle(0xd97757, 1);
  g.fillRoundedRect(bakX - 4, bakY - 6, bakW + 8, 30, 8);
  g.lineStyle(2.2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(bakX, bakY, bakW, bakH, 10);

  // Fırın vitrini
  g.fillStyle(0xfff5e4, 1);
  g.fillRoundedRect(bakX + 14, bakY + 34, bakW - 28, bakH - 44, 8);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.strokeRoundedRect(bakX + 14, bakY + 34, bakW - 28, bakH - 44, 8);

  // Ekmek rafı & dizili ekmekler
  const shelfY = bakY + bakH - 26;
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(bakX + 22, shelfY, bakW - 44, 7, 3);
  for (let i = 0; i < 3; i += 1) {
    g.fillStyle(0xd99b52, 1);
    g.fillEllipse(bakX + 44 + i * 44, shelfY - 4, 20, 10);
    g.lineStyle(1.3, PALETTE.outline, 0.8);
    g.strokeEllipse(bakX + 44 + i * 44, shelfY - 4, 20, 10);
  }

  // Fırıncı (ekmek dizme animasyonu)
  const fx = bakX + 64;
  const fy = shelfY - 20;
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(fx - 10, fy - 2, 20, 20, 6);
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(fx, fy - 11, 8.5);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(fx - 4, fy - 20, 5.5);
  g.fillCircle(fx + 4, fy - 20, 5.5);
  g.fillCircle(fx, fy - 22, 6);
  const loafX = fx + 24 + wave * 12;
  const loafY = fy + 8 - Math.abs(wave) * 5;
  g.lineStyle(3, PALETTE.skin, 1);
  g.lineBetween(fx + 8, fy + 2, loafX, loafY);
  g.fillStyle(0xd99b52, 1);
  g.fillEllipse(loafX, loafY, 18, 9);

  // --- ORTA AĞAÇ ---
  drawStreetTree(g, x + w / 2, sidewalkY - 6);

  // --- SAĞ KARŞI DÜKKAN: BERBER ---
  const barW = 212;
  const barX = x + w - barW - 14;
  const barY = y + 48;
  const barH = sidewalkY - barY;

  g.fillStyle(0xe8eff5, 1);
  g.fillRoundedRect(barX, barY, barW, barH, 10);
  g.fillStyle(0x457b9d, 1);
  g.fillRoundedRect(barX - 4, barY - 6, barW + 8, 30, 8);
  g.lineStyle(2.2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(barX, barY, barW, barH, 10);

  // Berber vitrini
  g.fillStyle(0xf0f7fb, 1);
  g.fillRoundedRect(barX + 26, barY + 36, barW - 44, barH - 48, 8);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.strokeRoundedRect(barX + 26, barY + 36, barW - 44, barH - 48, 8);

  // Dönen berber direği
  const poleX = barX + 12;
  const poleY = barY + 42;
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(poleX - 5, poleY, 10, 42, 4);
  const stripeOff = (timeSec * 22) % 14;
  for (let sy = 0; sy < 34; sy += 14) {
    const yy = poleY + 3 + ((sy + stripeOff) % 34);
    g.fillStyle(0xe63946, 1);
    g.fillRect(poleX - 4, yy, 8, 4);
    g.fillStyle(0x457b9d, 1);
    g.fillRect(poleX - 4, Math.min(poleY + 36, yy + 5), 8, 3);
  }
  g.lineStyle(1.5, PALETTE.outline, 0.9);
  g.strokeRoundedRect(poleX - 5, poleY, 10, 42, 4);

  // Berber müşterisi & berber (tıraş animasyonu)
  const cx = barX + 104;
  const cy = barY + barH - 36;
  g.fillStyle(0x3b4252, 1);
  g.fillRoundedRect(cx - 14, cy + 6, 28, 16, 5);
  g.fillStyle(0xf1faee, 1);
  g.fillRoundedRect(cx - 11, cy - 3, 22, 18, 6);
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(cx, cy - 11, 8);

  const bbx = barX + 148;
  const bby = cy - 4;
  g.fillStyle(0x457b9d, 1);
  g.fillRoundedRect(bbx - 10, bby - 2, 20, 20, 6);
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(bbx, bby - 11, 8.5);
  const handX = cx + 13 + wave * 4;
  const handY = cy - 13 + fastWave * 3;
  g.lineStyle(3, PALETTE.skin, 1);
  g.lineBetween(bbx - 8, bby + 2, handX, handY);
  g.lineStyle(1.8, 0xcbd5e1, 1);
  g.lineBetween(handX, handY, handX - 8, handY - 3 - Math.abs(fastWave) * 2.5);
  g.lineBetween(handX, handY, handX - 8, handY + 2 + Math.abs(fastWave) * 2.5);
}

function drawSoftCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
  g.fillStyle(0xffffff, 0.85);
  g.fillCircle(x, y, 18 * scale);
  g.fillCircle(x - 16 * scale, y + 5 * scale, 13 * scale);
  g.fillCircle(x + 17 * scale, y + 4 * scale, 14 * scale);
}

function drawStreetTree(g: Phaser.GameObjects.Graphics, x: number, baseY: number): void {
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(x - 5, baseY - 26, 10, 26, 3);
  g.fillStyle(0x6b9e78, 1);
  g.fillCircle(x, baseY - 40, 20);
  g.fillCircle(x - 12, baseY - 32, 14);
  g.fillCircle(x + 12, baseY - 32, 14);
}

/**
 * Kafe iç duvar çerçevesini, büyük vitrin camı kasasını, sarkıt lambaları,
 * iç zemini ve arka oturma masasını çizer.
 */
export function drawCafeInteriorShell(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;
  const { x, y, w: winW, h: winH } = COUNTER_WINDOW_RECT;
  const counterY = COUNTER_METRICS.counterTopY;

  // Duvar çerçevesi (pencere dışı) + sağ iç duvar + sol/sağ tuğla sütunlar
  g.fillStyle(PALETTE.wallInner, 1);
  g.fillRect(0, 68, x, counterY - 68);
  g.fillRect(x + winW, 68, w - (x + winW), counterY - 68);
  g.fillRect(0, 68, w, y - 68);

  // Sol ve sağ terakota tuğla duvar şeritleri (Referans Görsel 2, F3 zengin doku)
  for (const bx of [0, w - 42]) {
    g.fillStyle(PALETTE.brickBase, 1);
    g.fillRect(bx, 68, 42, counterY - 68);
    for (let row = 0; row < 18; row += 1) {
      const by = 68 + row * 21;
      const off = row % 2 === 0 ? 14 : 26;
      // Alternatif koyu/açık tuğla blokları
      g.fillStyle((row + (bx > 0 ? 1 : 0)) % 3 === 0 ? PALETTE.brickAlt : PALETTE.brickHighlight, 0.55);
      g.fillRect(bx + 1, by + 1, off - 2, 19);
      if (row % 2 === 1) {
        g.fillStyle(PALETTE.brickAlt, 0.45);
        g.fillRect(bx + off + 1, by + 1, 40 - off, 19);
      }
      // Harç çizgileri
      g.lineStyle(1.2, PALETTE.brickMortar, 0.65);
      g.lineBetween(bx, by, bx + 42, by);
      g.lineBetween(bx + off, by, bx + off, by + 21);
    }
  }

  // Sağ iç duvarda Kara Tahta Menü (Referans Görsel 2)
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(590, 114, 294, 152, 8);
  g.lineStyle(1.5, PALETTE.woodHighlight, 0.45);
  g.lineBetween(596, 116, 878, 116);
  g.fillStyle(PALETTE.chalkboardBg, 1);
  g.fillRoundedRect(598, 122, 278, 136, 5);
  // Tebeşir dekoratif çizgiler & küçük fincan ikonu
  g.lineStyle(1.6, PALETTE.chalkText, 0.45);
  for (let i = 0; i < 4; i += 1) {
    const ly = 158 + i * 22;
    g.lineBetween(618, ly, 712, ly);
    g.lineBetween(764, ly, 856, ly);
  }
  g.fillStyle(PALETTE.chalkText, 0.55);
  g.fillRoundedRect(728, 170, 20, 18, 4);

  // İç kafe zemini (pencere altı -> tezgah üstü)
  g.fillStyle(PALETTE.floorLight, 1);
  g.fillRect(42, y + winH, w - 84, counterY - (y + winH));
  g.fillStyle(PALETTE.floorDark, 0.55);
  for (let row = 0; row < 3; row += 1) {
    const ry = y + winH + row * 48;
    for (let col = 0; col < 11; col += 1) {
      if ((row + col) % 2 === 0) {
        g.fillRect(42 + col * 80, ry, 80, 48);
      }
    }
  }

  // Deri Bank (sağ oturma alanı arkası, Referans Görsel 2, F3 minder vurgusu)
  g.fillStyle(PALETTE.leatherBase, 1);
  g.fillRoundedRect(566, 304, 344, 52, 10);
  g.fillStyle(PALETTE.leatherHighlight, 0.5);
  g.fillRoundedRect(574, 308, 328, 10, 5);
  g.fillStyle(PALETTE.leatherShadow, 1);
  g.fillRoundedRect(566, 344, 344, 20, 6);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.strokeRoundedRect(566, 304, 344, 52, 10);
  for (let dx = 624; dx <= 864; dx += 60) {
    g.lineBetween(dx, 308, dx, 352);
    g.fillStyle(PALETTE.leatherShadow, 0.75);
    g.fillCircle(dx - 30, 328, 3);
  }

  // Pencere ahşap çerçevesi ve dikey kayıtı
  g.lineStyle(8, PALETTE.woodDark, 1);
  g.strokeRoundedRect(x, y, winW, winH, 8);
  g.lineStyle(4, PALETTE.woodDark, 0.85);
  g.lineBetween(x + winW * 0.5, y, x + winW * 0.5, y + winH);

  // Pencere altı ahşap pervaz
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(x - 6, y + winH - 2, winW + 12, 12, 4);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.strokeRoundedRect(x - 6, y + winH - 2, winW + 12, 12, 4);

  // Tavan ahşap kirişi & sıcak sarkıt kafe lambaları + asılı saksılar
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, 68, w, 12);
  for (const lx of [180, 420, 738]) {
    g.lineStyle(2.5, PALETTE.outline, 0.9);
    g.lineBetween(lx, 74, lx, 98);
    g.fillStyle(PALETTE.woodDark, 1);
    g.fillRoundedRect(lx - 18, 96, 36, 14, 7);
    g.fillStyle(PALETTE.lampGlow, 1);
    g.fillEllipse(lx, 110, 22, 7);
  }
  // Asılı makrome bitkiler
  for (const px of [110, 310, 505]) {
    g.lineStyle(1.5, PALETTE.woodMain, 0.9);
    g.lineBetween(px, 78, px, 116);
    g.fillStyle(0x52b788, 1);
    g.fillCircle(px - 7, 118, 9);
    g.fillCircle(px + 7, 118, 9);
    g.fillCircle(px, 112, 10);
    g.fillStyle(0xc86d51, 1);
    g.fillRoundedRect(px - 9, 120, 18, 12, 4);
  }

  // Arka oturma masası (sağ tarafta derinlikli)
  const tx = COUNTER_METRICS.seatTableX;
  const ty = COUNTER_METRICS.seatTableY;
  g.fillStyle(PALETTE.shadow, 0.16);
  g.fillEllipse(tx, ty + 24, 118, 22);
  // Masa ayakları
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(tx - 32, ty, 8, 24);
  g.fillRect(tx + 24, ty, 8, 24);
  // Masa tablası
  g.fillStyle(PALETTE.woodTop, 1);
  g.fillRoundedRect(tx - 52, ty - 10, 104, 18, 8);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(tx - 52, ty - 10, 104, 18, 8);
}

/**
 * Ön plan ahşap tezgahını çizer.
 */
export function drawForegroundCounter(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;
  const h = LAYOUT_METRICS.gameHeight;
  const topY = COUNTER_METRICS.counterTopY;

  // Tezgah üst yüzeyi (baristanın çalışma alanı, F3 sıcak meşe vurgusu)
  g.fillStyle(PALETTE.woodTop, 1);
  g.fillRect(0, topY, w, 96);
  g.fillStyle(PALETTE.woodHighlight, 0.45);
  g.fillRect(0, topY + 2, w, 8);

  // Ahşap damar ve tahta birleşim çizgileri
  g.lineStyle(1.5, PALETTE.woodMain, 0.45);
  g.lineBetween(0, topY + 24, w, topY + 24);
  g.lineBetween(0, topY + 56, w, topY + 56);
  g.lineBetween(0, topY + 82, w, topY + 82);
  g.lineStyle(1, PALETTE.woodHighlight, 0.35);
  g.lineBetween(0, topY + 26, w, topY + 26);
  g.lineBetween(0, topY + 58, w, topY + 58);

  // Tezgah ön kalın kenarı
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(0, topY + 96, w, 18);
  g.fillStyle(PALETTE.woodHighlight, 0.25);
  g.fillRect(0, topY + 96, w, 4);
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, topY + 114, w, h - (topY + 114));

  // Üst kenar çizgisi
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.lineBetween(0, topY, w, topY);
  g.lineBetween(0, topY + 96, w, topY + 96);

  // Servis altlığı (coaster / tepsi + zarif kahve çekirdeği amblemi)
  const sx = COUNTER_METRICS.serveTrayX;
  const sy = COUNTER_METRICS.serveTrayY;
  g.fillStyle(PALETTE.woodDark, 0.62);
  g.fillRoundedRect(sx - 34, sy - 20, 68, 40, 10);
  g.lineStyle(2, PALETTE.outline, 0.75);
  g.strokeRoundedRect(sx - 34, sy - 20, 68, 40, 10);
  g.lineStyle(1.2, PALETTE.gold, 0.45);
  g.strokeRoundedRect(sx - 28, sy - 14, 56, 28, 7);
  g.fillStyle(PALETTE.coffeeLiquid, 0.4);
  g.fillEllipse(sx, sy, 14, 9);
}

/**
 * Tezgah üzerindeki detaylı POS kasasını çizer.
 */
export function drawDetailedRegister(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  hasOrderingCustomer: boolean,
): void {
  g.clear();

  if (hasOrderingCustomer) {
    g.lineStyle(3.5, PALETTE.gold, 0.95);
    g.strokeRoundedRect(cx - 56, cy - 42, 112, 84, 14);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillRoundedRect(cx - 46, cy + 20, 92, 18, 6);

  // Kasa çekmecesi (alt taban)
  g.fillStyle(PALETTE.registerBody, 1);
  g.fillRoundedRect(cx - 48, cy + 4, 96, 28, 7);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 48, cy + 4, 96, 28, 7);
  // Çekmece kilidi
  g.fillStyle(PALETTE.gold, 1);
  g.fillCircle(cx, cy + 18, 3);

  // Fiş kağıdı rulosu (sağ üst)
  g.fillStyle(0xfffdf9, 1);
  g.fillRoundedRect(cx + 18, cy - 38, 20, 22, 3);
  g.lineStyle(1.5, PALETTE.outline, 0.85);
  g.strokeRoundedRect(cx + 18, cy - 38, 20, 22, 3);
  g.lineStyle(1, PALETTE.outline, 0.4);
  g.lineBetween(cx + 22, cy - 32, cx + 34, cy - 32);
  g.lineBetween(cx + 22, cy - 26, cx + 34, cy - 26);

  // Ekran gövdesi
  g.fillStyle(0x2e3440, 1);
  g.fillRoundedRect(cx - 42, cy - 32, 62, 40, 7);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 42, cy - 32, 62, 40, 7);

  // Ekran içi
  g.fillStyle(hasOrderingCustomer ? PALETTE.success : PALETTE.registerScreen, 1);
  g.fillRoundedRect(cx - 36, cy - 26, 50, 24, 4);

  // Tuş noktaları
  g.fillStyle(PALETTE.uiPanelBg, 0.85);
  for (let i = 0; i < 4; i += 1) {
    g.fillRoundedRect(cx - 34 + i * 12, cy + 1, 8, 4, 1);
  }
}

/**
 * M3: Tezgah üzerindeki satın alınmış ekipmanları basit, sevimli düz renkli stilde çizer.
 */
export function drawSimpleCounterEquipment(
  g: Phaser.GameObjects.Graphics,
  equipmentId: string,
  cx: number,
  cy: number,
  status: "idle" | "brewing" | "ready",
  progressRatio: number,
): void {
  g.clear();
  const clamped = Math.max(0, Math.min(1, progressRatio));

  if (status === "ready") {
    g.lineStyle(3.5, PALETTE.success, 1);
    g.strokeRoundedRect(cx - 42, cy - 42, 84, 82, 12);
  } else if (status === "brewing") {
    g.lineStyle(2.5, PALETTE.warning, 0.95);
    g.strokeRoundedRect(cx - 40, cy - 40, 80, 78, 12);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.2);
  g.fillRoundedRect(cx - 34, cy + 28, 68, 10, 4);

  if (equipmentId === "espresso_machine") {
    // Espresso makinesi: koyu gövde + üst metal + portafilter kolu
    g.fillStyle(0x3b4252, 1);
    g.fillRoundedRect(cx - 34, cy - 34, 68, 66, 10);
    g.fillStyle(0x94a3b8, 1);
    g.fillRoundedRect(cx - 30, cy - 30, 60, 14, 5);
    // Portafilter
    g.fillStyle(PALETTE.woodDark, 1);
    g.fillRoundedRect(cx - 30, cy - 6, 28, 6, 3);
    // Fincan
    g.fillStyle(0xfffdf9, 1);
    g.fillRoundedRect(cx - 10, cy + 8, 22, 18, 4);
    if (status !== "idle") {
      const fh = Math.max(2, Math.round(13 * (status === "ready" ? 1 : clamped)));
      g.fillStyle(PALETTE.coffeeLiquid, 1);
      g.fillRect(cx - 8, cy + 24 - fh, 18, fh);
    }
    g.lineStyle(2, PALETTE.outline, 0.95);
    g.strokeRoundedRect(cx - 34, cy - 34, 68, 66, 10);
  } else if (equipmentId === "ice_machine") {
    // Buz makinesi: soğuk mavi/gri gövde + buz haznesi
    g.fillStyle(0x64748b, 1);
    g.fillRoundedRect(cx - 32, cy - 34, 64, 66, 10);
    g.fillStyle(0xbae6fd, 0.95);
    g.fillRoundedRect(cx - 22, cy - 16, 44, 34, 6);
    // Buz küpleri
    g.fillStyle(0xe0f2fe, 1);
    g.fillRoundedRect(cx - 14, cy - 6, 11, 11, 2);
    g.fillRoundedRect(cx + 2, cy - 10, 12, 12, 2);
    g.fillRoundedRect(cx - 4, cy + 2, 11, 11, 2);
    g.lineStyle(2, PALETTE.outline, 0.95);
    g.strokeRoundedRect(cx - 32, cy - 34, 64, 66, 10);
  } else if (equipmentId === "pastry_case") {
    // Pasta vitrini: ahşap taban + cam kubbe + kruvasanlar
    g.fillStyle(PALETTE.woodDark, 1);
    g.fillRoundedRect(cx - 34, cy + 12, 68, 20, 6);
    g.fillStyle(0xdbeafe, 0.65);
    g.fillRoundedRect(cx - 30, cy - 24, 60, 38, 12);
    // Kruvasanlar
    g.fillStyle(0xd99b52, 1);
    g.fillEllipse(cx - 11, cy + 2, 18, 10);
    g.fillEllipse(cx + 12, cy + 2, 18, 10);
    g.lineStyle(2, PALETTE.outline, 0.95);
    g.strokeRoundedRect(cx - 30, cy - 24, 60, 38, 12);
    g.strokeRoundedRect(cx - 34, cy + 12, 68, 20, 6);
  } else {
    // Varsayılan: Filtre kahve makinesi
    g.fillStyle(PALETTE.machineBody, 1);
    g.fillRoundedRect(cx - 30, cy - 34, 60, 66, 10);
    g.fillStyle(PALETTE.machineAccent, 1);
    g.fillRoundedRect(cx - 26, cy - 30, 52, 14, 5);
    // Cam karaf
    g.fillStyle(PALETTE.carafeGlass, 0.92);
    g.fillRoundedRect(cx - 16, cy - 6, 32, 30, 6);
    const fillRatio = status === "ready" ? 1 : status === "brewing" ? clamped : 0.12;
    const liqH = Math.max(3, Math.round(24 * fillRatio));
    g.fillStyle(PALETTE.coffeeLiquid, 1);
    g.fillRoundedRect(cx - 13, cy + 22 - liqH, 26, liqH, 4);
    g.lineStyle(2, PALETTE.outline, 0.95);
    g.strokeRoundedRect(cx - 30, cy - 34, 60, 66, 10);
  }

  // Durum ışığı
  const ledColor =
    status === "ready" ? PALETTE.success : status === "brewing" ? PALETTE.warning : 0x94a3b8;
  g.fillStyle(ledColor, 1);
  g.fillCircle(cx + 20, cy - 22, 4);

  // Demleme ilerleme çubuğu
  if (status === "brewing") {
    const bw = 64;
    const bh = 8;
    const bx = cx - bw / 2;
    const by = cy - 48;
    g.fillStyle(PALETTE.outline, 0.85);
    g.fillRoundedRect(bx, by, bw, bh, 4);
    g.fillStyle(PALETTE.warning, 1);
    g.fillRoundedRect(bx + 1, by + 1, Math.max(3, (bw - 2) * clamped), bh - 2, 3);
  }
}

/**
 * Tezgahın sağındaki stok raflarını mevcut stok adetine göre çizer.
 * Stok azaldıkça raf görsel olarak eksilir; 0 olunca boş raf görünür.
 */
export function drawStockShelves(
  g: Phaser.GameObjects.Graphics,
  inventory: Map<string, number>,
): void {
  g.clear();
  const bx = COUNTER_METRICS.ingredientsX;
  const by = COUNTER_METRICS.ingredientsY;

  // Raf tabanı
  g.fillStyle(PALETTE.woodDark, 0.45);
  g.fillRoundedRect(bx - 26, by + 22, 214, 12, 5);

  const beans = inventory.get("coffee_beans") ?? 0;
  const milk = inventory.get("milk") ?? 0;
  const cups = inventory.get("cup") ?? 0;
  const ice = inventory.get("ice") ?? 0;

  // 1) KAHVE ÇEKİRDEĞİ RAF SLOTU (jüt dikişli çuval + kavrulmuş çekirdekler)
  drawShelfSlotBase(g, bx, by, beans === 0);
  if (beans > 0) {
    const h = beans >= 6 ? 44 : beans >= 3 ? 32 : 22;
    g.fillStyle(0xc49a6c, 1);
    g.fillRoundedRect(bx - 20, by + 22 - h, 40, h, 9);
    // Jüt dikiş çizgileri ve kahve çekirdeği damgası
    g.lineStyle(1.2, 0x8d6338, 0.7);
    g.lineBetween(bx - 16, by + 22 - h + 12, bx + 16, by + 22 - h + 12);
    g.fillStyle(0x5c3317, 0.65);
    g.fillEllipse(bx, by + 10, 12, 8);
    g.lineStyle(1.8, PALETTE.outline, 0.9);
    g.strokeRoundedRect(bx - 20, by + 22 - h, 40, h, 9);
    g.fillStyle(0x4a2c18, 1);
    g.fillEllipse(bx, by + 25 - h, 30, 10);
    g.fillStyle(0x7c4a26, 1);
    g.fillEllipse(bx - 6, by + 24 - h, 6, 4);
    g.fillEllipse(bx + 5, by + 25 - h, 6, 4);
  }

  // 2) SÜT RAF SLOTU (kapaklı süt kartonu + mavi dalga şeridi)
  const mx = bx + 54;
  drawShelfSlotBase(g, mx, by, milk === 0);
  if (milk > 0) {
    const count = milk >= 5 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const ox = mx - (count === 2 ? 8 : 0) + i * 16;
      g.fillStyle(0xfffdf9, 1);
      g.fillRoundedRect(ox - 10, by - 14, 20, 36, 3);
      g.fillStyle(0x60a5fa, 1);
      g.fillTriangle(ox - 10, by - 14, ox + 10, by - 14, ox, by - 24);
      g.fillRect(ox - 10, by - 2, 20, 10);
      // Kapak & damla
      g.fillStyle(0x2563eb, 1);
      g.fillRoundedRect(ox - 3, by - 26, 6, 4, 1);
      g.fillStyle(0xfffdf9, 0.9);
      g.fillCircle(ox, by + 3, 2.5);
      g.lineStyle(1.6, PALETTE.outline, 0.9);
      g.strokeRoundedRect(ox - 10, by - 14, 20, 36, 3);
    }
  }

  // 3) BARDAK RAF SLOTU (ağız kenarlı, kraft kılıflı kule)
  const cx = bx + 108;
  drawShelfSlotBase(g, cx, by, cups === 0);
  if (cups > 0) {
    const stack = cups >= 8 ? 3 : cups >= 4 ? 2 : 1;
    for (let i = 0; i < stack; i += 1) {
      const cy = by + 10 - i * 12;
      g.fillStyle(0xfff8ee, 1);
      g.fillRoundedRect(cx - 12, cy - 8, 24, 18, 4);
      g.fillStyle(0xd99b52, 1);
      g.fillRect(cx - 11, cy - 1, 22, 7);
      g.fillStyle(0x5c3317, 0.75);
      g.fillCircle(cx, cy + 2, 2.4);
      g.fillStyle(0xfffdf9, 1);
      g.fillRoundedRect(cx - 13, cy - 10, 26, 3, 1);
      g.lineStyle(1.6, PALETTE.outline, 0.9);
      g.strokeRoundedRect(cx - 12, cy - 8, 24, 18, 4);
    }
  }

  // 4) BUZ RAF SLOTU (metal kulplu kova + parlayan buz küpleri)
  const ix = bx + 162;
  drawShelfSlotBase(g, ix, by, ice === 0);
  if (ice > 0) {
    g.lineStyle(2, 0x64748b, 0.9);
    g.strokeCircle(ix, by - 8, 17);
    g.fillStyle(0x94a3b8, 1);
    g.fillRoundedRect(ix - 18, by - 8, 36, 30, 6);
    g.fillStyle(0xcbd5e1, 0.45);
    g.fillRect(ix - 14, by - 4, 7, 22);
    const cubes = ice >= 5 ? 3 : ice >= 2 ? 2 : 1;
    g.fillStyle(0xdbeafe, 0.95);
    for (let i = 0; i < cubes; i += 1) {
      g.fillRoundedRect(ix - 13 + i * 9, by - 18 + (i % 2) * 3, 10, 10, 2);
      g.fillStyle(0xffffff, 0.75);
      g.fillRect(ix - 11 + i * 9, by - 16 + (i % 2) * 3, 3, 3);
      g.fillStyle(0xdbeafe, 0.95);
    }
    g.lineStyle(1.8, PALETTE.outline, 0.9);
    g.strokeRoundedRect(ix - 18, by - 8, 36, 30, 6);
  }
}

function drawShelfSlotBase(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  by: number,
  isEmpty: boolean,
): void {
  if (!isEmpty) {
    return;
  }
  g.lineStyle(2, PALETTE.danger, 0.75);
  g.strokeRoundedRect(cx - 20, by - 16, 40, 38, 6);
}

/**
 * Oyuncunun elinde hazır kahve varsa tezgah servis tepsisinde buharlı büyük bardak çizer.
 */
export function drawHeldCupOnTray(
  g: Phaser.GameObjects.Graphics,
  holdingRecipeId: string,
  timeSec: number,
): void {
  g.clear();
  if (holdingRecipeId === "") {
    return;
  }

  const x = COUNTER_METRICS.serveTrayX;
  const y = COUNTER_METRICS.serveTrayY - 12;

  // Buhar kıvrımları
  g.lineStyle(2.2, 0xffffff, 0.72);
  for (let i = -1; i <= 1; i += 2) {
    const sway = Math.sin(timeSec * 4 + i) * 4;
    g.lineBetween(x + i * 7, y - 22, x + i * 7 + sway, y - 36);
  }

  // Bardak gövdesi
  g.fillStyle(0xfffdf9, 1);
  g.fillRoundedRect(x - 14, y - 16, 28, 32, 6);
  // Kahve karton kılıfı
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(x - 13, y - 4, 26, 12);
  // Kapak
  g.fillStyle(PALETTE.outline, 1);
  g.fillRoundedRect(x - 16, y - 20, 32, 7, 3);

  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(x - 14, y - 16, 28, 32, 6);
}

/**
 * F1: Pedallı çöp kutusu çizimi (kapak açılma animasyonu ve elde ürün varken hafif vurgu).
 */
export function drawTrashBin(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  lidOpenRatio: number,
  highlight: boolean,
): void {
  g.clear();

  if (highlight) {
    g.lineStyle(2.8, PALETTE.danger, 0.85);
    g.strokeRoundedRect(cx - 26, cy - 28, 52, 56, 12);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.24);
  g.fillEllipse(cx, cy + 24, 42, 10);

  // Kova gövdesi
  g.fillStyle(0x8d99ae, 1);
  g.fillRoundedRect(cx - 18, cy - 12, 36, 34, 7);
  g.fillStyle(0x6c757d, 0.45);
  g.fillRect(cx + 4, cy - 10, 12, 30);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 18, cy - 12, 36, 34, 7);

  // Alt pedal
  g.fillStyle(0x2b2d42, 1);
  g.fillRoundedRect(cx - 8, cy + 19, 16, 5, 2);

  // Kapak (lidOpenRatio 0..1 ile yukarı hafifçe açılır)
  const liftY = lidOpenRatio * 10;
  g.fillStyle(0x6c757d, 1);
  g.fillRoundedRect(cx - 20, cy - 20 - liftY, 40, 10, 5);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 20, cy - 20 - liftY, 40, 10, 5);

  // Atma animasyonunda düşen küçük parçacık
  if (lidOpenRatio > 0.15) {
    const dropY = cy - 24 + (1 - lidOpenRatio) * 18;
    g.fillStyle(PALETTE.woodMain, lidOpenRatio);
    g.fillCircle(cx, dropY, 4.5);
  }
}

