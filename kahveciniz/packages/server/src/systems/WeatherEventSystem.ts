import {
  DAILY_EVENTS_BY_ID,
  EVENTS_DATA,
  RECIPES_BY_ID,
  WEATHERS_BY_ID,
  type DailyEventConfig,
  type WeatherConfig,
  type WeatherId,
} from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";

/**
 * N2e: Günlük hava durumu ve seyrek (~3 günde 1) günlük olay yöneticisi.
 * - Sıcak havada soğuk içecek açılmadan (`ice_machine`) asla ceza veya olumsuz etki oluşmaz.
 * - Olaylar Gün 1–2 tetiklenmez; sınırlı çarpanlarla dengeli çeşitlilik sağlar.
 */
export class WeatherEventSystem {
  private lastEventDay = -99;

  public rollForNewDay(state: CafeState): void {
    // Gün 1: temiz başlangıç için güneşli ve olaysız
    if (state.day <= 1) {
      state.weatherId = "sunny";
      state.activeEventId = "";
      return;
    }

    state.weatherId = this.pickWeightedWeather();

    const sched = EVENTS_DATA.eventSchedule;
    const daysSinceLast = state.day - this.lastEventDay;
    if (
      state.day >= sched.minDay &&
      daysSinceLast > sched.cooldownDays &&
      Math.random() < sched.triggerChance
    ) {
      const picked = this.pickWeightedEvent();
      state.activeEventId = picked ? picked.id : "";
      if (picked) {
        this.lastEventDay = state.day;
      }
    } else {
      state.activeEventId = "";
    }
  }

  public getWeather(state: CafeState): WeatherConfig {
    return WEATHERS_BY_ID[state.weatherId] ?? EVENTS_DATA.weathers[0]!;
  }

  public getActiveEvent(state: CafeState): DailyEventConfig | null {
    if (!state.activeEventId) return null;
    return DAILY_EVENTS_BY_ID[state.activeEventId] ?? null;
  }

  /** Spawn aralığı çarpanı (1'den küçük = daha hızlı müşteri gelişi). */
  public getSpawnIntervalMultiplier(state: CafeState): number {
    const wRate = this.getWeather(state).spawnRateMultiplier;
    const eRate = this.getActiveEvent(state)?.spawnRateMultiplier ?? 1;
    const combinedRate = Math.max(0.7, Math.min(1.4, wRate * eRate));
    return 1 / combinedRate;
  }

  /** Müşteri tipi ağırlık çarpanı (ör. Okul Çıkışı -> öğrenci/ergen artışı). */
  public getCustomerTypeWeightMultiplier(state: CafeState, typeId: string): number {
    const ev = this.getActiveEvent(state);
    if (!ev) return 1;
    return ev.customerTypeWeights[typeId] ?? 1;
  }

  /**
   * Tarif ağırlığı: Sıcak havada soğuk içecek ağırlığı artar, soğuk/yağmurlu havada sıcak içecek artar.
   * Güvenlik: `ice_machine` henüz açık değilse sıcak hava hiçbir tarif ağırlığını düşürmez.
   */
  public getRecipeWeight(state: CafeState, recipeId: string): number {
    const recipe = RECIPES_BY_ID[recipeId];
    if (!recipe) return 1;
    const isCold = recipe.equipmentId === "ice_machine";
    const isPastry = recipe.equipmentId === "pastry_case";
    if (isPastry) return 1;

    const weather = this.getWeather(state);
    const coldUnlocked = state.unlockedEquipment.includes("ice_machine");

    if (weather.id === "hot" && !coldUnlocked) {
      return 1;
    }
    return isCold ? weather.coldDrinkWeight : weather.hotDrinkWeight;
  }

  public getIngredientCostMultiplier(state: CafeState): number {
    return this.getActiveEvent(state)?.ingredientCostMultiplier ?? 1;
  }

  public getTipBonusRate(state: CafeState): number {
    return this.getActiveEvent(state)?.tipBonusRate ?? 0;
  }

  public getPriceSensitivityBonus(state: CafeState): number {
    return this.getActiveEvent(state)?.priceSensitivityBonus ?? 0;
  }

  private pickWeightedWeather(): WeatherId {
    const total = EVENTS_DATA.weathers.reduce((sum, w) => sum + w.weight, 0);
    let roll = Math.random() * total;
    for (const w of EVENTS_DATA.weathers) {
      roll -= w.weight;
      if (roll <= 0) return w.id;
    }
    return "sunny";
  }

  private pickWeightedEvent(): DailyEventConfig | null {
    if (EVENTS_DATA.events.length === 0) return null;
    const total = EVENTS_DATA.events.reduce((sum, e) => sum + e.weight, 0);
    let roll = Math.random() * total;
    for (const ev of EVENTS_DATA.events) {
      roll -= ev.weight;
      if (roll <= 0) return ev;
    }
    return EVENTS_DATA.events[0] ?? null;
  }
}

