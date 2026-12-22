import type Phaser from "phaser";
import type { StationStatus } from "@kahveciniz/shared";
import { PALETTE } from "../theme/palette.js";

export interface DetailedMachineDrawParams {
  equipmentId?: string;
  cx: number;
  cy: number;
  scale: number;
  status: StationStatus;
  progressRatio: number;
  timeSec: number;
  highlight?: boolean;
}

/**
 * M7-E: Tüm 5 istasyon için yüksek detaylı, yakın planda zenginleşen çizimler:
 * - filter_brewer: su seviye göstergeli hazne, filtre hunisi, ölçü çizgili cam karaf, ısıtıcı taban
 * - espresso_machine: portafilter, buhar çubuğu + vana, delikli damlama tepsisi, bar manometresi, üst fincanlar
 * - turkish_stove: bakır kum ocağı, köz parçaları, perçinli ahşap saplı bakır cezve, tabaklı fincan
 * - ice_machine: çelik parlama, mavi ısı göstergesi, buz haznesi, düşen buz ve pipetli soğuk bardak
 * - pastry_case: kavisli cam vitrin, pirinç çerçeve, 2 katlı raf ve sıcak spot ışığı
 */
export function drawDetailedCoffeeMachine(
  g: Phaser.GameObjects.Graphics,
  params: DetailedMachineDrawParams,
): void {
  const {
    equipmentId = "filter_brewer",
    cx,
    cy,
    scale: s,
    status,
    progressRatio,
    timeSec,
    highlight,
  } = params;
  const clamped = Math.max(0, Math.min(1, progressRatio));

  if (equipmentId === "filter_brewer") {
    drawDetailedFilterBrewer(g, cx, cy, s, status, clamped, timeSec, highlight);
    return;
  }
  if (equipmentId === "turkish_stove") {
    drawDetailedTurkishStove(g, cx, cy, s, status, clamped, timeSec, highlight);
    return;
  }
  if (equipmentId === "chocolate_machine") {
    drawDetailedChocolateMachine(g, cx, cy, s, status, clamped, timeSec, highlight);
    return;
  }
  if (equipmentId === "ice_machine") {
    drawDetailedIceMachine(g, cx, cy, s, status, clamped, timeSec, highlight);
    return;
  }
  if (equipmentId === "pastry_case") {
    drawDetailedPastryCase(g, cx, cy, s, status, clamped, timeSec, highlight);
    return;
  }

  drawDetailedEspressoMachine(g, cx, cy, s, status, clamped, timeSec, highlight);
}

