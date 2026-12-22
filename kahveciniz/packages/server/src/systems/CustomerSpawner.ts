import {
  CUSTOMERS_DATA,
  ECONOMY_DATA,
  tileToWorld,
  type CustomerTypeConfig,
} from "@kahveciniz/shared";
import { CustomerState, type CafeState } from "../schema/CafeState.js";
import type { ProgressionSystem } from "./ProgressionSystem.js";

/**
 * Müşteri geliş aralığını, müşteri tiplerini ve grup gelişlerini yöneten spawner.
 */
export class CustomerSpawner {
  private timerSec: number;
  private customerSeq = 0;
  private groupSeq = 0;

  constructor() {
    this.timerSec = CUSTOMERS_DATA.spawner.firstSpawnDelaySec;
  }

  public resetForNewDay(): void {
    this.timerSec = CUSTOMERS_DATA.spawner.firstSpawnDelaySec;
  }

  public update(
    state: CafeState,
    progression: ProgressionSystem,
    dtSec: number,
    patienceBonusSec = 0,
  ): void {
    if (state.phase !== "open") {
      return;
    }

    this.timerSec -= dtSec;
    if (this.timerSec > 0) {
      return;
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
    this.timerSec = effMin + Math.random() * (effMax - effMin);

    const effMaxActive = Math.min(
      scaling.maxEffectiveActiveCustomers,
      maxActiveCustomers + Math.floor(extraRecipes / 2) * scaling.extraActivePer2Recipes,
    );

    if (state.customers.size >= effMaxActive) {
      return;
    }

    let queueCount = 0;
    state.customers.forEach((c) => {
      if (c.state === "entering" || c.state === "queuing" || c.state === "ordering") {
        queueCount += 1;
      }
    });
    if (queueCount >= ECONOMY_DATA.layout.maxQueueLength) {
      return;
    }

    const unlockedRecipes = progression.getUnlockedRecipes(state);
    if (unlockedRecipes.length === 0) {
      return;
    }

    const customerType = this.pickCustomerType();
    if (!customerType) {
      return;
    }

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
      const recipe = unlockedRecipes[Math.floor(Math.random() * unlockedRecipes.length)];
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
      customer.patience = customerType.patienceSec + patienceBonusSec;
      customer.maxPatience = customerType.patienceSec + patienceBonusSec;
      customer.desiredRecipeId = recipe.id;
      customer.orderTaken = false;
      customer.shirtColor =
        customerType.shirtPalette[Math.floor(Math.random() * customerType.shirtPalette.length)] ??
        "#E07A5F";
      customer.hairColor = customerType.hairColor;
      customer.accessory = customerType.accessory;
      customer.groupId = groupId;
      customer.wantedServingPreference = customerType.defaultServingPreference;
      customer.expressedPreference = Math.random() < customerType.expressPreferenceChance;
      customer.servingPreference = customerType.defaultServingPreference;

      state.customers.set(customer.id, customer);
    }
  }

  private pickCustomerType(): CustomerTypeConfig | null {
    const enabled = CUSTOMERS_DATA.types.filter((t) => t.enabled);
    if (enabled.length === 0) {
      return null;
    }
    const totalWeight = enabled.reduce((acc, t) => acc + t.spawnWeight, 0);
    let roll = Math.random() * totalWeight;
    for (const item of enabled) {
      roll -= item.spawnWeight;
      if (roll <= 0) {
        return item;
      }
    }
    return enabled[0] ?? null;
  }
}
