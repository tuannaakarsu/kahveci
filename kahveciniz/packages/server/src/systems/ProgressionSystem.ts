import {
  ECONOMY_DATA,
  EQUIPMENT_DATA,
  RECIPES_BY_ID,
  RECIPES_DATA,
  type RecipeConfig,
} from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";
import type { EconomySystem } from "./EconomySystem.js";

export type UnlockPurchaseResult =
  | { ok: true; id: string }
  | { ok: false; errorKey: string };

export const EQUIPMENT_COUNTER_SLOTS: Record<string, { tileX: number; tileY: number }> = {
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

  public buyEquipment(_state: CafeState, _equipmentId: string): UnlockPurchaseResult {
    // R1: Ekipmanlar artık para ile değil, seviye (levels.json) ile otomatik açılır.
    return { ok: false, errorKey: "toast.requirementsNotMet" };
  }

  public buyRecipe(_state: CafeState, _recipeId: string): UnlockPurchaseResult {
    // R1: Tarifler artık para ile değil, seviye (levels.json) ile otomatik açılır.
    return { ok: false, errorKey: "toast.requirementsNotMet" };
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
