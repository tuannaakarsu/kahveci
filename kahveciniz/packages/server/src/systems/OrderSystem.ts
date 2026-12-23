import {
  CUSTOMER_TYPES_BY_ID,
  DISHWARE_DATA,
  ECONOMY_DATA,
  RECIPES_BY_ID,
  computeEffectivePrice,
  computePriceTipDelta,
  tileToWorld,
  type ServingPreference,
} from "@kahveciniz/shared";
import {
  OrderState,
  type CafeState,
  type CustomerState,
  type TableState,
} from "../schema/CafeState.js";
import type { DishwareSystem } from "./DishwareSystem.js";
import type { EconomySystem, SaleResult } from "./EconomySystem.js";
import type { GoalSystem } from "./GoalSystem.js";
import type { InventorySystem } from "./InventorySystem.js";
import type { ProgressionSystem } from "./ProgressionSystem.js";
import type { RegularSystem } from "./RegularSystem.js";
import type { ReviewSystem } from "./ReviewSystem.js";
import type { StatsSystem } from "./StatsSystem.js";
import type { WeatherEventSystem } from "./WeatherEventSystem.js";

export interface DrinkHolder {
  holdingRecipeId: string;
  holdingOrderId?: string;
  holdingQualityTipBonus?: number;
  holdingQualityRepBonus?: number;
  holdingEnhanced?: boolean;
  holdingUsesPorcelain?: boolean;
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; errorKey: string; params?: Record<string, string | number> };

/**
 * Sipariş alma, kahve demleme, içecek teslim alma ve müşteriye servis etme mantığı.
 * Çok oyunculuda yarış durumlarını önlemek için atomik kilit (lockedBy) uygular.
 */
export class OrderSystem {
  private orderSeq = 0;

  public takeOrder(
    state: CafeState,
    customer: CustomerState,
    actorId: string,
    requestedPreference?: ServingPreference,
  ): ActionResult<{ recipeId: string; servingPreference: ServingPreference }> {
    if (customer.state !== "ordering" || customer.orderTaken) {
      return { ok: false, errorKey: "toast.noCustomerAtRegister" };
    }
    if (customer.lockedBy !== "" && customer.lockedBy !== actorId) {
      return { ok: false, errorKey: "toast.alreadyHandled" };
    }

    const typeCfg = CUSTOMER_TYPES_BY_ID[customer.typeId];
    const fallbackPref: ServingPreference = typeCfg?.defaultServingPreference ?? "cup";
    const desiredChoice: ServingPreference =
      requestedPreference === "cup" || requestedPreference === "porcelain"
        ? requestedPreference
        : fallbackPref;
    // Temiz porselen yoksa güvenli şekilde karton bardağa düş
    const resolvedPref: ServingPreference =
      desiredChoice === "porcelain" && state.cleanPorcelain > 0 ? "porcelain" : "cup";

    customer.lockedBy = actorId;
    customer.orderTaken = true;
    customer.servingPreference = resolvedPref;
    customer.state = "waiting_order";
    customer.lockedBy = "";

    // Siparişi alan müşteri, teslim alma alanının önüne geçer
    const waitingCount = this.countWaitingCustomers(state, customer.id);
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const pickup = tileToWorld(
      ECONOMY_DATA.layout.pickupTile.x,
      ECONOMY_DATA.layout.pickupTile.y,
      tileSize,
    );
    customer.targetX = pickup.x + waitingCount * 42;
    customer.targetY = pickup.y + 18;

    const order = new OrderState();
    this.orderSeq += 1;
    order.id = `order-${this.orderSeq}`;
    order.customerId = customer.id;
    order.recipeId = customer.desiredRecipeId;
    order.servingPreference = resolvedPref;
    state.orders.push(order);

    return {
      ok: true,
      data: { recipeId: customer.desiredRecipeId, servingPreference: resolvedPref },
    };
  }

