import Phaser from "phaser";
import {
  computeCafeStars,
  formatStarIcons,
  t,
  type DayStatsRecord,
  type DaySummaryEventPayload,
  type ReviewRecord,
} from "@kahveciniz/shared";
import { networkClient, type SyncedDayHistoryEntry } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { renderProfitChart, type ChartDayPoint } from "./StatsChartRenderer.js";
import { createRoundedButton } from "./uiPrimitives.js";

type SummaryTab = "summary" | "stats" | "reviews";

/**
 * N2a: Sekmeli Gün Sonu Özeti (Genel Özet | İstatistik & Grafik) ve gün içi geçmiş istatistik paneli.
 * N0 geniş ekran ortalaması ve ≥44px dokunmatik hedeflerle uyumludur.
 */
export class DaySummaryModal {
  private readonly scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container | null = null;
  private activeTab: SummaryTab = "summary";
  private currentSummary: DaySummaryEventPayload | null = null;
  private historyOnlyMode = false;
  private historyOnlyEntries: SyncedDayHistoryEntry[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.root !== null;
  }

  public close(): void {
    if (!this.root) return;
    this.root.destroy(true);
    this.root = null;
    this.currentSummary = null;
    this.historyOnlyMode = false;
  }

  public openDaySummary(summary: DaySummaryEventPayload): void {
    this.currentSummary = summary;
    this.historyOnlyMode = false;
    this.activeTab = "summary";
    if (summary.leveledUp) {
      soundSystem.playLevelUp();
    }
    this.render();
  }

  public openHistoryModal(entries: SyncedDayHistoryEntry[]): void {
    this.currentSummary = null;
    this.historyOnlyMode = true;
    this.historyOnlyEntries = entries.slice(-7);
    this.activeTab = "stats";
    this.render();
  }

  private render(): void {
    if (this.root) {
      this.root.destroy(true);
      this.root = null;
    }

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;
    const cardW = 540;
    const cardH = this.historyOnlyMode ? 430 : 470;
    const leftX = cx - cardW / 2;
    const topY = cy - cardH / 2;

    const root = this.scene.add.container(0, 0).setDepth(45);
    this.root = root;

    const dim = this.scene.add
      .rectangle(cx, cy, 2000, LAYOUT_METRICS.gameHeight + 100, 0x000000, 0.56)
      .setInteractive();
    if (this.historyOnlyMode) {
      dim.on("pointerdown", () => this.close());
    }
    root.add(dim);

    const blocker = this.scene.add.rectangle(cx, cy, cardW, cardH, 0x000000, 0).setInteractive();
    const card = this.scene.add.graphics();
    card.fillStyle(PALETTE.uiPanelBg, 1);
    card.fillRoundedRect(leftX, topY, cardW, cardH, 20);
    const borderCol =
      this.currentSummary?.leveledUp ? PALETTE.gold : PALETTE.woodDark;
    card.lineStyle(4, borderCol, 1);
    card.strokeRoundedRect(leftX, topY, cardW, cardH, 20);
    root.add([blocker, card]);

    // Başlık
    const titleStr = this.historyOnlyMode
      ? t("stats.modalTitle")
      : t("summary.title", { day: this.currentSummary?.day ?? 1 });
    root.add(
      this.scene.add
        .text(cx, topY + 28, titleStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "20px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0.5),
    );

    if (this.historyOnlyMode) {
      this.renderHistoryOnlyBody(root, leftX, topY, cardW, cardH);
      return;
    }

    // Sekme çubuğu (Genel Özet | İstatistik & Grafik | Yorumlar) — ≥44px dokunmatik alan
    const tabY = topY + 68;
    const tabW = 154;
    const tabs: { id: SummaryTab; label: string; x: number }[] = [
      { id: "summary", label: t("stats.tabSummary"), x: cx - tabW - 10 },
      { id: "stats", label: t("stats.tabStats"), x: cx },
      { id: "reviews", label: t("reviews.tab"), x: cx + tabW + 10 },
    ];
    for (const tab of tabs) {
      const active = this.activeTab === tab.id;
      const btn = this.scene.add.container(tab.x, tabY);
      const g = this.scene.add.graphics();
      g.fillStyle(active ? PALETTE.uiButtonPrimary : PALETTE.floorLight, 1);
      g.fillRoundedRect(-tabW / 2, -18, tabW, 36, 10);
      g.lineStyle(2, active ? PALETTE.outline : PALETTE.woodDark, 0.85);
      g.strokeRoundedRect(-tabW / 2, -18, tabW, 36, 10);
      const label = this.scene.add
        .text(0, 0, tab.label, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
          color: active ? PALETTE.uiTextLight : PALETTE.uiTextDark,
        })
        .setOrigin(0.5);
      btn.add([g, label]);
      btn.setSize(tabW, 44).setInteractive({ useHandCursor: true });
      btn.on("pointerdown", () => {
        if (this.activeTab === tab.id) return;
        soundSystem.playClick();
        this.activeTab = tab.id;
        this.render();
      });
      root.add(btn);
    }

    if (this.currentSummary) {
      if (this.activeTab === "summary") {
        this.renderSummaryTab(root, this.currentSummary, cx, topY, cardH);
      } else if (this.activeTab === "stats") {
        this.renderStatsTab(
          root,
          this.currentSummary.stats,
          this.currentSummary.recentHistory,
          leftX,
          topY + 98,
          cardW,
        );
      } else {
        this.renderReviewsTab(root, this.currentSummary, leftX, topY + 98, cardW);
      }

      // Alt aksiyon butonu: Yeni Güne Başla
      const nextBtn = createRoundedButton(
        this.scene,
        cx,
        topY + cardH - 36,
        244,
        46,
        t("summary.nextDay", { nextDay: this.currentSummary.day + 1 }),
        () => {
          soundSystem.playClick();
          this.close();
          networkClient.sendStartNextDay();
        },
        PALETTE.success,
        0x40916c,
      );
      root.add(nextBtn);
    }
  }