function drawDetailedFilterBrewer(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    g.lineStyle(3.5, status === "ready" ? PALETTE.success : PALETTE.warning, 0.95);
    g.strokeRoundedRect(cx - 66 * s, cy - 76 * s, 132 * s, 140 * s, 14 * s);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillRoundedRect(cx - 56 * s, cy + 48 * s, 112 * s, 14 * s, 6 * s);

  // Arka gövde & yan şeffaf su haznesi
  g.fillStyle(0x475569, 1);
  g.fillRoundedRect(cx - 54 * s, cy - 68 * s, 108 * s, 122 * s, 11 * s);

  // Sol yan su seviyesi göstergesi
  g.fillStyle(0xdbeafe, 0.92);
  g.fillRoundedRect(cx - 46 * s, cy - 52 * s, 14 * s, 72 * s, 5 * s);
  const waterLevel = status === "ready" ? 0.25 : status === "brewing" ? 0.85 - clamped * 0.6 : 0.85;
  const wh = Math.max(6 * s, 66 * s * waterLevel);
  g.fillStyle(0x60a5fa, 0.85);
  g.fillRoundedRect(cx - 44 * s, cy + 18 * s - wh, 10 * s, wh, 3 * s);
  g.lineStyle(1.4 * s, PALETTE.outline, 0.7);
  for (let i = 0; i < 4; i += 1) {
    const ly = cy - 38 * s + i * 16 * s;
    g.lineBetween(cx - 45 * s, ly, cx - 39 * s, ly);
  }

  // Üst filtre hunisi kapağı
  g.fillStyle(0x64748b, 1);
  g.fillRoundedRect(cx - 50 * s, cy - 66 * s, 100 * s, 20 * s, 7 * s);
  // Filtre sepeti
  g.fillStyle(0x334155, 1);
  g.fillRoundedRect(cx - 20 * s, cy - 44 * s, 56 * s, 24 * s, 5 * s);
  // Sıcak damlama memesi
  g.fillStyle(0x94a3b8, 1);
  g.fillRoundedRect(cx + 2 * s, cy - 20 * s, 12 * s, 8 * s, 2 * s);

  // Isıtıcı taban plakası & kırmızı/yeşil güç LED'i
  g.fillStyle(0x1e293b, 1);
  g.fillRoundedRect(cx - 24 * s, cy + 38 * s, 68 * s, 14 * s, 4 * s);
  g.fillStyle(status === "ready" ? PALETTE.success : status === "brewing" ? PALETTE.danger : 0x94a3b8, 1);
  g.fillCircle(cx + 34 * s, cy + 45 * s, 3.8 * s);

  // Cam karaf (sürahi)
  const carX = cx + 8 * s;
  const carBottom = cy + 38 * s;
  // Siyah ergonomi kulpu
  g.lineStyle(4 * s, 0x1e293b, 1);
  g.strokeRoundedRect(carX + 18 * s, carBottom - 36 * s, 12 * s, 26 * s, 4 * s);
  // Cam gövde
  g.fillStyle(0xe0f2fe, 0.78);
  g.fillRoundedRect(carX - 22 * s, carBottom - 44 * s, 44 * s, 44 * s, 10 * s);
  // Kahve dolumu
  const fillRatio = status === "ready" ? 0.86 : status === "brewing" ? clamped * 0.86 : 0.14;
  const liqH = Math.max(4 * s, 38 * s * fillRatio);
  g.fillStyle(PALETTE.coffeeLiquid, 1);
  g.fillRoundedRect(carX - 19 * s, carBottom - 2 * s - liqH, 38 * s, liqH, 6 * s);
  // Cam ölçü çizgileri & parlama
  g.lineStyle(1.4 * s, 0xffffff, 0.75);
  g.lineBetween(carX - 14 * s, carBottom - 34 * s, carX - 14 * s, carBottom - 10 * s);
  g.lineStyle(1.8 * s, PALETTE.outline, 0.9);
  g.strokeRoundedRect(carX - 22 * s, carBottom - 44 * s, 44 * s, 44 * s, 10 * s);

  // Damlama & buhar animasyonu
  if (status === "brewing") {
    g.lineStyle(2.2 * s, PALETTE.coffeeLiquid, 0.95);
    g.lineBetween(carX, cy - 12 * s, carX, carBottom - 6 * s);
    const dropT = (timeSec * 4.2) % 1;
    g.fillStyle(0x7c4a26, 1);
    g.fillCircle(carX, cy - 10 * s + dropT * 38 * s, 2.8 * s);
  }
  if (status === "brewing" || status === "ready") {
    for (let i = 0; i < 3; i += 1) {
      const p = (timeSec * 1.4 + i * 0.33) % 1;
      const sx = carX + (i - 1) * 8 * s + Math.sin(timeSec * 5 + i) * 3 * s;
      const sy = carBottom - 46 * s - p * 16 * s;
      g.fillStyle(0xffffff, 0.62 * (1 - p));
      g.fillCircle(sx, sy, (2.4 + p * 2.2) * s);
    }
  }

  g.lineStyle(2.5 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 54 * s, cy - 68 * s, 108 * s, 122 * s, 11 * s);
}

