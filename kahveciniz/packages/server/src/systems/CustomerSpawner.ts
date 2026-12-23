import {
  CUSTOMERS_DATA,
  ECONOMY_DATA,
  TUTORIAL_DATA,
  computePriceFlowFactor,
  computePricePatienceFactor,
  tileToWorld,
  type CustomerTypeConfig,
} from "@kahveciniz/shared";
import { CustomerState, type CafeState } from "../schema/CafeState.js";
import type { ProgressionSystem } from "./ProgressionSystem.js";
import type { RegularSystem } from "./RegularSystem.js";
import type { WeatherEventSystem } from "./WeatherEventSystem.js";

/**
 * Müşteri geliş aralığını, müşteri tiplerini, müdavimleri, özel müşterileri ve grup gelişlerini yöneten spawner.
 */
export class CustomerSpawner {
  private timerSec: number;
  private customerSeq = 0;
  private groupSeq = 0;
  private readonly specialCountToday = new Map<string, number>();

  constructor() {
    // N1a: Gün 1 eğitiminde ilk müşteri hemen gelsin
    this.timerSec = TUTORIAL_DATA.firstCustomerDelayOnDay1Sec;
  }

  public resetForNewDay(): void {
    this.timerSec = CUSTOMERS_DATA.spawner.firstSpawnDelaySec;
    this.specialCountToday.clear();
  }

  public update(
    state: CafeState,
    progression: ProgressionSystem,
    dtSec: number,
    patienceBonusSec = 0,
    weatherEvents?: WeatherEventSystem,
    regulars?: RegularSystem,
  ): string[] {
    const arrivalToasts: string[] = [];
    if (state.phase !== "open") {
      return arrivalToasts;
    }

    this.timerSec -= dtSec;
    if (this.timerSec > 0) {
      return arrivalToasts;
    }

    const { minSpawnIntervalSec, maxSpawnIntervalSec, maxActiveCustomers, scaling } =
      CUSTOMERS_DATA.spawner;

    // Açık tarif sayısı ve itibar arttıkça müşteri yoğunluğu JSON katsayılarıyla kademeli artar
    const extraRecipes = Math.max(0, state.unlockedRecipes.length - 1);
    const repSteps = Math.floor(Math.max(0, state.reputation - ECONOMY_DATA.startingReputation) / 10);
    const intervalReduction =
      extraRecipes * scaling.intervalReductionPerRecipeSec +
      repSteps * scaling.intervalReductionPer10RepSec;

    const effMin = Math.max(scaling.minEffectiveIntervalSec, minSpawnIntervalSec - intervalReduction);
    const effMax = Math.max(effMin + 2, maxSpawnIntervalSec - intervalReduction);
    // N1g: İtibar çok düşerse müşteri yoğunluğu azalır (geliş aralığı uzar)
    const lowRepMult =
      state.reputation < ECONOMY_DATA.softFail.lowReputationThreshold
        ? ECONOMY_DATA.softFail.lowRepSpawnPenaltyMultiplier
        : 1;
    // N2b: Ortalama fiyat çarpanı müşteri akış hızını (flow) etkiler
    const avgPriceMult = this.computeAveragePriceMultiplier(state);
    const avgFlow = computePriceFlowFactor(avgPriceMult, 1.0);
    const priceIntervalMult = Math.max(0.72, Math.min(2.2, 1 / Math.max(0.3, avgFlow)));
    const weatherIntervalMult = weatherEvents?.getSpawnIntervalMultiplier(state) ?? 1;
    this.timerSec =
      (effMin + Math.random() * (effMax - effMin)) *
      lowRepMult *
      priceIntervalMult *
      weatherIntervalMult;

    const effMaxActive = Math.min(
      scaling.maxEffectiveActiveCustomers,
      maxActiveCustomers + Math.floor(extraRecipes / 2) * scaling.extraActivePer2Recipes,
    );

    if (state.customers.size >= effMaxActive) {
      return arrivalToasts;
    }

    let queueCount = 0;
    state.customers.forEach((c) => {
      if (c.state === "entering" || c.state === "queuing" || c.state === "ordering") {
        queueCount += 1;
      }
    });
    if (queueCount >= ECONOMY_DATA.layout.maxQueueLength) {
      return arrivalToasts;
    }

    const unlockedRecipes = progression.getUnlockedRecipes(state);
    if (unlockedRecipes.length === 0) {
      return arrivalToasts;
    }

    // N2f: Seyrek özel müşteri kontrolü (Eleştirmen L3+, VIP L4+, günde max 1'er)
    const specialType = this.tryPickSpecialCustomer(state);
    const customerType = specialType ?? this.pickCustomerType(state, weatherEvents);
    if (!customerType) {
      return arrivalToasts;
    }
    if (specialType) {
      this.specialCountToday.set(
        specialType.id,
        (this.specialCountToday.get(specialType.id) ?? 0) + 1,
      );
      if (specialType.id === "critic") arrivalToasts.push("toast.criticArrived");
      if (specialType.id === "vip") arrivalToasts.push("toast.vipArrived");
    }

    // N2f: Normal tekli müşteride müdavim dönüşü veya yeni müdavim kazanımı
    const regularRec =
      !specialType && customerType.groupSizeMax === 1
        ? regulars?.tryPickRegularForSpawn(
            state,
            unlockedRecipes.map((r) => r.id),
          ) ?? null
        : null;

    const desiredGroupSize =
      customerType.groupSizeMin +
      Math.floor(Math.random() * (customerType.groupSizeMax - customerType.groupSizeMin + 1));

    // Kafe kapasitesini aşmamak için grup boyutunu sınırla
    const availableCapacity = Math.max(1, maxActiveCustomers - state.customers.size);
    const availableQueue = Math.max(1, ECONOMY_DATA.layout.maxQueueLength - queueCount);
    const spawnCount = Math.min(desiredGroupSize, availableCapacity, availableQueue);

    const groupId = spawnCount > 1 ? `grp-${++this.groupSeq}` : "";
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const door = tileToWorld(
      ECONOMY_DATA.layout.doorTile.x,
      ECONOMY_DATA.layout.doorTile.y,
      tileSize,
    );

    for (let i = 0; i < spawnCount; i += 1) {
      const recipe =
        regularRec && i === 0
          ? unlockedRecipes.find((r) => r.id === regularRec.favoriteRecipeId) ??
            this.pickWeightedRecipe(unlockedRecipes, state, weatherEvents)
          : this.pickWeightedRecipe(unlockedRecipes, state, weatherEvents);
      if (!recipe) {
        continue;
      }

      this.customerSeq += 1;
      const customer = new CustomerState();
      customer.id = `cust-${this.customerSeq}`;
      customer.typeId = customerType.id;
      customer.state = "entering";
      customer.x = door.x + (i === 0 ? 0 : 20 * (i % 2 === 0 ? -1 : 1));
      customer.y = door.y + 12 + i * 24;
      customer.targetX = door.x;
      customer.targetY = door.y;
      const recipePriceMult = state.priceMultipliers.get(recipe.id) ?? 1;
      const pricePatienceFactor = computePricePatienceFactor(
        recipePriceMult,
        customerType.priceSensitivity ?? 1,
      );
      const loyaltyPatienceFactor =
        regularRec && i === 0 ? 1 + (regulars?.getPatienceBonusRatio(regularRec.loyaltyLevel) ?? 0) : 1;
      const effectivePatience = Math.max(
        10,
        Math.round(
          (customerType.patienceSec + patienceBonusSec) * pricePatienceFactor * loyaltyPatienceFactor,
        ),
      );
      customer.patience = effectivePatience;
      customer.maxPatience = effectivePatience;
      customer.desiredRecipeId = recipe.id;
      customer.orderTaken = false;
      customer.shirtColor =
        regularRec && i === 0
          ? regularRec.shirtColor
          : (customerType.shirtPalette[Math.floor(Math.random() * customerType.shirtPalette.length)] ??
            "#E07A5F");
      customer.hairColor = regularRec && i === 0 ? regularRec.hairColor : customerType.hairColor;
      customer.accessory = regularRec && i === 0 ? regularRec.accessory : customerType.accessory;
      customer.groupId = groupId;
      customer.isSpecial = Boolean(specialType);
      if (regularRec && i === 0) {
        customer.regularId = regularRec.id;
        customer.displayName = regularRec.name;
        customer.loyaltyLevel = regularRec.loyaltyLevel;
      }
      // R1/R2: Porselen fincan henüz açılmadıysa (L1-L2, maxPorcelain === 0) müşteriler fincan istemez
      const porcelainUnlocked = state.maxPorcelain > 0;
      customer.wantedServingPreference = porcelainUnlocked
        ? customerType.defaultServingPreference
        : "cup";
      customer.expressedPreference = porcelainUnlocked
        ? Math.random() < customerType.expressPreferenceChance
        : false;
      customer.servingPreference = customer.wantedServingPreference;

      state.customers.set(customer.id, customer);
    }
    return arrivalToasts;
  }

