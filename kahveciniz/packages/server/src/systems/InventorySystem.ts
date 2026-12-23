import {
  INGREDIENTS_BY_ID,
  INGREDIENTS_DATA,
  RECIPES_BY_ID,
  type RecipeConfig,
} from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";

export type InventoryBuyResult =
  | { ok: true; added: number; ingredientId: string }
  | { ok: false; errorKey: string };

/**
 * Malzeme stoklarını (çekirdek, bardak, süt, buz, hamur) ve acil tedarik mekaniğini yöneten otoriter sistem.
 */
export class InventorySystem {
  public initialize(state: CafeState): void {
    state.inventory.clear();
    for (const item of INGREDIENTS_DATA.items) {
      state.inventory.set(item.id, item.startingStock);
    }
  }

  public getStock(state: CafeState, ingredientId: string): number {
    return state.inventory.get(ingredientId) ?? 0;
  }

  public findMissingIngredient(state: CafeState, recipe: RecipeConfig): string | null {
    for (const [ingredientId, required] of Object.entries(recipe.ingredients)) {
      if (this.getStock(state, ingredientId) < required) {
        return ingredientId;
      }
    }
    return null;
  }

  public consumeIngredients(state: CafeState, recipe: RecipeConfig): boolean {
    if (this.findMissingIngredient(state, recipe) !== null) {
      return false;
    }
    for (const [ingredientId, required] of Object.entries(recipe.ingredients)) {
      const current = this.getStock(state, ingredientId);
      state.inventory.set(ingredientId, Math.max(0, current - required));
    }
    return true;
  }

  public buyPack(
    state: CafeState,
    ingredientId: string,
    costMultiplier = 1,
  ): InventoryBuyResult {
    const cfg = INGREDIENTS_BY_ID[ingredientId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    const current = this.getStock(state, ingredientId);
    if (current >= cfg.maxStock) {
      return { ok: false, errorKey: "toast.stockFull" };
    }
    const effectiveCost = Math.max(1, Math.round(cfg.packCost * costMultiplier));
    if (state.money < effectiveCost) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= effectiveCost;
    state.dailyExpenses += effectiveCost;
    const next = Math.min(cfg.maxStock, current + cfg.packAmount);
    const added = next - current;
    state.inventory.set(ingredientId, next);

    return { ok: true, added, ingredientId };
  }

  /**
   * Oyuncunun temel filtre kahve yapacak stoku kalmadıysa VE eksik temel malzemeyi
   * alacak parası da yetmiyorsa acil tedarik paketini açar (çıkmazı önler).
   */
  public canClaimEmergencySupply(state: CafeState): boolean {
    const basicRecipe = RECIPES_BY_ID.filter_coffee;
    if (!basicRecipe) {
      return false;
    }

    const missing = this.findMissingIngredient(state, basicRecipe);
    if (missing === null) {
      return false;
    }

    let neededMoney = 0;
    for (const [ingredientId, required] of Object.entries(basicRecipe.ingredients)) {
      if (this.getStock(state, ingredientId) < required) {
        const cfg = INGREDIENTS_BY_ID[ingredientId];
        if (cfg) {
          neededMoney += cfg.packCost;
        }
      }
    }

    return state.money < neededMoney;
  }

  public claimEmergencySupply(state: CafeState): boolean {
    if (!this.canClaimEmergencySupply(state)) {
      return false;
    }

    const { grants } = INGREDIENTS_DATA.emergencySupply;
    for (const [ingredientId, amount] of Object.entries(grants)) {
      const cfg = INGREDIENTS_BY_ID[ingredientId];
      const maxStock = cfg ? cfg.maxStock : 30;
      const current = this.getStock(state, ingredientId);
      state.inventory.set(ingredientId, Math.min(maxStock, current + amount));
    }
    return true;
  }
}

