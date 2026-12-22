import { DISHWARE_BY_ID, DISHWARE_DATA } from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";

export type DishwareActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string };

/**
 * Porselen fincan setleri, masada kalan kirli fincanların toplanması ve
 * mutfak lavabosunda yıkanıp temiz rafa dönmesi mantığı.
 */
export class DishwareSystem {
  public initialize(state: CafeState): void {
    // R1/R2: L1-L2'de porselen kapalı; L3'te çırakla birlikte basic_porcelain ücretsiz açılır
    const startTier = DISHWARE_DATA.startingPorcelainTier
      ? DISHWARE_BY_ID[DISHWARE_DATA.startingPorcelainTier]
      : undefined;
    state.porcelainTier = startTier ? startTier.id : "";
    state.maxPorcelain = startTier ? startTier.capacity : 0;
    state.cleanPorcelain = state.maxPorcelain;
    state.dirtyInSink = 0;
    state.sinkWashProgress = 0;
    state.sinkWashDuration = 0;
    state.sinkWashing = false;
  }

  public grantFreeTier(state: CafeState, tierId: string): void {
    const target = DISHWARE_BY_ID[tierId];
    if (!target) return;
    const extraCups = Math.max(0, target.capacity - state.maxPorcelain);
    state.porcelainTier = target.id;
    state.maxPorcelain = target.capacity;
    state.cleanPorcelain = Math.min(state.maxPorcelain, state.cleanPorcelain + extraCups);
  }

  public resetForNewDay(state: CafeState): void {
    state.tables.forEach((table) => {
      table.dirtyDishes = 0;
    });
    state.dirtyInSink = 0;
    state.sinkWashProgress = 0;
    state.sinkWashDuration = 0;
    state.sinkWashing = false;
    state.cleanPorcelain = state.maxPorcelain;
  }

  public tryUsePorcelainForSeated(state: CafeState): { used: boolean; tipBonus: number } {
    if (state.cleanPorcelain <= 0) {
      return { used: false, tipBonus: 0 };
    }
    state.cleanPorcelain -= 1;
    const tier = DISHWARE_BY_ID[state.porcelainTier];
    return { used: true, tipBonus: tier ? tier.tipBonus : 0.05 };
  }

  public leaveDirtyAtTable(state: CafeState, tableId: string): void {
    const table = state.tables.get(tableId);
    if (table) {
      table.dirtyDishes += 1;
    } else {
      // Masa bulunamazsa doğrudan lavaboya düşsün (fincan kaybolmasın)
      state.dirtyInSink += 1;
    }
  }

  public collectDirtyDishes(
    state: CafeState,
    tableId?: string,
  ): DishwareActionResult<{ collected: number }> {
    let collected = 0;
    if (tableId) {
      const table = state.tables.get(tableId);
      if (table && table.dirtyDishes > 0) {
        collected = table.dirtyDishes;
        table.dirtyDishes = 0;
      }
    } else {
      state.tables.forEach((table) => {
        if (table.dirtyDishes > 0) {
          collected += table.dirtyDishes;
          table.dirtyDishes = 0;
        }
      });
    }

    if (collected <= 0) {
      return { ok: false, errorKey: "toast.noDirtyDishes" };
    }

    state.dirtyInSink += collected;
    return { ok: true, data: { collected } };
  }

  public startWash(state: CafeState): DishwareActionResult<undefined> {
    if (state.dirtyInSink <= 0) {
      return { ok: false, errorKey: "toast.noDirtyDishes" };
    }
    if (state.sinkWashing) {
      return { ok: true, data: undefined };
    }
    state.sinkWashing = true;
    state.sinkWashProgress = 0;
    state.sinkWashDuration = DISHWARE_DATA.washTimeSec;
    return { ok: true, data: undefined };
  }

  public tickSink(state: CafeState, dtSec: number): void {
    if (!state.sinkWashing) {
      return;
    }
    if (state.dirtyInSink <= 0) {
      state.sinkWashing = false;
      state.sinkWashProgress = 0;
      state.sinkWashDuration = 0;
      return;
    }

    state.sinkWashProgress += dtSec;
    if (state.sinkWashProgress >= state.sinkWashDuration) {
      state.dirtyInSink = Math.max(0, state.dirtyInSink - 1);
      state.cleanPorcelain = Math.min(state.maxPorcelain, state.cleanPorcelain + 1);
      if (state.dirtyInSink > 0) {
        state.sinkWashProgress = 0;
      } else {
        state.sinkWashing = false;
        state.sinkWashProgress = 0;
        state.sinkWashDuration = 0;
      }
    }
  }

  public buyPorcelainTier(
    state: CafeState,
    tierId: string,
  ): DishwareActionResult<{ tierId: string; nameKey: string }> {
    const target = DISHWARE_BY_ID[tierId];
    if (!target) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.level < target.unlockLevel) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    const currentIdx = DISHWARE_DATA.tiers.findIndex((t) => t.id === state.porcelainTier);
    const targetIdx = DISHWARE_DATA.tiers.findIndex((t) => t.id === tierId);
    if (targetIdx <= currentIdx) {
      return { ok: false, errorKey: "toast.alreadyOwned" };
    }
    if (state.money < target.price) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= target.price;
    const extraCups = Math.max(0, target.capacity - state.maxPorcelain);
    state.porcelainTier = target.id;
    state.maxPorcelain = target.capacity;
    state.cleanPorcelain = Math.min(state.maxPorcelain, state.cleanPorcelain + extraCups);

    return { ok: true, data: { tierId: target.id, nameKey: target.nameKey } };
  }
}

