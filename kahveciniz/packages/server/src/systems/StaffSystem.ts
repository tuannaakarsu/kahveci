import { ECONOMY_DATA, RECIPES_BY_ID, STAFF_BY_ID, STAFF_DATA } from "@kahveciniz/shared";
import { StaffState, type CafeState } from "../schema/CafeState.js";
import type { CustomerAISystem } from "./CustomerAISystem.js";
import type { DecorSystem } from "./DecorSystem.js";
import type { DishwareSystem } from "./DishwareSystem.js";
import type { EconomySystem } from "./EconomySystem.js";
import type { GoalSystem } from "./GoalSystem.js";
import type { InventorySystem } from "./InventorySystem.js";
import type { OrderSystem } from "./OrderSystem.js";
import type { ProgressionSystem } from "./ProgressionSystem.js";
import type { RegularSystem } from "./RegularSystem.js";
import type { ReviewSystem } from "./ReviewSystem.js";
import type { StatsSystem } from "./StatsSystem.js";
import type { WeatherEventSystem } from "./WeatherEventSystem.js";

export type StaffActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string; params?: Record<string, string | number> };

export interface StaffMistakeEvent {
  nameKey: string;
}

/**
 * NPC çalışan (Kasiyer / Barista) işe alma, çıkarma, otomatik görev yürütme ve günlük maaş sistemi.
 */
export class StaffSystem {
  private staffSeq = 0;
  private readonly timers = new Map<string, number>();

  public hireStaff(
    state: CafeState,
    profileId: string,
  ): StaffActionResult<{ staffId: string; nameKey: string; dailyWage: number }> {
    const cfg = STAFF_BY_ID[profileId];
    if (!cfg) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.level < cfg.unlockLevel) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    if (state.staff.size >= STAFF_DATA.maxStaff) {
      return {
        ok: false,
        errorKey: "toast.staffLimit",
        params: { max: STAFF_DATA.maxStaff },
      };
    }
    if (state.money < cfg.hireCost) {
      return { ok: false, errorKey: "toast.notEnoughMoney" };
    }

    state.money -= cfg.hireCost;
    this.staffSeq += 1;

    const npc = new StaffState();
    npc.id = `staff-${this.staffSeq}`;
    npc.profileId = cfg.id;
    npc.nameKey = cfg.nameKey;
    npc.role = cfg.role;
    npc.dailyWage = cfg.dailyWage;
    npc.shirtColor = cfg.shirtColor;
    npc.working = false;

    state.staff.set(npc.id, npc);
    this.timers.set(npc.id, cfg.actionIntervalSec);

