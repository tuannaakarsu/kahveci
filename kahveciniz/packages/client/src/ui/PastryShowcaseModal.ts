import Phaser from "phaser";
import { PASTRIES_DATA, t } from "@kahveciniz/shared";
import { networkClient, type SyncedCafeState } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { hexStringToNumber, LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * Pasta Vitrini Yakın Plan (Kamera öne ve aşağı yakınlaşır):
 * Cam içindeki tatlılar tazelik/bayatlık durumlarıyla görünür.
 * Oyuncu tatlıyı seçer, maşa animasyonuyla porselen tabağa koyar, kamera geri döner.
 */
export class PastryShowcaseModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private animatingTongs = false;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private contentElements: Phaser.GameObjects.GameObject[] = [];
  private tongsGraphics: Phaser.GameObjects.Graphics | null = null;
  private lastFp = "";

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(focusX: number, focusY: number): void {
    if (this.openFlag) {
      return;
    }
    this.openFlag = true;
    this.animatingTongs = false;
    this.lastFp = "";

    // Kamerayı pasta vitrinine öne ve aşağı doğru yakınlaştır
    const cam = this.scene.cameras.main;
    cam.pan(focusX, focusY - 20, 240, "Sine.easeOut", true);
    cam.zoomTo(1.38, 240, "Sine.easeOut", true);

    this.buildFrame();
    const state = networkClient.getState();
    if (state) {
      this.renderTrays(state);
    }
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.animatingTongs = false;
    this.clearContent();
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
    this.tongsGraphics = null;

    // Kamerayı tezgah arkasına yumuşakça geri döndür
    const cam = this.scene.cameras.main;
    cam.pan(LAYOUT_METRICS.gameWidth / 2, LAYOUT_METRICS.gameHeight / 2, 240, "Sine.easeOut", true);
    cam.zoomTo(1, 240, "Sine.easeOut", true);
  }

  public update(state: SyncedCafeState | null): void {
    if (!this.openFlag || !state || this.animatingTongs) {
      return;
    }
    if (state.phase !== "open") {
      this.close();
      return;
    }

    const fp = this.computeFp(state);
    if (fp !== this.lastFp) {
      this.lastFp = fp;
      this.renderTrays(state);
    }
  }

  private buildFrame(): void {
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;

    const dim = this.scene.add
      .rectangle(
        LAYOUT_METRICS.gameWidth / 2,
        LAYOUT_METRICS.gameHeight / 2,
        LAYOUT_METRICS.gameWidth,
        LAYOUT_METRICS.gameHeight,
        0x000000,
        0.52,
      )
      .setScrollFactor(0)
      .setDepth(42)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setScrollFactor(0).setDepth(43);
    // Cam vitrin çerçevesi
    panel.fillStyle(0xeef6fb, 0.98);
    panel.fillRoundedRect(cx - 310, cy - 196, 620, 392, 22);
    panel.lineStyle(5, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 310, cy - 196, 620, 392, 22);
    // Cam parlama şeridi
    panel.lineStyle(5, 0xffffff, 0.45);
    panel.lineBetween(cx - 280, cy - 110, cx - 220, cy - 170);

    const blocker = this.scene.add
      .rectangle(cx, cy, 620, 392, 0x000000, 0)
      .setScrollFactor(0)
      .setDepth(43)
      .setInteractive();

    const title = this.scene.add
      .text(cx, cy - 166, t("pastry.showcaseTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "21px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(44);

    const hint = this.scene.add
      .text(cx, cy - 138, t("pastry.showcaseHint"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(44);

    // Alt porselen tabak (maşayla tatlı buraya bırakılır)
    const plateG = this.scene.add.graphics().setScrollFactor(0).setDepth(44);
    plateG.fillStyle(0xfffdf9, 1);
    plateG.fillEllipse(cx - 70, cy + 144, 128, 36);
    plateG.lineStyle(2.5, PALETTE.woodMain, 1);
    plateG.strokeEllipse(cx - 70, cy + 144, 128, 36);
    plateG.lineStyle(1.5, PALETTE.gold, 0.8);
    plateG.strokeEllipse(cx - 70, cy + 144, 96, 24);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 210,
      cy + 146,
      116,
      44,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    )
      .setScrollFactor(0)
      .setDepth(46);

    this.tongsGraphics = this.scene.add.graphics().setScrollFactor(0).setDepth(48);

    this.elements = [dim, panel, blocker, title, hint, plateG, closeBtn, this.tongsGraphics];
  }

  private clearContent(): void {
    for (const el of this.contentElements) {
      el.destroy();
    }
    this.contentElements = [];
  }

  private renderTrays(state: SyncedCafeState): void {
    this.clearContent();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;

    const bestSource = this.getBestUnlockedSource(state);
    const sourceShort =
      bestSource === "kitchen_bake"
        ? "Mutfak"
        : bestSource === "bakery_order"
          ? "Fırın"
          : "Mağaza";

    PASTRIES_DATA.items.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = cx - 148 + col * 296;
      const ty = cy - 64 + row * 124;

      const slot = state.pastryDisplay.get(item.id);
      const fresh = slot?.freshCount ?? 0;
      const stale = slot?.staleCount ?? 0;
      const total = fresh + stale;
      const colorNum = hexStringToNumber(item.color, 0xd99b52);

      // Cam raf tepsisi
      const g = this.scene.add.graphics().setScrollFactor(0).setDepth(44);
      g.fillStyle(0xfffaf2, 1);
      g.fillRoundedRect(tx - 134, ty - 48, 268, 106, 12);
      g.lineStyle(2, PALETTE.uiPanelBorder, 1);
      g.strokeRoundedRect(tx - 134, ty - 48, 268, 106, 12);

      // Tatlı çizimi
      const pX = tx - 92;
      const pY = ty - 6;
      if (total > 0) {
        g.fillStyle(colorNum, fresh > 0 ? 1 : 0.55);
        if (item.id === "croissant") {
          g.fillEllipse(pX, pY, 44, 24);
        } else if (item.id === "cheesecake") {
          g.fillTriangle(pX - 20, pY + 12, pX + 22, pY + 12, pX + 6, pY - 18);
        } else {
          g.fillRoundedRect(pX - 20, pY - 14, 40, 28, 6);
        }
        g.lineStyle(2, PALETTE.outline, 0.9);
        g.strokeCircle(pX, pY, 24);
      } else {
        g.lineStyle(1.8, 0x9ca3af, 0.7);
        g.strokeCircle(pX, pY, 22);
      }

      const nameTxt = this.scene.add
        .text(tx - 54, ty - 28, t(item.nameKey), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "15px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(45);

      const statusStr =
        total === 0
          ? t("pastry.empty")
          : `${t("pastry.fresh", { count: fresh })}${stale > 0 ? ` • ${t("pastry.stale", { count: stale })}` : ""}`;
      const statusTxt = this.scene.add
        .text(tx - 54, ty - 8, statusStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: stale > 0 && fresh === 0 ? "#C44536" : PALETTE.uiTextMuted,
        })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(45);

      this.contentElements.push(g, nameTxt, statusTxt);

      // Maşayla Al butonu (stok varsa)
      if (total > 0) {
        const pickBtn = createRoundedButton(
          this.scene,
          tx - 4,
          ty + 28,
          104,
          34,
          t("pastry.pickBtn"),
          () => this.animateTongsAndPick(item.id, pX, pY, colorNum),
          PALETTE.success,
          0x40916c,
        )
          .setScrollFactor(0)
          .setDepth(46);
        this.contentElements.push(pickBtn);
      }

      // En iyi tedarik kaynağından stok yenileme (+4)
      const cost = item.costs[bestSource];
      const canRestock = total < item.maxPerSlot && state.money >= cost;
      const restockBtn = createRoundedButton(
        this.scene,
        tx + 82,
        ty + 28,
        96,
        34,
        `+4 ${sourceShort} (${cost})`,
        () => networkClient.sendRestockPastry(item.id, bestSource),
        canRestock ? PALETTE.uiButtonPrimary : 0x9ca3af,
        canRestock ? PALETTE.uiButtonHover : 0x9ca3af,
      )
        .setScrollFactor(0)
        .setDepth(46);
      this.contentElements.push(restockBtn);

      // Bayat varsa temizleme butonu
      if (stale > 0) {
        const trashBtn = createRoundedButton(
          this.scene,
          tx + 86,
          ty - 24,
          82,
          28,
          t("pastry.discardStale"),
          () => networkClient.sendDiscardStalePastry(item.id),
          PALETTE.danger,
          0xc8553d,
        )
          .setScrollFactor(0)
          .setDepth(46);
        this.contentElements.push(trashBtn);
      }
    });
  }

  private animateTongsAndPick(
    pastryId: string,
    fromX: number,
    fromY: number,
    pastryColor: number,
  ): void {
    if (this.animatingTongs || !this.tongsGraphics) {
      return;
    }
    this.animatingTongs = true;
    soundSystem.playClick();

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 12;
    const toX = cx - 70;
    const toY = cy + 140;

    const animObj = { t: 0 };
    this.scene.tweens.add({
      targets: animObj,
      t: 1,
      duration: 300,
      ease: "Sine.easeInOut",
      onUpdate: () => {
        if (!this.tongsGraphics) return;
        const x = Phaser.Math.Linear(fromX, toX, animObj.t);
        const y = Phaser.Math.Linear(fromY, toY, animObj.t) - Math.sin(animObj.t * Math.PI) * 32;
        this.tongsGraphics.clear();
        // Maşa kolları (metal)
        this.tongsGraphics.lineStyle(4, 0x94a3b8, 1);
        this.tongsGraphics.lineBetween(x + 28, y - 44, x - 8, y + 2);
        this.tongsGraphics.lineBetween(x + 28, y - 44, x + 10, y + 4);
        // Maşanın tuttuğu tatlı
        this.tongsGraphics.fillStyle(pastryColor, 1);
        this.tongsGraphics.fillCircle(x, y + 4, 14);
        this.tongsGraphics.lineStyle(2, PALETTE.outline, 0.9);
        this.tongsGraphics.strokeCircle(x, y + 4, 14);
      },
      onComplete: () => {
        networkClient.sendPickPastry(pastryId);
        this.close();
      },
    });
  }

  private getBestUnlockedSource(
    state: SyncedCafeState,
  ): "shop_ready" | "bakery_order" | "kitchen_bake" {
    const unlocked = Array.from(state.unlockedPastrySources);
    if (unlocked.includes("kitchen_bake")) {
      return "kitchen_bake";
    }
    if (unlocked.includes("bakery_order")) {
      return "bakery_order";
    }
    return "shop_ready";
  }

  private computeFp(state: SyncedCafeState): string {
    const slots = PASTRIES_DATA.items
      .map((i) => {
        const s = state.pastryDisplay.get(i.id);
        return `${i.id}:${s?.freshCount ?? 0}/${s?.staleCount ?? 0}`;
      })
      .join("|");
    const srcs = Array.from(state.unlockedPastrySources).join(",");
    return `${state.money}|${srcs}|${slots}`;
  }
}

