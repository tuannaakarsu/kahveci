import colyseus, { type Client } from "colyseus";

const { Room } = colyseus;
import {
  BUBBLES_DATA,
  ClientMessage,
  DECOR_BY_ID,
  ECONOMY_DATA,
  EQUIPMENT_BY_ID,
  EXPANSIONS_BY_ID,
  findPlayerColor,
  INGREDIENTS_BY_ID,
  MINIGAME_SKILLS_BY_ID,
  MINIGAMES_DATA,
  PLAYER_IDENTITY_DATA,
  RECIPES_BY_ID,
  REGULARS_DATA,
  ServerEvent,
  clampPriceMultiplier,
  describePriceImpactKey,
  tileToWorld,
  validatePlayerName,
  type BubbleEventPayload,
  type BuyDecorPayload,
  type BuyEquipmentPayload,
  type BuyExpansionPayload,
  type BuyIngredientPayload,
  type BuyPorcelainTierPayload,
  type BuyRecipePayload,
  type BuySkillPayload,
  type CleanMessPayload,
  type CollectBrewPayload,
  type CollectDirtyDishesPayload,
  type DaySummaryEventPayload,
  type DevSetStatePayload,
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
  type SetGameSpeedPayload,
  type SetMinigameActivePayload,
  type SetPausedPayload,
  type SetRecipePricePayload,
  type SetRolePayload,
  type SetShopOpenPayload,
  type StartBrewPayload,
  type SubmitMinigameResultPayload,
  type ToastEventPayload,
  type UnlockPastrySourcePayload,
  type UpdateProfilePayload,
} from "@kahveciniz/shared";
import {
  CafeState,
  PlayerState,
  StationState,
  TableState,
} from "../schema/CafeState.js";
import { CleaningSystem } from "../systems/CleaningSystem.js";
import { CustomerAISystem } from "../systems/CustomerAISystem.js";
import { CustomerSpawner } from "../systems/CustomerSpawner.js";
import { DecorSystem } from "../systems/DecorSystem.js";
import { DishwareSystem } from "../systems/DishwareSystem.js";
import { EconomySystem } from "../systems/EconomySystem.js";
import { GoalSystem } from "../systems/GoalSystem.js";
import { InventorySystem } from "../systems/InventorySystem.js";
import { LevelSystem } from "../systems/LevelSystem.js";
import { OrderSystem } from "../systems/OrderSystem.js";
import { PastrySystem } from "../systems/PastrySystem.js";
import { ProgressionSystem } from "../systems/ProgressionSystem.js";
import { RegularSystem } from "../systems/RegularSystem.js";
import { ReviewSystem } from "../systems/ReviewSystem.js";
import { saveSystem } from "../systems/SaveSystem.js";
import { StaffSystem } from "../systems/StaffSystem.js";
import { StatsSystem } from "../systems/StatsSystem.js";
import { WeatherEventSystem } from "../systems/WeatherEventSystem.js";
import { allocateRoomCode, releaseRoomCode } from "../utils/roomCode.js";

/**
 * Otoriter kafe odası.
 * Tüm oyun mantığı sabit tick döngüsünde sunucuda çalışır.
 */
export class CafeRoom extends Room<CafeState> {
  private readonly economy = new EconomySystem();
  private readonly progression = new ProgressionSystem();
  private readonly levels = new LevelSystem();
  private readonly inventory = new InventorySystem();
  private readonly decor = new DecorSystem();
  private readonly dishware = new DishwareSystem();
  private readonly pastry = new PastrySystem();
  private readonly orders = new OrderSystem();
  private readonly spawner = new CustomerSpawner();
  private readonly customerAI = new CustomerAISystem();
  private readonly staff = new StaffSystem();
  private readonly stats = new StatsSystem();
  private readonly reviews = new ReviewSystem();
  private readonly goals = new GoalSystem();
  private readonly weatherEvents = new WeatherEventSystem();
  private readonly regulars = new RegularSystem();
  private readonly cleaning = new CleaningSystem();
  private readonly shopOpenSessions = new Set<string>();
  private readonly manualPauseSessions = new Set<string>();
  private readonly activeMinigameSessions = new Set<string>();
  private lastSaveAtMs = 0;
  private saveSlotId = "default";

