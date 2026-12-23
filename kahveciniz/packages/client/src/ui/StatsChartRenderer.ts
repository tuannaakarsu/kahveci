import Phaser from "phaser";
import { t } from "@kahveciniz/shared";
import { PALETTE } from "../theme/palette.js";

export interface ChartDayPoint {
  day: number;
  netProfit: number;
  revenue: number;
  tips: number;
  expenses: number;
}

/**
 * N2a: Son günlerin net kârını (pozitif yeşil, negatif kırmızı) Phaser Graphics ile çizen mini sütun grafik.
 */
export function renderProfitChart(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  x: number,
  y: number,
  width: number,
  height: number,
  points: ChartDayPoint[],
): void {
  const g = scene.add.graphics();
  g.fillStyle(PALETTE.floorLight, 0.9);
  g.fillRoundedRect(x, y, width, height, 10);
  g.lineStyle(1.5, PALETTE.woodDark, 0.45);
  g.strokeRoundedRect(x, y, width, height, 10);
  parent.add(g);

  parent.add(
    scene.add
      .text(x + 12, y + 12, t("stats.chartTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5),
  );

  if (points.length === 0) {
    parent.add(
      scene.add
        .text(x + width / 2, y + height / 2 + 6, t("stats.noHistory"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          color: PALETTE.uiTextMuted,
          align: "center",
          wordWrap: { width: width - 24 },
        })
        .setOrigin(0.5),
    );
    return;
  }

  const plotLeft = x + 18;
  const plotRight = x + width - 18;
  const plotTop = y + 32;
  const plotBottom = y + height - 22;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const hasNeg = points.some((p) => p.netProfit < 0);
  const maxAbs = Math.max(
    50,
    ...points.map((p) => Math.abs(p.netProfit)),
  );

  // Sıfır çizgisi: negatif değer varsa ortada, yoksa altta
  const zeroY = hasNeg ? plotTop + plotH * 0.62 : plotBottom;
  g.lineStyle(1.5, PALETTE.woodDark, 0.4);
  g.beginPath();
  g.moveTo(plotLeft, zeroY);
  g.lineTo(plotRight, zeroY);
  g.strokePath();

  const slotW = plotW / Math.max(1, points.length);
  const barW = Math.min(34, Math.max(16, slotW * 0.56));
  const maxUpH = zeroY - plotTop - 8;
  const maxDownH = plotBottom - zeroY - 6;

  points.forEach((pt, idx) => {
    const cx = plotLeft + slotW * (idx + 0.5);
    const ratio = Math.min(1, Math.abs(pt.netProfit) / maxAbs);
    const positive = pt.netProfit >= 0;
    const barH = Math.max(4, ratio * (positive ? maxUpH : Math.max(8, maxDownH)));
    const barTop = positive ? zeroY - barH : zeroY;

    g.fillStyle(positive ? PALETTE.success : PALETTE.danger, 0.92);
    g.fillRoundedRect(cx - barW / 2, barTop, barW, barH, 4);
    g.lineStyle(1, PALETTE.outline, 0.5);
    g.strokeRoundedRect(cx - barW / 2, barTop, barW, barH, 4);

    // Değer etiketi
    const valStr = pt.netProfit >= 0 ? `+${pt.netProfit}` : `${pt.netProfit}`;
    parent.add(
      scene.add
        .text(cx, positive ? barTop - 8 : barTop + barH + 7, valStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
          color: positive ? "#1B6B46" : "#B91C1C",
        })
        .setOrigin(0.5),
    );

    // Gün etiketi
    parent.add(
      scene.add
        .text(cx, plotBottom + 10, t("stats.dayShort", { day: pt.day }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0.5),
    );
  });
}
