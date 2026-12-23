import type { DayStatsRecord } from "@kahveciniz/shared";
import { DayHistoryEntryState, type CafeState } from "../schema/CafeState.js";

const MAX_SAVED_HISTORY_DAYS = 14;
const MAX_SYNCED_HISTORY_DAYS = 7;

/**
 * N2a: Günlük istatistik, ürün satış dağılımı, bekleme süresi ve çok günlü geçmiş yöneticisi.
 * Otoriter olarak sunucuda tutulur, son 7 gün istemciye senkronize edilir, son 14 gün kayda yazılır.
 */
export class StatsSystem {
  private readonly dailyItemsSold = new Map<string, number>();
  private dailyWaitSumSec = 0;
  private dailyWaitSamples = 0;
  private history: DayStatsRecord[] = [];

  public resetDaily(state: CafeState): void {
    this.dailyItemsSold.clear();
    this.dailyWaitSumSec = 0;
    this.dailyWaitSamples = 0;
    state.dailyExpenses = 0;
    state.dailyHappyCount = 0;
    state.dailyNeutralCount = 0;
    state.dailyAngryCount = 0;
  }

  public recordSale(
    state: CafeState,
    recipeId: string,
    mood: "happy" | "neutral" | "angry",
    waitTimeSec: number,
  ): void {
    this.dailyItemsSold.set(recipeId, (this.dailyItemsSold.get(recipeId) ?? 0) + 1);
    if (Number.isFinite(waitTimeSec) && waitTimeSec >= 0) {
      this.dailyWaitSumSec += waitTimeSec;
      this.dailyWaitSamples += 1;
    }
    if (mood === "happy") {
      state.dailyHappyCount += 1;
    } else if (mood === "neutral") {
      state.dailyNeutralCount += 1;
    } else {
      state.dailyAngryCount += 1;
    }
  }

  public recordExpense(state: CafeState, amount: number): void {
    if (amount > 0 && Number.isFinite(amount)) {
      state.dailyExpenses += Math.round(amount);
    }
  }

  public finalizeDay(state: CafeState, wagesPaid: number, priceImpactSummary?: string): DayStatsRecord {
    const itemsSold: Record<string, number> = {};
    let topSellerRecipeId = "";
    let topSellerCount = 0;
    this.dailyItemsSold.forEach((count, recipeId) => {
      itemsSold[recipeId] = count;
      if (count > topSellerCount) {
        topSellerCount = count;
        topSellerRecipeId = recipeId;
      }
    });

    const totalExpenses = Math.max(0, state.dailyExpenses + wagesPaid);
    const totalIncome = state.dailyRevenue + state.dailyTips;
    const netProfit = totalIncome - totalExpenses;
    const avgWaitTimeSec =
      this.dailyWaitSamples > 0
        ? Math.round((this.dailyWaitSumSec / this.dailyWaitSamples) * 10) / 10
        : 0;

    const record: DayStatsRecord = {
      day: state.day,
      revenue: state.dailyRevenue,
      tips: state.dailyTips,
      expenses: totalExpenses,
      wages: wagesPaid,
      netProfit,
      itemsSold,
      topSellerRecipeId,
      topSellerCount,
      happyCount: state.dailyHappyCount,
      neutralCount: state.dailyNeutralCount,
      angryCount: state.dailyAngryCount,
      lostCount: state.dailyLost,
      avgWaitTimeSec,
      wasteCount: state.dailyWasteCount,
      wasteValue: state.dailyWasteValue,
      ...(priceImpactSummary ? { priceImpactSummary } : {}),
    };

    this.history.push(record);
    if (this.history.length > MAX_SAVED_HISTORY_DAYS) {
      this.history = this.history.slice(-MAX_SAVED_HISTORY_DAYS);
    }
    this.syncStateHistory(state);
    return record;
  }

  public getHistory(): DayStatsRecord[] {
    return this.history.slice();
  }

  public getRecentHistory(limit = MAX_SYNCED_HISTORY_DAYS): DayStatsRecord[] {
    return this.history.slice(-limit);
  }

  public loadHistory(state: CafeState, saved?: DayStatsRecord[]): void {
    if (!Array.isArray(saved)) {
      this.history = [];
    } else {
      this.history = saved
        .filter((e): e is DayStatsRecord => Boolean(e && typeof e.day === "number"))
        .slice(-MAX_SAVED_HISTORY_DAYS);
    }
    this.syncStateHistory(state);
  }

  private syncStateHistory(state: CafeState): void {
    state.dayHistory.clear();
    const recent = this.history.slice(-MAX_SYNCED_HISTORY_DAYS);
    for (const rec of recent) {
      const entry = new DayHistoryEntryState();
      entry.day = rec.day;
      entry.revenue = rec.revenue;
      entry.tips = rec.tips;
      entry.expenses = rec.expenses;
      entry.wages = rec.wages;
      entry.netProfit = rec.netProfit;
      entry.topSellerRecipeId = rec.topSellerRecipeId;
      entry.topSellerCount = rec.topSellerCount;
      entry.happyCount = rec.happyCount;
      entry.neutralCount = rec.neutralCount;
      entry.angryCount = rec.angryCount;
      entry.lostCount = rec.lostCount;
      entry.avgWaitTimeSec = rec.avgWaitTimeSec;
      entry.wasteCount = rec.wasteCount;
      entry.wasteValue = rec.wasteValue;
      entry.priceImpactSummary = rec.priceImpactSummary ?? "";
      state.dayHistory.push(entry);
    }
  }
}