function drawDetailedEspressoMachine(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    const ringColor = status === "ready" ? PALETTE.success : PALETTE.warning;
    g.lineStyle(3.5, ringColor, 0.95);
    g.strokeRoundedRect(cx - 72 * s, cy - 78 * s, 144 * s, 142 * s, 14 * s);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillRoundedRect(cx - 64 * s, cy + 48 * s, 128 * s, 14 * s, 6 * s);

  // Paslanmaz ana kasa + parlama şeridi
  g.fillStyle(0x3b4252, 1);
  g.fillRoundedRect(cx - 62 * s, cy - 70 * s, 124 * s, 124 * s, 12 * s);
  g.fillStyle(0x64748b, 0.35);
  g.fillRect(cx - 58 * s, cy - 66 * s, 14 * s, 116 * s);

  // Üst fincan ısıtıcı rafı, tırabzan ve dizili porselen fincanlar
  g.fillStyle(0x64748b, 1);
  g.fillRoundedRect(cx - 58 * s, cy - 68 * s, 116 * s, 22 * s, 8 * s);
  for (const fx of [-30, -6, 18]) {
    g.fillStyle(0xfffdf9, 1);
    g.fillRoundedRect(cx + fx * s, cy - 82 * s, 14 * s, 12 * s, 3 * s);
    g.lineStyle(1.2 * s, PALETTE.outline, 0.85);
    g.strokeRoundedRect(cx + fx * s, cy - 82 * s, 14 * s, 12 * s, 3 * s);
  }
  g.lineStyle(2 * s, 0xe2e8f0, 0.95);
  g.lineBetween(cx - 54 * s, cy - 75 * s, cx + 54 * s, cy - 75 * s);
  g.lineBetween(cx - 48 * s, cy - 75 * s, cx - 48 * s, cy - 68 * s);
  g.lineBetween(cx + 48 * s, cy - 75 * s, cx + 48 * s, cy - 68 * s);

  // Ön kontrol paneli
  g.fillStyle(0x2e3440, 1);
  g.fillRoundedRect(cx - 56 * s, cy - 42 * s, 112 * s, 26 * s, 6 * s);

  // --- DETAYLI BASINÇ MANOMETRESİ ---
  const gaugeX = cx - 32 * s;
  const gaugeY = cy - 29 * s;
  const gaugeR = 11.5 * s;
  g.fillStyle(0xfffdf9, 1);
  g.fillCircle(gaugeX, gaugeY, gaugeR);
  g.lineStyle(2 * s, 0xd99b52, 0.95);
  g.strokeCircle(gaugeX, gaugeY, gaugeR);
  g.lineStyle(2.2 * s, PALETTE.success, 0.9);
  g.beginPath();
  g.arc(gaugeX, gaugeY, gaugeR * 0.72, -Math.PI * 0.45, 0.15, false);
  g.strokePath();
  g.lineStyle(2 * s, PALETTE.danger, 0.85);
  g.beginPath();
  g.arc(gaugeX, gaugeY, gaugeR * 0.72, 0.18, 0.65, false);
  g.strokePath();
  const needleTarget =
    status === "brewing"
      ? -0.22 + Math.sin(timeSec * 9) * 0.14
      : status === "ready"
        ? -0.1
        : -Math.PI * 0.82;
  g.lineStyle(1.8 * s, PALETTE.danger, 1);
  g.lineBetween(
    gaugeX,
    gaugeY,
    gaugeX + Math.cos(needleTarget) * gaugeR * 0.72,
    gaugeY + Math.sin(needleTarget) * gaugeR * 0.72,
  );
  g.fillStyle(PALETTE.outline, 1);
  g.fillCircle(gaugeX, gaugeY, 2.2 * s);

  // Buhar vanası topuzu & durum LED'leri
  const ledColor =
    status === "ready" ? PALETTE.success : status === "brewing" ? PALETTE.warning : 0x94a3b8;
  g.fillStyle(ledColor, 1);
  g.fillCircle(cx + 6 * s, cy - 29 * s, 4.5 * s);
  g.fillStyle(0xe2e8f0, 0.92);
  g.fillRoundedRect(cx + 18 * s, cy - 34 * s, 10 * s, 10 * s, 3 * s);
  // Sağda dönen buhar vanası
  g.fillStyle(0x1e293b, 1);
  g.fillCircle(cx + 41 * s, cy - 29 * s, 7.5 * s);
  g.lineStyle(1.6 * s, 0xcbd5e1, 0.9);
  g.strokeCircle(cx + 41 * s, cy - 29 * s, 7.5 * s);

  // İç paslanmaz girinti
  g.fillStyle(0x1e293b, 0.92);
  g.fillRoundedRect(cx - 50 * s, cy - 12 * s, 100 * s, 54 * s, 6 * s);

  // --- PORTAFILTER (SEPET + PİRİNÇ HALKA + AHŞAP SAP) ---
  const groupX = cx - 4 * s;
  const groupY = cy - 8 * s;
  g.fillStyle(0xcbd5e1, 1);
  g.fillRoundedRect(groupX - 18 * s, groupY - 6 * s, 36 * s, 13 * s, 4 * s);
  g.fillStyle(0xd99b52, 1);
  g.fillRect(groupX - 19 * s, groupY - 2 * s, 4 * s, 6 * s);
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(groupX - 44 * s, groupY - 3 * s, 26 * s, 7 * s, 3 * s);
  g.lineStyle(1.5 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(groupX - 44 * s, groupY - 3 * s, 26 * s, 7 * s, 3 * s);
  g.fillStyle(0xe2e8f0, 1);
  g.fillRect(groupX - 5 * s, groupY + 7 * s, 3 * s, 5 * s);
  g.fillRect(groupX + 2 * s, groupY + 7 * s, 3 * s, 5 * s);

  // --- MAFSALLI BUHAR ÇUBUĞU (STEAM WAND) ---
  const wandX = cx + 38 * s;
  const wandY = cy - 8 * s;
  g.lineStyle(3.4 * s, 0xe2e8f0, 1);
  g.lineBetween(wandX, wandY, wandX + 8 * s, wandY + 26 * s);
  g.fillStyle(0x1e293b, 1);
  g.fillRoundedRect(wandX + 1 * s, wandY + 9 * s, 6 * s, 7 * s, 2 * s);
  g.fillStyle(0x94a3b8, 1);
  g.fillCircle(wandX + 8 * s, wandY + 27 * s, 2.8 * s);

  // --- DELİKLİ METAL DAMLAMA TEPSİSİ ---
  g.fillStyle(0x94a3b8, 1);
  g.fillRoundedRect(cx - 56 * s, cy + 40 * s, 112 * s, 14 * s, 4 * s);
  g.lineStyle(1.6 * s, 0x334155, 0.85);
  for (let gx = -44; gx <= 44; gx += 10) {
    g.lineBetween(cx + gx * s, cy + 42 * s, cx + gx * s, cy + 51 * s);
  }

  // Fincan & espresso + altın krema dolumu
  const cupX = groupX;
  const cupBottomY = cy + 40 * s;
  const cupW = 32 * s;
  const cupH = 26 * s;

  g.lineStyle(3 * s, 0xfffdf9, 1);
  g.strokeCircle(cupX + cupW / 2 + 2 * s, cupBottomY - cupH * 0.48, 6 * s);

  g.fillStyle(0xfffdf9, 0.94);
  g.fillRoundedRect(cupX - cupW / 2, cupBottomY - cupH, cupW, cupH, 5 * s);

  const fillRatio = status === "ready" ? 0.88 : status === "brewing" ? clamped * 0.88 : 0;
  if (fillRatio > 0.02) {
    const liqH = Math.max(2 * s, (cupH - 5 * s) * fillRatio);
    g.fillStyle(PALETTE.coffeeLiquid, 1);
    g.fillRoundedRect(
      cupX - cupW / 2 + 3 * s,
      cupBottomY - 2 * s - liqH,
      cupW - 6 * s,
      liqH,
      3 * s,
    );
    g.fillStyle(0xd99b52, 0.95);
    g.fillRect(
      cupX - cupW / 2 + 3 * s,
      cupBottomY - 2 * s - liqH,
      cupW - 6 * s,
      Math.max(2 * s, 3.5 * s),
    );
  }

  g.lineStyle(2 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cupX - cupW / 2, cupBottomY - cupH, cupW, cupH, 5 * s);

  if (status === "brewing") {
    const streamTop = groupY + 12 * s;
    const streamBottom = cupBottomY - 4 * s;
    g.lineStyle(2.4 * s, PALETTE.coffeeLiquid, 0.95);
    g.lineBetween(groupX - 3.5 * s, streamTop, groupX - 3.5 * s, streamBottom);
    g.lineBetween(groupX + 3.5 * s, streamTop, groupX + 3.5 * s, streamBottom);

    const dropT = (timeSec * 3.8) % 1;
    g.fillStyle(0x7c4a26, 1);
    g.fillCircle(groupX, streamTop + dropT * (streamBottom - streamTop), 2.6 * s);

    const puff = (timeSec * 2.5) % 1;
    g.fillStyle(0xffffff, 0.58 * (1 - puff));
    g.fillCircle(
      wandX + 10 * s + puff * 9 * s,
      wandY + 26 * s - puff * 20 * s,
      (4 + puff * 6.5) * s,
    );
  }

  if (status === "brewing" || status === "ready") {
    for (let i = 0; i < 3; i += 1) {
      const p = (timeSec * 1.4 + i * 0.33) % 1;
      const sx = cupX + (i - 1) * 7 * s + Math.sin(timeSec * 5 + i) * 3 * s;
      const sy = cupBottomY - cupH - 4 * s - p * 18 * s;
      g.fillStyle(0xffffff, 0.65 * (1 - p));
      g.fillCircle(sx, sy, (2.6 + p * 2.5) * s);
    }
  }

  g.lineStyle(2.5 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 62 * s, cy - 70 * s, 124 * s, 124 * s, 12 * s);
}

function drawDetailedChocolateMachine(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    g.lineStyle(3.5, status === "ready" ? PALETTE.success : PALETTE.warning, 0.95);
    g.strokeRoundedRect(cx - 64 * s, cy - 78 * s, 128 * s, 144 * s, 14 * s);
  }

  // Gölge
  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillRoundedRect(cx - 52 * s, cy + 48 * s, 104 * s, 14 * s, 6 * s);

  // Alt ısıtıcı gövde (sıcak bakır/kahverengi)
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(cx - 48 * s, cy + 8 * s, 96 * s, 46 * s, 10 * s);
  g.fillStyle(PALETTE.woodMain, 0.7);
  g.fillRoundedRect(cx - 44 * s, cy + 12 * s, 88 * s, 10 * s, 4 * s);

  // Isı ayar düğmesi & durum LED'i
  g.fillStyle(PALETTE.industrialDark, 1);
  g.fillCircle(cx - 26 * s, cy + 32 * s, 8 * s);
  g.fillStyle(PALETTE.gold, 1);
  g.fillRect(cx - 27 * s, cy + 25 * s, 2 * s, 7 * s);
  g.fillStyle(
    status === "ready" ? PALETTE.success : status === "brewing" ? PALETTE.warning : PALETTE.steelMid,
    1,
  );
  g.fillCircle(cx + 30 * s, cy + 28 * s, 4.5 * s);

  // Üst şeffaf karıştırma haznesi
  g.fillStyle(PALETTE.carafeGlass, 0.62);
  g.fillRoundedRect(cx - 40 * s, cy - 60 * s, 80 * s, 70 * s, 12 * s);

  // Hazne içi sıcak çikolata sıvısı + dönen karıştırıcı
  const swirl = status === "brewing" ? Math.sin(timeSec * 6) * 4 * s : 0;
  g.fillStyle(PALETTE.coffeeLiquid, 0.94);
  g.fillRoundedRect(cx - 35 * s, cy - 30 * s, 70 * s, 38 * s, 8 * s);
  g.fillStyle(PALETTE.woodDark, 0.6);
  g.fillEllipse(cx + swirl * 0.4, cy - 29 * s, 62 * s, 10 * s);
  // Karıştırıcı mil & palet
  g.lineStyle(3 * s, PALETTE.steelLight, 0.9);
  g.lineBetween(cx, cy - 58 * s, cx, cy + 4 * s);
  g.fillStyle(PALETTE.steelMid, 1);
  g.fillRoundedRect(cx - 14 * s + swirl, cy - 12 * s, 28 * s, 6 * s, 3 * s);

  // Cam parlama şeridi
  g.fillStyle(PALETTE.tileHighlight, 0.42);
  g.fillRect(cx - 34 * s, cy - 54 * s, 8 * s, 56 * s);

  // Üst kapak
  g.fillStyle(PALETTE.industrialDark, 1);
  g.fillRoundedRect(cx - 44 * s, cy - 68 * s, 88 * s, 12 * s, 6 * s);
  g.fillStyle(PALETTE.gold, 1);
  g.fillRoundedRect(cx - 10 * s, cy - 74 * s, 20 * s, 7 * s, 3 * s);

  // Musluk & akan sıcak çikolata + kupa
  g.fillStyle(PALETTE.industrialDark, 1);
  g.fillRoundedRect(cx - 6 * s, cy + 4 * s, 12 * s, 14 * s, 3 * s);
  if (status === "brewing") {
    g.lineStyle(3 * s, PALETTE.coffeeLiquid, 0.95);
    g.lineBetween(cx, cy + 16 * s, cx, cy + 38 * s);
  }
  const cupW = 24 * s;
  const cupH = 22 * s;
  g.fillStyle(PALETTE.uiPanelBg, 1);
  g.fillRoundedRect(cx - cupW / 2, cy + 30 * s, cupW, cupH, 5 * s);
  const fill = status === "ready" ? 0.9 : status === "brewing" ? clamped * 0.9 : 0.12;
  const liqH = Math.max(3 * s, (cupH - 4 * s) * fill);
  g.fillStyle(PALETTE.coffeeLiquid, 1);
  g.fillRoundedRect(cx - cupW / 2 + 3 * s, cy + 50 * s - liqH, cupW - 6 * s, liqH, 3 * s);
  g.lineStyle(1.8 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - cupW / 2, cy + 30 * s, cupW, cupH, 5 * s);

  // Buhar
  if (status === "brewing" || status === "ready") {
    for (let i = 0; i < 2; i += 1) {
      const p = (timeSec * 1.5 + i * 0.5) % 1;
      g.fillStyle(PALETTE.tileHighlight, 0.65 * (1 - p));
      g.fillCircle(cx + (i === 0 ? -8 : 8) * s, cy - 72 * s - p * 16 * s, (3 + p * 3) * s);
    }
  }

  // Dış çerçeve çizgileri
  g.lineStyle(2.2 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 40 * s, cy - 60 * s, 80 * s, 70 * s, 12 * s);
  g.strokeRoundedRect(cx - 48 * s, cy + 8 * s, 96 * s, 46 * s, 10 * s);
}