  private tryPickSpecialCustomer(state: CafeState): CustomerTypeConfig | null {
    const specials = CUSTOMERS_DATA.types.filter(
      (t) =>
        t.enabled &&
        t.special &&
        state.level >= (t.minLevel ?? 1) &&
        (this.specialCountToday.get(t.id) ?? 0) < (t.maxPerDay ?? 1),
    );
    for (const sp of specials) {
      if (Math.random() < (sp.specialSpawnChance ?? 0.05)) {
        return sp;
      }
    }
    return null;
  }

  private computeAveragePriceMultiplier(state: CafeState): number {
    if (state.unlockedRecipes.length === 0) return 1;
    let sum = 0;
    let count = 0;
    for (const recId of state.unlockedRecipes) {
      if (typeof recId !== "string") continue;
      sum += state.priceMultipliers.get(recId) ?? 1;
      count += 1;
    }
    return count > 0 ? sum / count : 1;
  }

  private pickWeightedRecipe<T extends { id: string }>(
    recipes: T[],
    state: CafeState,
    weatherEvents?: WeatherEventSystem,
  ): T | undefined {
    if (recipes.length === 0) return undefined;
    if (!weatherEvents) {
      return recipes[Math.floor(Math.random() * recipes.length)];
    }
    const weights = recipes.map((r) => Math.max(0.1, weatherEvents.getRecipeWeight(state, r.id)));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < recipes.length; i++) {
      roll -= weights[i] ?? 1;
      if (roll <= 0) return recipes[i];
    }
    return recipes[0];
  }

  private pickCustomerType(
    state: CafeState,
    weatherEvents?: WeatherEventSystem,
  ): CustomerTypeConfig | null {
    const enabled = CUSTOMERS_DATA.types.filter((t) => t.enabled && !t.special);
    if (enabled.length === 0) {
      return null;
    }
    const weights = enabled.map(
      (item) =>
        item.spawnWeight * (weatherEvents?.getCustomerTypeWeightMultiplier(state, item.id) ?? 1),
    );
    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    let roll = Math.random() * totalWeight;
    for (let i = 0; i < enabled.length; i++) {
      roll -= weights[i] ?? 1;
      if (roll <= 0) {
        return enabled[i] ?? null;
      }
    }
    return enabled[0] ?? null;
  }
}
