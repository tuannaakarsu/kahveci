import type Phaser from "phaser";
import { VIEW_LAYOUT_DATA } from "@kahveciniz/shared";

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  /** Ortadaki 960px güvenli bölgenin sol kenarı */
  safeLeft: number;
  /** Ortadaki 960px güvenli bölgenin sağ kenarı */
  safeRight: number;
  /** Her iki kenarda güvenli bölgenin dışında kalan mantıksal piksel genişliği */
  sideBleed: number;
  insets: SafeAreaInsets;
}

function getCssViewportSize(): { vw: number; vh: number } {
  const vv = window.visualViewport;
  const vw = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
  const vh = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
  return { vw, vh };
}

/**
 * Sabit dikey mantıksal çözünürlük (baseHeight = 640), ekran oranına göre dinamik genişlik
 * (minWidth = 960 .. maxWidth = 1494; 16:9 ve 19.5:9 iPhone 14 dahil boşluksuz tam ekran).
 */
export function computeLogicalGameSize(): { width: number; height: number } {
  const { baseHeight, minWidth, maxWidth } = VIEW_LAYOUT_DATA.viewport;
  const { vw, vh } = getCssViewportSize();
  // Dikey ekranda bile oyunu bozmamak için en-boy oranını yatay baz al
  const landscapeW = Math.max(vw, vh);
  const landscapeH = Math.min(vw, vh);
  const ratio = landscapeW / Math.max(1, landscapeH);
  const rawW = Math.round(baseHeight * ratio);
  const clampedW = Math.max(minWidth, Math.min(maxWidth, rawW));
  return { width: clampedW, height: baseHeight };
}

/**
 * CSS env(safe-area-inset-*) değerlerini okuyup Phaser mantıksal piksel birimine çevirir.
 */
export function readSafeAreaInsetsLogical(gameHeight: number): SafeAreaInsets {
  try {
    const style = window.getComputedStyle(document.documentElement);
    const parsePx = (prop: string): number => {
      const val = Number.parseFloat(style.getPropertyValue(prop));
      return Number.isFinite(val) ? Math.max(0, val) : 0;
    };
    const { vh } = getCssViewportSize();
    const scale = gameHeight / Math.max(1, vh);
    return {
      top: Math.min(48, Math.round(parsePx("--sat") * scale)),
      right: Math.min(84, Math.round(parsePx("--sar") * scale)),
      bottom: Math.min(44, Math.round(parsePx("--sab") * scale)),
      left: Math.min(84, Math.round(parsePx("--sal") * scale)),
    };
  } catch {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

export function getViewportMetrics(scene: Phaser.Scene): ViewportMetrics {
  const width = scene.scale.width;
  const height = scene.scale.height;
  const safeW = VIEW_LAYOUT_DATA.viewport.safeWidth;
  const sideBleed = Math.max(0, (width - safeW) / 2);
  return {
    width,
    height,
    centerX: width / 2,
    centerY: height / 2,
    safeLeft: sideBleed,
    safeRight: width - sideBleed,
    sideBleed,
    insets: readSafeAreaInsetsLogical(height),
  };
}

