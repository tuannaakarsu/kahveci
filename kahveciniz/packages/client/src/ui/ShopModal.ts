import Phaser from "phaser";
import {
  DAILY_EVENTS_BY_ID,
  DECOR_DATA,
  DISHWARE_DATA,
  ECONOMY_DATA,
  EQUIPMENT_BY_ID,
  EQUIPMENT_DATA,
  INGREDIENTS_BY_ID,
  INGREDIENTS_DATA,
  MINIGAMES_DATA,
  PASTRIES_DATA,
  RECIPES_BY_ID,
  RECIPES_DATA,
  STAFF_DATA,
  clampPriceMultiplier,
  computeEffectivePrice,
  t,
} from "@kahveciniz/shared";
import { networkClient, type SyncedCafeState } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

type ShopTab = "equipment" | "recipes" | "ingredients" | "decor" | "staff" | "pricing";

/**
 * Mağaza paneli (ayrı overlay):
 * - Sekmeler: Ekipman, Tarifler, Malzeme / Stok (+ Acil Tedarik), Dekor (M4)
 * - Açıkken sunucuya SET_SHOP_OPEN(true) göndererek tek oyunculuda zamanı durdurur.
 */
export class ShopModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private activeTab: ShopTab = "equipment";
  private page = 0;

  private frameElements: Phaser.GameObjects.GameObject[] = [];
  private contentElements: Phaser.GameObjects.GameObject[] = [];
  private lastFingerprint = "";

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(initialTab: ShopTab = "equipment"): void {
    if (this.openFlag) {
      return;
    }
    this.openFlag = true;
    this.activeTab = initialTab;
    this.page = 0;
    this.lastFingerprint = "";
    networkClient.sendSetShopOpen(true);
    this.buildFrame();
    const state = networkClient.getState();
    if (state) {
      this.renderContent(state);
    }
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.clearContent();
    for (const el of this.frameElements) {
      el.destroy();
    }
    this.frameElements = [];
    networkClient.sendSetShopOpen(false);
  }

  public update(state: SyncedCafeState | null): void {
    if (!this.openFlag || !state) {
      return;
    }
    if (state.phase !== "open") {
      this.close();
      return;
    }

    const fp = this.computeFingerprint(state);
    if (fp !== this.lastFingerprint) {
      this.lastFingerprint = fp;
      this.renderContent(state);
    }
  }

  private buildFrame(): void {
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 16;

    const dim = this.scene.add
      .rectangle(
        LAYOUT_METRICS.gameWidth / 2,
        LAYOUT_METRICS.gameHeight / 2,
        2000,
        LAYOUT_METRICS.gameHeight + 100,
        0x000000,
        0.58,
      )
      .setDepth(35)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setDepth(36);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - 340, cy - 236, 680, 472, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 340, cy - 236, 680, 472, 20);

    const blocker = this.scene.add
      .rectangle(cx, cy, 680, 472, 0x000000, 0)
      .setDepth(36)
      .setInteractive();

    const title = this.scene.add
      .text(cx - 314, cy - 210, t("shop.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "24px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(37);

    const note = this.scene.add
      .text(cx - 314, cy - 186, t("shop.pausedNote"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0, 0.5)
      .setDepth(37);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 276,
      cy - 202,
      96,
      36,
      t("shop.close"),
      () => this.close(),
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(38);

    this.frameElements = [dim, panel, blocker, title, note, closeBtn];
  }

  private clearContent(): void {
    for (const el of this.contentElements) {
      el.destroy();
    }
    this.contentElements = [];
  }

  private renderContent(state: SyncedCafeState): void {
    this.clearContent();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 16;

    // Sekme butonları (6 sekme, parmak dostu)
    const tabs: Array<{ id: ShopTab; label: string }> = [
      { id: "equipment", label: t("shop.tabEquipment") },
      { id: "recipes", label: t("shop.tabRecipes") },
      { id: "ingredients", label: t("shop.tabIngredients") },
      { id: "decor", label: t("shop.tabDecor") },
      { id: "staff", label: t("shop.tabStaff") },
      { id: "pricing", label: t("shop.tabPricing") },
    ];

    tabs.forEach((tab, idx) => {
      const active = tab.id === this.activeTab;
      const btn = createRoundedButton(
        this.scene,
        cx - 265 + idx * 106,
        cy - 146,
        100,
        36,
        tab.label,
        () => {
          this.activeTab = tab.id;
          this.page = 0;
          this.lastFingerprint = "";
          this.renderContent(state);
        },
        active ? PALETTE.uiButtonPrimary : PALETTE.woodMain,
        active ? PALETTE.uiButtonHover : PALETTE.woodDark,
      ).setDepth(38);
      this.contentElements.push(btn);
    });

    const listStartY = cy - 92;

    if (this.activeTab === "equipment") {
      this.renderEquipmentTab(state, cx, listStartY);
    } else if (this.activeTab === "recipes") {
      this.renderRecipesTab(state, cx, listStartY);
    } else if (this.activeTab === "ingredients") {
      this.renderIngredientsTab(state, cx, listStartY);
    } else if (this.activeTab === "decor") {
      this.renderDecorTab(state, cx, listStartY);
    } else if (this.activeTab === "pricing") {
      this.renderPricingTab(state, cx, listStartY);
    } else {
      this.renderStaffTab(state, cx, listStartY);
    }
  }

  private renderPricingTab(state: SyncedCafeState, cx: number, startY: number): void {
    const cfg = ECONOMY_DATA.pricing;
    if (state.level < cfg.unlockLevel) {
      const lockText = this.scene.add
        .text(cx, startY + 110, `🔒 ${t("pricing.locked", { level: cfg.unlockLevel })}`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "16px",
          fontStyle: "bold",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0.5)
        .setDepth(38);
      this.contentElements.push(lockText);
      return;
    }

    const isMultiplayer = state.players.size > 1;
    const canEdit = !isMultiplayer || state.hostSessionId === networkClient.getSessionId();

    if (!canEdit) {
      const hostNote = this.scene.add
        .text(cx, startY - 22, t("pricing.hostOnlyNote"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: "#9A3412",
        })
        .setOrigin(0.5)
        .setDepth(38);
      this.contentElements.push(hostNote);
    } else {
      const resetBtn = createRoundedButton(
        this.scene,
        cx + 210,
        startY - 22,
        178,
        30,
        t("pricing.resetAll"),
        () => {
          soundSystem.playClick();
          networkClient.sendResetRecipePrices();
        },
        PALETTE.registerBody,
        PALETTE.woodDark,
      ).setDepth(39);
      this.contentElements.push(resetBtn);
    }

    const unlockedList = Array.from(state.unlockedRecipes)
      .map((id) => RECIPES_BY_ID[id])
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const pageSize = 4;
    const totalPages = Math.max(1, Math.ceil(unlockedList.length / pageSize));
    this.page = Math.min(this.page, totalPages - 1);
    const slice = unlockedList.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((recipe, idx) => {
      const rowY = startY + 24 + idx * 60;
      const mult = clampPriceMultiplier(state.priceMultipliers?.get(recipe.id) ?? 1);
      const pct = Math.round(mult * 100);
      const effPrice = computeEffectivePrice(recipe.price, mult);

      const rowBg = this.scene.add.graphics().setDepth(37);
      rowBg.fillStyle(PALETTE.floorLight, 0.96);
      rowBg.fillRoundedRect(cx - 310, rowY - 25, 620, 50, 12);
      rowBg.lineStyle(1.5, PALETTE.woodDark, 0.4);
      rowBg.strokeRoundedRect(cx - 310, rowY - 25, 620, 50, 12);
      this.contentElements.push(rowBg);

      const hintKey =
        mult <= 0.92
          ? "pricing.hintLow"
          : mult <= 1.05
            ? "pricing.hintBalanced"
            : mult <= 1.25
              ? "pricing.hintOptimal"
              : "pricing.hintHigh";
      const hintColor =
        mult <= 0.92
          ? "#0284C7"
          : mult <= 1.05
            ? PALETTE.uiTextMuted
            : mult <= 1.25
              ? "#1B6B46"
              : "#B91C1C";

      const titleTxt = this.scene.add
        .text(cx - 294, rowY - 9, `${t(recipe.nameKey)}  (${t("pricing.basePrice", { price: recipe.price })})`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5)
        .setDepth(38);

      const subTxt = this.scene.add
        .text(cx - 294, rowY + 11, t(hintKey), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: hintColor,
        })
        .setOrigin(0, 0.5)
        .setDepth(38);

      const priceTxt = this.scene.add
        .text(cx + 150, rowY, `${effPrice} TL (${pct}%)`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0.5)
        .setDepth(38);

      this.contentElements.push(titleTxt, subTxt, priceTxt);

      if (canEdit) {
        const canDec = mult > cfg.minMultiplier + 0.001;
        const canInc = mult < cfg.maxMultiplier - 0.001;

        const minusBtn = createRoundedButton(
          this.scene,
          cx + 58,
          rowY,
          44,
          36,
          "-",
          () => {
            if (!canDec) return;
            soundSystem.playClick();
            networkClient.sendSetRecipePrice(recipe.id, clampPriceMultiplier(mult - cfg.step));
          },
          canDec ? PALETTE.warning : 0x9ca3af,
          canDec ? 0xd97706 : 0x9ca3af,
        ).setDepth(39);

        const plusBtn = createRoundedButton(
          this.scene,
          cx + 242,
          rowY,
          44,
          36,
          "+",
          () => {
            if (!canInc) return;
            soundSystem.playClick();
            networkClient.sendSetRecipePrice(recipe.id, clampPriceMultiplier(mult + cfg.step));
          },
          canInc ? PALETTE.success : 0x9ca3af,
          canInc ? 0x40916c : 0x9ca3af,
        ).setDepth(39);

        this.contentElements.push(minusBtn, plusBtn);
      }
    });

    if (totalPages > 1) {
      this.renderPager(cx, totalPages, state);
    }
  }

  private renderStaffTab(state: SyncedCafeState, cx: number, startY: number): void {
    const hiredCount = state.staff.size;
    const limitNote = this.scene.add
      .text(cx, startY - 22, `${t("staff.limitReached", { max: STAFF_DATA.maxStaff })} (${hiredCount}/${STAFF_DATA.maxStaff})`, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(38);
    this.contentElements.push(limitNote);

    const pageSize = 4;
    const totalPages = Math.max(1, Math.ceil(STAFF_DATA.profiles.length / pageSize));
    this.page = Math.min(this.page, totalPages - 1);
    const slice = STAFF_DATA.profiles.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((profile, idx) => {
      const rowY = startY + 14 + idx * 60;
      let hiredInstanceId: string | null = null;
      state.staff.forEach((s) => {
        if (s.profileId === profile.id && !hiredInstanceId) {
          hiredInstanceId = s.id;
        }
      });

      const stats = t("staff.stats", {
        wage: profile.dailyWage,
        speed: profile.actionIntervalSec,
        err: Math.round(profile.errorRate * 100),
      });

      if (hiredInstanceId) {
        const fireId = hiredInstanceId;
        this.drawRowCard(
          cx,
          rowY,
          `${t(profile.nameKey)} (${t(`role.${profile.role}`)})`,
          stats,
          {
            kind: "buy",
            label: t("staff.fire"),
            onClick: () => networkClient.sendFireStaff(fireId),
          },
          52,
        );
      } else if (state.level < profile.unlockLevel) {
        this.drawRowCard(
          cx,
          rowY,
          `${t(profile.nameKey)} (${t(`role.${profile.role}`)})`,
          stats,
          {
            kind: "locked",
            label: t("shop.unlockAtLevel", { level: profile.unlockLevel }),
          },
          52,
        );
      } else {
        const canHire = hiredCount < STAFF_DATA.maxStaff && state.money >= profile.hireCost;
        const hireLabel =
          profile.hireCost > 0
            ? t("staff.hire", { cost: profile.hireCost })
            : t("staff.hireFree", { wage: profile.dailyWage });
        this.drawRowCard(
          cx,
          rowY,
          `${t(profile.nameKey)} (${t(`role.${profile.role}`)})`,
          stats,
          canHire
            ? {
                kind: "buy",
                label: hireLabel,
                onClick: () => networkClient.sendHireStaff(profile.id),
              }
            : {
                kind: "locked",
                label: hireLabel,
              },
          52,
        );
      }
    });

    this.renderPager(cx, totalPages, state);
  }

  private renderDecorTab(state: SyncedCafeState, cx: number, startY: number): void {
    const hint = this.scene.add
      .text(cx, startY - 22, t("shop.decorHint"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(38);
    this.contentElements.push(hint);

    DECOR_DATA.forEach((item, idx) => {
      const rowY = startY + 12 + idx * 58;
      const bagCount = state.ownedDecorInventory.get(item.id) ?? 0;
      const canBuy = state.money >= item.price;

      this.drawRowCard(
        cx,
        rowY,
        `${t(item.nameKey)}  (${t("shop.inBag", { count: bagCount })})`,
        t(item.descriptionKey),
        canBuy
          ? {
              kind: "buy",
              label: t("shop.buy", { cost: item.price }),
              onClick: () => networkClient.sendBuyDecor(item.id),
            }
          : {
              kind: "locked",
              label: t("shop.buy", { cost: item.price }),
            },
        50,
      );
    });
  }

  private renderEquipmentTab(state: SyncedCafeState, cx: number, startY: number): void {
    const unlockedEq = Array.from(state.unlockedEquipment);
    const unlockedSkills = Array.from(state.unlockedSkills);
    const unlockedPastrySources = Array.from(state.unlockedPastrySources);
    const currentTierIdx = DISHWARE_DATA.tiers.findIndex((tItem) => tItem.id === state.porcelainTier);

    type EquipRow =
      | { kind: "eq"; id: string }
      | { kind: "porcelain"; tierId: string; tierIdx: number }
      | { kind: "skill"; skillId: string }
      | { kind: "pastrySource"; sourceId: "shop_ready" | "bakery_order" | "kitchen_bake" };

    const allRows: EquipRow[] = [
      ...EQUIPMENT_DATA.map((eq): EquipRow => ({ kind: "eq", id: eq.id })),
      ...MINIGAMES_DATA.skills.map((sk): EquipRow => ({ kind: "skill", skillId: sk.id })),
      ...PASTRIES_DATA.supplySources.map(
        (s): EquipRow => ({ kind: "pastrySource", sourceId: s.id }),
      ),
      ...DISHWARE_DATA.tiers.map(
        (tier, tierIdx): EquipRow => ({ kind: "porcelain", tierId: tier.id, tierIdx }),
      ),
    ];

    const pageSize = 4;
    const totalPages = Math.max(1, Math.ceil(allRows.length / pageSize));
    this.page = Math.min(this.page, totalPages - 1);
    const slice = allRows.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((row, idx) => {
      const rowY = startY + idx * 68;
      if (row.kind === "pastrySource") {
        const src = PASTRIES_DATA.supplySources.find((s) => s.id === row.sourceId);
        if (!src) return;
        const owned = unlockedPastrySources.includes(src.id);
        this.drawRowCard(
          cx,
          rowY,
          t(src.nameKey),
          t(src.descriptionKey),
          owned
            ? { kind: "owned", label: t("shop.ownedLevel", { level: src.unlockLevel }) }
            : { kind: "locked", label: t("shop.unlockAtLevel", { level: src.unlockLevel }) },
          58,
        );
        return;
      }
      if (row.kind === "skill") {
        const skill = MINIGAMES_DATA.skills.find((s) => s.id === row.skillId);
        if (!skill) return;
        const owned = unlockedSkills.includes(skill.id);
        this.drawRowCard(
          cx,
          rowY,
          t(skill.nameKey),
          t(skill.descriptionKey),
          owned
            ? { kind: "owned", label: t("shop.ownedLevel", { level: skill.unlockLevel }) }
            : { kind: "locked", label: t("shop.unlockAtLevel", { level: skill.unlockLevel }) },
          58,
        );
        return;
      }
      if (row.kind === "porcelain") {
        const tier = DISHWARE_DATA.tiers[row.tierIdx];
        if (!tier) return;
        const owned = currentTierIdx >= 0 && row.tierIdx <= currentTierIdx;
        const levelMet = state.level >= tier.unlockLevel;
        const canBuy = !owned && levelMet && tier.price > 0 && state.money >= tier.price;
        this.drawRowCard(
          cx,
          rowY,
          t(tier.nameKey),
          t(tier.descriptionKey),
          owned
            ? { kind: "owned", label: t("shop.owned") }
            : !levelMet
              ? { kind: "locked", label: t("shop.unlockAtLevel", { level: tier.unlockLevel }) }
              : canBuy
                ? {
                    kind: "buy",
                    label: t("shop.buy", { cost: tier.price }),
                    onClick: () => networkClient.sendBuyPorcelainTier(tier.id),
                  }
                : { kind: "locked", label: t("shop.buy", { cost: tier.price }) },
          58,
        );
        return;
      }

      const eq = EQUIPMENT_BY_ID[row.id];
      if (!eq) return;
      const owned = unlockedEq.includes(eq.id);
      const reqLevel = eq.unlockRequirements?.minLevel ?? 1;

      this.drawRowCard(
        cx,
        rowY,
        t(eq.nameKey),
        t(eq.descriptionKey),
        owned
          ? { kind: "owned", label: t("shop.ownedLevel", { level: reqLevel }) }
          : { kind: "locked", label: t("shop.unlockAtLevel", { level: reqLevel }) },
        58,
      );
    });

    this.renderPager(cx, totalPages, state);
  }

  private renderRecipesTab(state: SyncedCafeState, cx: number, startY: number): void {
    const unlockedRec = Array.from(state.unlockedRecipes);
    const pageSize = 5;
    const totalPages = Math.max(1, Math.ceil(RECIPES_DATA.length / pageSize));
    this.page = Math.min(this.page, totalPages - 1);
    const slice = RECIPES_DATA.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((recipe, idx) => {
      const rowY = startY + idx * 54;
      const owned = unlockedRec.includes(recipe.id);
      const reqLevel = recipe.unlockRequirements?.minLevel ?? 1;

      const ingSummary = Object.keys(recipe.ingredients)
        .map((id) => t(`ingredient.${id}`))
        .join(" + ");
      const sub = `Satış: ${recipe.price} TL • ${ingSummary}`;

      this.drawRowCard(
        cx,
        rowY,
        t(recipe.nameKey),
        sub,
        owned
          ? { kind: "owned", label: t("shop.ownedLevel", { level: reqLevel }) }
          : { kind: "locked", label: t("shop.unlockAtLevel", { level: reqLevel }) },
        46,
      );
    });

    this.renderPager(cx, totalPages, state);
  }

  private renderIngredientsTab(state: SyncedCafeState, cx: number, startY: number): void {
    const pageSize = 4;
    const totalPages = Math.max(1, Math.ceil(INGREDIENTS_DATA.items.length / pageSize));
    this.page = Math.min(this.page, totalPages - 1);
    const slice = INGREDIENTS_DATA.items.slice(this.page * pageSize, (this.page + 1) * pageSize);
    const costMult =
      (state.activeEventId ? DAILY_EVENTS_BY_ID[state.activeEventId]?.ingredientCostMultiplier : 1) ?? 1;

    slice.forEach((item, idx) => {
      const rowY = startY + idx * 50;
      const current = state.inventory.get(item.id) ?? 0;
      const isFull = current >= item.maxStock;
      const effCost = Math.max(1, Math.round(item.packCost * costMult));
      const canBuy = !isFull && state.money >= effCost;

      this.drawRowCard(
        cx,
        rowY,
        t(item.nameKey),
        t("shop.stockCount", { current, max: item.maxStock }),
        isFull
          ? { kind: "owned", label: t("shop.full") }
          : canBuy
            ? {
                kind: "buy",
                label: t("shop.packLabel", { amount: item.packAmount, cost: effCost }),
                onClick: () => networkClient.sendBuyIngredient(item.id),
              }
            : {
                kind: "locked",
                label: t("shop.packLabel", { amount: item.packAmount, cost: effCost }),
              },
        44,
      );
    });

    // Çıkmaz önleyici Acil Tedarik kartı
    const emY = startY + pageSize * 50 + 6;
    const canClaim = this.canClaimEmergency(state);
    this.drawRowCard(
      cx,
      emY,
      t("shop.emergencyTitle"),
      t("shop.emergencyDesc"),
      canClaim
        ? {
            kind: "buy",
            label: t("shop.emergencyBtn"),
            onClick: () => networkClient.sendClaimEmergencySupply(),
          }
        : { kind: "locked", label: t("shop.emergencyNotNeeded") },
      46,
    );

    this.renderPager(cx, totalPages, state);
  }

  private renderPager(cx: number, totalPages: number, state: SyncedCafeState): void {
    if (totalPages <= 1) {
      return;
    }
    const pagerY = LAYOUT_METRICS.gameHeight / 2 + 226;

    const prevBtn = createRoundedButton(
      this.scene,
      cx - 120,
      pagerY,
      116,
      36,
      t("shop.prevPage"),
      () => {
        if (this.page > 0) {
          this.page -= 1;
          this.lastFingerprint = "";
          this.renderContent(state);
        }
      },
      this.page > 0 ? PALETTE.woodMain : 0x9ca3af,
      this.page > 0 ? PALETTE.woodDark : 0x9ca3af,
    ).setDepth(39);

    const pageLbl = this.scene.add
      .text(cx, pagerY, t("shop.page", { cur: this.page + 1, total: totalPages }), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(39);

    const nextBtn = createRoundedButton(
      this.scene,
      cx + 120,
      pagerY,
      116,
      36,
      t("shop.nextPage"),
      () => {
        if (this.page < totalPages - 1) {
          this.page += 1;
          this.lastFingerprint = "";
          this.renderContent(state);
        }
      },
      this.page < totalPages - 1 ? PALETTE.woodMain : 0x9ca3af,
      this.page < totalPages - 1 ? PALETTE.woodDark : 0x9ca3af,
    ).setDepth(39);

    this.contentElements.push(prevBtn, pageLbl, nextBtn);
  }

  private drawRowCard(
    cx: number,
    y: number,
    title: string,
    subtitle: string,
    action:
      | { kind: "owned"; label: string }
      | { kind: "locked"; label: string }
      | { kind: "buy"; label: string; onClick: () => void },
    height = 64,
  ): void {
    const bg = this.scene.add.graphics().setDepth(37);
    bg.fillStyle(0xf6ece0, 1);
    bg.fillRoundedRect(cx - 314, y - height / 2, 628, height, 10);
    bg.lineStyle(1.5, PALETTE.uiPanelBorder, 1);
    bg.strokeRoundedRect(cx - 314, y - height / 2, 628, height, 10);

    const tTitle = this.scene.add
      .text(cx - 298, y - (height > 50 ? 11 : 8), title, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(38);

    const tSub = this.scene.add
      .text(cx - 298, y + (height > 50 ? 11 : 9), subtitle, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0, 0.5)
      .setDepth(38);

    this.contentElements.push(bg, tTitle, tSub);

    const btnX = cx + 224;
    if (action.kind === "buy") {
      const btn = createRoundedButton(
        this.scene,
        btnX,
        y,
        158,
        Math.min(36, height - 10),
        action.label,
        action.onClick,
        PALETTE.success,
        0x40916c,
      ).setDepth(39);
      this.contentElements.push(btn);
    } else {
      const badgeBg = this.scene.add.graphics().setDepth(38);
      const color = action.kind === "owned" ? PALETTE.woodMain : 0x9ca3af;
      const bw = 158;
      const bh = Math.min(34, height - 10);
      badgeBg.fillStyle(color, 0.9);
      badgeBg.fillRoundedRect(btnX - bw / 2, y - bh / 2, bw, bh, 9);

      const badgeText = this.scene.add
        .text(btnX, y, action.label, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
        })
        .setOrigin(0.5)
        .setDepth(39);

      this.contentElements.push(badgeBg, badgeText);
    }
  }

  private canClaimEmergency(state: SyncedCafeState): boolean {
    const basic = RECIPES_BY_ID.filter_coffee;
    if (!basic) {
      return false;
    }
    let missingAny = false;
    let neededMoney = 0;
    for (const [id, req] of Object.entries(basic.ingredients)) {
      if ((state.inventory.get(id) ?? 0) < req) {
        missingAny = true;
        const cfg = INGREDIENTS_BY_ID[id];
        if (cfg) {
          neededMoney += cfg.packCost;
        }
      }
    }
    return missingAny && state.money < neededMoney;
  }

  private computeFingerprint(state: SyncedCafeState): string {
    const eq = Array.from(state.unlockedEquipment).join(",");
    const rec = Array.from(state.unlockedRecipes).join(",");
    const inv = INGREDIENTS_DATA.items.map((i) => `${i.id}:${state.inventory.get(i.id) ?? 0}`).join(",");
    const dec = DECOR_DATA.map((d) => `${d.id}:${state.ownedDecorInventory.get(d.id) ?? 0}`).join(",");
    const stf = Array.from(state.staff.values()).map((s) => `${s.id}:${s.profileId}`).join(",");
    const skl = Array.from(state.unlockedSkills).join(",");
    const pSrc = Array.from(state.unlockedPastrySources).join(",");
    const prc = Array.from(state.priceMultipliers?.entries() ?? [])
      .map(([k, v]) => `${k}:${v}`)
      .sort()
      .join(",");
    return `${this.activeTab}|${this.page}|${state.money}|${state.reputation}|${state.day}|${state.level}|${state.activeEventId}|${state.hostSessionId}|${state.players.size}|${state.porcelainTier}|${eq}|${rec}|${inv}|${dec}|${stf}|${skl}|${pSrc}|${prc}`;
  }
}

