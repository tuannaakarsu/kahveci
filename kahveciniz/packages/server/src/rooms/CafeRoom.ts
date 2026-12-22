import colyseus, { type Client } from "colyseus";

const { Room } = colyseus;
import {
  BUBBLES_DATA,
  ClientMessage,
  DECOR_BY_ID,
  ECONOMY_DATA,
  EQUIPMENT_BY_ID,
  EXPANSIONS_BY_ID,
  INGREDIENTS_BY_ID,
  MINIGAME_SKILLS_BY_ID,
  MINIGAMES_DATA,
  RECIPES_BY_ID,
  ServerEvent,
  tileToWorld,
  type BubbleEventPayload,
  type BuyDecorPayload,
  type BuyEquipmentPayload,
  type BuyExpansionPayload,
  type BuyIngredientPayload,
  type BuyPorcelainTierPayload,
  type BuyRecipePayload,
  type BuySkillPayload,
  type CollectBrewPayload,
  type CollectDirtyDishesPayload,
  type DaySummaryEventPayload,
  type DiscardStalePastryPayload,
  type FireStaffPayload,
  type HireStaffPayload,
  type InteractRegisterPayload,
  type MoveDecorPayload,
  type MovePlayerPayload,
  type PickPastryPayload,
  type PlaceDecorPayload,
  type RemoveDecorPayload,
  type RestockPastryPayload,
  type ServeCustomerPayload,
  type SetMinigameActivePayload,
  type SetRolePayload,
  type SetShopOpenPayload,
  type StartBrewPayload,
  type SubmitMinigameResultPayload,
  type ToastEventPayload,
  type UnlockPastrySourcePayload,
} from "@kahveciniz/shared";
import {
  CafeState,
  PlayerState,
  StationState,
  TableState,
} from "../schema/CafeState.js";
import { CustomerAISystem } from "../systems/CustomerAISystem.js";
import { CustomerSpawner } from "../systems/CustomerSpawner.js";
import { DecorSystem } from "../systems/DecorSystem.js";
import { DishwareSystem } from "../systems/DishwareSystem.js";
import { EconomySystem } from "../systems/EconomySystem.js";
import { InventorySystem } from "../systems/InventorySystem.js";
import { OrderSystem } from "../systems/OrderSystem.js";
import { PastrySystem } from "../systems/PastrySystem.js";
import { ProgressionSystem } from "../systems/ProgressionSystem.js";
import { saveSystem } from "../systems/SaveSystem.js";
import { StaffSystem } from "../systems/StaffSystem.js";
import { allocateRoomCode, releaseRoomCode } from "../utils/roomCode.js";

const PLAYER_COLORS = ["#2A9D8F", "#E76F51", "#457B9D", "#9B5DE5"];

/**
 * Otoriter kafe odası.
 * Tüm oyun mantığı sabit tick döngüsünde sunucuda çalışır.
 */
export class CafeRoom extends Room<CafeState> {
  private readonly economy = new EconomySystem();
  private readonly progression = new ProgressionSystem();
  private readonly inventory = new InventorySystem();
  private readonly decor = new DecorSystem();
  private readonly dishware = new DishwareSystem();
  private readonly pastry = new PastrySystem();
  private readonly orders = new OrderSystem();
  private readonly spawner = new CustomerSpawner();
  private readonly customerAI = new CustomerAISystem();
  private readonly staff = new StaffSystem();
  private readonly shopOpenSessions = new Set<string>();
  private readonly activeMinigameSessions = new Set<string>();
  private lastSaveAtMs = 0;

  public override maxClients = Math.max(
    1,
    Math.min(8, Number(process.env.MAX_CLIENTS_PER_ROOM ?? 4) || 4),
  );

  public override onCreate(options?: { loadSave?: boolean }): void {
    const code = allocateRoomCode();
    this.roomId = code;
    this.setState(new CafeState());
    this.state.roomCode = code;
    this.economy.initialize(this.state);
    this.progression.initializeDefaults(this.state);
    this.inventory.initialize(this.state);
    this.dishware.initialize(this.state);
    this.pastry.initialize(this.state);
    this.initializeCafeFurniture();

    if (options?.loadSave) {
      const saved = saveSystem.loadSave();
      if (saved) {
        saveSystem.applySave(this.state, saved);
      }
    }

    this.registerMessageHandlers();

    const tickMs = Math.round(1000 / ECONOMY_DATA.tickRateHz);
    this.setSimulationInterval((dtMs) => {
      this.update(dtMs / 1000);
    }, tickMs);
  }