function drawDetailedIceMachine(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    g.lineStyle(3.5, status === "ready" ? PALETTE.success : PALETTE.info, 0.95);
    g.strokeRoundedRect(cx - 72 * s, cy - 78 * s, 144 * s, 142 * s, 14 * s);
  }

  g.fillStyle(PALETTE.shadow, 0.2);
  g.fillRoundedRect(cx - 60 * s, cy + 48 * s, 120 * s, 14 * s, 6 * s);

  g.fillStyle(0x64748b, 1);
  g.fillRoundedRect(cx - 58 * s, cy - 68 * s, 116 * s, 122 * s, 12 * s);
  // Çelik parlama şeridi
  g.fillStyle(0xcbd5e1, 0.28);
  g.fillRect(cx - 52 * s, cy - 64 * s, 12 * s, 114 * s);

  // Dijital soğukluk göstergesi (-4°C)
  g.fillStyle(0x0f172a, 1);
  g.fillRoundedRect(cx + 18 * s, cy - 64 * s, 30 * s, 12 * s, 3 * s);
  g.fillStyle(0x38bdf8, 1);
  g.fillCircle(cx + 24 * s, cy - 58 * s, 2.4 * s);
  g.fillRect(cx + 30 * s, cy - 60 * s, 14 * s, 4 * s);

  // Üst buz haznesi penceresi
  g.fillStyle(0xbae6fd, 0.94);
  g.fillRoundedRect(cx - 46 * s, cy - 48 * s, 92 * s, 32 * s, 8 * s);
  g.fillStyle(0xe0f2fe, 1);
  for (let i = 0; i < 4; i += 1) {
    g.fillRoundedRect(
      cx - 38 * s + i * 20 * s,
      cy - 38 * s + (i % 2) * 5 * s,
      14 * s,
      14 * s,
      3 * s,
    );
  }

  g.fillStyle(0x1e293b, 0.88);
  g.fillRoundedRect(cx - 44 * s, cy - 10 * s, 88 * s, 52 * s, 6 * s);

  if (status === "brewing") {
    const dropT = (timeSec * 2.8) % 1;
    const iy = cy - 8 * s + dropT * 34 * s;
    g.fillStyle(0xe0f2fe, 0.95);
    g.fillRoundedRect(cx - 6 * s, iy, 12 * s, 12 * s, 3 * s);
  }

  const cupW = 30 * s;
  const cupH = 34 * s;
  const cupBottom = cy + 40 * s;
  g.fillStyle(0xdbeafe, 0.76);
  g.fillRoundedRect(cx - cupW / 2, cupBottom - cupH, cupW, cupH, 5 * s);
  const fill = status === "ready" ? 0.85 : status === "brewing" ? clamped * 0.85 : 0.12;
  const liqH = Math.max(3 * s, (cupH - 5 * s) * fill);
  g.fillStyle(0x9c6644, 0.95);
  g.fillRoundedRect(cx - cupW / 2 + 3 * s, cupBottom - 2 * s - liqH, cupW - 6 * s, liqH, 3 * s);
  // Bardak içi yüzen buz küpleri
  if (fill > 0.3) {
    g.fillStyle(0xe0f2fe, 0.9);
    g.fillRoundedRect(cx - 8 * s, cupBottom - liqH, 8 * s, 8 * s, 2 * s);
    g.fillRoundedRect(cx + 2 * s, cupBottom - liqH + 2 * s, 8 * s, 8 * s, 2 * s);
  }
  // Pipet
  g.lineStyle(2.5 * s, PALETTE.success, 1);
  g.lineBetween(cx + 5 * s, cupBottom - cupH - 10 * s, cx - 4 * s, cupBottom - 8 * s);
  g.lineStyle(2 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - cupW / 2, cupBottom - cupH, cupW, cupH, 5 * s);

  g.lineStyle(2.5 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 58 * s, cy - 68 * s, 116 * s, 122 * s, 12 * s);
}