  public startBrew(
    state: CafeState,
    progression: ProgressionSystem,
    inventory: InventorySystem,
    stationId: string,
    actorId: string,
    requestedRecipeId: string,
    brewSpeedMultiplier = 1,
    orderId?: string,
  ): ActionResult<{ recipeId: string }> {
    const station = state.stations.get(stationId);
    if (!station) {
      return { ok: false, errorKey: "toast.stationBusy" };
    }
    if (station.status !== "idle" || (station.lockedBy !== "" && station.lockedBy !== actorId)) {
      return { ok: false, errorKey: "toast.stationBusy" };
    }

    // G4: Otomatik tarif ataması yok — oyuncu tarifi manuel seçer
    if (!requestedRecipeId || requestedRecipeId.length === 0) {
      return { ok: false, errorKey: "toast.selectRecipeFirst" };
    }

    const recipe = RECIPES_BY_ID[requestedRecipeId];
    if (!recipe || !progression.isRecipeUnlocked(state, requestedRecipeId)) {
      return { ok: false, errorKey: "toast.wrongDrink" };
    }
    if (recipe.equipmentId !== station.equipmentId) {
      return { ok: false, errorKey: "toast.wrongDrink" };
    }
    if (
      recipe.secondaryEquipmentId &&
      !progression.isEquipmentUnlocked(state, recipe.secondaryEquipmentId)
    ) {
      return {
        ok: false,
        errorKey: "toast.missingSecondaryEquipment",
        params: { name: `equipment.${recipe.secondaryEquipmentId}` },
      };
    }

    // Çok oyunculu sipariş fişi kilidi
    let targetOrder: OrderState | undefined;
    if (orderId) {
      targetOrder = state.orders.find((o) => o && o.id === orderId);
      if (targetOrder && targetOrder.lockedBy !== "" && targetOrder.lockedBy !== actorId) {
        return { ok: false, errorKey: "toast.orderLocked" };
      }
    }

    const missingIngredient = inventory.findMissingIngredient(state, recipe);
    if (missingIngredient !== null) {
      return {
        ok: false,
        errorKey: "toast.outOfStock",
        params: { item: `ingredient.${missingIngredient}` },
      };
    }

    inventory.consumeIngredients(state, recipe);

    const nowMs = Date.now();
    if (targetOrder) {
      targetOrder.lockedBy = actorId;
      targetOrder.lockedAtMs = nowMs;
    }

    station.status = "brewing";
    station.recipeId = recipe.id;
    station.orderId = targetOrder ? targetOrder.id : "";
    station.lockedBy = actorId;
    station.lockedAtMs = nowMs;
    station.progress = 0;
    station.duration = Math.max(0.8, Number((recipe.brewTimeSec * brewSpeedMultiplier).toFixed(2)));
    station.brewQualityGrade = "standard";
    station.brewTipBonus = 0;
    station.brewRepBonus = 0;

    return { ok: true, data: { recipeId: recipe.id } };
  }

  public unlockOrder(state: CafeState, orderId: string, actorId?: string): void {
    if (!orderId) return;
    const order = state.orders.find((o) => o && o.id === orderId);
    if (order && (!actorId || order.lockedBy === actorId)) {
      order.lockedBy = "";
      order.lockedAtMs = 0;
    }
  }

  public unlockAllOrdersByActor(state: CafeState, actorId: string): void {
    for (const order of state.orders) {
      if (order && order.lockedBy === actorId) {
        order.lockedBy = "";
        order.lockedAtMs = 0;
      }
    }
    state.stations.forEach((st) => {
      if (st.lockedBy === actorId && st.status !== "brewing") {
        st.lockedBy = "";
        st.lockedAtMs = 0;
      }
    });
  }

