import type Phaser from "phaser";
import { VIEW_LAYOUT_DATA } from "@kahveciniz/shared";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

// N0: Geniş telefonlarda (19.5:9 - 21:9) ön görünüm ile depo arasında taşma olmaması için bleed boşluğu bırakılır
export const BACK_VIEW_OFFSET_X =
  VIEW_LAYOUT_DATA.viewport.safeWidth + VIEW_LAYOUT_DATA.viewport.bleedX * 2;

export const BACK_METRICS = {
  sinkX: BACK_VIEW_OFFSET_X + VIEW_LAYOUT_DATA.storageView.sink.x,
  sinkY: VIEW_LAYOUT_DATA.storageView.sink.y,
  trashX: BACK_VIEW_OFFSET_X + VIEW_LAYOUT_DATA.storageView.trashBin.x,
  trashY: VIEW_LAYOUT_DATA.storageView.trashBin.y,
  shelfStartX: BACK_VIEW_OFFSET_X + VIEW_LAYOUT_DATA.storageView.shelfStart.x,
  shelfY: VIEW_LAYOUT_DATA.storageView.shelfStart.y,
  trayX: BACK_VIEW_OFFSET_X + VIEW_LAYOUT_DATA.storageView.tray.x,
  trayY: VIEW_LAYOUT_DATA.storageView.tray.y,
} as const;

export const BACK_EQUIPMENT_SLOTS: Record<string, { x: number; y: number }> = {
  filter_brewer: { x: BACK_VIEW_OFFSET_X + 374, y: 472 },
  turkish_stove: { x: BACK_VIEW_OFFSET_X + 468, y: 476 },
  espresso_machine: { x: BACK_VIEW_OFFSET_X + 566, y: 470 },
  chocolate_machine: { x: BACK_VIEW_OFFSET_X + 664, y: 472 },
  ice_machine: { x: BACK_VIEW_OFFSET_X + 762, y: 470 },
};

/**
 * Referans Görsel 1'e uygun Arka Bar / Mutfak görünümünün statik kabuğunu çizer:
 * - Krem fayans arka duvar, ahşap tavan kirişleri, endüstriyel sarkıt lambalar
 * - Askılı çelik-ahşap raflar, mikser/fırın/mikrodalga, bez askısı, mantar pano, buzdolabı
 * - Paslanmaz çelik lavabo + bulaşık süzgeci + alt dolaplar ve ahşap çalışma barı
 */