function drawDetailedPastryCase(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    g.lineStyle(3.5, status === "ready" ? PALETTE.success : PALETTE.warning, 0.95);
    g.strokeRoundedRect(cx - 72 * s, cy - 66 * s, 144 * s, 130 * s, 14 * s);
  }

  g.fillStyle(PALETTE.shadow, 0.2);
  g.fillRoundedRect(cx - 62 * s, cy + 46 * s, 124 * s, 14 * s, 6 * s);

  // Ahşap + pirinç taban
  g.fillStyle(PALETTE.woodDark, 1);
  g.fillRoundedRect(cx - 60 * s, cy + 16 * s, 120 * s, 36 * s, 8 * s);
  g.fillStyle(0xd99b52, 0.8);
  g.fillRect(cx - 56 * s, cy + 20 * s, 112 * s, 4 * s);

  // Cam vitrin kubbesi
  g.fillStyle(0xeef6fb, 0.88);
  g.fillRoundedRect(cx - 56 * s, cy - 54 * s, 112 * s, 74 * s, 14 * s);

  // Sıcak vitrin spot ışığı
  const pulse = 0.16 + Math.abs(Math.sin(timeSec * 2.5)) * 0.1;
  g.fillStyle(PALETTE.gold, pulse);
  g.fillTriangle(cx - 46 * s, cy + 16 * s, cx + 46 * s, cy + 16 * s, cx, cy - 48 * s);

  // 2 katlı raf
  g.fillStyle(PALETTE.woodMain, 1);
  g.fillRoundedRect(cx - 46 * s, cy - 22 * s, 92 * s, 5 * s, 2 * s);
  g.fillRoundedRect(cx - 46 * s, cy + 4 * s, 92 * s, 6 * s, 2 * s);

  // Üst raf: Cheesecake & Brownie
  g.fillStyle(0xf4d58d, 1);
  g.fillTriangle(cx - 32 * s, cy - 22 * s, cx - 10 * s, cy - 22 * s, cx - 18 * s, cy - 38 * s);
  g.fillStyle(0x5c3317, 1);
  g.fillRoundedRect(cx + 12 * s, cy - 36 * s, 22 * s, 14 * s, 3 * s);

  // Alt raf: Altın Kruvasanlar
  const scaleBounce = status === "brewing" ? 0.88 + clamped * 0.18 : 1;
  for (const dx of [-24, 0, 24]) {
    g.fillStyle(0xd99b52, 1);
    g.fillEllipse(cx + dx * s, cy - 4 * s, 22 * s * scaleBounce, 12 * s * scaleBounce);
    g.lineStyle(1.4 * s, PALETTE.outline, 0.9);
    g.strokeEllipse(cx + dx * s, cy - 4 * s, 22 * s * scaleBounce, 12 * s * scaleBounce);
  }

  // Cam yansıma çizgileri
  g.lineStyle(3 * s, 0xffffff, 0.45);
  g.lineBetween(cx - 44 * s, cy - 16 * s, cx - 22 * s, cy - 44 * s);

  g.lineStyle(2.5 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 56 * s, cy - 54 * s, 112 * s, 74 * s, 14 * s);
  g.strokeRoundedRect(cx - 60 * s, cy + 16 * s, 120 * s, 36 * s, 8 * s);
}

