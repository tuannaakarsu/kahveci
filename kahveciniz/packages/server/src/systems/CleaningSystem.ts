import { ECONOMY_DATA } from "@kahveciniz/shared";
import { MessSpotState, type CafeState } from "../schema/CafeState.js";
import type { EconomySystem } from "./EconomySystem.js";

export interface FixedExpenseSettlement {
  fixedTotal: number;
  paidNow: number;
  deferredNow: number;
  repaidOldDebt: number;
}

/**
 * N2g: Temizlik (L3'te çırakla birlikte açılır) ve Günlük Sabit Giderler (L4+ kira & fatura).
 * - Kirlilik cezası sabah ilk 45 sn uygulanmaz, günlük tavan en fazla -2 itibardır
 *   ve tek başına "Zor Günler" eşiğini asla tetiklemez.
 * - Ödenemeyen sabit giderler bedavaya gelmez; `unpaidExpensesDebt` olarak sonraki günlere devreder.
 */
export class CleaningSystem {
  private messSeq = 0;
  private dayElapsedSec = 0;
  private spillTimerSec = ECONOMY_DATA.cleaning.floorSpillIntervalSec;
  private apprenticeTimerSec = 0;
  private dirtyPenaltyTimerSec = 0;
  private dirtyRepLostToday = 0;

  public resetForNewDay(state: CafeState): void {
    state.messSpots.clear();
    state.dailyFixedExpenses = 0;
    this.dayElapsedSec = 0;
    this.spillTimerSec = ECONOMY_DATA.cleaning.floorSpillIntervalSec;
    this.apprenticeTimerSec = 0;
    this.dirtyPenaltyTimerSec = 0;
    this.dirtyRepLostToday = 0;
  }

  /** Müşteri masadan kalkınca L3+ iken %45 şansla masada kırıntı/bardak bırakır. */
  public maybeSpawnTableCrumb(state: CafeState): void {
    const cfg = ECONOMY_DATA.cleaning;
    if (state.level < cfg.unlockLevel) return;
    if (state.messSpots.size >= cfg.maxMessSpots) return;
    if (Math.random() >= cfg.tableCrumbChance) return;

    const freeSlot = this.findFreeSlot(state, "crumb");
    if (freeSlot === null) return;

    this.messSeq += 1;
    const spot = new MessSpotState();
    spot.id = `mess-${this.messSeq}`;
    spot.kind = "crumb";
    spot.slotIndex = freeSlot;
    state.messSpots.set(spot.id, spot);
  }

  /** Tick güncellemesi: zemin dökülmesi, çırak otomatik temizliği ve tavanlı kirlilik itibar cezası. */
  public update(state: CafeState, dtSec: number, economy: EconomySystem): number {
    const cfg = ECONOMY_DATA.cleaning;
    if (state.phase !== "open" || state.level < cfg.unlockLevel) {
      return 0;
    }

    this.dayElapsedSec += dtSec;

    // 1) Seyrek zemin dökülmesi (spill)
    this.spillTimerSec -= dtSec;
    if (this.spillTimerSec <= 0) {
      this.spillTimerSec = cfg.floorSpillIntervalSec * (0.85 + Math.random() * 0.35);
      if (state.messSpots.size < cfg.maxMessSpots) {
        const freeSlot = this.findFreeSlot(state, "spill");
        if (freeSlot !== null) {
          this.messSeq += 1;
          const spot = new MessSpotState();
          spot.id = `mess-${this.messSeq}`;
          spot.kind = "spill";
          spot.slotIndex = freeSlot;
          state.messSpots.set(spot.id, spot);
        }
      }
    }

    // 2) Çırak aktifse (grevde değilse) kir noktalarını otomatik temizler
    let hasActiveApprentice = false;
    state.staff.forEach((npc) => {
      if (npc.role === "dishwasher" && !npc.onStrikeToday) {
        hasActiveApprentice = true;
      }
    });

    if (hasActiveApprentice && state.messSpots.size > 0) {
      this.apprenticeTimerSec += dtSec;
      if (this.apprenticeTimerSec >= cfg.apprenticeCleanIntervalSec) {
        this.apprenticeTimerSec = 0;
        const firstId = state.messSpots.keys().next().value as string | undefined;
        if (firstId) {
          state.messSpots.delete(firstId);
        }
      }
    } else {
      this.apprenticeTimerSec = 0;
    }

    // 3) Kirlilik itibar cezası (sabah 45 sn toparlanma payı, günlük tavan -2, Zor Günler'i tek başına tetiklemez)
    if (
      this.dayElapsedSec >= cfg.morningGraceSec &&
      state.messSpots.size >= cfg.dirtyPenaltyThreshold &&
      this.dirtyRepLostToday < cfg.dailyMaxRepPenalty
    ) {
      this.dirtyPenaltyTimerSec += dtSec;
      if (this.dirtyPenaltyTimerSec >= cfg.dirtyPenaltyIntervalSec) {
        this.dirtyPenaltyTimerSec = 0;
        const safeFloorRep = ECONOMY_DATA.softFail.hardTimesRepThreshold + 1;
        if (state.reputation > safeFloorRep) {
          const delta = economy.grantBonusReputation(state, -1);
          if (delta < 0) {
            this.dirtyRepLostToday += Math.abs(delta);
            return delta;
          }
        }
      }
    } else {
      this.dirtyPenaltyTimerSec = 0;
    }

    return 0;
  }

