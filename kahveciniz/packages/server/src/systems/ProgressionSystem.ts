import {
  ECONOMY_DATA,
  EQUIPMENT_BY_ID,
  EQUIPMENT_DATA,
  evaluateUnlockRequirements,
  RECIPES_BY_ID,
  RECIPES_DATA,
  type RecipeConfig,
} from "@kahveciniz/shared";
import { StationState, type CafeState } from "../schema/CafeState.js";
import type { EconomySystem } from "./EconomySystem.js";

export type UnlockPurchaseResult =
  | { ok: true; id: string }
  | { ok: false; errorKey: string };

const EQUIPMENT_COUNTER_SLOTS: Record<string, { tileX: number; tileY: number }> = {
  filter_brewer: { tileX: 6, tileY: 2 },
  turkish_stove: { tileX: 5, tileY: 2 },
  espresso_machine: { tileX: 7, tileY: 2 },
  chocolate_machine: { tileX: 4, tileY: 2 },
  ice_machine: { tileX: 8, tileY: 2 },
  pastry_case: { tileX: 3, tileY: 2 },
};

/**
 * Ekipman/tarif kilitlerini, satın almaları ve gün döngüsü ilerlemesini yöneten otoriter sistem.
 */
export class ProgressionSystem {
  public initializeDefaults(state: CafeState): void {
    state.unlockedEquipment.clear();
    state.unlockedRecipes.clear();

    for (const eq of EQUIPMENT_DATA) {
      if (eq.unlockedByDefault) {
        state.unlockedEquipment.push(eq.id);
      }
    }

    for (const recipe of RECIPES_DATA) {
      if (recipe.unlockedByDefault) {
        state.unlockedRecipes.push(recipe.id);
      }
    }
  }

  public isEquipmentUnlocked(state: CafeState, equipmentId: string): boolean {
    return state.unlockedEquipment.includes(equipmentId);
  }

  public isRecipeUnlocked(state: CafeState, recipeId: string): boolean {
    return state.unlockedRecipes.includes(recipeId);
  }

  public getUnlockedRecipes(state: CafeState): RecipeConfig[] {
    const list: RecipeConfig[] = [];
    for (const id of state.unlockedRecipes) {
      const cfg = RECIPES_BY_ID[id];
      if (cfg) {
        list.push(cfg);
      }
    }
    return list;
  }

  public buyEquipment(state: CafeState, equipmentId: string): UnlockPurchaseResult {
    const cfg = EQUIPMENT_BY_ID[equipmentId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (this.isEquipmentUnlocked(state, equipmentId)) {
      return { ok: false, errorKey: "toast.alreadyOwned" };
    }

    const evalRes = evaluateUnlockRequirements(cfg.unlockRequirements, {
      money: state.money,
      reputation: state.reputation,
      day: state.day,
      unlockedEquipment: Array.from(state.unlockedEquipment).filter(
        (id): id is string => typeof id === "string",
      ),
    });

    if (!evalRes.canUnlock) {
      return {
        ok: false,
        errorKey: evalRes.needsMoney !== null && evalRes.missingEquipment.length === 0 && evalRes.needsReputation === null && evalRes.needsDay === null
          ? "toast.notEnoughMoney"
          : "toast.requirementsNotMet",
      };
    }

    const cost = cfg.unlockRequirements?.cost ?? 0;
    state.money -= cost;
    state.unlockedEquipment.push(equipmentId);

    // Yeni ekipmanı tezgahta aktif istasyon olarak ekle
    const slot = EQUIPMENT_COUNTER_SLOTS[equipmentId] ?? { tileX: 6, tileY: 2 };
    const station = new StationState();
    station.id = `station-${equipmentId}`;
    station.equipmentId = equipmentId;
    station.tileX = slot.tileX;
    station.tileY = slot.tileY;
    station.status = "idle";
    state.stations.set(station.id, station);

    return { ok: true, id: equipmentId };
  }

  public buyRecipe(state: CafeState, recipeId: string): UnlockPurchaseResult {
    const cfg = RECIPES_BY_ID[recipeId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (this.isRecipeUnlocked(state, recipeId)) {
      return { ok: false, errorKey: "toast.alreadyOwned" };
    }

    const evalRes = evaluateUnlockRequirements(cfg.unlockRequirements, {
      money: state.money,
      reputation: state.reputation,
      day: state.day,
      unlockedEquipment: Array.from(state.unlockedEquipment).filter(
        (id): id is string => typeof id === "string",
      ),
    });

    if (!evalRes.canUnlock) {
      return {
        ok: false,
        errorKey: evalRes.needsMoney !== null && evalRes.missingEquipment.length === 0 && evalRes.needsReputation === null && evalRes.needsDay === null
          ? "toast.notEnoughMoney"
          : "toast.requirementsNotMet",
      };
    }

    const cost = cfg.unlockRequirements?.cost ?? 0;
    state.money -= cost;
    state.unlockedRecipes.push(recipeId);

    return { ok: true, id: recipeId };
  }

  public startNextDay(state: CafeState, economy: EconomySystem): void {
    state.day += 1;
    state.dayDuration = ECONOMY_DATA.dayDurationSec;
    state.dayTimeRemaining = ECONOMY_DATA.dayDurationSec;
    state.phase = "open";
    state.windowCleanedToday = false;
    economy.resetDailyCounters(state);
  }
}
