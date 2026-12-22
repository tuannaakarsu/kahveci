import Phaser from "phaser";
import { RECIPES_DATA, t, type RecipeConfig } from "@kahveciniz/shared";
import { networkClient, type SyncedOrder } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

export const ASSIST_MODE_STORAGE_KEY = "kahveciniz_assist_mode";

export function isAssistModeEnabled(): boolean {
  try {
    return window.localStorage.getItem(ASSIST_MODE_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setAssistModeEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ASSIST_MODE_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // Depolama erişilemezse yoksay
  }
}

/**
 * G4: Dokunmatik uyumlu Manuel Tarif & Sipariş Fişi Seçim Paneli.
 * - Üstte bekleyen sipariş fişleri (çok oyunculuda lockedBy kilit göstergesiyle)
 * - Altta bu makinenin yapabildiği açık tarifler (Yardımcı Mod açıkken doğru tarif vurgulanır)
 */
export class BrewSelectModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private stationId: string | null = null;
  private equipmentId: string | null = null;
  private selectedOrderId: string | null = null;
  private elements: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(stationId: string, equipmentId: string): void {
    this.close();
    this.openFlag = true;
    this.stationId = stationId;
    this.equipmentId = equipmentId;
    this.selectedOrderId = null;

    // İlk kilitsiz bekleyen siparişi (varsa) ön-seçim olarak hazırla (sadece bu makineye uygunsa)
    const state = networkClient.getState();
    const myId = networkClient.getSessionId();
    if (state) {
      const orders = Array.from(state.orders);
      const firstMatch = orders.find((o) => {
        if (o.lockedBy && o.lockedBy !== myId) return false;
        const r = RECIPES_DATA.find((x) => x.id === o.recipeId);
        return r?.equipmentId === equipmentId;
      });
      if (firstMatch) {
        this.selectedOrderId = firstMatch.id;
      }
    }

    this.render();
  }

  public close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.stationId = null;
    this.equipmentId = null;
    this.selectedOrderId = null;
    this.clearElements();
  }

  private clearElements(): void {
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
  }

  private render(): void {
    this.clearElements();
    const state = networkClient.getState();
    if (!state || !this.stationId || !this.equipmentId) {
      return;
    }

    const myId = networkClient.getSessionId();
    const assistOn = isAssistModeEnabled();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 8;
    const panelW = 600;
    const panelH = 420;

    const dim = this.scene.add
      .rectangle(
        LAYOUT_METRICS.gameWidth / 2,
        LAYOUT_METRICS.gameHeight / 2,
        LAYOUT_METRICS.gameWidth,
        LAYOUT_METRICS.gameHeight,
        0x000000,
        0.54,
      )
      .setDepth(42)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setDepth(43);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);

    const title = this.scene.add
      .text(
        cx,
        cy - panelH / 2 + 28,
        t("brew.selectTitle", { machine: t(`equipment.${this.equipmentId}`) }),
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "19px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        },
      )
      .setOrigin(0.5)
      .setDepth(44);

    const ordersHeader = this.scene.add
      .text(cx - panelW / 2 + 24, cy - panelH / 2 + 56, t("brew.ordersSection"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0, 0.5)
      .setDepth(44);

    this.elements.push(dim, panel, title, ordersHeader);

    // 1) Bekleyen Sipariş Fişleri
    const orders = Array.from(state.orders).slice(0, 4);
    const selectedOrder: SyncedOrder | undefined = orders.find(
      (o) => o.id === this.selectedOrderId,
    );

    if (orders.length === 0) {
      const noOrd = this.scene.add
        .text(cx, cy - panelH / 2 + 92, t("brew.noOrders"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0.5)
        .setDepth(44);
      this.elements.push(noOrd);
    } else {
      const cardW = 132;
      const gap = 10;
      const startX = cx - ((orders.length * cardW + (orders.length - 1) * gap) / 2) + cardW / 2;
      const rowY = cy - panelH / 2 + 94;

      orders.forEach((order, idx) => {
        const ox = startX + idx * (cardW + gap);
        const lockedByOther = Boolean(order.lockedBy && order.lockedBy !== myId);
        const isSelected = order.id === this.selectedOrderId && !lockedByOther;

        const container = this.scene.add.container(ox, rowY).setDepth(45);
        const bg = this.scene.add.graphics();
        bg.fillStyle(
          lockedByOther ? 0xd1d5db : isSelected ? PALETTE.gold : 0xf5ecde,
          1,
        );
        bg.fillRoundedRect(-cardW / 2, -24, cardW, 48, 10);
        bg.lineStyle(isSelected ? 3 : 1.5, isSelected ? PALETTE.woodDark : PALETTE.uiPanelBorder, 1);
        bg.strokeRoundedRect(-cardW / 2, -24, cardW, 48, 10);

        const prefIcon = order.servingPreference === "porcelain" ? "☕" : "🥤";
        const topLbl = this.scene.add
          .text(0, -7, `${prefIcon} ${t(`recipe.${order.recipeId}`)}`, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
          })
          .setOrigin(0.5);

        const subLbl = this.scene.add
          .text(
            0,
            10,
            lockedByOther ? t("brew.lockedByOther") : `#${idx + 1}`,
            {
              fontFamily: "Segoe UI, system-ui, sans-serif",
              fontSize: "10px",
              color: lockedByOther ? "#B91C1C" : PALETTE.uiTextMuted,
            },
          )
          .setOrigin(0.5);

        container.add([bg, topLbl, subLbl]);
        if (!lockedByOther) {
          container.setSize(cardW, 48).setInteractive({ useHandCursor: true });
          container.on("pointerdown", () => {
            soundSystem.playClick();
            this.selectedOrderId = this.selectedOrderId === order.id ? null : order.id;
            this.render();
          });
        }
        this.elements.push(container);
      });
    }

    // 2) Bu makinenin yapabildiği açık tarifler
    const recipesHeader = this.scene.add
      .text(cx - panelW / 2 + 24, cy - panelH / 2 + 138, t("brew.recipesSection"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0, 0.5)
      .setDepth(44);
    this.elements.push(recipesHeader);

    const unlockedRecipes = new Set(Array.from(state.unlockedRecipes));
    const unlockedEquip = new Set(Array.from(state.unlockedEquipment));
    const machineRecipes: RecipeConfig[] = RECIPES_DATA.filter(
      (r) =>
        r.equipmentId === this.equipmentId &&
        unlockedRecipes.has(r.id) &&
        (!r.secondaryEquipmentId || unlockedEquip.has(r.secondaryEquipmentId)),
    );

    if (machineRecipes.length === 0) {
      const noRec = this.scene.add
        .text(cx, cy + 20, t("brew.noRecipes"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0.5)
        .setDepth(44);
      this.elements.push(noRec);
    } else {
      const cols = 2;
      const btnW = 264;
      const btnH = 54;
      const gapX = 16;
      const gapY = 12;
      const startX = cx - (btnW + gapX) / 2;
      const startY = cy - panelH / 2 + 184;

      const wantedIds = new Set<string>();
      if (assistOn) {
        if (selectedOrder) {
          wantedIds.add(selectedOrder.recipeId);
        } else {
          for (const o of orders) {
            if (!o.lockedBy || o.lockedBy === myId) {
              wantedIds.add(o.recipeId);
            }
          }
        }
      }

      machineRecipes.slice(0, 6).forEach((recipe, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rx = startX + col * (btnW + gapX);
        const ry = startY + row * (btnH + gapY);

        let missingStock = false;
        for (const [ingId, qty] of Object.entries(recipe.ingredients)) {
          if ((state.inventory.get(ingId) ?? 0) < qty) {
            missingStock = true;
            break;
          }
        }

        const isAssistedMatch = assistOn && wantedIds.has(recipe.id);
        const container = this.scene.add.container(rx, ry).setDepth(45);
        const bg = this.scene.add.graphics();
        const fillCol = missingStock
          ? 0x9ca3af
          : isAssistedMatch
            ? PALETTE.success
            : PALETTE.uiButtonPrimary;
        bg.fillStyle(fillCol, missingStock ? 0.65 : 1);
        bg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 12);
        bg.lineStyle(isAssistedMatch ? 3.5 : 2, isAssistedMatch ? PALETTE.gold : PALETTE.outline, 0.95);
        bg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 12);

        const nameTxt = this.scene.add
          .text(
            0,
            -7,
            `${t(recipe.nameKey)}${isAssistedMatch ? `  ${t("brew.assistMatch")}` : ""}`,
            {
              fontFamily: "Segoe UI, system-ui, sans-serif",
              fontSize: "14px",
              fontStyle: "bold",
              color: PALETTE.uiTextLight,
            },
          )
          .setOrigin(0.5);

        const subStr = missingStock
          ? t("brew.missingStock")
          : `${recipe.price} TL • ${recipe.brewTimeSec}sn`;
        const subTxt = this.scene.add
          .text(0, 12, subStr, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            color: "#FFFDF9DD",
          })
          .setOrigin(0.5);

        container.add([bg, nameTxt, subTxt]);
        if (!missingStock) {
          container.setSize(btnW, btnH).setInteractive({ useHandCursor: true });
          container.on("pointerdown", () => {
            if (!this.stationId) return;
            soundSystem.playBrewStart();
            networkClient.sendStartBrew(
              this.stationId,
              recipe.id,
              this.selectedOrderId ?? undefined,
            );
            this.close();
          });
        }
        this.elements.push(container);
      });
    }

    const closeBtn = createRoundedButton(
      this.scene,
      cx,
      cy + panelH / 2 - 34,
      136,
      44,
      t("closeup.closeBtn"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(46);
    this.elements.push(closeBtn);

    for (const el of this.elements) {
      if ("setScrollFactor" in el && typeof el.setScrollFactor === "function") {
        (el as unknown as { setScrollFactor: (x: number) => void }).setScrollFactor(0);
      }
    }
  }
}