  /**
   * N1f: Kopan veya uzun süre işlem yapmayan oyuncunun tuttuğu kilitleri zaman aşımıyla serbest bırakır.
   */
  public expireStaleLocks(state: CafeState, nowMs: number): void {
    const timeoutMs = ECONOMY_DATA.multiplayer.lockTimeoutSec * 1000;
    for (const order of state.orders) {
      if (!order || !order.lockedBy) continue;
      const owner = state.players.get(order.lockedBy);
      const ownerMissingOrOffline = !owner || !owner.connected;
      if (order.lockedAtMs > 0 && nowMs - order.lockedAtMs >= timeoutMs) {
        order.lockedBy = "";
        order.lockedAtMs = 0;
      } else if (ownerMissingOrOffline && order.lockedAtMs > 0 && nowMs - order.lockedAtMs >= timeoutMs / 2) {
        order.lockedBy = "";
        order.lockedAtMs = 0;
      }
    }

    state.stations.forEach((st) => {
      if (!st.lockedBy || st.status === "brewing") return;
      if (st.lockedAtMs > 0 && nowMs - st.lockedAtMs >= timeoutMs) {
        st.lockedBy = "";
        st.lockedAtMs = 0;
      }
    });
  }

  public tickStations(state: CafeState, dtSec: number): void {
    state.stations.forEach((station) => {
      if (station.status !== "brewing") {
        return;
      }
      station.progress = Math.min(station.duration, station.progress + dtSec);
      if (station.progress >= station.duration) {
        station.status = "ready";
      }
    });
  }

  public collectBrew(
    state: CafeState,
    holder: DrinkHolder,
    stationId: string,
  ): ActionResult<{ recipeId: string }> {
    if (holder.holdingRecipeId !== "") {
      return { ok: false, errorKey: "toast.handsFull" };
    }
    const station = state.stations.get(stationId);
    if (!station || station.status !== "ready") {
      return { ok: false, errorKey: "toast.stationBusy" };
    }

    const recipeId = station.recipeId;
    holder.holdingRecipeId = recipeId;
    holder.holdingOrderId = station.orderId;
    holder.holdingQualityTipBonus = station.brewTipBonus;
    holder.holdingQualityRepBonus = station.brewRepBonus;
    holder.holdingEnhanced = station.brewQualityGrade !== "standard";
    holder.holdingUsesPorcelain = false;
    station.status = "idle";
    station.recipeId = "";
    station.orderId = "";
    station.lockedBy = "";
    station.lockedAtMs = 0;
    station.progress = 0;
    station.duration = 0;
    station.brewQualityGrade = "standard";
    station.brewTipBonus = 0;
    station.brewRepBonus = 0;

    return { ok: true, data: { recipeId } };
  }