  private renderSummaryTab(
    root: Phaser.GameObjects.Container,
    summary: DaySummaryEventPayload,
    cx: number,
    topY: number,
    cardH: number,
  ): void {
    const repSign =
      summary.reputationDelta >= 0 ? `+${summary.reputationDelta}` : `${summary.reputationDelta}`;
    const lines = [
      t("summary.levelProgress", { level: summary.level, days: summary.completedDays }),
      t("summary.revenue", { amount: summary.revenue }),
      t("summary.tips", { amount: summary.tips }),
      ...(summary.wages > 0 ? [t("summary.wages", { amount: summary.wages })] : []),
      ...(summary.fixedExpenses > 0
        ? [t("summary.fixedExpenses", { amount: summary.fixedExpenses })]
        : []),
      ...(summary.unpaidExpensesDebt > 0
        ? [t("summary.unpaidDebt", { amount: summary.unpaidExpensesDebt })]
        : []),
      ...(summary.wasteCount > 0
        ? [t("summary.waste", { count: summary.wasteCount, value: summary.wasteValue })]
        : []),
      t("summary.served", { count: summary.servedCount }),
      t("summary.lost", { count: summary.lostCount }),
      t("summary.reputation", { delta: repSign }),
    ];

    root.add(
      this.scene.add
        .text(cx, topY + 190, lines.join("\n"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          lineSpacing: 5,
          align: "center",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0.5),
    );

    const infoBoxY = topY + cardH - 134;
    if (summary.leveledUp) {
      const box = this.scene.add.graphics();
      box.fillStyle(PALETTE.success, 0.16);
      box.fillRoundedRect(cx - 225, infoBoxY - 36, 450, 70, 12);
      box.lineStyle(2, PALETTE.success, 0.9);
      box.strokeRoundedRect(cx - 225, infoBoxY - 36, 450, 70, 12);
      root.add(box);

      root.add(
        this.scene.add
          .text(cx, infoBoxY - 18, t("summary.levelUpTitle", { level: summary.level }), {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "13px",
            fontStyle: "bold",
            color: "#1B6B46",
          })
          .setOrigin(0.5),
      );

      const unlockedList = summary.newlyUnlockedKeys.map((k) => t(k)).join(" • ");
      root.add(
        this.scene.add
          .text(cx, infoBoxY + 10, unlockedList || "-", {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "12px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
            align: "center",
            wordWrap: { width: 420 },
          })
          .setOrigin(0.5),
      );
    } else if (summary.nextLevelNumber !== null) {
      const missingParts: string[] = [];
      if (summary.nextLevelMissingDays > 0) {
        missingParts.push(t("summary.missingDays", { count: summary.nextLevelMissingDays }));
      }
      if (summary.nextLevelMissingRep > 0) {
        missingParts.push(t("summary.missingRep", { count: summary.nextLevelMissingRep }));
      }
      const needText =
        missingParts.length > 0
          ? t("summary.nextLevelNeed", {
              next: summary.nextLevelNumber,
              missing: missingParts.join(" + "),
            })
          : "";
      if (needText) {
        root.add(
          this.scene.add
            .text(cx, infoBoxY, needText, {
              fontFamily: "Segoe UI, system-ui, sans-serif",
              fontSize: "12px",
              fontStyle: "bold",
              color: PALETTE.uiTextMuted,
              backgroundColor: "#EFE2CF",
              padding: { x: 10, y: 5 },
            })
            .setOrigin(0.5),
        );
      }
    } else {
      root.add(
        this.scene.add
          .text(cx, infoBoxY, t("summary.maxLevel"), {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "13px",
            fontStyle: "bold",
            color: "#1B6B46",
          })
          .setOrigin(0.5),
      );
    }

    root.add(
      this.scene.add
        .text(cx, topY + cardH - 76, t("summary.autoSaved", { day: summary.day }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0.5),
    );
  }

  private renderStatsTab(
    root: Phaser.GameObjects.Container,
    stats: DayStatsRecord | SyncedDayHistoryEntry,
    history: ChartDayPoint[],
    leftX: number,
    startY: number,
    cardW: number,
  ): void {
    const totalIncome = stats.revenue + stats.tips;
    const netSign = stats.netProfit >= 0 ? `+${stats.netProfit}` : `${stats.netProfit}`;
    const topSellerStr = stats.topSellerRecipeId
      ? t("stats.topSeller", {
          name: t(`recipe.${stats.topSellerRecipeId}`),
          count: stats.topSellerCount,
        })
      : t("stats.topSellerNone");

    // Sol ve sağ iki kompakt bilgi sütunu
    const col1X = leftX + 28;
    const col2X = leftX + cardW / 2 + 12;

    root.add(
      this.scene.add
        .text(col1X, startY + 8, t("stats.totalIncome", { amount: totalIncome }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
          color: "#1B6B46",
        })
        .setOrigin(0, 0.5),
    );
    root.add(
      this.scene.add
        .text(col1X, startY + 30, t("stats.totalExpenses", { amount: stats.expenses }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          color: "#9A3412",
        })
        .setOrigin(0, 0.5),
    );
    root.add(
      this.scene.add
        .text(col1X, startY + 54, t("stats.netProfit", { amount: netSign }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: stats.netProfit >= 0 ? "#1B6B46" : "#B91C1C",
        })
        .setOrigin(0, 0.5),
    );

    root.add(
      this.scene.add
        .text(col2X, startY + 8, topSellerStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5),
    );
    root.add(
      this.scene.add
        .text(col2X, startY + 30, t("stats.avgWait", { sec: stats.avgWaitTimeSec }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5),
    );
    root.add(
      this.scene.add
        .text(
          col2X,
          startY + 54,
          t("stats.wasteLine", { count: stats.wasteCount, value: stats.wasteValue }),
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "12px",
            color: stats.wasteCount > 0 ? "#B91C1C" : PALETTE.uiTextMuted,
          },
        )
        .setOrigin(0, 0.5),
    );

    // Müşteri memnuniyet dağılımı şeridi
    const priceImpact = stats.priceImpactSummary
      ? `  •  ${t("pricing.impactLabel", { summary: t(stats.priceImpactSummary) })}`
      : "";
    root.add(
      this.scene.add
        .text(
          leftX + cardW / 2,
          startY + 82,
          `${t("stats.customersBreakdown", {
            happy: stats.happyCount,
            neutral: stats.neutralCount,
            angry: stats.angryCount,
            lost: stats.lostCount,
          })}${priceImpact}`,
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
            backgroundColor: "#EFE2CF",
            padding: { x: 10, y: 4 },
          },
        )
        .setOrigin(0.5),
    );

    // Çok günlü mini grafik
    renderProfitChart(this.scene, root, leftX + 24, startY + 104, cardW - 48, 178, history);
  }

  private renderReviewsTab(
    root: Phaser.GameObjects.Container,
    summary: DaySummaryEventPayload,
    leftX: number,
    startY: number,
    cardW: number,
  ): void {
    const st = networkClient.getState();
    const stars = computeCafeStars(
      st?.reputation ?? 10,
      summary.level,
      summary.recentHistory,
    );
    const icons = formatStarIcons(stars);

    root.add(
      this.scene.add
        .text(
          leftX + cardW / 2,
          startY + 14,
          t("reviews.cafeRating", { icons, stars: stars.toFixed(1) }),
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "15px",
            fontStyle: "bold",
            color: "#92400E",
            backgroundColor: "#FEF3C7",
            padding: { x: 14, y: 5 },
          },
        )
        .setOrigin(0.5),
    );

    const reviews: ReviewRecord[] = (summary.reviews ?? []).slice(0, 4);
    if (reviews.length === 0) {
      root.add(
        this.scene.add
          .text(leftX + cardW / 2, startY + 130, t("reviews.empty"), {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "13px",
            color: PALETTE.uiTextMuted,
          })
          .setOrigin(0.5),
      );
      return;
    }

    reviews.forEach((rev, idx) => {
      const cardY = startY + 46 + idx * 62;
      const g = this.scene.add.graphics();
      g.fillStyle(rev.isCritic ? 0xfef3c7 : PALETTE.floorLight, 0.98);
      g.fillRoundedRect(leftX + 24, cardY, cardW - 48, 54, 10);
      g.lineStyle(rev.isCritic ? 2 : 1.5, rev.isCritic ? PALETTE.gold : PALETTE.woodDark, 0.7);
      g.strokeRoundedRect(leftX + 24, cardY, cardW - 48, 54, 10);
      root.add(g);

      const revStars = "★".repeat(Math.max(1, Math.min(5, Math.round(rev.stars))));
      root.add(
        this.scene.add
          .text(leftX + 36, cardY + 14, `${rev.author}`, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "12px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
          })
          .setOrigin(0, 0.5),
      );
      root.add(
        this.scene.add
          .text(leftX + cardW - 36, cardY + 14, revStars, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "12px",
            fontStyle: "bold",
            color: "#D97706",
          })
          .setOrigin(1, 0.5),
      );
      root.add(
        this.scene.add
          .text(leftX + 36, cardY + 35, `“${rev.text}”`, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            color: PALETTE.uiTextMuted,
            wordWrap: { width: cardW - 76 },
          })
          .setOrigin(0, 0.5),
      );
    });
  }

  private renderHistoryOnlyBody(
    root: Phaser.GameObjects.Container,
    leftX: number,
    topY: number,
    cardW: number,
    cardH: number,
  ): void {
    const lastEntry = this.historyOnlyEntries[this.historyOnlyEntries.length - 1];
    if (lastEntry) {
      this.renderStatsTab(root, lastEntry, this.historyOnlyEntries, leftX, topY + 62, cardW);
    } else {
      renderProfitChart(this.scene, root, leftX + 24, topY + 92, cardW - 48, 210, []);
    }

    const closeBtn = createRoundedButton(
      this.scene,
      leftX + cardW / 2,
      topY + cardH - 36,
      160,
      44,
      t("stats.close"),
      () => {
        soundSystem.playClick();
        this.close();
      },
      PALETTE.registerBody,
      PALETTE.woodDark,
    );
    root.add(closeBtn);
  }
}
