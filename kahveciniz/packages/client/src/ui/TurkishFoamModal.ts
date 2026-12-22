import Phaser from "phaser";
import { MINIGAMES_DATA, t, type MinigameGrade } from "@kahveciniz/shared";
import { drawDetailedCoffeeMachine } from "../entities/drawMachineDetailed.js";
import { networkClient } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * Dokunmatik uyumlu Türk Kahvesi Köpük Mini Oyunu:
 * Cezvede köpük yükselirken yeşil ideal bölgeye geldiğinde tek dokunuşla "Ocaktan Çek!" yapılır.
 */
export class TurkishFoamModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private stoveGraphics: Phaser.GameObjects.Graphics | null = null;
  private gaugeGraphics: Phaser.GameObjects.Graphics | null = null;
  private foamLevel = 0.08;
  private stationId: string | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(stationId: string, initialProgress = 0.08): void {
    if (this.openFlag) {
      return;
    }
    this.openFlag = true;
    this.stationId = stationId;
    this.foamLevel = Math.max(0.08, Math.min(0.65, initialProgress));
    networkClient.sendSetMinigameActive(true, stationId);

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;

    const dim = this.scene.add
      .rectangle(
        LAYOUT_METRICS.gameWidth / 2,
        LAYOUT_METRICS.gameHeight / 2,
        LAYOUT_METRICS.gameWidth,
        LAYOUT_METRICS.gameHeight,
        0x000000,
        0.58,
      )
      .setDepth(42)
      .setInteractive();

    const panel = this.scene.add.graphics().setDepth(43);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - 220, cy - 196, 440, 392, 22);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 220, cy - 196, 440, 392, 22);

    const title = this.scene.add
      .text(cx, cy - 166, t("minigame.foamTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "21px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(44);

    const hint = this.scene.add
      .text(cx, cy - 138, t("minigame.foamHint"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(44);

    this.stoveGraphics = this.scene.add.graphics().setDepth(44);
    this.gaugeGraphics = this.scene.add.graphics().setDepth(45);

    const pullBtn = createRoundedButton(
      this.scene,
      cx - 56,
      cy + 148,
      210,
      48,
      t("minigame.foamPullBtn"),
      () => this.pullFromStove(),
      PALETTE.success,
      0x40916c,
    ).setDepth(47);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 124,
      cy + 148,
      104,
      48,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(47);

    this.elements = [
      dim,
      panel,
      title,
      hint,
      this.stoveGraphics,
      this.gaugeGraphics,
      pullBtn,
      closeBtn,
    ];
    for (const el of this.elements) {
      if ("setScrollFactor" in el && typeof el.setScrollFactor === "function") {
        (el as unknown as { setScrollFactor: (x: number) => void }).setScrollFactor(0);
      }
    }
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.stationId = null;
    networkClient.sendSetMinigameActive(false);
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
    this.stoveGraphics = null;
    this.gaugeGraphics = null;
  }

  public update(dtSec: number, timeSec: number): void {
    if (!this.openFlag || !this.stoveGraphics || !this.gaugeGraphics) {
      return;
    }

    // İstasyon sunucuda zaten bittiyse (normal süre doldu veya başka oyuncu çekti) kapat
    if (this.stationId) {
      const st = networkClient.getState()?.stations.get(this.stationId);
      if (!st || st.status !== "brewing") {
        this.close();
        return;
      }
    }

    this.foamLevel += MINIGAMES_DATA.turkishFoam.riseSpeedPerSec * dtSec;
    if (this.foamLevel >= 1.02) {
      // Taştı / Yanık!
      this.finish("burned");
      return;
    }

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;

    // Cezve ve yükselen köpük
    this.stoveGraphics.clear();
    drawDetailedCoffeeMachine(this.stoveGraphics, {
      equipmentId: "turkish_stove",
      cx: cx - 36,
      cy: cy + 8,
      scale: 1.35,
      status: "brewing",
      progressRatio: Math.min(1, this.foamLevel),
      timeSec,
    });

    // Dikey köpük zamanlama göstergesi
    const gx = cx + 118;
    const gy = cy - 92;
    const gw = 38;
    const gh = 196;
    const cfg = MINIGAMES_DATA.turkishFoam;

    const g = this.gaugeGraphics;
    g.clear();
    g.fillStyle(0xe2d6c5, 1);
    g.fillRoundedRect(gx, gy, gw, gh, 10);

    // Sarı "İyi" bölge
    const goodTop = gy + gh * (1 - cfg.goodMax);
    const goodH = gh * (cfg.goodMax - cfg.goodMin);
    g.fillStyle(PALETTE.warning, 0.55);
    g.fillRect(gx + 3, goodTop, gw - 6, goodH);

    // Yeşil "Mükemmel" bölge
    const perfTop = gy + gh * (1 - cfg.perfectMax);
    const perfH = gh * (cfg.perfectMax - cfg.perfectMin);
    g.fillStyle(PALETTE.success, 0.85);
    g.fillRect(gx + 3, perfTop, gw - 6, perfH);

    // Yükselen köpük dolumu
    const clamped = Math.max(0, Math.min(1, this.foamLevel));
    const fillH = gh * clamped;
    g.fillStyle(0xc68b59, 0.9);
    g.fillRoundedRect(gx + 6, gy + gh - fillH, gw - 12, Math.max(6, fillH), 6);

    // İbre çizgisi
    const lineY = gy + gh * (1 - clamped);
    g.lineStyle(3.5, PALETTE.outline, 1);
    g.lineBetween(gx - 6, lineY, gx + gw + 6, lineY);

    g.lineStyle(2.5, PALETTE.outline, 0.95);
    g.strokeRoundedRect(gx, gy, gw, gh, 10);
  }

  private pullFromStove(): void {
    const cfg = MINIGAMES_DATA.turkishFoam;
    const v = this.foamLevel;
    const grade: MinigameGrade =
      v >= cfg.perfectMin && v <= cfg.perfectMax
        ? "perfect"
        : v >= cfg.goodMin && v <= cfg.goodMax
          ? "good"
          : "miss";
    this.finish(grade);
  }

  private finish(grade: MinigameGrade): void {
    if (grade === "perfect") {
      soundSystem.playClean();
    } else if (grade === "good") {
      soundSystem.playBrewReady();
    } else {
      soundSystem.playAlert();
    }
    networkClient.sendSubmitMinigameResult("turkish_foam", grade, this.stationId ?? undefined);
    this.close();
  }
}