  public override maxClients = Math.max(
    1,
    Math.min(8, Number(process.env.MAX_CLIENTS_PER_ROOM ?? 4) || 4),
  );

  public override onCreate(options?: {
    loadSave?: boolean;
    saveSlotId?: string;
    clientSaveData?: unknown;
  }): void {
    const code = allocateRoomCode();
    this.roomId = code;
    this.saveSlotId =
      typeof options?.saveSlotId === "string" && options.saveSlotId.trim().length > 0
        ? options.saveSlotId.trim()
        : code;
    this.setState(new CafeState());
    this.state.roomCode = code;
    this.economy.initialize(this.state);
    this.progression.initializeDefaults(this.state);
    this.inventory.initialize(this.state);
    this.dishware.initialize(this.state);
    this.pastry.initialize(this.state);
    this.initializeCafeFurniture();

    if (options?.loadSave) {
      // N1h: Önce sunucu diski (cihaz slotu), yoksa tarayıcı yedeğinden geri yükle (Render ücretsiz plan koruması)
      const saved =
        saveSystem.loadSave(this.saveSlotId) ??
        saveSystem.validateClientSave(options.clientSaveData);
      if (saved) {
        saveSystem.applySave(this.state, saved);
        this.stats.loadHistory(this.state, saved.dayHistory);
        this.regulars.loadRegulars(saved.regulars);
      }
    }
    this.levels.applyUnlocksUpToLevel(this.state, this.state.level, this.dishware);
    this.goals.generateForNewDay(this.state);
    this.weatherEvents.rollForNewDay(this.state);

    this.registerMessageHandlers();

    const tickMs = Math.round(1000 / ECONOMY_DATA.tickRateHz);
    this.setSimulationInterval((dtMs) => {
      this.update(dtMs / 1000);
    }, tickMs);
  }

  public override onDispose(): void {
    releaseRoomCode(this.roomId);
  }

  public override onJoin(
    client: Client,
    options?: { name?: string; color?: string },
  ): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const spawn = tileToWorld(
      ECONOMY_DATA.layout.playerSpawnTile.x,
      ECONOMY_DATA.layout.playerSpawnTile.y,
      tileSize,
    );

    const playerIndex = this.state.players.size;
    const player = new PlayerState();
    player.sessionId = client.sessionId;

    // N1e: İsim sunucuda doğrulanır (TR+EN küfür filtresi + uzunluk/karakter)
    const nameCheck = validatePlayerName(typeof options?.name === "string" ? options.name : "");
    player.name =
      nameCheck.ok && !nameCheck.isAuto ? nameCheck.cleaned : `Barista ${playerIndex + 1}`;

    // N1e: Odada aynı renk iki kişiye verilmez
    const chosenColor = this.pickUniquePlayerColor(
      typeof options?.color === "string" ? options.color : undefined,
      client.sessionId,
    );
    player.color = chosenColor.hex;
    player.symbol = chosenColor.symbol;

    player.role = this.pickAvailableRole();
    player.connected = true;
    player.x = spawn.x;
    player.y = spawn.y;
    player.targetX = spawn.x;
    player.targetY = spawn.y;