  public cleanMess(state: CafeState, messId: string): boolean {
    if (!state.messSpots.has(messId)) return false;
    state.messSpots.delete(messId);
    return true;
  }

  /**
   * Gün sonu L4+ sabit gider tahsilatı (kira + fatura) ve ertelenmiş borç mahsubu.
   * Borç sınırında (`debtLimit`) ödenemeyen kısım silinmez, `unpaidExpensesDebt` olarak devreder.
   */
  public settleDailyFixedExpenses(state: CafeState): FixedExpenseSettlement {
    const cfg = ECONOMY_DATA.fixedExpenses;
    if (state.level < cfg.unlockLevel) {
      state.dailyFixedExpenses = 0;
      return { fixedTotal: 0, paidNow: 0, deferredNow: 0, repaidOldDebt: 0 };
    }

    const levelCfg = cfg.byLevel[String(state.level)] ?? cfg.byLevel["8"];
    const fixedTotal = levelCfg ? levelCfg.rent + levelCfg.utilities : 0;
    state.dailyFixedExpenses = fixedTotal;

    const debtLimit = ECONOMY_DATA.softFail.debtLimit;
    const maxPayable = Math.max(0, state.money - debtLimit);
    const paidNow = Math.min(fixedTotal, maxPayable);
    const deferredNow = Math.max(0, fixedTotal - paidNow);

    if (paidNow > 0) {
      state.money -= paidNow;
      state.dailyExpenses += paidNow;
    }
    if (deferredNow > 0) {
      state.unpaidExpensesDebt += deferredNow;
    }

    // Önceki günlerden ertelenmiş gider borcu varsa ve bugün kasa pozitifse en fazla günlük net gelirin %50'si tahsil edilir
    let repaidOldDebt = 0;
    if (deferredNow === 0 && state.unpaidExpensesDebt > 0 && state.money > 0) {
      const netToday = Math.max(
        0,
        state.dailyRevenue + state.dailyTips - state.dailyExpenses - state.dailyWages,
      );
      const cap = Math.floor(netToday * cfg.maxDebtRepaymentRatio);
      repaidOldDebt = Math.min(state.unpaidExpensesDebt, state.money, cap);
      if (repaidOldDebt > 0) {
        state.money -= repaidOldDebt;
        state.unpaidExpensesDebt -= repaidOldDebt;
        state.dailyExpenses += repaidOldDebt;
      }
    }

    return { fixedTotal, paidNow, deferredNow, repaidOldDebt };
  }

  private findFreeSlot(state: CafeState, kind: "crumb" | "spill"): number | null {
    const used = new Set<number>();
    state.messSpots.forEach((m) => {
      if (m.kind === kind) used.add(m.slotIndex);
    });
    const slots = kind === "crumb" ? [0, 1] : [0, 1, 2];
    const free = slots.filter((s) => !used.has(s));
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)] ?? null;
  }
}

