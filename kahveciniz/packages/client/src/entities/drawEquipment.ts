import type Phaser from "phaser";
import type { StationStatus } from "@kahveciniz/shared";
import { PALETTE } from "../theme/palette.js";

/**
 * Filtre kahve makinesini durumuna göre (boş / demleniyor / hazır) çizer.
 */
export function drawFilterBrewer(
  g: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  status: StationStatus,
  progressRatio: number,
): void {
  g.clear();

  // Hazır veya demleniyor dış vurgusu
  if (status === "ready") {
    g.lineStyle(3.5, PALETTE.success, 1);
    g.strokeRoundedRect(centerX - 28, centerY - 28, 56, 56, 12);
  } else if (status === "brewing") {
    g.lineStyle(2.5, PALETTE.warning, 0.95);
    g.strokeRoundedRect(centerX - 26, centerY - 26, 52, 52, 12);
  }

  // Makine gövdesi
  g.fillStyle(PALETTE.machineBody, 1);
  g.fillRoundedRect(centerX - 18, centerY - 20, 36, 40, 8);

  // Üst kapak
  g.fillStyle(PALETTE.machineAccent, 1);
  g.fillRoundedRect(centerX - 16, centerY - 18, 32, 10, 4);

  // Cam sürahi (carafe)
  g.fillStyle(PALETTE.carafeGlass, 0.9);
  g.fillRoundedRect(centerX - 11, centerY - 4, 22, 18, 5);

  // Kahve doluluk seviyesi
  const fillRatio = status === "ready" ? 1 : status === "brewing" ? progressRatio : 0.12;
  const liquidHeight = Math.max(2, Math.round(14 * fillRatio));
  g.fillStyle(PALETTE.coffeeLiquid, 1);
  g.fillRoundedRect(
    centerX - 9,
    centerY + 12 - liquidHeight,
    18,
    liquidHeight,
    3,
  );

  // Dış çizgi
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(centerX - 18, centerY - 20, 36, 40, 8);

  // Durum ışığı
  const ledColor =
    status === "ready"
      ? PALETTE.success
      : status === "brewing"
        ? PALETTE.warning
        : PALETTE.machineAccent;
  g.fillStyle(ledColor, 1);
  g.fillCircle(centerX + 10, centerY - 13, 3);

  // Demleme ilerleme çubuğu
  if (status === "brewing") {
    const barW = 46;
    const barH = 7;
    const bx = centerX - barW / 2;
    const by = centerY - 34;
    g.fillStyle(PALETTE.outline, 0.85);
    g.fillRoundedRect(bx, by, barW, barH, 3);
    g.fillStyle(PALETTE.warning, 1);
    g.fillRoundedRect(bx + 1, by + 1, Math.max(2, (barW - 2) * progressRatio), barH - 2, 2);
  }
}