    this.state.players.set(client.sessionId, player);
    if (!this.state.hostSessionId || !this.state.players.has(this.state.hostSessionId)) {
      this.state.hostSessionId = client.sessionId;
    }
    this.refreshPauseState();
  }

  /** N1f: Gün ortasında katılan oyuncuya odadaki boş bir rolü otomatik atar. */
  private pickAvailableRole(): "cashier" | "barista" | "dishwasher" {
    const candidateRoles: Array<"cashier" | "barista" | "dishwasher"> =
      this.state.maxPorcelain > 0 ? ["cashier", "barista", "dishwasher"] : ["cashier", "barista"];
    const counts = new Map<string, number>();
    for (const r of candidateRoles) counts.set(r, 0);
    this.state.players.forEach((p) => {
      counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
    });
    let bestRole: "cashier" | "barista" | "dishwasher" = "cashier";
    let bestCount = Number.POSITIVE_INFINITY;
    for (const r of candidateRoles) {
      const c = counts.get(r) ?? 0;
      if (c < bestCount) {
        bestCount = c;
        bestRole = r;
      }
    }
    return bestRole;
  }

  private pickUniquePlayerColor(requested: string | undefined, ignoreSessionId: string) {
    const usedHexes = new Set<string>();
    this.state.players.forEach((p, sid) => {
      if (sid !== ignoreSessionId) {
        usedHexes.add(p.color.toUpperCase());
      }
    });
    const wanted = findPlayerColor(requested);
    if (wanted && !usedHexes.has(wanted.hex.toUpperCase())) {
      return wanted;
    }
    return (
      PLAYER_IDENTITY_DATA.colors.find((c) => !usedHexes.has(c.hex.toUpperCase())) ??
      PLAYER_IDENTITY_DATA.colors[0]!
    );
  }

  public override async onLeave(client: Client, consented?: boolean): Promise<void> {
    const leavingPlayer = this.state.players.get(client.sessionId);
    const reconnectSec = ECONOMY_DATA.multiplayer.reconnectTimeoutSec;

    if (!consented && leavingPlayer) {
      leavingPlayer.connected = false;
      this.shopOpenSessions.delete(client.sessionId);
      this.manualPauseSessions.delete(client.sessionId);
      this.activeMinigameSessions.delete(client.sessionId);
      this.refreshPauseState();
      this.broadcastToast("toast.playerDisconnected", "warning", {
        name: leavingPlayer.name,
        sec: reconnectSec,
      });

      try {
        // N1f: JSON'dan ayarlanan süre (varsayılan 90 sn) boyunca oyuncu sayısı ve rolü korunur
        await this.allowReconnection(client, reconnectSec);
        leavingPlayer.connected = true;
        this.broadcastToast("toast.playerReconnected", "success", {
          name: leavingPlayer.name,
        });
        return;
      } catch {
        // Süre doldu, oyuncuyu odadan kalıcı çıkar
      }
    }

    this.state.players.delete(client.sessionId);
    this.shopOpenSessions.delete(client.sessionId);
    this.manualPauseSessions.delete(client.sessionId);
    this.activeMinigameSessions.delete(client.sessionId);
    this.orders.unlockAllOrdersByActor(this.state, client.sessionId);

    // N1f: Oda sahibi çıktıysa sahipliği kalan ilk bağlı oyuncuya devret
    if (this.state.hostSessionId === client.sessionId) {
      let nextHost: PlayerState | null = null;
      this.state.players.forEach((p) => {
        if (!nextHost && p.connected) nextHost = p;
      });
      if (!nextHost) {
        this.state.players.forEach((p) => {
          if (!nextHost) nextHost = p;
        });
      }
      if (nextHost) {
        const chosen: PlayerState = nextHost;
        this.state.hostSessionId = chosen.sessionId;
        this.broadcastToast("toast.hostTransferred", "info", { name: chosen.name });
      } else {
        this.state.hostSessionId = "";
      }
    }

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
        this.stats,
        this.reviews,
        this.goals,
        this.weatherEvents,
        this.regulars,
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
        const thankPool = customer.regularId
          ? REGULARS_DATA.thankLines
          : patienceRatio >= ECONOMY_DATA.tip.highPatienceThreshold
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
      this.goals.onWindowCleaned(this.state, this.economy);
      this.flushGoalNotices();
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

    this.onMessage<SetPausedPayload>(ClientMessage.SET_PAUSED, (client, payload) => {
      // N1b: Çok oyunculuda duraklatma yok
      if (this.state.players.size > 1) {
        this.manualPauseSessions.clear();
        this.refreshPauseState();
        return;
      }
      if (payload?.paused) {
        this.manualPauseSessions.add(client.sessionId);
      } else {
        this.manualPauseSessions.delete(client.sessionId);
      }
      this.refreshPauseState();
    });

    this.onMessage<SetGameSpeedPayload>(ClientMessage.SET_GAME_SPEED, (_client, payload) => {
      // N1d: Hız ayarı yalnızca tek oyunculuda geçerlidir
      if (this.state.players.size > 1) {
        this.state.gameSpeed = 1;
        return;
      }
      this.state.gameSpeed = payload?.speed === 2 ? 2 : 1;
    });

    this.onMessage(ClientMessage.CLAIM_RECOVERY_GRANT, (client) => {
      if (this.state.phase !== "open") return;
      const sf = ECONOMY_DATA.softFail;
      const inHardTimes =
        this.state.money <= sf.hardTimesMoneyThreshold ||
        this.state.reputation <= sf.hardTimesRepThreshold;
      if (!inHardTimes || this.state.recoveryClaimedToday) {
        this.sendToast(client, "toast.recoveryDenied", "info");
        return;
      }
      this.state.money += sf.recoveryGrantMoney;
      this.state.recoveryClaimedToday = true;
      this.broadcastToast("toast.recoveryClaimed", "success", {
        amount: sf.recoveryGrantMoney,
      });
    });

    this.onMessage<UpdateProfilePayload>(ClientMessage.UPDATE_PROFILE, (client, payload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;

      // Çok oyunculuda gün ortasında değil, yalnızca gün sonunda (veya lobide girişte) değiştirilir
      if (this.state.players.size > 1 && this.state.phase === "open") {
        this.sendToast(client, "settings.profileLockedInGame", "warning");
        return;
      }

      if (typeof payload?.name === "string") {
        const res = validatePlayerName(payload.name);
        if (!res.ok) {
          this.sendToast(client, res.errorKey, "warning");
          return;
        }
        player.name = res.isAuto ? `Barista ${this.state.players.size}` : res.cleaned;
      }

      if (typeof payload?.color === "string") {
        const wanted = findPlayerColor(payload.color);
        if (wanted) {
          let taken = false;
          this.state.players.forEach((other, sid) => {
            if (sid !== client.sessionId && other.color.toUpperCase() === wanted.hex.toUpperCase()) {
              taken = true;
            }
          });
          if (taken) {
            this.sendToast(client, "profile.colorTaken", "warning");
            return;
          }
          player.color = wanted.hex;
          player.symbol = wanted.symbol;
        }
      }

      this.sendToast(client, "profile.updated", "success");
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
      const costMult = this.weatherEvents.getIngredientCostMultiplier(this.state);
      const result = this.inventory.buyPack(this.state, payload.ingredientId, costMult);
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

    this.onMessage<BuySkillPayload>(ClientMessage.BUY_SKILL, (client) => {
      // R1: Beceriler seviye (levels.json) ile otomatik açılır.
      this.sendToast(client, "toast.requirementsNotMet", "warning");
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

    // N2b: Fiyat belirleme (L2'de açılır, çok oyunculuda sadece oda sahibi değiştirebilir)
    this.onMessage<SetRecipePricePayload>(ClientMessage.SET_RECIPE_PRICE, (client, payload) => {
      if (!payload?.recipeId || typeof payload.multiplier !== "number") return;
      if (this.state.level < ECONOMY_DATA.pricing.unlockLevel) {
        this.sendToast(client, "toast.pricingLocked", "warning", {
          level: ECONOMY_DATA.pricing.unlockLevel,
        });
        return;
      }
      if (this.state.players.size > 1 && this.state.hostSessionId !== client.sessionId) {
        this.sendToast(client, "toast.hostOnlyPricing", "warning");
        return;
      }
      if (!this.state.unlockedRecipes.includes(payload.recipeId) || !RECIPES_BY_ID[payload.recipeId]) {
        return;
      }
      const clamped = clampPriceMultiplier(payload.multiplier);
      if (Math.abs(clamped - 1) < 0.001) {
        this.state.priceMultipliers.delete(payload.recipeId);
      } else {
        this.state.priceMultipliers.set(payload.recipeId, clamped);
      }
    });

    this.onMessage(ClientMessage.RESET_RECIPE_PRICES, (client) => {
      if (this.state.level < ECONOMY_DATA.pricing.unlockLevel) {
        this.sendToast(client, "toast.pricingLocked", "warning", {
          level: ECONOMY_DATA.pricing.unlockLevel,
        });
        return;
      }
      if (this.state.players.size > 1 && this.state.hostSessionId !== client.sessionId) {
        this.sendToast(client, "toast.hostOnlyPricing", "warning");
        return;
      }
      this.state.priceMultipliers.clear();
      this.broadcastToast("toast.pricesReset", "info");
    });

    // N2g: Kırıntı/dökülme temizleme (L3+, çırak yoksa oyuncu veya bulaşıkçı rolü temizler)
    this.onMessage<CleanMessPayload>(ClientMessage.CLEAN_MESS, (client, payload) => {
      if (this.state.phase !== "open" || !payload?.messId) return;
      if (this.cleaning.cleanMess(this.state, payload.messId)) {
        this.sendToast(client, "toast.messCleaned", "success");
      }
    });

    // N2-Dev: Geliştirici paneli mesajı sadece development ortamında aktiftir; production'da tamamen kapalıdır.
    if (process.env.NODE_ENV !== "production") {
      const VALID_WEATHERS = new Set(["sunny", "rainy", "cold", "hot"]);
      const VALID_EVENTS = new Set([
        "",
        "school_rush",
        "rush_hour",
        "delivery_delay",
        "neighborhood_discount",
        "coffee_festival",
      ]);

      this.onMessage<DevSetStatePayload>(ClientMessage.DEV_SET_STATE, (client, payload) => {
        if (!payload || typeof payload !== "object") return;

        if (typeof payload.level === "number" && Number.isFinite(payload.level)) {
          const targetLvl = Math.max(1, Math.min(8, Math.round(payload.level)));
          this.state.level = targetLvl;
          this.state.completedDays = Math.max(this.state.completedDays, targetLvl - 1);
          this.levels.applyUnlocksUpToLevel(this.state, targetLvl, this.dishware);
        }

        if (typeof payload.day === "number" && Number.isFinite(payload.day)) {
          this.state.day = Math.max(1, Math.min(999, Math.round(payload.day)));
        }

        if (typeof payload.money === "number" && Number.isFinite(payload.money)) {
          this.state.money = Math.max(
            ECONOMY_DATA.softFail.debtLimit,
            Math.min(999999, Math.round(payload.money)),
          );
        } else if (typeof payload.moneyDelta === "number" && Number.isFinite(payload.moneyDelta)) {
          this.state.money = Math.max(
            ECONOMY_DATA.softFail.debtLimit,
            Math.min(999999, Math.round(this.state.money + payload.moneyDelta)),
          );
        }

        if (typeof payload.reputation === "number" && Number.isFinite(payload.reputation)) {
          this.state.reputation = Math.max(
            ECONOMY_DATA.reputation.minReputation,
            Math.min(ECONOMY_DATA.reputation.maxReputation, Math.round(payload.reputation)),
          );
        } else if (
          typeof payload.reputationDelta === "number" &&
          Number.isFinite(payload.reputationDelta)
        ) {
          this.state.reputation = Math.max(
            ECONOMY_DATA.reputation.minReputation,
            Math.min(
              ECONOMY_DATA.reputation.maxReputation,
              Math.round(this.state.reputation + payload.reputationDelta),
            ),
          );
        }

        if (typeof payload.weatherId === "string" && VALID_WEATHERS.has(payload.weatherId)) {
          this.state.weatherId = payload.weatherId;
        }

        if (typeof payload.activeEventId === "string" && VALID_EVENTS.has(payload.activeEventId)) {
          this.state.activeEventId = payload.activeEventId;
        }

        if (payload.endDayNow === true && this.state.phase === "open") {
          this.state.dayTimeRemaining = 0.05;
        }

        this.sendToast(client, "dev.applied", "info");
      });
    }

    this.onMessage(ClientMessage.SAVE_GAME, (client) => {
      const now = Date.now();
      if (now - this.lastSaveAtMs < 3000) {
        return;
      }
      this.lastSaveAtMs = now;
      const snap = saveSystem.saveState(
        this.state,
        this.saveSlotId,
        this.stats.getHistory(),
        this.regulars.exportRegulars(),
      );
      if (snap) {
        this.broadcast(ServerEvent.SAVE_SNAPSHOT, snap);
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
      this.stats.resetDaily(this.state);
      this.reviews.resetDaily(this.state);
      this.goals.generateForNewDay(this.state);
      this.weatherEvents.rollForNewDay(this.state);
      this.cleaning.resetForNewDay(this.state);
      this.state.recoveryClaimedToday = false;
      this.dishware.resetForNewDay(this.state);
      this.pastry.agePastriesOnNewDay(this.state);
      this.spawner.resetForNewDay();
      this.customerAI.reset();
      this.activeMinigameSessions.clear();
      this.manualPauseSessions.clear();
      this.refreshPauseState();
      this.broadcastToast("toast.dayStarted", "info", { day: this.state.day });
    });
  }

  private update(dtSec: number): void {
    if (this.state.phase !== "open" || this.state.paused) {
      return;
    }

    const speedMult = this.state.players.size <= 1 && this.state.gameSpeed === 2 ? 2 : 1;
    const simDt = dtSec * speedMult;

    // Oyuncu hareketi (tıkla-git)
    this.updatePlayers(simDt);

    // İstasyon demleme, lavabo yıkama ve kilit zaman aşımı
    this.orders.tickStations(this.state, simDt);
    this.orders.expireStaleLocks(this.state, Date.now());
    this.dishware.tickSink(this.state, simDt);

    // Müşteri oluşturma ve state machine
    const arrivalToasts = this.spawner.update(
      this.state,
      this.progression,
      simDt,
      this.decor.getTotalPatienceBonusSec(this.state),
      this.weatherEvents,
      this.regulars,
    );
    for (const toastKey of arrivalToasts) {
      this.broadcastToast(toastKey, "info");
    }
    const patienceMultiplier =
      this.activeMinigameSessions.size > 0 ? MINIGAMES_DATA.patienceSlowFactor : 1;
    const aiTick = this.customerAI.update(
      this.state,
      simDt,
      this.economy,
      this.orders,
      this.dishware,
      patienceMultiplier,
      this.cleaning,
    );
    const dirtyRepDelta = this.cleaning.update(this.state, simDt, this.economy);
    if (dirtyRepDelta < 0) {
      this.broadcastToast("toast.dirtyRepPenalty", "warning", { rep: dirtyRepDelta });
    }
    for (const bubble of aiTick.bubbles) {
      this.broadcastBubble(bubble);
    }
    for (const ev of aiTick.angryEvents) {
      this.reviews.recordReview(this.state, {
        customerTypeId: ev.customerTypeId,
        recipeId: ev.recipeId,
        mood: "angry",
        priceMultiplier: this.state.priceMultipliers.get(ev.recipeId) ?? 1,
        authorName: ev.authorName,
        isCritic: ev.customerTypeId === "critic",
      });
      this.broadcastToast("toast.customerAngry", "error", {
        rep: ev.reputationDelta,
      });
    }

    // NPC çalışanlar
    const mistakes = this.staff.update(
      this.state,
      simDt,
      this.customerAI,
      this.orders,
      this.progression,
      this.inventory,
      this.economy,
      this.decor,
      this.dishware,
      this.stats,
      this.reviews,
      this.goals,
      this.weatherEvents,
      this.regulars,
    );
    this.flushGoalNotices();
    for (const m of mistakes) {
      this.broadcastToast("toast.staffMistake", "warning", { name: m.nameKey });
    }

    // Gün zamanlayıcısı
    this.state.dayTimeRemaining = Math.max(0, this.state.dayTimeRemaining - simDt);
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

    const wageRes = this.staff.payDailyWages(this.state);
    for (const unpaidNameKey of wageRes.unpaidNames) {
      this.broadcastToast("toast.staffUnpaid", "warning", { name: unpaidNameKey });
    }
    const fixedRes = this.cleaning.settleDailyFixedExpenses(this.state);
    if (fixedRes.deferredNow > 0) {
      this.broadcastToast("toast.expenseDeferred", "warning", { amount: fixedRes.deferredNow });
    } else if (fixedRes.repaidOldDebt > 0) {
      this.broadcastToast("toast.debtRepaid", "info", { amount: fixedRes.repaidOldDebt });
    }
    this.goals.onDayEnd(this.state, this.economy);
    this.flushGoalNotices();
    const levelRes = this.levels.evaluateDayEndLevelUp(this.state, this.dishware);
    let priceSum = 0;
    let priceCount = 0;
    for (const recId of this.state.unlockedRecipes) {
      if (typeof recId !== "string") continue;
      priceSum += this.state.priceMultipliers.get(recId) ?? 1;
      priceCount += 1;
    }
    const avgPriceMult = priceCount > 0 ? priceSum / priceCount : 1;
    const priceImpactSummary =
      this.state.level >= ECONOMY_DATA.pricing.unlockLevel
        ? describePriceImpactKey(avgPriceMult)
        : undefined;

    const dayStats = this.stats.finalizeDay(this.state, wageRes.paid, priceImpactSummary);
    const fullHistory = this.stats.getHistory();
    const regularList = this.regulars.exportRegulars();
    // Gün sonunda otomatik kayıt (sunucu diski + istemci localStorage yedeği)
    const snap =
      saveSystem.saveState(this.state, this.saveSlotId, fullHistory, regularList) ??
      saveSystem.buildSnapshot(this.state, fullHistory, regularList);
    this.broadcast(ServerEvent.SAVE_SNAPSHOT, snap);

    const summary: DaySummaryEventPayload = {
      day: this.state.day,
      level: this.state.level,
      completedDays: this.state.completedDays,
      leveledUp: levelRes.leveledUp,
      newlyUnlockedKeys: levelRes.newlyUnlockedKeys,
      nextLevelNumber: levelRes.nextLevelNumber,
      nextLevelMissingDays: levelRes.nextLevelMissingDays,
      nextLevelMissingRep: levelRes.nextLevelMissingRep,
      revenue: this.state.dailyRevenue,
      tips: this.state.dailyTips,
      wages: wageRes.paid,
      fixedExpenses: fixedRes.fixedTotal,
      unpaidExpensesDebt: this.state.unpaidExpensesDebt,
      wasteCount: this.state.dailyWasteCount,
      wasteValue: this.state.dailyWasteValue,
      servedCount: this.state.dailyServed,
      lostCount: this.state.dailyLost,
      reputationDelta: this.state.dailyReputationDelta,
      stats: dayStats,
      recentHistory: this.stats.getRecentHistory(7),
      reviews: this.reviews.exportDaily(this.state),
    };
    this.broadcast(ServerEvent.DAY_SUMMARY, summary);
  }

  private alignPlayerToCounter(player: PlayerState, worldX: number): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const counterStandY = (ECONOMY_DATA.layout.counterRow - 0.75) * tileSize;
    player.targetX = worldX;
    player.targetY = counterStandY;
  }

  /** Tek oyunculu modda mağaza/ayarlar/duraklatma açıkken zamanı durdurur; çok oyunculuda otomatik kalkar ve hız 1x olur. */
  private refreshPauseState(): void {
    const isSinglePlayer = this.state.players.size <= 1;
    if (!isSinglePlayer) {
      this.manualPauseSessions.clear();
      this.state.gameSpeed = 1;
    }
    this.state.paused =
      isSinglePlayer &&
      this.state.phase === "open" &&
      (this.shopOpenSessions.size > 0 || this.manualPauseSessions.size > 0);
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

  private flushGoalNotices(): void {
    for (const notice of this.goals.drainNotices()) {
      if (notice.rewardDecorNameKey) {
        this.broadcastToast("toast.goalCompletedDecor", "success", {
          money: notice.rewardMoney,
          rep: notice.rewardRep,
          decor: notice.rewardDecorNameKey,
        });
      } else {
        this.broadcastToast("toast.goalCompleted", "success", {
          money: notice.rewardMoney,
          rep: notice.rewardRep,
        });
      }
    }
  }

  private broadcastBubble(payload: BubbleEventPayload): void {
    this.broadcast(ServerEvent.BUBBLE, payload);
  }
}

