import {
  DECOR_BY_ID,
  GOALS_DATA,
  RECIPES_BY_ID,
  type DailyGoalKind,
  type GoalTemplateConfig,
} from "@kahveciniz/shared";
import { DailyGoalState, type CafeState } from "../schema/CafeState.js";
import type { EconomySystem } from "./EconomySystem.js";

export interface CompletedGoalNotice {
  rewardMoney: number;
  rewardRep: number;
  rewardDecorNameKey?: string;
}

export interface GoalSaleContext {
  recipeId: string;
  mood: "happy" | "neutral" | "angry";
  usedPorcelain: boolean;
  isPastry: boolean;
  saleRevenue: number;
}

/**
 * N2d: Her gün 1 Ana + 1 Bonus hedef üreten ve ödüllendiren otoriter hedef sistemi.
 * Hedefler açık tariflere ve kafe seviyesine göre seçilir; başarısızlıkta ceza yoktur.
 */
export class GoalSystem {
  private readonly pendingNotices: CompletedGoalNotice[] = [];

  public generateForNewDay(state: CafeState): void {
    state.dailyGoals.clear();
    this.pendingNotices.length = 0;

    const mainTpl = this.pickEligibleTemplate(GOALS_DATA.mainTemplates, state);
    if (mainTpl) {
      state.dailyGoals.push(this.instantiateGoal(mainTpl, "main", state));
    }

    const bonusTpl = this.pickEligibleTemplate(GOALS_DATA.bonusTemplates, state);
    if (bonusTpl) {
      state.dailyGoals.push(this.instantiateGoal(bonusTpl, "bonus", state));
    }
  }

  public onSale(state: CafeState, economy: EconomySystem, ctx: GoalSaleContext): void {
    for (const goal of state.dailyGoals) {
      if (goal.completed || goal.evaluateAtDayEnd) continue;

      if (goal.type === "serve_count") {
        goal.progress = Math.min(goal.target, goal.progress + 1);
      } else if (goal.type === "serve_recipe" && goal.recipeId === ctx.recipeId) {
        goal.progress = Math.min(goal.target, goal.progress + 1);
      } else if (goal.type === "happy_customers" && ctx.mood === "happy") {
        goal.progress = Math.min(goal.target, goal.progress + 1);
      } else if (goal.type === "earn_revenue") {
        goal.progress = Math.min(goal.target, goal.progress + Math.max(0, Math.round(ctx.saleRevenue)));
      } else if (goal.type === "serve_porcelain" && ctx.usedPorcelain) {
        goal.progress = Math.min(goal.target, goal.progress + 1);
      } else if (goal.type === "serve_pastry" && ctx.isPastry) {
        goal.progress = Math.min(goal.target, goal.progress + 1);
      }

      if (goal.progress >= goal.target) {
        this.completeGoal(state, economy, goal);
      }
    }
  }

  public onWindowCleaned(state: CafeState, economy: EconomySystem): void {
    for (const goal of state.dailyGoals) {
      if (goal.completed || goal.type !== "clean_window") continue;
      goal.progress = goal.target;
      this.completeGoal(state, economy, goal);
    }
  }

  public onDayEnd(state: CafeState, economy: EconomySystem): void {
    for (const goal of state.dailyGoals) {
      if (goal.completed || !goal.evaluateAtDayEnd) continue;
      if (goal.type === "no_lost_customers") {
        const tpl = GOALS_DATA.bonusTemplates.find((t) => t.type === "no_lost_customers");
        const minServed = tpl?.minServedForNoLost ?? 2;
        if (state.dailyLost === 0 && state.dailyServed >= minServed) {
          goal.progress = goal.target;
          this.completeGoal(state, economy, goal);
        }
      }
    }
  }

  public drainNotices(): CompletedGoalNotice[] {
    if (this.pendingNotices.length === 0) return [];
    const out = this.pendingNotices.slice();
    this.pendingNotices.length = 0;
    return out;
  }

  private completeGoal(state: CafeState, economy: EconomySystem, goal: DailyGoalState): void {
    goal.completed = true;
    state.money += goal.rewardMoney;
    if (goal.rewardRep > 0) {
      economy.grantBonusReputation(state, goal.rewardRep);
    }

    let rewardDecorNameKey: string | undefined;
    if (goal.rewardDecorId) {
      const cfg = DECOR_BY_ID[goal.rewardDecorId];
      if (cfg) {
        const prev = state.ownedDecorInventory.get(cfg.id) ?? 0;
        state.ownedDecorInventory.set(cfg.id, prev + 1);
        rewardDecorNameKey = cfg.nameKey;
      }
    }

    this.pendingNotices.push({
      rewardMoney: goal.rewardMoney,
      rewardRep: goal.rewardRep,
      rewardDecorNameKey,
    });
  }

  private pickEligibleTemplate(
    templates: GoalTemplateConfig[],
    state: CafeState,
  ): GoalTemplateConfig | null {
    const eligible = templates.filter((tpl) => {
      if (state.level < tpl.minLevel) return false;
      if (tpl.requiresPorcelain && state.maxPorcelain <= 0) return false;
      if (tpl.requiresEquipment && !state.unlockedEquipment.includes(tpl.requiresEquipment)) {
        return false;
      }
      if (tpl.type === "serve_recipe" && state.unlockedRecipes.length === 0) return false;
      return true;
    });
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)] ?? null;
  }

  private instantiateGoal(
    tpl: GoalTemplateConfig,
    kind: DailyGoalKind,
    state: CafeState,
  ): DailyGoalState {
    const goal = new DailyGoalState();
    goal.id = `${kind}-${tpl.id}-d${state.day}`;
    goal.kind = kind;
    goal.type = tpl.type;
    goal.evaluateAtDayEnd = tpl.evaluateAtDayEnd;

    const rawTarget = Math.round(tpl.baseTarget + (state.level - 1) * tpl.targetPerLevel);
    goal.target = Math.max(1, Math.min(tpl.maxTarget, rawTarget));
    goal.progress = 0;
    goal.completed = false;
    goal.rewardMoney = Math.round(tpl.baseRewardMoney + state.level * tpl.rewardMoneyPerLevel);
    goal.rewardRep = tpl.rewardRep;

    if (tpl.type === "serve_recipe") {
      // Açık içecek tariflerinden rastgele birini seç (pastalar hariç veya tüm açık tarifler)
      const unlocked = Array.from(state.unlockedRecipes).filter(
        (id): id is string => typeof id === "string" && Boolean(RECIPES_BY_ID[id]),
      );
      goal.recipeId =
        unlocked[Math.floor(Math.random() * unlocked.length)] ?? "filter_coffee";
    }

    if (
      kind === "bonus" &&
      GOALS_DATA.decorRewardPool.length > 0 &&
      Math.random() < GOALS_DATA.decorRewardChance
    ) {
      const decorId =
        GOALS_DATA.decorRewardPool[
          Math.floor(Math.random() * GOALS_DATA.decorRewardPool.length)
        ] ?? "";
      if (decorId && DECOR_BY_ID[decorId]) {
        goal.rewardDecorId = decorId;
      }
    }

    return goal;
  }
}

