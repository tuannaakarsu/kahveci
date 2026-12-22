import {
  DECOR_BY_ID,
  ECONOMY_DATA,
  EXPANSIONS_BY_ID,
  EXPANSIONS_DATA,
} from "@kahveciniz/shared";
import {
  PlacedDecorState,
  TableState,
  type CafeState,
} from "../schema/CafeState.js";
import type { EconomySystem } from "./EconomySystem.js";

export type DecorActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string };

/**
 * Dekorasyon satın alma, grid yerleşimi/taşıma/kaldırma,
 * kafe genişletmeleri (Tuvalet, Mutfak, Ek Masalar) ve bonus hesaplamaları.
 */
export class DecorSystem {
  private placedSeq = 0;

  public buyDecor(state: CafeState, decorId: string): DecorActionResult<{ decorId: string }> {
    const cfg = DECOR_BY_ID[decorId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.money < cfg.price) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= cfg.price;
    const current = state.ownedDecorInventory.get(decorId) ?? 0;
    state.ownedDecorInventory.set(decorId, current + 1);
    return { ok: true, data: { decorId } };
  }

  public placeDecor(
    state: CafeState,
    decorId: string,
    tileX: number,
    tileY: number,
  ): DecorActionResult<{ placedId: string; decorId: string }> {
    const cfg = DECOR_BY_ID[decorId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.invalidPlacement" };
    }
    const bagCount = state.ownedDecorInventory.get(decorId) ?? 0;
    if (bagCount <= 0) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (!this.isTilePlaceable(state, tileX, tileY)) {
      return { ok: false, errorKey: "toast.invalidPlacement" };
    }

    state.ownedDecorInventory.set(decorId, bagCount - 1);
    this.placedSeq += 1;
    const placed = new PlacedDecorState();
    placed.id = `decor-${this.placedSeq}`;
    placed.decorId = decorId;
    placed.tileX = tileX;
    placed.tileY = tileY;
    state.placedDecor.set(placed.id, placed);

    this.recalculateDecorScore(state);
    return { ok: true, data: { placedId: placed.id, decorId } };
  }

  public moveDecor(
    state: CafeState,
    placedId: string,
    tileX: number,
    tileY: number,
  ): DecorActionResult<undefined> {
    const placed = state.placedDecor.get(placedId);
    if (!placed) {
      return { ok: false, errorKey: "toast.invalidPlacement" };
    }
    if (!this.isTilePlaceable(state, tileX, tileY, placedId)) {
      return { ok: false, errorKey: "toast.invalidPlacement" };
    }

    placed.tileX = tileX;
    placed.tileY = tileY;
    return { ok: true, data: undefined };
  }

  public removeDecor(state: CafeState, placedId: string): DecorActionResult<undefined> {
    const placed = state.placedDecor.get(placedId);
    if (!placed) {
      return { ok: false, errorKey: "toast.invalidPlacement" };
    }
    const bagCount = state.ownedDecorInventory.get(placed.decorId) ?? 0;
    state.ownedDecorInventory.set(placed.decorId, bagCount + 1);
    state.placedDecor.delete(placedId);
    this.recalculateDecorScore(state);
    return { ok: true, data: undefined };
  }

  public buyExpansion(
    state: CafeState,
    expansionId: string,
    economy: EconomySystem,
  ): DecorActionResult<{ expansionId: string; repGain: number }> {
    const cfg = EXPANSIONS_BY_ID[expansionId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.unlockedExpansions.includes(expansionId)) {
      return { ok: false, errorKey: "toast.alreadyOwned" };
    }
    for (const reqId of cfg.requires) {
      if (!state.unlockedExpansions.includes(reqId)) {
        return { ok: false, errorKey: "toast.requirementsNotMet" };
      }
    }
    if (state.money < cfg.cost) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= cfg.cost;
    state.unlockedExpansions.push(expansionId);

    if (cfg.kind === "table" && cfg.table) {
      const table = new TableState();
      table.id = cfg.table.id;
      table.tileX = cfg.table.tileX;
      table.tileY = cfg.table.tileY;
      table.seats = cfg.table.seats;
      state.tables.set(table.id, table);
    }

    const repGain = economy.grantBonusReputation(state, cfg.reputationGain);
    return { ok: true, data: { expansionId, repGain } };
  }

  public isTilePlaceable(
    state: CafeState,
    tileX: number,
    tileY: number,
    ignorePlacedId?: string,
  ): boolean {
    const { cols, rows } = ECONOMY_DATA.cafeGrid;
    if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) {
      return false;
    }
    if (tileX < 0 || tileX >= cols || tileY < 0 || tileY >= rows) {
      return false;
    }

    // Tezgah ve kapı üzerine yerleştirilemez
    const { counterRow, counterStartCol, counterEndCol, doorTile, queueStartTile } =
      ECONOMY_DATA.layout;
    if (tileY === counterRow && tileX >= counterStartCol && tileX <= counterEndCol) {
      return false;
    }
    if (tileX === doorTile.x && tileY === doorTile.y) {
      return false;
    }
    if (tileX === queueStartTile.x && tileY >= queueStartTile.y && tileY <= queueStartTile.y + 2) {
      return false;
    }

    // Kilitli oda alanları üzerine yerleştirilemez
    for (const exp of EXPANSIONS_DATA) {
      if (exp.kind === "room" && exp.area && !state.unlockedExpansions.includes(exp.id)) {
        const a = exp.area;
        if (tileX >= a.x && tileX < a.x + a.w && tileY >= a.y && tileY < a.y + a.h) {
          return false;
        }
      }
    }

    // Masaların üzerine yerleştirilemez
    for (const table of state.tables.values()) {
      if (table.tileX === tileX && table.tileY === tileY) {
        return false;
      }
    }

    // Başka dekor üzerine yerleştirilemez
    for (const placed of state.placedDecor.values()) {
      if (placed.id !== ignorePlacedId && placed.tileX === tileX && placed.tileY === tileY) {
        return false;
      }
    }

    return true;
  }

  public getTotalTipBonus(state: CafeState): number {
    let bonus = 0;
    state.placedDecor.forEach((placed) => {
      const cfg = DECOR_BY_ID[placed.decorId];
      if (cfg) {
        bonus += cfg.tipBonus;
      }
    });
    return Math.min(0.45, bonus);
  }

  public getTotalPatienceBonusSec(state: CafeState): number {
    let bonus = 0;
    state.placedDecor.forEach((placed) => {
      const cfg = DECOR_BY_ID[placed.decorId];
      if (cfg) {
        bonus += cfg.patienceBonusSec;
      }
    });
    for (const expId of state.unlockedExpansions) {
      const exp = expId ? EXPANSIONS_BY_ID[expId] : undefined;
      if (exp?.patienceBonusSec) {
        bonus += exp.patienceBonusSec;
      }
    }
    return Math.min(25, bonus);
  }

  public getBrewSpeedMultiplier(state: CafeState): number {
    let mult = 1;
    for (const expId of state.unlockedExpansions) {
      const exp = expId ? EXPANSIONS_BY_ID[expId] : undefined;
      if (exp?.brewSpeedMultiplier) {
        mult *= exp.brewSpeedMultiplier;
      }
    }
    return mult;
  }

  private recalculateDecorScore(state: CafeState): void {
    let score = 0;
    state.placedDecor.forEach((placed) => {
      const cfg = DECOR_BY_ID[placed.decorId];
      if (cfg) {
        score += cfg.decorScore;
      }
    });
    state.decorScore = score;
  }
}

