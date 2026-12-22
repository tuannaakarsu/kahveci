/**
 * Kahveciniz merkezi renk paleti ve görsel sabitler.
 * Tüm Phaser Graphics çizimleri renkleri yalnızca buradan alır.
 */
export const PALETTE = {
  // Arka plan & zemin
  canvasBg: 0x2b211b,
  wallOuter: 0x5c4334,
  wallInner: 0xe6d5c1,
  floorLight: 0xf7f0e6,
  floorDark: 0xefe4d5,
  floorGridLine: 0xe3d5c3,

  // Mobilya & tezgah
  woodMain: 0xc99363,
  woodDark: 0x9c6a3f,
  woodTop: 0xdcb084,
  woodHighlight: 0xeac79f,
  chairSeat: 0x8d6e63,
  doorMat: 0xb5654d,
  doorFrame: 0x704832,

  // F3 Atmosfer, doku ve ışık (referans görsellerden)
  brickBase: 0xb86b52,
  brickAlt: 0xa65b44,
  brickHighlight: 0xc97d63,
  brickMortar: 0x874a37,
  tileCream: 0xf5ecde,
  tileBacksplash: 0xefe3d1,
  tileGrout: 0xd8c9b4,
  tileHighlight: 0xfffaf2,
  leatherBase: 0xc8744c,
  leatherShadow: 0xa85834,
  leatherHighlight: 0xd98a62,
  chalkboardBg: 0x2a2d30,
  chalkText: 0xf6efe6,
  steelLight: 0xdbe2ea,
  steelMid: 0xb8c4d0,
  steelDark: 0x7b8a99,
  industrialDark: 0x3b3734,
  lampGlow: 0xffe4a1,
  sunbeam: 0xfff3cf,
  vignette: 0x1e140e,

  // Ekipman
  machineBody: 0x4a5568,
  machineAccent: 0x718096,
  carafeGlass: 0xdbeafe,
  coffeeLiquid: 0x5c3317,
  registerBody: 0x3b4252,
  registerScreen: 0x88c0d0,

  // Karakterler
  skin: 0xf6c7a1,
  apron: 0xfff8ee,
  outline: 0x3b2a22,
  shadow: 0x2b1e17,

  // Durum & geri bildirim
  success: 0x52b788,
  warning: 0xf4a261,
  danger: 0xe76f51,
  info: 0x4ea8de,
  gold: 0xf6bd60,

  // UI panelleri
  uiPanelBg: 0xfffaf2,
  uiPanelBorder: 0xc9a98d,
  uiHeaderBg: 0x3e2c23,
  uiButtonPrimary: 0x2a9d8f,
  uiButtonHover: 0x21867a,
  uiTextDark: "#3B2A22",
  uiTextLight: "#FFFDF9",
  uiTextMuted: "#7A6254",
} as const;

export const LAYOUT_METRICS = {
  gameWidth: 960,
  gameHeight: 640,
  cafeOffsetX: 96,
  cafeOffsetY: 84,
  safeInsetX: 26,
  safeInsetY: 14,
  minTouchSize: 44,
} as const;

export function hexStringToNumber(hex: string, fallback = 0xe07a5f): number {
  const cleaned = hex.replace("#", "");
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

