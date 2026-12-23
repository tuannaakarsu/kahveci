import Phaser from "phaser";
import { t, type ServingPreference } from "@kahveciniz/shared";
import {
  networkClient,
  type SyncedCafeState,
  type SyncedCustomer,
} from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * G2: Kasada Sipariş Alırken Opsiyonel Karton Bardak / Porselen Fincan Seçim Paneli.
 * - Dokunmatik uyumlu (>=48px butonlar), setScrollFactor(0) ile kamera sabit.
 * - Temiz fincan yoksa Porselen seçeneği pasif görünür.
 * - Oyuncu "Varsayılanla Al" ile seçimi atlayabilir (müşteri tipi varsayılanı uygulanır).
 */
export class RegisterOrderModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private targetCustomerId: string | null = null;
  private elements: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(customer: SyncedCustomer, cleanPorcelain: number, maxPorcelain: number): void {
    if (this.openFlag) {
      this.close();
    }
    this.openFlag = true;
    this.targetCustomerId = customer.id;

    const viewW = this.scene.scale.width;
    const viewH = this.scene.scale.height;
    const cx = viewW / 2;
    const cy = viewH / 2;

    const dim = this.scene.add
      .rectangle(cx, cy, viewW + 40, viewH + 40, 0x000000, 0.5)
      .setDepth(42)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panelW = 420;
    const panelH = 290;
    const panel = this.scene.add.graphics().setDepth(43);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);

    const title = this.scene.add
      .text(cx, cy - 114, t("register.modalTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(44);

    const recipeLine = this.scene.add
      .text(cx, cy - 82, `☕ ${t(`recipe.${customer.desiredRecipeId}`)}`, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "17px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
        backgroundColor: "#F5ECDE",
        padding: { x: 12, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(44);

    const prefMessage = customer.expressedPreference
      ? customer.wantedServingPreference === "porcelain"
        ? t("register.wantedPorcelain")
        : t("register.wantedCup")
      : t("register.noPreference");

    const prefColor = customer.expressedPreference ? "#B45309" : PALETTE.uiTextMuted;
    const prefText = this.scene.add
      .text(cx, cy - 44, prefMessage, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: customer.expressedPreference ? "bold" : "normal",
        color: prefColor,
      })
      .setOrigin(0.5)
      .setDepth(44);

    // 1) Karton Bardak butonu
    const cupBtn = createRoundedButton(
      this.scene,
      cx - 98,
      cy + 14,
      180,
      54,
      t("register.cupBtn"),
      () => this.confirmChoice("cup"),
      PALETTE.woodMain,
      PALETTE.woodDark,
    ).setDepth(46);

    // 2) Porselen Fincan butonu (L1-L2'de kilitli, L3+'ta temiz fincan yoksa pasif)
    const hasPorcelain = cleanPorcelain > 0;
    const porcelainLabel =
      maxPorcelain <= 0
        ? t("shop.unlockAtLevel", { level: 3 })
        : hasPorcelain
          ? t("register.porcelainBtn", { clean: cleanPorcelain })
          : t("register.porcelainEmpty");

    let porcelainObj: Phaser.GameObjects.GameObject;
    if (hasPorcelain) {
      porcelainObj = createRoundedButton(
        this.scene,
        cx + 98,
        cy + 14,
        180,
        54,
        porcelainLabel,
        () => this.confirmChoice("porcelain"),
        PALETTE.uiButtonPrimary,
        PALETTE.uiButtonHover,
      ).setDepth(46);
    } else {
      const disabledContainer = this.scene.add.container(cx + 98, cy + 14).setDepth(46);
      const bg = this.scene.add.graphics();
      bg.fillStyle(0x9ca3af, 0.72);
      bg.fillRoundedRect(-90, -27, 180, 54, 12);
      bg.lineStyle(2, PALETTE.outline, 0.45);
      bg.strokeRoundedRect(-90, -27, 180, 54, 12);
      const lbl = this.scene.add
        .text(0, 0, porcelainLabel, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
          color: "#F3F4F6",
        })
        .setOrigin(0.5);
      disabledContainer.add([bg, lbl]);
      porcelainObj = disabledContainer;
    }

    // 3) Varsayılanla Al (seçimi atla) & Kapat
    const defaultBtn = createRoundedButton(
      this.scene,
      cx - 62,
      cy + 96,
      216,
      46,
      t("register.quickDefaultBtn"),
      () => this.confirmChoice(undefined),
      PALETTE.gold,
      PALETTE.warning,
    ).setDepth(46);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 122,
      cy + 96,
      118,
      46,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(46);

    this.elements = [
      dim,
      panel,
      title,
      recipeLine,
      prefText,
      cupBtn,
      porcelainObj,
      defaultBtn,
      closeBtn,
    ];
    for (const el of this.elements) {
      if ("setScrollFactor" in el && typeof el.setScrollFactor === "function") {
        (el as unknown as { setScrollFactor: (x: number) => void }).setScrollFactor(0);
      }
    }
  }

  public update(state: SyncedCafeState): void {
    if (!this.openFlag || !this.targetCustomerId) {
      return;
    }
    const cust = state.customers.get(this.targetCustomerId);
    if (!cust || cust.state !== "ordering" || cust.orderTaken) {
      this.close();
    }
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.targetCustomerId = null;
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
  }

  private confirmChoice(pref: ServingPreference | undefined): void {
    soundSystem.playClick();
    networkClient.sendInteractRegister(pref);
    this.close();
  }
}