  public serveCustomer(
    state: CafeState,
    holder: DrinkHolder,
    customerId: string,
    actorId: string,
    economy: EconomySystem,
    decorTipBonus = 0,
    dishware?: DishwareSystem,
    stats?: StatsSystem,
    reviews?: ReviewSystem,
    goals?: GoalSystem,
    weatherEvents?: WeatherEventSystem,
    regulars?: RegularSystem,
  ): ActionResult<SaleResult & { preferenceMismatch: boolean }> {
    const customer = state.customers.get(customerId);
    if (!customer || customer.state !== "waiting_order" || customer.served) {
      return { ok: false, errorKey: "toast.alreadyHandled" };
    }
    if (customer.lockedBy !== "" && customer.lockedBy !== actorId) {
      return { ok: false, errorKey: "toast.alreadyHandled" };
    }
    if (holder.holdingRecipeId === "") {
      return { ok: false, errorKey: "toast.wrongDrink" };
    }
    if (holder.holdingRecipeId !== customer.desiredRecipeId) {
      // G4: Yanlış içecek servisi — müşteri memnuniyeti düşer, içecek elde kalır (çöpe atılabilir)
      const drop = customer.maxPatience * ECONOMY_DATA.wrongDrinkPenalty.patienceDropRatio;
      customer.patience = Math.max(0.5, customer.patience - drop);
      if (ECONOMY_DATA.wrongDrinkPenalty.reputationDelta !== 0) {
        economy.grantBonusReputation(state, ECONOMY_DATA.wrongDrinkPenalty.reputationDelta);
      }
      return { ok: false, errorKey: "toast.wrongDrinkPenalty" };
    }

    const recipe = RECIPES_BY_ID[customer.desiredRecipeId];
    if (!recipe) {
      return { ok: false, errorKey: "toast.wrongDrink" };
    }

    customer.lockedBy = actorId;
    const customerType = CUSTOMER_TYPES_BY_ID[customer.typeId];
    let tipMultiplier = customerType ? customerType.tipMultiplier : 1;
    const patienceRatio =
      customer.maxPatience > 0 ? Math.max(0, customer.patience / customer.maxPatience) : 0;

    const qualityTipBonus = holder.holdingQualityTipBonus ?? 0;
    const qualityRepBonus = holder.holdingQualityRepBonus ?? 0;
    const alreadyHadPorcelain = Boolean(holder.holdingUsesPorcelain);

    const prevOrderId = holder.holdingOrderId ?? "";
    holder.holdingRecipeId = "";
    holder.holdingOrderId = "";
    holder.holdingQualityTipBonus = 0;
    holder.holdingQualityRepBonus = 0;
    holder.holdingEnhanced = false;
    holder.holdingUsesPorcelain = false;
    customer.served = true;
    customer.lockedBy = "";
    if (prevOrderId) {
      this.unlockOrder(state, prevOrderId);
    }
    this.removeOrderForCustomer(state, customer.id);

    // G2: Kasada seçilen servingPreference ("porcelain" vs "cup") uygulanır
    const seat = this.assignFreeSeat(state, customer.id);
    let porcelainBonus = 0;
    let servedWithPorcelain = false;

    if (customer.servingPreference === "porcelain" && dishware) {
      if (alreadyHadPorcelain) {
        servedWithPorcelain = true;
      } else {
        const porc = dishware.tryUsePorcelainForSeated(state);
        servedWithPorcelain = porc.used;
        porcelainBonus = porc.tipBonus;
      }
      if (servedWithPorcelain && seat) {
        customer.usedPorcelain = true;
      } else if (servedWithPorcelain && !seat) {
        // Oturacak yer yoksa kullanılan porselen kaybolmadan lavaboya gider
        customer.usedPorcelain = false;
        state.dirtyInSink += 1;
      } else {
        customer.usedPorcelain = false;
      }
    } else {
      customer.usedPorcelain = false;
      if (alreadyHadPorcelain) {
        state.cleanPorcelain = Math.min(state.maxPorcelain, state.cleanPorcelain + 1);
      }
    }

    // Müşteri tercihini belirtti ama farklı kapla servis edildiyse ceza uygula
    const actualServedPref: ServingPreference = servedWithPorcelain ? "porcelain" : "cup";
    const preferenceMismatch =
      customer.expressedPreference && actualServedPref !== customer.wantedServingPreference;
    if (preferenceMismatch) {
      tipMultiplier *= DISHWARE_DATA.mismatchPenalty.tipMultiplier;
    }

    const priceMult = state.priceMultipliers.get(recipe.id) ?? 1;
    const effectivePrice = computeEffectivePrice(recipe.price, priceMult);
    const effectiveSensitivity =
      (customerType?.priceSensitivity ?? 1) +
      (weatherEvents?.getPriceSensitivityBonus(state) ?? 0);
    const priceTipDelta = computePriceTipDelta(priceMult, effectiveSensitivity);
    const eventTipBonus = weatherEvents?.getTipBonusRate(state) ?? 0;
    const regularTipBonus = regulars?.getTipBonus(customer.loyaltyLevel) ?? 0;

    const sale = economy.recordSale(
      state,
      effectivePrice,
      patienceRatio,
      tipMultiplier,
      decorTipBonus + porcelainBonus + qualityTipBonus + priceTipDelta + eventTipBonus + regularTipBonus,
    );

    // N2f: Eleştirmen itibar çarpanı — tek ziyarette toplam itibar değişimi ±maxReputationDelta (örn. ±4) tavanında
    if (customerType?.reputationMultiplier && customerType.reputationMultiplier > 1) {
      const cap = customerType.maxReputationDelta ?? 4;
      const desiredTotal = Math.max(
        -cap,
        Math.min(cap, Math.round(sale.reputationDelta * customerType.reputationMultiplier)),
      );
      const extraRep = desiredTotal - sale.reputationDelta;
      if (extraRep !== 0) {
        economy.grantBonusReputation(state, extraRep);
      }
    }

    if (customer.regularId) {
      regulars?.recordVisit(customer.regularId, sale.mood);
    }

    const waitTimeSec = Math.max(0, customer.maxPatience - customer.patience);
    stats?.recordSale(state, recipe.id, sale.mood, waitTimeSec);
    reviews?.recordReview(state, {
      customerTypeId: customer.typeId,
      recipeId: recipe.id,
      mood: sale.mood,
      priceMultiplier: priceMult,
      authorName: customer.displayName || undefined,
      isCritic: customer.typeId === "critic",
    });
    goals?.onSale(state, economy, {
      recipeId: recipe.id,
      mood: sale.mood,
      usedPorcelain: servedWithPorcelain,
      isPastry: recipe.equipmentId === "pastry_case",
      saleRevenue: effectivePrice,
    });
    if (qualityRepBonus !== 0) {
      economy.grantBonusReputation(state, qualityRepBonus);
    }
    if (preferenceMismatch && DISHWARE_DATA.mismatchPenalty.reputationDelta !== 0) {
      economy.grantBonusReputation(state, DISHWARE_DATA.mismatchPenalty.reputationDelta);
    }

    const { tileSize } = ECONOMY_DATA.cafeGrid;
    if (seat) {
      customer.seatTableId = seat.table.id;
      customer.seatIndex = seat.seatIndex;
      const seatPos = this.getSeatWorldPosition(seat.table, seat.seatIndex, tileSize);
      customer.targetX = seatPos.x;
      customer.targetY = seatPos.y;
      customer.state = "walking_to_seat";
    } else {
      const door = tileToWorld(
        ECONOMY_DATA.layout.doorTile.x,
        ECONOMY_DATA.layout.doorTile.y,
        tileSize,
      );
      customer.targetX = door.x;
      customer.targetY = door.y;
      customer.state = "leaving";
    }

    return { ok: true, data: { ...sale, preferenceMismatch } };
  }