export function drawBackViewStaticShell(g: Phaser.GameObjects.Graphics): void {
  const w = LAYOUT_METRICS.gameWidth;
  const h = LAYOUT_METRICS.gameHeight;
  const topY = 68;
  const counterY = 444;

  // Krem duvar & alt fayans bölgesi (F3 palet & seramik parıltı)
  g.fillStyle(PALETTE.tileCream, 1);
  g.fillRect(0, topY, w, counterY - topY);

  // Fayans backsplash (y: 232..372)
  g.fillStyle(PALETTE.tileBacksplash, 1);
  g.fillRect(0, 232, 560, 140);
  // Hafif seramik üst parlaklıkları
  g.fillStyle(PALETTE.tileHighlight, 0.4);
  for (let ty = 234; ty < 370; ty += 24) {
    for (let tx = 2; tx < 556; tx += 28) {
      g.fillRect(tx, ty, 22, 3);
    }
  }
  g.lineStyle(1, PALETTE.tileGrout, 0.8);
  for (let x = 0; x <= 560; x += 28) {
    g.lineBetween(x, 232, x, 372);
  }
  for (let y = 232; y <= 372; y += 24) {
    g.lineBetween(0, y, 560, y);
  }

  // Tavan ahşap kirişleri
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(0, topY, w, 14);
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(0, topY + 14, w, 5);

  // Endüstriyel sarkıt lambalar (ışık konileri F3 atmosfer katmanında)
  for (const lx of [210, 480, 820]) {
    g.lineStyle(2.5, PALETTE.outline, 0.9);
    g.lineBetween(lx, topY + 14, lx, topY + 34);
    g.fillStyle(PALETTE.industrialDark, 1);
    g.fillRoundedRect(lx - 24, topY + 32, 48, 16, 8);
    g.fillStyle(PALETTE.lampGlow, 1);
    g.fillEllipse(lx, topY + 48, 26, 7);
  }

  // Askılı çelik-ahşap stok rafları (sol üst & orta üst)
  drawHangingShelf(g, 52, 114, 240, 118);
  drawHangingShelf(g, 314, 114, 210, 118);

  // Arka hazırlık tezgahı (y: 356..444, x: 0..560)
  g.fillStyle(PALETTE.steelLight, 1);
  g.fillRect(0, 356, 560, 22);
  g.fillStyle(PALETTE.steelMid, 1);
  g.fillRect(0, 378, 560, 66);
  g.lineStyle(2, PALETTE.outline, 0.85);
  g.lineBetween(0, 356, 560, 356);

  // Mikser / Blender (x: 242)
  g.fillStyle(0x334155, 1);
  g.fillRoundedRect(228, 336, 28, 20, 4);
  g.fillStyle(0xdbeafe, 0.85);
  g.fillRoundedRect(231, 304, 22, 32, 5);
  g.lineStyle(1.8, PALETTE.outline, 0.9);
  g.strokeRoundedRect(231, 304, 22, 32, 5);

  // Mini Fırın (x: 318)
  g.fillStyle(0xb0b8c1, 1);
  g.fillRoundedRect(278, 312, 74, 44, 6);
  g.fillStyle(0x3b2a22, 0.85);
  g.fillRoundedRect(286, 320, 46, 26, 4);
  g.fillStyle(PALETTE.gold, 0.35);
  g.fillRect(288, 328, 42, 14);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(278, 312, 74, 44, 6);

  // Mikrodalga (x: 406)
  g.fillStyle(0xe2e8f0, 1);
  g.fillRoundedRect(364, 314, 72, 42, 6);
  g.fillStyle(0x1e293b, 0.88);
  g.fillRoundedRect(372, 322, 44, 26, 4);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(364, 314, 72, 42, 6);

  // Bez askısı (x: 470..540, y: 244)
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(466, 240, 74, 8, 3);
  const towelColors = [0xf6efe6, 0xd99b52, 0x81b29a];
  towelColors.forEach((col, i) => {
    g.fillStyle(col, 1);
    g.fillRoundedRect(474 + i * 22, 248, 14, 34, 4);
    g.lineStyle(1.4, PALETTE.outline, 0.8);
    g.strokeRoundedRect(474 + i * 22, 248, 14, 34, 4);
  });

  // R2: Mutfak servis penceresi / bulaşık rafı (tuvalet ve kapılar kaldırıldı, mutfak çırağın alanı)
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(584, 152, 162, 128, 8);
  g.fillStyle(PALETTE.tileBacksplash, 1);
  g.fillRoundedRect(592, 160, 146, 112, 5);
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(580, 272, 170, 12, 4);
  g.lineStyle(1.8, PALETTE.outline, 0.85);
  g.strokeRoundedRect(580, 272, 170, 12, 4);
  // Temiz fincan silüetleri
  for (let i = 0; i < 4; i += 1) {
    const cx = 612 + i * 32;
    g.fillStyle(PALETTE.uiPanelBg, 1);
    g.fillRoundedRect(cx - 8, 250, 16, 20, 4);
    g.lineStyle(1.4, PALETTE.outline, 0.8);
    g.strokeRoundedRect(cx - 8, 250, 16, 20, 4);
  }

  // Mantar pano (sağ üst)
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(764, 144, 110, 78, 6);
  g.fillStyle(0xc99363, 1);
  g.fillRoundedRect(770, 150, 98, 66, 4);
  // İğneli notlar
  g.fillStyle(0xfffdf9, 1);
  g.fillRect(778, 158, 24, 22);
  g.fillStyle(0xfef08a, 1);
  g.fillRect(810, 162, 22, 20);
  g.fillStyle(0xfffdf9, 1);
  g.fillRect(838, 156, 22, 26);

  // Paslanmaz Buzdolabı (en sağ, fırçalanmış çelik yansıma şeridiyle)
  g.fillStyle(PALETTE.steelLight, 1);
  g.fillRoundedRect(884, 174, 70, 270, 8);
  g.fillStyle(PALETTE.tileHighlight, 0.32);
  g.fillRect(898, 180, 10, 256);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(884, 174, 70, 270, 8);
  g.lineBetween(884, 274, 954, 274);
  g.fillStyle(PALETTE.steelDark, 1);
  g.fillRoundedRect(892, 224, 6, 36, 3);
  g.fillRoundedRect(892, 290, 6, 44, 3);

  // Ana ön çalışma barı (sol lavabo çelik + sağ kahve barı ahşap)
  g.fillStyle(PALETTE.steelLight, 1);
  g.fillRect(0, counterY, 326, 98);
  g.fillStyle(PALETTE.tileHighlight, 0.35);
  g.fillRect(0, counterY + 2, 326, 6);
  g.fillStyle(PALETTE.steelMid, 1);
  g.fillRect(0, counterY + 98, 326, h - (counterY + 98));

  // Paslanmaz Lavabo Haznesi & Musluk (sol)
  g.fillStyle(PALETTE.steelDark, 1);
  g.fillRoundedRect(108, counterY + 14, 118, 64, 10);
  g.fillStyle(0x93c5fd, 0.45);
  g.fillRoundedRect(114, counterY + 20, 106, 52, 7);
  g.lineStyle(2, PALETTE.outline, 0.9);
  g.strokeRoundedRect(108, counterY + 14, 118, 64, 10);
  // Kavisli musluk
  g.lineStyle(5, PALETTE.steelLight, 1);
  g.lineBetween(166, counterY + 14, 166, counterY - 22);
  g.lineBetween(166, counterY - 22, 186, counterY - 12);
  g.lineStyle(1.8, PALETTE.outline, 0.85);
  g.strokeCircle(166, counterY - 22, 4);

  // Bulaşık süzgeci (sol kenar)
  g.fillStyle(PALETTE.steelDark, 0.35);
  g.fillRoundedRect(16, counterY + 16, 82, 60, 8);
  g.lineStyle(1.6, PALETTE.steelDark, 0.85);
  g.strokeRoundedRect(16, counterY + 16, 82, 60, 8);
  for (let gx = 28; gx <= 88; gx += 12) {
    g.lineBetween(gx, counterY + 20, gx, counterY + 72);
  }

  // Sağ ahşap kahve barı (makineler burada, F3 sıcak meşe vurgusu)
  g.fillStyle(PALETTE.woodTop, 1);
  g.fillRect(326, counterY, w - 326, 98);
  g.fillStyle(PALETTE.woodHighlight, 0.45);
  g.fillRect(326, counterY + 2, w - 326, 8);
  g.lineStyle(1.4, PALETTE.woodMain, 0.4);
  g.lineBetween(326, counterY + 34, w, counterY + 34);
  g.lineBetween(326, counterY + 68, w, counterY + 68);
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRect(326, counterY + 98, w - 326, 18);
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRect(326, counterY + 116, w - 326, h - (counterY + 116));

  // Bar üst çizgileri
  g.lineStyle(3, PALETTE.outline, 0.95);
  g.lineBetween(0, counterY, w, counterY);
  g.lineBetween(326, counterY, 326, h);

  // Arka servis altlığı (sağda)
  const tx = BACK_METRICS.trayX - BACK_VIEW_OFFSET_X;
  const ty = BACK_METRICS.trayY;
  g.fillStyle(PALETTE.woodDark, 0.6);
  g.fillRoundedRect(tx - 34, ty - 20, 68, 40, 10);
  g.lineStyle(2, PALETTE.outline, 0.75);
  g.strokeRoundedRect(tx - 34, ty - 20, 68, 40, 10);
}

