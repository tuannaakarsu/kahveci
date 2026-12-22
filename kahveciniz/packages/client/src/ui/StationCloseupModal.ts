import Phaser from "phaser";
import { t, type StationStatus } from "@kahveciniz/shared";
import { drawDetailedCoffeeMachine } from "../entities/drawMachineDetailed.js";
import { networkClient, type SyncedStation } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * Makineye tıklanınca açılan yakın plan kahve istasyonu görünümü.
 * Damlama, buhar, basınç manometresi ve bardağın dolma animasyonlarını büyük ölçekte gösterir.
 */
export class StationCloseupModal {
  private readonly scene: Phaser.Scene;
  private readonly onRequestBrew?: (stationId: string, equipmentId: string) => void;
  private activeStationId: string | null = null;
  private lastActionStatus: StationStatus | null = null;

  private elements: Phaser.GameObjects.GameObject[] = [];
  private machineGraphics: Phaser.GameObjects.Graphics | null = null;
  private progressBarGraphics: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private actionButton: Phaser.GameObjects.Container | null = null;

  constructor(
    scene: Phaser.Scene,
    onRequestBrew?: (stationId: string, equipmentId: string) => void,
  ) {
    this.scene = scene;
    this.onRequestBrew = onRequestBrew;
  }

  public isOpen(): boolean {
    return this.activeStationId !== null;
  }

  public getActiveStationId(): string | null {
    return this.activeStationId;
  }

  public open(stationId: string): void {
    if (this.activeStationId === stationId) {
      return;
    }
    this.close();
    this.activeStationId = stationId;
    this.lastActionStatus = null;

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;

    // Arka plan karartma (dışarı tıklayınca kapatır)
    const dim = this.scene.add
      .rectangle(
        LAYOUT_METRICS.gameWidth / 2,
        LAYOUT_METRICS.gameHeight / 2,
        LAYOUT_METRICS.gameWidth,
        LAYOUT_METRICS.gameHeight,
        0x000000,
        0.52,
      )
      .setDepth(32)
      .setInteractive();

    dim.on("pointerdown", () => this.close());

    // Ana panel kartı
    const panel = this.scene.add.graphics().setDepth(33);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - 250, cy - 205, 500, 410, 22);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 250, cy - 205, 500, 410, 22);

    // Panel tıklamalarının dış karartmaya gitmesini engelle
    const panelBlocker = this.scene.add
      .rectangle(cx, cy, 500, 410, 0x000000, 0)
      .setDepth(33)
      .setInteractive();

    this.titleText = this.scene.add
      .text(cx, cy - 172, t("closeup.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(34);

    const subtitle = this.scene.add
      .text(cx, cy - 144, t("closeup.subtitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(34);

    this.machineGraphics = this.scene.add.graphics().setDepth(34);
    this.progressBarGraphics = this.scene.add.graphics().setDepth(34);

    this.statusText = this.scene.add
      .text(cx, cy + 108, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(34);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 150,
      cy + 158,
      110,
      40,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(36);

    this.elements = [
      dim,
      panel,
      panelBlocker,
      this.titleText,
      subtitle,
      this.machineGraphics,
      this.progressBarGraphics,
      this.statusText,
      closeBtn,
    ];
    for (const el of this.elements) {
      if ("setScrollFactor" in el && typeof el.setScrollFactor === "function") {
        (el as unknown as { setScrollFactor: (x: number) => void }).setScrollFactor(0);
      }
    }
  }

  public close(): void {
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
    this.actionButton?.destroy();
    this.actionButton = null;
    this.machineGraphics = null;
    this.progressBarGraphics = null;
    this.titleText = null;
    this.statusText = null;
    this.activeStationId = null;
    this.lastActionStatus = null;
  }

  public update(timeSec: number, station: SyncedStation | undefined): void {
    if (!this.activeStationId || !station || !this.machineGraphics || !this.progressBarGraphics || !this.statusText) {
      return;
    }

    this.titleText?.setText(t(`equipment.${station.equipmentId}`));

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;
    const ratio = station.duration > 0 ? Math.min(1, station.progress / station.duration) : 0;

    // Büyük ölçekli canlı makine çizimi
    this.machineGraphics.clear();
    drawDetailedCoffeeMachine(this.machineGraphics, {
      equipmentId: station.equipmentId,
      cx,
      cy: cy - 16,
      scale: 1.5,
      status: station.status,
      progressRatio: ratio,
      timeSec,
    });

    // İlerleme çubuğu
    const barW = 300;
    const barH = 14;
    const bx = cx - barW / 2;
    const by = cy + 82;
    this.progressBarGraphics.clear();
    this.progressBarGraphics.fillStyle(0xe2d6c5, 1);
    this.progressBarGraphics.fillRoundedRect(bx, by, barW, barH, 7);
    const fillRatio = station.status === "ready" ? 1 : station.status === "brewing" ? ratio : 0;
    if (fillRatio > 0) {
      this.progressBarGraphics.fillStyle(
        station.status === "ready" ? PALETTE.success : PALETTE.warning,
        1,
      );
      this.progressBarGraphics.fillRoundedRect(
        bx + 2,
        by + 2,
        Math.max(6, (barW - 4) * fillRatio),
        barH - 4,
        5,
      );
    }
    this.progressBarGraphics.lineStyle(2, PALETTE.outline, 0.85);
    this.progressBarGraphics.strokeRoundedRect(bx, by, barW, barH, 7);

    // Durum yazısı
    const pct = Math.round(ratio * 100);
    if (station.status === "idle") {
      this.statusText.setText(t("station.idle"));
    } else if (station.status === "brewing") {
      this.statusText.setText(t("closeup.brewingBtn", { pct }));
    } else {
      this.statusText.setText(t("station.ready"));
    }

    // Durum değiştiyse ana aksiyon butonunu yenile
    if (this.lastActionStatus !== station.status) {
      this.rebuildActionButton(station, cx - 56, cy + 158);
      this.lastActionStatus = station.status;
    }
  }

  private rebuildActionButton(station: SyncedStation, x: number, y: number): void {
    this.actionButton?.destroy();
    this.actionButton = null;

    if (station.status === "idle") {
      this.actionButton = createRoundedButton(
        this.scene,
        x,
        y,
        220,
        44,
        t("closeup.brewBtn"),
        () => {
          soundSystem.playClick();
          const stId = station.id;
          const eqId = station.equipmentId;
          this.close();
          this.onRequestBrew?.(stId, eqId);
        },
        PALETTE.uiButtonPrimary,
        PALETTE.uiButtonHover,
      )
        .setScrollFactor(0)
        .setDepth(36);
    } else if (station.status === "ready") {
      this.actionButton = createRoundedButton(
        this.scene,
        x,
        y,
        220,
        44,
        t("closeup.collectBtn"),
        () => {
          soundSystem.playClick();
          networkClient.sendCollectBrew(station.id);
          this.close();
        },
        PALETTE.success,
        0x40916c,
      )
        .setScrollFactor(0)
        .setDepth(36);
    }
  }
}

