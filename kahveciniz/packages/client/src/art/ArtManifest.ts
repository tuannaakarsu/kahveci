import { LAYOUT_METRICS } from "../theme/palette.js";

/**
 * G5: Tüm görsel varlıkların kimlikleri, doğal boyutları, bağlantı noktaları (anchor)
 * ve tıklama alanları (hitArea) tek bir merkezde tanımlanır.
 * İleride şeffaf PNG/WebP sprite veya arka plan görseli eklendiğinde yalnızca bu
 * manifest ve sprite yükleyicisi güncellenir; oynanış/sahne koduna dokunulmaz.
 */

export type BackgroundLayerId =
  | "front_interior_shell"
  | "front_counter_wood"
  | "back_view_shell"
  | "front_atmosphere"
  | "back_atmosphere"
  | "cafe_vignette";

export type ArtId =
  | BackgroundLayerId
  | "filter_brewer"
  | "turkish_stove"
  | "espresso_machine"
  | "chocolate_machine"
  | "ice_machine"
  | "pastry_case"
  | "register"
  | "trash_bin"
  | "kitchen_door"
  | "restroom_door"
  | "customer"
  | "player";

export interface ArtAssetMetrics {
  /** İleride yüklenecek harici PNG/WebP sprite anahtarı */
  textureKey: string;
  width: number;
  height: number;
  /** Görsel bağlantı noktası (0..1) */
  anchorX: number;
  anchorY: number;
  /** Etkileşim / dokunma alanı (tüm etkileşimli öğelerde >= 44px) */
  hitWidth: number;
  hitHeight: number;
  hitOffsetX: number;
  hitOffsetY: number;
}

const W = LAYOUT_METRICS.gameWidth;
const H = LAYOUT_METRICS.gameHeight;

export const ART_MANIFEST: Record<ArtId, ArtAssetMetrics> = {
  front_interior_shell: {
    textureKey: "sprite_front_interior_shell",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  front_counter_wood: {
    textureKey: "sprite_front_counter_wood",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  back_view_shell: {
    textureKey: "sprite_back_view_shell",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  front_atmosphere: {
    textureKey: "sprite_front_atmosphere",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  back_atmosphere: {
    textureKey: "sprite_back_atmosphere",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  cafe_vignette: {
    textureKey: "sprite_cafe_vignette",
    width: W,
    height: H,
    anchorX: 0,
    anchorY: 0,
    hitWidth: 0,
    hitHeight: 0,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },

  // Ekipmanlar
  filter_brewer: {
    textureKey: "sprite_filter_brewer",
    width: 92,
    height: 98,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 92,
    hitHeight: 98,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  turkish_stove: {
    textureKey: "sprite_turkish_stove",
    width: 92,
    height: 98,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 92,
    hitHeight: 98,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  espresso_machine: {
    textureKey: "sprite_espresso_machine",
    width: 92,
    height: 98,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 92,
    hitHeight: 98,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  chocolate_machine: {
    textureKey: "sprite_chocolate_machine",
    width: 92,
    height: 98,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 92,
    hitHeight: 98,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  ice_machine: {
    textureKey: "sprite_ice_machine",
    width: 92,
    height: 98,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 92,
    hitHeight: 98,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  pastry_case: {
    textureKey: "sprite_pastry_case",
    width: 108,
    height: 104,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 104,
    hitHeight: 100,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },

  // Etkileşimli sahne nesneleri
  register: {
    textureKey: "sprite_register",
    width: 114,
    height: 92,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 114,
    hitHeight: 92,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  trash_bin: {
    textureKey: "sprite_trash_bin",
    width: 56,
    height: 64,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 56,
    hitHeight: 64,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  kitchen_door: {
    textureKey: "sprite_kitchen_door",
    width: 78,
    height: 164,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 78,
    hitHeight: 164,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
  restroom_door: {
    textureKey: "sprite_restroom_door",
    width: 78,
    height: 164,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 78,
    hitHeight: 164,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },

  // Karakterler
  customer: {
    textureKey: "sprite_customer",
    width: 52,
    height: 64,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 52,
    hitHeight: 64,
    hitOffsetX: 0,
    hitOffsetY: -4,
  },
  player: {
    textureKey: "sprite_player",
    width: 48,
    height: 56,
    anchorX: 0.5,
    anchorY: 0.5,
    hitWidth: 48,
    hitHeight: 56,
    hitOffsetX: 0,
    hitOffsetY: 0,
  },
};

