import Phaser from "phaser";
import { MINIGAMES_DATA, t, type MinigameGrade } from "@kahveciniz/shared";
import { networkClient } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

interface GuidePoint {
  x: number;
  y: number;
  hit: boolean;
}

/**
 * Dokunmatik uyumlu Latte Art mini oyunu (Kalp / Yaprak).
 * Oyuncu fincan üzerinde parmakla/fareyle kesikli rehber boyunca süt döker.
 */
export class LatteArtModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private pourGraphics: Phaser.GameObjects.Graphics | null = null;
  private guideGraphics: Phaser.GameObjects.Graphics | null = null;
  private doneBtnText: Phaser.GameObjects.Text | null = null;

  private cupCx = 0;
  private cupCy = 0;
  private readonly cupRadius = 104;
  private guidePoints: GuidePoint[] = [];
  private isPouring = false;
  private pointerMoveHandler: ((p: Phaser.Input.Pointer) => void) | null = null;
  private pointerDownHandler: ((p: Phaser.Input.Pointer) => void) | null = null;
  private pointerUpHandler: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(): void {
    if (this.openFlag) {
      return;
    }
    this.openFlag = true;
    this.isPouring = false;
    networkClient.sendSetMinigameActive(true);

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;
    this.cupCx = cx;
    this.cupCy = cy - 4;

    const patterns = MINIGAMES_DATA.latteArt.patterns;
    const pattern = patterns[Math.floor(Math.random() * patterns.length)] ?? "heart";
    this.guidePoints = this.buildPatternPoints(pattern, this.cupCx, this.cupCy);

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
    panel.fillRoundedRect(cx - 220, cy - 204, 440, 408, 22);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 220, cy - 204, 440, 408, 22);

    const title = this.scene.add
      .text(
        cx,
        cy - 174,
        t("minigame.latteTitle", {
          pattern: pattern === "heart" ? t("minigame.patternHeart") : t("minigame.patternLeaf"),
        }),
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "21px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        },
      )
      .setOrigin(0.5)
      .setDepth(44);

    const hint = this.scene.add
      .text(cx, cy - 146, t("minigame.latteHint"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(44);

    // Üstten kahve fincanı
    const cupG = this.scene.add.graphics().setDepth(44);
    // Kulp
    cupG.lineStyle(12, 0xfffdf9, 1);
    cupG.strokeCircle(this.cupCx + this.cupRadius + 8, this.cupCy, 18);
    cupG.lineStyle(3, PALETTE.outline, 0.9);
    cupG.strokeCircle(this.cupCx + this.cupRadius + 8, this.cupCy, 22);
    // Porselen dış halka
    cupG.fillStyle(0xfffdf9, 1);
    cupG.fillCircle(this.cupCx, this.cupCy, this.cupRadius + 10);
    cupG.lineStyle(3, PALETTE.outline, 0.95);
    cupG.strokeCircle(this.cupCx, this.cupCy, this.cupRadius + 10);
    // Zengin espresso kreması
    cupG.fillStyle(0x8b5a2b, 1);
    cupG.fillCircle(this.cupCx, this.cupCy, this.cupRadius);
    cupG.fillStyle(0xa67142, 0.7);
    cupG.fillCircle(this.cupCx, this.cupCy, this.cupRadius - 12);

    this.guideGraphics = this.addGuideLayer();
    this.pourGraphics = this.scene.add.graphics().setDepth(46);

    const doneBtn = createRoundedButton(
      this.scene,
      cx - 60,
      cy + 158,
      190,
      46,
      t("minigame.latteDone", { pct: 0 }),
      () => this.finish(),
      PALETTE.success,
      0x40916c,
    ).setDepth(47);
    // Buton metnini dinamik güncellemek için referans al
    this.doneBtnText = doneBtn.list[1] as Phaser.GameObjects.Text;

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 120,
      cy + 158,
      110,
      46,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(47);

    this.elements = [dim, panel, title, hint, cupG, this.guideGraphics, this.pourGraphics, doneBtn, closeBtn];
    for (const el of this.elements) {
      if ("setScrollFactor" in el && typeof el.setScrollFactor === "function") {
        (el as unknown as { setScrollFactor: (x: number) => void }).setScrollFactor(0);
      }
    }

    this.pointerDownHandler = (p: Phaser.Input.Pointer) => {
      if (this.isInsideCup(p.x, p.y)) {
        this.isPouring = true;
        this.applyPourAt(p.x, p.y);
      }
    };
    this.pointerMoveHandler = (p: Phaser.Input.Pointer) => {
      if (this.isPouring && p.isDown && this.isInsideCup(p.x, p.y)) {
        this.applyPourAt(p.x, p.y);
      }
    };
    this.pointerUpHandler = () => {
      this.isPouring = false;
    };

    this.scene.input.on("pointerdown", this.pointerDownHandler);
    this.scene.input.on("pointermove", this.pointerMoveHandler);
    this.scene.input.on("pointerup", this.pointerUpHandler);
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.isPouring = false;
    networkClient.sendSetMinigameActive(false);
    if (this.pointerDownHandler) this.scene.input.off("pointerdown", this.pointerDownHandler);
    if (this.pointerMoveHandler) this.scene.input.off("pointermove", this.pointerMoveHandler);
    if (this.pointerUpHandler) this.scene.input.off("pointerup", this.pointerUpHandler);
    this.pointerDownHandler = null;
    this.pointerMoveHandler = null;
    this.pointerUpHandler = null;

    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
    this.pourGraphics = null;
    this.guideGraphics = null;
    this.doneBtnText = null;
  }

  private addGuideLayer(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(45);
    this.redrawGuides(g);
    return g;
  }

  private redrawGuides(g: Phaser.GameObjects.Graphics): void {
    g.clear();
    for (const pt of this.guidePoints) {
      g.fillStyle(pt.hit ? PALETTE.success : 0xfff8ee, pt.hit ? 0.9 : 0.45);
      g.fillCircle(pt.x, pt.y, pt.hit ? 6 : 5);
    }
  }

  private applyPourAt(x: number, y: number): void {
    if (!this.pourGraphics || !this.guideGraphics) {
      return;
    }
    // Kremsi süt köpüğü damlası
    this.pourGraphics.fillStyle(0xfffdf9, 0.92);
    this.pourGraphics.fillCircle(x, y, 11);
    this.pourGraphics.fillStyle(0xf6efe6, 0.6);
    this.pourGraphics.fillCircle(x + 2, y + 2, 7);

    const r = MINIGAMES_DATA.latteArt.hitRadiusPx;
    let hitCount = 0;
    for (const pt of this.guidePoints) {
      if (!pt.hit && Math.hypot(x - pt.x, y - pt.y) <= r) {
        pt.hit = true;
      }
      if (pt.hit) {
        hitCount += 1;
      }
    }

    this.redrawGuides(this.guideGraphics);
    const ratio = this.guidePoints.length > 0 ? hitCount / this.guidePoints.length : 0;
    this.doneBtnText?.setText(t("minigame.latteDone", { pct: Math.round(ratio * 100) }));

    if (ratio >= 0.92) {
      this.finish();
    }
  }

  private finish(): void {
    const hitCount = this.guidePoints.filter((p) => p.hit).length;
    const ratio = this.guidePoints.length > 0 ? hitCount / this.guidePoints.length : 0;
    const { perfectCoverage, goodCoverage } = MINIGAMES_DATA.latteArt;

    const grade: MinigameGrade =
      ratio >= perfectCoverage ? "perfect" : ratio >= goodCoverage ? "good" : "miss";

    if (grade === "perfect") {
      soundSystem.playClean();
    } else if (grade === "good") {
      soundSystem.playBrewReady();
    } else {
      soundSystem.playClick();
    }

    networkClient.sendSubmitMinigameResult("latte_art", grade);
    this.close();
  }

  private isInsideCup(x: number, y: number): boolean {
    return Math.hypot(x - this.cupCx, y - this.cupCy) <= this.cupRadius - 6;
  }

  private buildPatternPoints(
    pattern: "heart" | "leaf",
    cx: number,
    cy: number,
  ): GuidePoint[] {
    const pts: GuidePoint[] = [];
    if (pattern === "heart") {
      // Parametrik kalp eğrisi (18 kontrol noktası)
      for (let i = 0; i < 18; i += 1) {
        const angle = (i / 18) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(angle), 3);
        const hy =
          -(
            13 * Math.cos(angle) -
            5 * Math.cos(2 * angle) -
            2 * Math.cos(3 * angle) -
            Math.cos(4 * angle)
          );
        pts.push({ x: cx + hx * 3.4, y: cy + hy * 3.4 - 4, hit: false });
      }
    } else {
      // Yaprak / Rosetta deseni (orta sap + yan yapraklar)
      for (let i = -3; i <= 3; i += 1) {
        pts.push({ x: cx, y: cy + i * 20, hit: false });
      }
      for (const dy of [-34, -6, 22]) {
        pts.push({ x: cx - 34, y: cy + dy, hit: false });
        pts.push({ x: cx + 34, y: cy + dy, hit: false });
      }
    }
    return pts;
  }
}
