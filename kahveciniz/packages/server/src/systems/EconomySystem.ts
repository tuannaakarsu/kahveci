import { ECONOMY_DATA } from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";

export interface SaleResult {
  basePrice: number;
  tip: number;
  total: number;
  reputationDelta: number;
  mood: "happy" | "neutral" | "angry";
}

/**
 * Para, bahşiş ve itibar hesaplamalarını yöneten otoriter ekonomi sistemi.
 */
export class EconomySystem {
  public initialize(state: CafeState): void {
    state.money = ECONOMY_DATA.startingMoney;
    state.reputation = ECONOMY_DATA.startingReputation;
    state.day = 1;
    state.dayDuration = ECONOMY_DATA.dayDurationSec;
    state.dayTimeRemaining = ECONOMY_DATA.dayDurationSec;
    state.phase = "open";
    state.windowCleanedToday = false;
    this.resetDailyCounters(state);
  }

  public resetDailyCounters(state: CafeState): void {
    state.dailyRevenue = 0;
    state.dailyTips = 0;
    state.dailyWages = 0;
    state.dailyExpenses = 0;
    state.dailyWasteCount = 0;
    state.dailyWasteValue = 0;
    state.dailyServed = 0;
    state.dailyLost = 0;
    state.dailyHappyCount = 0;
    state.dailyNeutralCount = 0;
    state.dailyAngryCount = 0;
    state.dailyReputationDelta = 0;
  }

  public recordSale(
    state: CafeState,
    recipePrice: number,
    patienceRatio: number,
    tipMultiplier: number,
    decorTipBonus = 0,
  ): SaleResult {
    const { tip: tipCfg, reputation: repCfg } = ECONOMY_DATA;

    let tipRate = tipCfg.lowTipRate;
    let repDelta = repCfg.neutralGain;
    let mood: "happy" | "neutral" | "angry" = "angry";

    if (patienceRatio >= tipCfg.highPatienceThreshold) {
      tipRate = tipCfg.highTipRate;
      repDelta = repCfg.happyGain;
      mood = "happy";
    } else if (patienceRatio >= tipCfg.mediumPatienceThreshold) {
      tipRate = tipCfg.mediumTipRate;
      repDelta = repCfg.neutralGain;
      mood = "neutral";
    }

    if (state.windowCleanedToday) {
      tipRate += ECONOMY_DATA.windowCleanBonus.tipBonusRate;
    }
    tipRate = Math.max(0, tipRate + decorTipBonus);

    const tip = Math.round(recipePrice * tipRate * tipMultiplier);
    const total = recipePrice + tip;

    state.money += total;
    state.dailyRevenue += recipePrice;
    state.dailyTips += tip;
    state.dailyServed += 1;

    const appliedRepDelta = this.applyReputationDelta(state, repDelta);
    return {
      basePrice: recipePrice,
      tip,
      total,
      reputationDelta: appliedRepDelta,
      mood,
    };
  }

  public recordLostCustomer(state: CafeState): number {
    state.dailyLost += 1;
    return this.applyReputationDelta(state, ECONOMY_DATA.reputation.angryLoss);
  }

  public recordWindowCleaned(state: CafeState): number {
    state.windowCleanedToday = true;
    return this.applyReputationDelta(state, ECONOMY_DATA.windowCleanBonus.reputationGain);
  }

  public grantBonusReputation(state: CafeState, amount: number): number {
    return this.applyReputationDelta(state, amount);
  }

  public recordWaste(state: CafeState, count: number, unitPrice: number): number {
    const safeCount = Math.max(0, count);
    const value = Math.round(unitPrice * ECONOMY_DATA.waste.costMultiplier) * safeCount;
    state.dailyWasteCount += safeCount;
    state.dailyWasteValue += value;
    return value;
  }

  private applyReputationDelta(state: CafeState, delta: number): number {
    const { minReputation, maxReputation } = ECONOMY_DATA.reputation;
    const prev = state.reputation;
    const next = Math.max(minReputation, Math.min(maxReputation, prev + delta));
    state.reputation = next;
    const actualDelta = next - prev;
    state.dailyReputationDelta += actualDelta;
    return actualDelta;
  }
}

