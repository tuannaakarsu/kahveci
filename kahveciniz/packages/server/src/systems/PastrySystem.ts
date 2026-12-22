import {
  PASTRIES_BY_ID,
  PASTRIES_DATA,
  PASTRY_SOURCES_BY_ID,
} from "@kahveciniz/shared";
import {
  PastryDisplaySlotState,
  type CafeState,
  type PlayerState,
} from "../schema/CafeState.js";

export type PastryActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string };

/**
 * Pasta vitrini günlük stoğu, tazelik/bayatlama ve 3 aşamalı tedarik zinciri
 * (Mağaza hazır alım -> Karşı Fırın siparişi -> Mutfakta kendi üretimin).
 */
export class PastrySystem {
  public initialize(state: CafeState): void {
    state.unlockedPastrySources.clear();
    for (const src of PASTRIES_DATA.supplySources) {
      if (src.unlockedByDefault) {
        state.unlockedPastrySources.push(src.id);
      }
    }

    state.pastryDisplay.clear();
    for (const item of PASTRIES_DATA.items) {
      const slot = new PastryDisplaySlotState();
      slot.pastryId = item.id;
      slot.freshCount = item.id === "croissant" ? 2 : 0;
      slot.staleCount = 0;
      state.pastryDisplay.set(item.id, slot);
    }
  }

  public unlockSource(
    state: CafeState,
    sourceId: "shop_ready" | "bakery_order" | "kitchen_bake",
  ): PastryActionResult<{ nameKey: string }> {
    const cfg = PASTRY_SOURCES_BY_ID[sourceId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.unlockedPastrySources.includes(sourceId)) {
      return { ok: false, errorKey: "toast.alreadyOwned" };
    }
    if (state.reputation < cfg.minReputation) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (cfg.requiresExpansion && !state.unlockedExpansions.includes(cfg.requiresExpansion)) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.money < cfg.unlockCost) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= cfg.unlockCost;
    state.unlockedPastrySources.push(sourceId);
    return { ok: true, data: { nameKey: cfg.nameKey } };
  }

  public restockPastry(
    state: CafeState,
    pastryId: string,
    sourceId: "shop_ready" | "bakery_order" | "kitchen_bake",
  ): PastryActionResult<{ added: number; nameKey: string }> {
    const itemCfg = PASTRIES_BY_ID[pastryId];
    const slot = state.pastryDisplay.get(pastryId);
    if (!itemCfg || !slot) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (!state.unlockedPastrySources.includes(sourceId)) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }

    const totalNow = slot.freshCount + slot.staleCount;
    if (totalNow >= itemCfg.maxPerSlot) {
      return { ok: false, errorKey: "toast.stockFull" };
    }

    const cost = itemCfg.costs[sourceId];
    if (state.money < cost) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= cost;
    const roomLeft = itemCfg.maxPerSlot - totalNow;
    const added = Math.min(itemCfg.packAmount, roomLeft);
    slot.freshCount += added;

    return { ok: true, data: { added, nameKey: itemCfg.nameKey } };
  }

  public pickPastry(
    state: CafeState,
    player: PlayerState,
    pastryId: string,
  ): PastryActionResult<{ nameKey: string; wasStale: boolean }> {
    if (player.holdingRecipeId !== "") {
      return { ok: false, errorKey: "toast.handsFull" };
    }
    const itemCfg = PASTRIES_BY_ID[pastryId];
    const slot = state.pastryDisplay.get(pastryId);
    if (!itemCfg || !slot) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }

    if (slot.freshCount > 0) {
      slot.freshCount -= 1;
      player.holdingRecipeId = pastryId;
      player.holdingQualityTipBonus = PASTRIES_DATA.freshness.freshTipBonus;
      player.holdingQualityRepBonus = 0;
      player.holdingEnhanced = true;
      if (state.cleanPorcelain > 0) {
        state.cleanPorcelain -= 1;
        player.holdingUsesPorcelain = true;
      } else {
        player.holdingUsesPorcelain = false;
      }
      return { ok: true, data: { nameKey: itemCfg.nameKey, wasStale: false } };
    }

    if (slot.staleCount > 0) {
      slot.staleCount -= 1;
      player.holdingRecipeId = pastryId;
      player.holdingQualityTipBonus = PASTRIES_DATA.freshness.staleTipPenalty;
      player.holdingQualityRepBonus = 0;
      player.holdingEnhanced = true;
      if (state.cleanPorcelain > 0) {
        state.cleanPorcelain -= 1;
        player.holdingUsesPorcelain = true;
      } else {
        player.holdingUsesPorcelain = false;
      }
      return { ok: true, data: { nameKey: itemCfg.nameKey, wasStale: true } };
    }

    return { ok: false, errorKey: "toast.outOfStock" };
  }

  public discardStale(state: CafeState, pastryId: string): number {
    const slot = state.pastryDisplay.get(pastryId);
    if (!slot || slot.staleCount <= 0) {
      return 0;
    }
    const discarded = slot.staleCount;
    slot.staleCount = 0;
    return discarded;
  }

  /**
   * Gün geçişinde vitrinde kalan taze tatlılar bayatlar.
   */
  public agePastriesOnNewDay(state: CafeState): void {
    state.pastryDisplay.forEach((slot) => {
      if (slot.freshCount > 0) {
        slot.staleCount += slot.freshCount;
        slot.freshCount = 0;
      }
    });
  }
}