  public removeOrderForCustomer(state: CafeState, customerId: string): void {
    for (let i = state.orders.length - 1; i >= 0; i -= 1) {
      const order = state.orders[i];
      if (order && order.customerId === customerId) {
        state.orders.splice(i, 1);
      }
    }
  }

  public releaseSeat(state: CafeState, customer: CustomerState): void {
    if (!customer.seatTableId) {
      return;
    }
    const table = state.tables.get(customer.seatTableId);
    if (table) {
      const idx = table.occupantIds.indexOf(customer.id);
      if (idx !== -1) {
        table.occupantIds.splice(idx, 1);
      }
    }
    customer.seatTableId = "";
    customer.seatIndex = -1;
  }

  private assignFreeSeat(
    state: CafeState,
    customerId: string,
  ): { table: TableState; seatIndex: number } | null {
    for (const table of state.tables.values()) {
      if (table.occupantIds.length < table.seats) {
        const seatIndex = table.occupantIds.length;
        table.occupantIds.push(customerId);
        return { table, seatIndex };
      }
    }
    return null;
  }

  private getSeatWorldPosition(
    table: TableState,
    seatIndex: number,
    tileSize: number,
  ): { x: number; y: number } {
    const center = tileToWorld(table.tileX, table.tileY, tileSize);
    const offsetX = seatIndex === 0 ? -42 : 42;
    return { x: center.x + offsetX, y: center.y };
  }

  private countWaitingCustomers(state: CafeState, excludeId: string): number {
    let count = 0;
    state.customers.forEach((c) => {
      if (c.id !== excludeId && c.state === "waiting_order") {
        count += 1;
      }
    });
    return count;
  }
}