function drawHangingShelf(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  // Çelik askı demirleri
  g.lineStyle(4, PALETTE.industrialDark, 1);
  g.lineBetween(x + 12, 82, x + 12, y + h);
  g.lineBetween(x + w - 12, 82, x + w - 12, y + h);

  // Üst & alt ahşap raf tablası (üst yüzey parıltısıyla)
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(x, y + h * 0.45, w, 10, 3);
  g.fillRoundedRect(x, y + h - 8, w, 10, 3);
  g.fillStyle(PALETTE.woodHighlight, 0.45);
  g.fillRect(x + 2, y + h * 0.45 + 1, w - 4, 3);
  g.fillRect(x + 2, y + h - 7, w - 4, 3);
  g.lineStyle(1.8, PALETTE.outline, 0.9);
  g.strokeRoundedRect(x, y + h * 0.45, w, 10, 3);
  g.strokeRoundedRect(x, y + h - 8, w, 10, 3);
}

/**
 * Arka görünümdeki askılı raflarda stok miktarına göre malzemeleri çizer.
 */
export function drawBackStockOnShelves(
  g: Phaser.GameObjects.Graphics,
  inventory: Map<string, number>,
): void {
  g.clear();
  const baseX = BACK_METRICS.shelfStartX;
  const topShelfY = 160;
  const botShelfY = 222;

  const beans = inventory.get("coffee_beans") ?? 0;
  const cups = inventory.get("cup") ?? 0;
  const milk = inventory.get("milk") ?? 0;
  const ice = inventory.get("ice") ?? 0;
  const turkish = inventory.get("turkish_coffee") ?? 0;
  const cocoa = inventory.get("cocoa") ?? 0;

  // Üst sol raf: Çekirdek paketleri (0..3 adet)
  const beanBags = beans >= 9 ? 3 : beans >= 4 ? 2 : beans > 0 ? 1 : 0;
  for (let i = 0; i < beanBags; i += 1) {
    const x = baseX - 50 + i * 32;
    g.fillStyle(0xc49a6c, 1);
    g.fillRoundedRect(x, topShelfY - 38, 26, 38, 5);
    g.fillStyle(0x5c3317, 0.8);
    g.fillEllipse(x + 13, topShelfY - 18, 10, 7);
    g.lineStyle(1.6, PALETTE.outline, 0.9);
    g.strokeRoundedRect(x, topShelfY - 38, 26, 38, 5);
  }

  // Üst sol-sağ raf: Bardak kuleleri
  const cupStacks = cups >= 8 ? 3 : cups >= 4 ? 2 : cups > 0 ? 1 : 0;
  for (let i = 0; i < cupStacks; i += 1) {
    const x = baseX + 66 + i * 24;
    g.fillStyle(0xfffdf9, 1);
    g.fillRoundedRect(x, topShelfY - 34, 18, 34, 4);
    g.fillStyle(0xd99b52, 1);
    g.fillRect(x + 1, topShelfY - 20, 16, 8);
    g.lineStyle(1.5, PALETTE.outline, 0.9);
    g.strokeRoundedRect(x, topShelfY - 34, 18, 34, 4);
  }

  // Alt sol raf: Türk kahvesi & Kakao kutuları
  if (turkish > 0) {
    g.fillStyle(0xd97736, 1);
    g.fillRoundedRect(baseX - 46, botShelfY - 34, 32, 34, 5);
    g.lineStyle(1.6, PALETTE.outline, 0.9);
    g.strokeRoundedRect(baseX - 46, botShelfY - 34, 32, 34, 5);
  }
  if (cocoa > 0) {
    g.fillStyle(0x6d4c41, 1);
    g.fillRoundedRect(baseX - 4, botShelfY - 34, 32, 34, 5);
    g.lineStyle(1.6, PALETTE.outline, 0.9);
    g.strokeRoundedRect(baseX - 4, botShelfY - 34, 32, 34, 5);
  }

  // Orta raf: Süt kartonları & Buz kutuları
  const midX = BACK_VIEW_OFFSET_X + 344;
  const milkCount = milk >= 5 ? 3 : milk >= 2 ? 2 : milk > 0 ? 1 : 0;
  for (let i = 0; i < milkCount; i += 1) {
    const x = midX + i * 26;
    g.fillStyle(0xfffdf9, 1);
    g.fillRoundedRect(x, topShelfY - 36, 20, 36, 3);
    g.fillStyle(0x60a5fa, 1);
    g.fillRect(x, topShelfY - 22, 20, 10);
    g.lineStyle(1.5, PALETTE.outline, 0.9);
    g.strokeRoundedRect(x, topShelfY - 36, 20, 36, 3);
  }

  if (ice > 0) {
    g.fillStyle(0xbae6fd, 0.95);
    g.fillRoundedRect(midX + 94, topShelfY - 30, 42, 30, 6);
    g.lineStyle(1.6, PALETTE.outline, 0.9);
    g.strokeRoundedRect(midX + 94, topShelfY - 30, 42, 30, 6);
  }
}

