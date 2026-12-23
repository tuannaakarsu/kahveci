/**
 * Çalışma zamanı oyun durumu enum ve yardımcı tipleri.
 */

export type CustomerBehaviorState =
  | "entering"
  | "queuing"
  | "ordering"
  | "waiting_order"
  | "walking_to_seat"
  | "seated"
  | "leaving";

export type StationStatus = "idle" | "brewing" | "ready";

export type DayPhase = "open" | "summary";

export type WeatherId = "sunny" | "rainy" | "cold" | "hot";

export type ToastKind = "info" | "success" | "warning" | "error";

/** Grid koordinatını piksel merkezine çevirir. */
export function tileToWorld(tileX: number, tileY: number, tileSize: number): { x: number; y: number } {
  return {
    x: tileX * tileSize + tileSize / 2,
    y: tileY * tileSize + tileSize / 2,
  };
}