    return {
      ok: true,
      data: { staffId: npc.id, nameKey: cfg.nameKey, dailyWage: cfg.dailyWage },
    };
  }

  public fireStaff(
    state: CafeState,
    staffId: string,
  ): StaffActionResult<{ nameKey: string }> {
    const npc = state.staff.get(staffId);
    if (!npc) {
      return { ok: false, errorKey: "toast.requirementsNotMet" };
    }
    const nameKey = npc.nameKey;
    state.staff.delete(staffId);
    this.timers.delete(staffId);
    return { ok: true, data: { nameKey } };
  }

  public payDailyWages(state: CafeState): { paid: number; unpaidNames: string[] } {
    let totalPaid = 0;
    const unpaidNames: string[] = [];
    const debtLimit = ECONOMY_DATA.softFail.debtLimit;

    state.staff.forEach((npc) => {
      npc.holdingRecipeId = "";
      npc.working = false;

      if (state.money - npc.dailyWage >= debtLimit) {
        state.money -= npc.dailyWage;
        totalPaid += npc.dailyWage;
        npc.onStrikeToday = false;
      } else {
        // N1g: Borç sınırında maaş ödenemezse işten çıkmaz, ertesi gün çalışmaz
        npc.onStrikeToday = true;
        unpaidNames.push(npc.nameKey);
      }
    });

    state.dailyWages = totalPaid;
    return { paid: totalPaid, unpaidNames };
  }

  public update(
    state: CafeState,
    dtSec: number,
    customerAI: CustomerAISystem,
    orders: OrderSystem,
    progression: ProgressionSystem,
    inventory: InventorySystem,
    economy: EconomySystem,
    decor: DecorSystem,
    dishware: DishwareSystem,
    stats?: StatsSystem,
    reviews?: ReviewSystem,
    goals?: GoalSystem,
    weatherEvents?: WeatherEventSystem,
    regulars?: RegularSystem,
  ): StaffMistakeEvent[] {
    const mistakes: StaffMistakeEvent[] = [];

    state.staff.forEach((npc) => {
      if (npc.onStrikeToday) {
        npc.working = false;
        return;
      }
      const cfg = STAFF_BY_ID[npc.profileId];
      if (!cfg) {
        return;
      }

      const prevTimer = this.timers.get(npc.id) ?? cfg.actionIntervalSec;
      const nextTimer = prevTimer - dtSec;
      if (nextTimer > 0) {
        this.timers.set(npc.id, nextTimer);
        return;
      }

      // Görev aralığı doldu
      this.timers.set(npc.id, cfg.actionIntervalSec);

      // Hata oranı kontrolü: ufak gecikme
      if (Math.random() < cfg.errorRate) {
        npc.working = false;
        mistakes.push({ nameKey: npc.nameKey });
        return;
      }

      if (npc.role === "dishwasher") {
        // BULAŞIKÇI NPC AI: önce masadaki kirli fincanları topla, sonra lavaboda yıka
        const collectRes = dishware.collectDirtyDishes(state);
        if (collectRes.ok) {
          npc.working = true;
          return;
        }
        if (state.dirtyInSink > 0 && !state.sinkWashing) {
          const washRes = dishware.startWash(state);
          npc.working = washRes.ok;
          return;
        }
        npc.working = state.sinkWashing;
        return;
      }

      if (npc.role === "cashier") {
        const front = customerAI.getFrontOrderingCustomer(state);
        if (front) {
          const res = orders.takeOrder(state, front, npc.id);
          npc.working = res.ok;
        } else {
          npc.working = false;
        }
        return;
      }

      // BARISTA NPC AI: 1) Elinde içecek varsa servis et -> 2) Hazır makineden al -> 3) Bekleyen siparişi demle
      if (npc.holdingRecipeId !== "") {
        for (const customer of state.customers.values()) {
          if (
            customer.state === "waiting_order" &&
            !customer.served &&
            customer.desiredRecipeId === npc.holdingRecipeId
          ) {
            const res = orders.serveCustomer(
              state,
              npc,
              customer.id,
              npc.id,
              economy,
              decor.getTotalTipBonus(state),
              dishware,
              stats,
              reviews,
              goals,
              weatherEvents,
              regulars,
            );
            npc.working = res.ok;
            return;
          }
        }
        npc.working = false;
        return;
      }

      for (const station of state.stations.values()) {
        if (station.status === "ready") {
          const res = orders.collectBrew(state, npc, station.id);
          if (res.ok) {
            npc.working = true;
            return;
          }
        }
      }

      for (const order of state.orders) {
        if (order.lockedBy && order.lockedBy !== npc.id) {
          continue;
        }
        const recipe = RECIPES_BY_ID[order.recipeId];
        if (!recipe) {
          continue;
        }
        for (const station of state.stations.values()) {
          if (station.status === "idle" && station.equipmentId === recipe.equipmentId) {
            const res = orders.startBrew(
              state,
              progression,
              inventory,
              station.id,
              npc.id,
              recipe.id,
              decor.getBrewSpeedMultiplier(state),
              order.id,
            );
            if (res.ok) {
              npc.working = true;
              return;
            }
          }
        }
      }

      npc.working = false;
    });

    return mistakes;
  }
}