  public override onDispose(): void {
    releaseRoomCode(this.roomId);
  }

  public override onJoin(client: Client): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const spawn = tileToWorld(
      ECONOMY_DATA.layout.playerSpawnTile.x,
      ECONOMY_DATA.layout.playerSpawnTile.y,
      tileSize,
    );

    const playerIndex = this.state.players.size;
    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.name = `Oyuncu ${playerIndex + 1}`;
    player.role = playerIndex % 2 === 0 ? "cashier" : "barista";
    player.x = spawn.x;
    player.y = spawn.y;
    player.targetX = spawn.x;
    player.targetY = spawn.y;
    player.color = PLAYER_COLORS[playerIndex % PLAYER_COLORS.length] ?? "#2A9D8F";

    this.state.players.set(client.sessionId, player);
    this.refreshPauseState();
  }

  public override async onLeave(client: Client, consented?: boolean): Promise<void> {
    if (!consented) {
      try {
        // Mobil ağ dalgalanmalarında oyuncunun aynı oturuma geri bağlanmasına 20 sn izin ver
        await this.allowReconnection(client, 20);
        return;
      } catch {
        // Süre doldu, oyuncuyu odadan çıkar
      }
    }
    this.state.players.delete(client.sessionId);
    this.shopOpenSessions.delete(client.sessionId);
    this.activeMinigameSessions.delete(client.sessionId);
    this.orders.unlockAllOrdersByActor(this.state, client.sessionId);
    this.refreshPauseState();
  }

  private initializeCafeFurniture(): void {
    // Başlangıç filtre kahve istasyonu
    const filterStation = new StationState();
    filterStation.id = "station-filter-1";
    filterStation.equipmentId = "filter_brewer";
    filterStation.tileX = ECONOMY_DATA.layout.brewStationTile.x;
    filterStation.tileY = ECONOMY_DATA.layout.brewStationTile.y;
    filterStation.status = "idle";
    this.state.stations.set(filterStation.id, filterStation);

    // Başlangıç masaları (M1: tek masa)
    for (const tableCfg of ECONOMY_DATA.layout.initialTables) {
      const table = new TableState();
      table.id = tableCfg.id;
      table.tileX = tableCfg.tileX;
      table.tileY = tableCfg.tileY;
      table.seats = tableCfg.seats;
      this.state.tables.set(table.id, table);
    }
  }

  private registerMessageHandlers(): void {
    this.onMessage<MovePlayerPayload>(ClientMessage.MOVE_PLAYER, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open") {
        return;
      }
      if (
        typeof payload?.x !== "number" ||
        typeof payload?.y !== "number" ||
        !Number.isFinite(payload.x) ||
        !Number.isFinite(payload.y)
      ) {
        return;
      }
      const { cols, rows, tileSize } = ECONOMY_DATA.cafeGrid;
      const minX = tileSize * 0.6;
      const maxX = (cols - 0.6) * tileSize;
      const minY = tileSize * 0.85;
      const maxY = (rows - 0.6) * tileSize;

      player.targetX = Math.max(minX, Math.min(maxX, payload.x));
      player.targetY = Math.max(minY, Math.min(maxY, payload.y));
    });

    this.onMessage<InteractRegisterPayload>(ClientMessage.INTERACT_REGISTER, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open") {
        return;
      }

      const { tileSize } = ECONOMY_DATA.cafeGrid;
      const regWorld = tileToWorld(
        ECONOMY_DATA.layout.registerTile.x,
        ECONOMY_DATA.layout.registerTile.y,
        tileSize,
      );
      this.alignPlayerToCounter(player, regWorld.x);

      const frontCustomer = this.customerAI.getFrontOrderingCustomer(this.state);
      if (!frontCustomer) {
        this.sendToast(client, "toast.noCustomerAtRegister", "info");
        return;
      }

      const result = this.orders.takeOrder(
        this.state,
        frontCustomer,
        client.sessionId,
        payload?.servingPreference,
      );
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning");
        return;
      }

      const recipe = RECIPES_BY_ID[result.data.recipeId];
      this.sendToast(client, "toast.orderTaken", "info", {
        recipe: recipe ? recipe.nameKey : result.data.recipeId,
      });
    });

    this.onMessage<StartBrewPayload>(ClientMessage.START_BREW, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open" || !payload?.stationId) {
        return;
      }

      const station = this.state.stations.get(payload.stationId);
      if (!station) {
        return;
      }
      const { tileSize } = ECONOMY_DATA.cafeGrid;
      const stationWorld = tileToWorld(station.tileX, station.tileY, tileSize);
      this.alignPlayerToCounter(player, stationWorld.x);

      const result = this.orders.startBrew(
        this.state,
        this.progression,
        this.inventory,
        payload.stationId,
        client.sessionId,
        payload.recipeId,
        this.decor.getBrewSpeedMultiplier(this.state),
        payload.orderId,
      );
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning", result.params);
        return;
      }

      const recipe = RECIPES_BY_ID[result.data.recipeId];
      this.sendToast(client, "toast.brewStarted", "info", {
        recipe: recipe ? recipe.nameKey : result.data.recipeId,
      });
    });

    this.onMessage<CollectBrewPayload>(ClientMessage.COLLECT_BREW, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open" || !payload?.stationId) {
        return;
      }

      const station = this.state.stations.get(payload.stationId);
      if (!station) {
        return;
      }
      const { tileSize } = ECONOMY_DATA.cafeGrid;
      const stationWorld = tileToWorld(station.tileX, station.tileY, tileSize);
      this.alignPlayerToCounter(player, stationWorld.x);

      const result = this.orders.collectBrew(this.state, player, payload.stationId);
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning");
        return;
      }

      const recipe = RECIPES_BY_ID[result.data.recipeId];
      this.sendToast(client, "toast.brewCollected", "success", {
        recipe: recipe ? recipe.nameKey : result.data.recipeId,
      });
    });

    this.onMessage<ServeCustomerPayload>(ClientMessage.SERVE_CUSTOMER, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open" || !payload?.customerId) {
        return;
      }

      const customer = this.state.customers.get(payload.customerId);
      if (!customer) {
        return;
      }
      this.alignPlayerToCounter(player, customer.x);

      const patienceRatio =
        customer.maxPatience > 0 ? customer.patience / customer.maxPatience : 0;

      const result = this.orders.serveCustomer(
        this.state,
        player,
        payload.customerId,
        client.sessionId,
        this.economy,
        this.decor.getTotalTipBonus(this.state),
        this.dishware,
      );
      if (!result.ok) {
        if (result.errorKey === "toast.wrongDrinkPenalty") {
          const lines = BUBBLES_DATA.wrongDrinkLines;
          const line = lines[Math.floor(Math.random() * lines.length)] ?? "Bu benim siparişim değil!";
          this.broadcastBubble({
            customerId: customer.id,
            text: line,
            kind: "speech",
            durationSec: BUBBLES_DATA.displayDurationSec,
          });
        }
        this.sendToast(client, result.errorKey, "warning");
        return;
      }

      if (result.data.preferenceMismatch) {
        const mismatchPool =
          BUBBLES_DATA.preferenceMismatchLines[customer.wantedServingPreference] ?? [];
        const line = mismatchPool[0] ?? "😒 İstediğim kap bu değildi...";
        this.broadcastBubble({
          customerId: customer.id,
          text: line,
          kind: "speech",
          durationSec: BUBBLES_DATA.displayDurationSec,
        });
        this.sendToast(client, "toast.preferenceMismatch", "warning");
      } else {
        const thankPool =
          patienceRatio >= ECONOMY_DATA.tip.highPatienceThreshold
            ? BUBBLES_DATA.thankLines.happy
            : BUBBLES_DATA.thankLines.neutral;
        const thankLine =
          thankPool[Math.floor(Math.random() * thankPool.length)] ?? "☕ Teşekkürler!";
        this.broadcastBubble({
          customerId: customer.id,
          text: thankLine,
          kind: "speech",
          durationSec: BUBBLES_DATA.displayDurationSec,
        });
      }

      this.sendToast(client, "toast.served", "success", {
        total: result.data.total,
        tip: result.data.tip,
      });
    });

    this.onMessage(ClientMessage.CLEAN_WINDOW, (client) => {
      if (this.state.phase !== "open") {
        return;
      }
      if (this.state.windowCleanedToday) {
        this.sendToast(client, "toast.windowAlreadyClean", "info");
        return;
      }
      const repDelta = this.economy.recordWindowCleaned(this.state);
      this.broadcastToast("toast.windowCleaned", "success", { rep: repDelta });
    });

    this.onMessage<SetShopOpenPayload>(ClientMessage.SET_SHOP_OPEN, (client, payload) => {
      if (payload?.open) {
        this.shopOpenSessions.add(client.sessionId);
      } else {
        this.shopOpenSessions.delete(client.sessionId);
      }
      this.refreshPauseState();
    });

    this.onMessage<BuyEquipmentPayload>(ClientMessage.BUY_EQUIPMENT, (client, payload) => {
      if (!payload?.equipmentId) {
        return;
      }
      const result = this.progression.buyEquipment(this.state, payload.equipmentId);
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning");
        return;
      }
      const cfg = EQUIPMENT_BY_ID[result.id];
      this.broadcastToast("toast.equipmentBought", "success", {
        name: cfg ? cfg.nameKey : result.id,
      });
    });

    this.onMessage<BuyRecipePayload>(ClientMessage.BUY_RECIPE, (client, payload) => {
      if (!payload?.recipeId) {
        return;
      }
      const result = this.progression.buyRecipe(this.state, payload.recipeId);
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning");
        return;
      }
      const cfg = RECIPES_BY_ID[result.id];
      this.broadcastToast("toast.recipeBought", "success", {
        name: cfg ? cfg.nameKey : result.id,
      });
    });

    this.onMessage<BuyIngredientPayload>(ClientMessage.BUY_INGREDIENT, (client, payload) => {
      if (!payload?.ingredientId) {
        return;
      }
      const result = this.inventory.buyPack(this.state, payload.ingredientId);
      if (!result.ok) {
        this.sendToast(client, result.errorKey, "warning");
        return;
      }
      const cfg = INGREDIENTS_BY_ID[result.ingredientId];
      this.sendToast(client, "toast.ingredientBought", "success", {
        amount: result.added,
        name: cfg ? cfg.nameKey : result.ingredientId,
      });
    });

    this.onMessage(ClientMessage.CLAIM_EMERGENCY_SUPPLY, (client) => {
      const ok = this.inventory.claimEmergencySupply(this.state);
      if (!ok) {
        this.sendToast(client, "toast.emergencyDenied", "info");
        return;
      }
      this.sendToast(client, "toast.emergencyClaimed", "success");
    });

    this.onMessage<BuyDecorPayload>(ClientMessage.BUY_DECOR, (client, payload) => {
      if (!payload?.decorId) {
        return;
      }
      const res = this.decor.buyDecor(this.state, payload.decorId);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      const cfg = DECOR_BY_ID[res.data.decorId];
      this.sendToast(client, "toast.decorBought", "success", {
        name: cfg ? cfg.nameKey : res.data.decorId,
      });
    });

    this.onMessage<PlaceDecorPayload>(ClientMessage.PLACE_DECOR, (client, payload) => {
      if (
        !payload?.decorId ||
        typeof payload.tileX !== "number" ||
        typeof payload.tileY !== "number" ||
        !Number.isFinite(payload.tileX) ||
        !Number.isFinite(payload.tileY)
      ) {
        return;
      }
      const res = this.decor.placeDecor(this.state, payload.decorId, payload.tileX, payload.tileY);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      const cfg = DECOR_BY_ID[res.data.decorId];
      this.broadcastToast("toast.decorPlaced", "success", {
        name: cfg ? cfg.nameKey : res.data.decorId,
      });
    });

    this.onMessage<MoveDecorPayload>(ClientMessage.MOVE_DECOR, (client, payload) => {
      if (
        !payload?.placedId ||
        typeof payload.tileX !== "number" ||
        typeof payload.tileY !== "number" ||
        !Number.isFinite(payload.tileX) ||
        !Number.isFinite(payload.tileY)
      ) {
        return;
      }
      const res = this.decor.moveDecor(this.state, payload.placedId, payload.tileX, payload.tileY);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      this.sendToast(client, "toast.decorMoved", "info");
    });

    this.onMessage<RemoveDecorPayload>(ClientMessage.REMOVE_DECOR, (client, payload) => {
      if (!payload?.placedId) {
        return;
      }
      const res = this.decor.removeDecor(this.state, payload.placedId);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      this.sendToast(client, "toast.decorRemoved", "info");
    });

    this.onMessage<BuyExpansionPayload>(ClientMessage.BUY_EXPANSION, (client, payload) => {
      if (!payload?.expansionId) {
        return;
      }
      const res = this.decor.buyExpansion(this.state, payload.expansionId, this.economy);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      const cfg = EXPANSIONS_BY_ID[res.data.expansionId];
      this.broadcastToast("toast.expansionBought", "success", {
        name: cfg ? cfg.nameKey : res.data.expansionId,
        rep: res.data.repGain,
      });
    });

    this.onMessage<SetRolePayload>(ClientMessage.SET_ROLE, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (
        !player ||
        (payload?.role !== "cashier" &&
          payload?.role !== "barista" &&
          payload?.role !== "dishwasher")
      ) {
        return;
      }
      player.role = payload.role;
      this.sendToast(client, "toast.roleChanged", "info", {
        role: `role.${payload.role}`,
      });
    });

    this.onMessage<BuyPorcelainTierPayload>(
      ClientMessage.BUY_PORCELAIN_TIER,
      (client, payload) => {
        if (!payload?.tierId) {
          return;
        }
        const res = this.dishware.buyPorcelainTier(this.state, payload.tierId);
        if (!res.ok) {
          this.sendToast(client, res.errorKey, "warning");
          return;
        }
        this.broadcastToast("toast.porcelainBought", "success", {
          name: res.data.nameKey,
        });
      },
    );

    this.onMessage<CollectDirtyDishesPayload>(
      ClientMessage.COLLECT_DIRTY_DISHES,
      (client, payload) => {
        if (this.state.phase !== "open") {
          return;
        }
        const res = this.dishware.collectDirtyDishes(this.state, payload?.tableId);
        if (!res.ok) {
          this.sendToast(client, res.errorKey, "info");
          return;
        }
        this.broadcastToast("toast.dishesCollected", "info", {
          count: res.data.collected,
        });
      },
    );

    this.onMessage(ClientMessage.WASH_DISHES, (client) => {
      if (this.state.phase !== "open") {
        return;
      }
      const res = this.dishware.startWash(this.state);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "info");
        return;
      }
      this.broadcastToast("toast.washStarted", "info");
    });

    this.onMessage<BuySkillPayload>(ClientMessage.BUY_SKILL, (client, payload) => {
      if (!payload?.skillId) {
        return;
      }
      const cfg = MINIGAME_SKILLS_BY_ID[payload.skillId];
      if (!cfg) {
        return;
      }
      if (this.state.unlockedSkills.includes(cfg.id)) {
        this.sendToast(client, "toast.alreadyOwned", "info");
        return;
      }
      const hasEq = cfg.requiredEquipment.every((eq) =>
        this.state.unlockedEquipment.includes(eq),
      );
      if (!hasEq || this.state.reputation < cfg.minReputation) {
        this.sendToast(client, "toast.requirementsNotMet", "warning");
        return;
      }
      if (this.state.money < cfg.cost) {
        this.sendToast(client, "toast.notEnoughMoney", "warning");
        return;
      }
      this.state.money -= cfg.cost;
      this.state.unlockedSkills.push(cfg.id);
      this.broadcastToast("toast.skillBought", "success", { name: cfg.nameKey });
    });

    this.onMessage<SetMinigameActivePayload>(
      ClientMessage.SET_MINIGAME_ACTIVE,
      (client, payload) => {
        if (payload?.active) {
          this.activeMinigameSessions.add(client.sessionId);
        } else {
          this.activeMinigameSessions.delete(client.sessionId);
        }
      },
    );

    this.onMessage<SubmitMinigameResultPayload>(
      ClientMessage.SUBMIT_MINIGAME_RESULT,
      (client, payload) => {
        this.activeMinigameSessions.delete(client.sessionId);
        const player = this.state.players.get(client.sessionId);
        if (!player || this.state.phase !== "open") {
          return;
        }

        // G1: Türk kahvesi köpük mini oyunu cezve ocaktayken (brewing) çalışır
        if (payload?.minigameType === "turkish_foam") {
          const skillCfg = MINIGAME_SKILLS_BY_ID.turkish_foam_course;
          if (!skillCfg || !this.state.unlockedSkills.includes(skillCfg.id)) {
            return;
          }

          let station: StationState | undefined = payload.stationId
            ? this.state.stations.get(payload.stationId)
            : undefined;
          if (!station) {
            this.state.stations.forEach((s) => {
              if (!station && s.equipmentId === "turkish_stove" && s.status === "brewing") {
                station = s;
              }
            });
          }
          if (
            !station ||
            station.equipmentId !== "turkish_stove" ||
            station.status !== "brewing" ||
            station.recipeId !== "turkish_coffee"
          ) {
            return;
          }

          const grade =
            payload.grade === "perfect" ||
            payload.grade === "good" ||
            payload.grade === "burned"
              ? payload.grade
              : "miss";
          const reward = MINIGAMES_DATA.grades[grade];
          station.brewQualityGrade = grade;
          station.brewTipBonus = reward.tipBonus;
          station.brewRepBonus = reward.reputationBonus;
          station.progress = station.duration;
          station.status = "ready";

          const toastKey =
            grade === "perfect"
              ? "toast.minigamePerfect"
              : grade === "good"
                ? "toast.minigameGood"
                : grade === "burned"
                  ? "toast.minigameBurned"
                  : "toast.minigameMiss";
          this.sendToast(
            client,
            toastKey,
            grade === "burned" ? "warning" : grade === "miss" ? "info" : "success",
          );
          return;
        }

        // Latte Art: elde tutulan sütlü kahvelere uygulanır
        if (!player.holdingRecipeId || player.holdingEnhanced) {
          return;
        }
        const skillCfg = MINIGAME_SKILLS_BY_ID.latte_art_kit;
        if (
          !skillCfg ||
          !this.state.unlockedSkills.includes(skillCfg.id) ||
          !skillCfg.applicableRecipes.includes(player.holdingRecipeId)
        ) {
          return;
        }

        const grade =
          payload?.grade === "perfect" || payload?.grade === "good" ? payload.grade : "miss";
        const reward = MINIGAMES_DATA.grades[grade];
        player.holdingQualityTipBonus = reward.tipBonus;
        player.holdingQualityRepBonus = reward.reputationBonus;
        player.holdingEnhanced = true;

        const toastKey =
          grade === "perfect"
            ? "toast.minigamePerfect"
            : grade === "good"
              ? "toast.minigameGood"
              : "toast.minigameMiss";
        this.sendToast(client, toastKey, grade === "miss" ? "info" : "success");
      },
    );

    this.onMessage<UnlockPastrySourcePayload>(
      ClientMessage.UNLOCK_PASTRY_SOURCE,
      (client, payload) => {
        if (!payload?.sourceId) return;
        const res = this.pastry.unlockSource(this.state, payload.sourceId);
        if (!res.ok) {
          this.sendToast(client, res.errorKey, "warning");
          return;
        }
        this.broadcastToast("toast.pastrySourceUnlocked", "success", {
          name: res.data.nameKey,
        });
      },
    );

    this.onMessage<RestockPastryPayload>(
      ClientMessage.RESTOCK_PASTRY,
      (client, payload) => {
        if (!payload?.pastryId || !payload?.sourceId) return;
        const res = this.pastry.restockPastry(this.state, payload.pastryId, payload.sourceId);
        if (!res.ok) {
          this.sendToast(client, res.errorKey, "warning");
          return;
        }
        this.sendToast(client, "toast.pastryRestocked", "success", {
          count: res.data.added,
          name: res.data.nameKey,
        });
      },
    );

    this.onMessage<PickPastryPayload>(ClientMessage.PICK_PASTRY, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open" || !payload?.pastryId) return;
      const res = this.pastry.pickPastry(this.state, player, payload.pastryId);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      this.sendToast(
        client,
        res.data.wasStale ? "toast.pastryStalePicked" : "toast.pastryPicked",
        res.data.wasStale ? "warning" : "success",
        { name: res.data.nameKey },
      );
    });

    this.onMessage<DiscardStalePastryPayload>(
      ClientMessage.DISCARD_STALE_PASTRY,
      (client, payload) => {
        if (!payload?.pastryId) return;
        const discarded = this.pastry.discardStale(this.state, payload.pastryId);
        if (discarded > 0) {
          const recipe = RECIPES_BY_ID[payload.pastryId];
          this.economy.recordWaste(this.state, discarded, recipe ? recipe.price : 40);
          this.sendToast(client, "toast.pastryDiscarded", "info");
        }
      },
    );

    this.onMessage(ClientMessage.DISCARD_HELD, (client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== "open") {
        return;
      }
      if (!player.holdingRecipeId) {
        this.sendToast(client, "toast.nothingToDiscard", "info");
        return;
      }

      const recipeId = player.holdingRecipeId;
      const recipe = RECIPES_BY_ID[recipeId];
      const usedPorcelain = player.holdingUsesPorcelain;
      if (player.holdingOrderId) {
        this.orders.unlockOrder(this.state, player.holdingOrderId, client.sessionId);
      }

      player.holdingRecipeId = "";
      player.holdingOrderId = "";
      player.holdingQualityTipBonus = 0;
      player.holdingQualityRepBonus = 0;
      player.holdingEnhanced = false;
      player.holdingUsesPorcelain = false;

      const wasteValue = this.economy.recordWaste(this.state, 1, recipe ? recipe.price : 35);

      if (usedPorcelain) {
        // Porselen fincan/tabak kaybolmaz; kirli olarak lavaboya gider
        this.state.dirtyInSink += 1;
        this.sendToast(client, "toast.discardedPorcelain", "warning", {
          item: recipe ? recipe.nameKey : recipeId,
          value: wasteValue,
        });
      } else {
        this.sendToast(client, "toast.discardedHeld", "warning", {
          item: recipe ? recipe.nameKey : recipeId,
          value: wasteValue,
        });
      }
    });

    this.onMessage<HireStaffPayload>(ClientMessage.HIRE_STAFF, (client, payload) => {
      if (!payload?.profileId) {
        return;
      }
      const res = this.staff.hireStaff(this.state, payload.profileId);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning", res.params);
        return;
      }
      this.broadcastToast("toast.staffHired", "success", {
        name: res.data.nameKey,
        wage: res.data.dailyWage,
      });
    });

    this.onMessage<FireStaffPayload>(ClientMessage.FIRE_STAFF, (client, payload) => {
      if (!payload?.staffId) {
        return;
      }
      const res = this.staff.fireStaff(this.state, payload.staffId);
      if (!res.ok) {
        this.sendToast(client, res.errorKey, "warning");
        return;
      }
      this.broadcastToast("toast.staffFired", "info", {
        name: res.data.nameKey,
      });
    });

    this.onMessage(ClientMessage.SAVE_GAME, (client) => {
      const now = Date.now();
      if (now - this.lastSaveAtMs < 3000) {
        return;
      }
      this.lastSaveAtMs = now;
      const ok = saveSystem.saveState(this.state);
      if (ok) {
        this.broadcastToast("toast.gameSaved", "success", { day: this.state.day });
      } else {
        this.sendToast(client, "toast.saveFailed", "error");
      }
    });

    this.onMessage(ClientMessage.START_NEXT_DAY, () => {
      if (this.state.phase !== "summary") {
        return;
      }
      this.progression.startNextDay(this.state, this.economy);
      this.dishware.resetForNewDay(this.state);
      this.pastry.agePastriesOnNewDay(this.state);
      this.spawner.resetForNewDay();
      this.customerAI.reset();
      this.activeMinigameSessions.clear();
      this.refreshPauseState();
      this.broadcastToast("toast.dayStarted", "info", { day: this.state.day });
    });
  }

  private update(dtSec: number): void {
    if (this.state.phase !== "open" || this.state.paused) {
      return;
    }

    // Oyuncu hareketi (tıkla-git)
    this.updatePlayers(dtSec);

    // İstasyon demleme & lavabo yıkama ilerlemesi
    this.orders.tickStations(this.state, dtSec);
    this.dishware.tickSink(this.state, dtSec);

    // Müşteri oluşturma ve state machine
    this.spawner.update(
      this.state,
      this.progression,
      dtSec,
      this.decor.getTotalPatienceBonusSec(this.state),
    );
    const patienceMultiplier =
      this.activeMinigameSessions.size > 0 ? MINIGAMES_DATA.patienceSlowFactor : 1;
    const aiTick = this.customerAI.update(
      this.state,
      dtSec,
      this.economy,
      this.orders,
      this.dishware,
      patienceMultiplier,
    );
    for (const bubble of aiTick.bubbles) {
      this.broadcastBubble(bubble);
    }
    for (const ev of aiTick.angryEvents) {
      this.broadcastToast("toast.customerAngry", "error", {
        rep: ev.reputationDelta,
      });
    }

    // NPC çalışanlar
    const mistakes = this.staff.update(
      this.state,
      dtSec,
      this.customerAI,
      this.orders,
      this.progression,
      this.inventory,
      this.economy,
      this.decor,
      this.dishware,
    );
    for (const m of mistakes) {
      this.broadcastToast("toast.staffMistake", "warning", { name: m.nameKey });
    }

    // Gün zamanlayıcısı
    this.state.dayTimeRemaining = Math.max(0, this.state.dayTimeRemaining - dtSec);
    if (this.state.dayTimeRemaining <= 0) {
      this.endDay();
    }
  }

  private updatePlayers(dtSec: number): void {
    const step = ECONOMY_DATA.playerMoveSpeed * dtSec;
    this.state.players.forEach((player) => {
      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= step || dist < 1) {
        player.x = player.targetX;
        player.y = player.targetY;
      } else {
        player.x += (dx / dist) * step;
        player.y += (dy / dist) * step;
      }
    });
  }

  private endDay(): void {
    this.state.phase = "summary";

    // Gün sonunda kalan müşterileri ve bekleyen siparişleri temizle
    this.state.customers.clear();
    this.state.orders.clear();
    this.state.tables.forEach((table) => {
      table.occupantIds.clear();
    });
    this.state.stations.forEach((station) => {
      station.status = "idle";
      station.recipeId = "";
      station.progress = 0;
      station.duration = 0;
    });
    this.state.players.forEach((player) => {
      player.holdingRecipeId = "";
      player.holdingUsesPorcelain = false;
    });

    const wagesPaid = this.staff.payDailyWages(this.state);
    // Gün sonunda otomatik kayıt
    saveSystem.saveState(this.state);

    const summary: DaySummaryEventPayload = {
      day: this.state.day,
      revenue: this.state.dailyRevenue,
      tips: this.state.dailyTips,
      wages: wagesPaid,
      wasteCount: this.state.dailyWasteCount,
      wasteValue: this.state.dailyWasteValue,
      servedCount: this.state.dailyServed,
      lostCount: this.state.dailyLost,
      reputationDelta: this.state.dailyReputationDelta,
    };
    this.broadcast(ServerEvent.DAY_SUMMARY, summary);
  }

  private alignPlayerToCounter(player: PlayerState, worldX: number): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const counterStandY = (ECONOMY_DATA.layout.counterRow - 0.75) * tileSize;
    player.targetX = worldX;
    player.targetY = counterStandY;
  }

  /** Tek oyunculu modda mağaza açıkken zamanı durdurur; çok oyunculuda akışı kesmez. */
  private refreshPauseState(): void {
    const isSinglePlayer = this.state.players.size <= 1;
    this.state.paused =
      isSinglePlayer && this.state.phase === "open" && this.shopOpenSessions.size > 0;
  }

  private sendToast(
    client: Client,
    textKey: string,
    kind: ToastEventPayload["kind"],
    params?: Record<string, string | number>,
  ): void {
    const payload: ToastEventPayload = { textKey, kind, params };
    client.send(ServerEvent.TOAST, payload);
  }

  private broadcastToast(
    textKey: string,
    kind: ToastEventPayload["kind"],
    params?: Record<string, string | number>,
  ): void {
    const payload: ToastEventPayload = { textKey, kind, params };
    this.broadcast(ServerEvent.TOAST, payload);
  }

  private broadcastBubble(payload: BubbleEventPayload): void {
    this.broadcast(ServerEvent.BUBBLE, payload);
  }
}