function drawDetailedTurkishStove(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  s: number,
  status: StationStatus,
  clamped: number,
  timeSec: number,
  highlight?: boolean,
): void {
  if (highlight || status === "ready") {
    g.lineStyle(3.5, status === "ready" ? PALETTE.success : PALETTE.warning, 0.95);
    g.strokeRoundedRect(cx - 72 * s, cy - 66 * s, 144 * s, 130 * s, 14 * s);
  }

  g.fillStyle(PALETTE.shadow, 0.22);
  g.fillRoundedRect(cx - 62 * s, cy + 44 * s, 124 * s, 14 * s, 6 * s);

  // Çekiç dövme bakır kum ocağı
  g.fillStyle(0xb86b35, 1);
  g.fillRoundedRect(cx - 58 * s, cy + 12 * s, 116 * s, 38 * s, 9 * s);
  // Bakır süs şeridi
  g.fillStyle(0xf4a261, 0.55);
  g.fillRect(cx - 54 * s, cy + 28 * s, 108 * s, 5 * s);
  g.lineStyle(2.2 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(cx - 58 * s, cy + 12 * s, 116 * s, 38 * s, 9 * s);

  // Sıcak kum yüzeyi
  g.fillStyle(0xe9c46a, 1);
  g.fillEllipse(cx, cy + 14 * s, 102 * s, 20 * s);
  g.lineStyle(1.6 * s, PALETTE.outline, 0.7);
  g.strokeEllipse(cx, cy + 14 * s, 102 * s, 20 * s);

  // Köz parçaları ve canlı alev
  if (status === "brewing") {
    const flicker = 0.8 + Math.sin(timeSec * 14) * 0.2;
    g.fillStyle(0xe76f51, 0.88 * flicker);
    g.fillEllipse(cx - 8 * s, cy + 12 * s, 46 * s, 13 * s);
    g.fillStyle(0xf4a261, 0.92 * flicker);
    g.fillEllipse(cx - 8 * s, cy + 10 * s, 28 * s, 8 * s);
  }

  // Bakır cezve gövdesi
  const czX = cx - 8 * s;
  const czY = cy - 4 * s;
  g.fillStyle(0xd97736, 1);
  g.fillRoundedRect(czX - 20 * s, czY - 20 * s, 40 * s, 34 * s, 10 * s);
  g.fillStyle(0xf4a261, 0.72);
  g.fillRoundedRect(czX - 13 * s, czY - 14 * s, 8 * s, 22 * s, 4 * s);
  g.lineStyle(2 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(czX - 20 * s, czY - 20 * s, 40 * s, 34 * s, 10 * s);

  // Pirinç perçinli uzun ahşap sap
  g.lineStyle(6 * s, PALETTE.woodDark, 1);
  g.lineBetween(czX + 18 * s, czY - 12 * s, czX + 52 * s, czY - 26 * s);
  g.fillStyle(0xf6bd60, 1);
  g.fillCircle(czX + 20 * s, czY - 13 * s, 2.5 * s);

  // Yükselen Türk kahvesi köpüğü
  const foamRise = status === "ready" ? 8 * s : status === "brewing" ? clamped * 8 * s : 0;
  g.fillStyle(0x4a2511, 1);
  g.fillEllipse(czX, czY - 19 * s, 34 * s, 9 * s);
  if (foamRise > 1) {
    g.fillStyle(0xc68b59, 0.96);
    g.fillEllipse(czX, czY - 19 * s - foamRise * 0.5, 30 * s, 6 * s + foamRise);
  }

  if (status === "brewing" || status === "ready") {
    for (let i = 0; i < 3; i += 1) {
      const p = (timeSec * 1.5 + i * 0.33) % 1;
      const sx = czX + (i - 1) * 7 * s + Math.sin(timeSec * 5 + i) * 3 * s;
      const sy = czY - 26 * s - p * 20 * s;
      g.fillStyle(0xffffff, 0.65 * (1 - p));
      g.fillCircle(sx, sy, (2.6 + p * 2.4) * s);
    }
  }

  // Tabaklı minik porselen Türk kahvesi fincanı
  const fx = cx + 34 * s;
  const fy = cy + 30 * s;
  g.fillStyle(0xe2e8f0, 1);
  g.fillEllipse(fx, fy + 4 * s, 28 * s, 8 * s);
  g.fillStyle(0xfffdf9, 1);
  g.fillRoundedRect(fx - 10 * s, fy - 12 * s, 20 * s, 16 * s, 5 * s);
  g.lineStyle(1.6 * s, PALETTE.outline, 0.95);
  g.strokeRoundedRect(fx - 10 * s, fy - 12 * s, 20 * s, 16 * s, 5 * s);
}
