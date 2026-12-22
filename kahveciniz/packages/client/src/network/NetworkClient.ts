import { Client, type Room } from "colyseus.js";
import {
  ClientMessage,
  ServerEvent,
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
  type CustomerBehaviorState,
  type DayPhase,
  type DaySummaryEventPayload,
  type DiscardStalePastryPayload,
  type FireStaffPayload,
  type HireStaffPayload,
  type InteractRegisterPayload,
  type MinigameGrade,
  type MinigameType,
  type MoveDecorPayload,
  type MovePlayerPayload,
  type PickPastryPayload,
  type PlaceDecorPayload,
  type RemoveDecorPayload,
  type RestockPastryPayload,
  type SaveSummaryInfo,
  type ServeCustomerPayload,
  type ServingPreference,
  type SetMinigameActivePayload,
  type SetRolePayload,
  type SetShopOpenPayload,
  type StaffRole,
  type StartBrewPayload,
  type StationStatus,
  type SubmitMinigameResultPayload,
  type ToastEventPayload,
  type UnlockPastrySourcePayload,
} from "@kahveciniz/shared";

/**
 * Colyseus Schema'dan istemciye senkronize edilen alanların salt-okunur görünümü.
 */
export interface SyncedPlayer {
  sessionId: string;
  name: string;
  role: StaffRole;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  holdingRecipeId: string;
  holdingEnhanced: boolean;
  color: string;
}

export interface SyncedStaff {
  id: string;
  profileId: string;
  nameKey: string;
  role: StaffRole;
  dailyWage: number;
  holdingRecipeId: string;
  shirtColor: string;
  working: boolean;
}

export interface SyncedCustomer {
  id: string;
  typeId: string;
  state: CustomerBehaviorState;
  x: number;
  y: number;
  patience: number;
  maxPatience: number;
  desiredRecipeId: string;
  orderTaken: boolean;
  seatTableId: string;
  seatIndex: number;
  shirtColor: string;
  hairColor: string;
  accessory: string;
  groupId: string;
  served: boolean;
  wantedServingPreference: ServingPreference;
  expressedPreference: boolean;
  servingPreference: ServingPreference;
}

export interface SyncedStation {
  id: string;
  equipmentId: string;
  tileX: number;
  tileY: number;
  status: StationStatus;
  recipeId: string;
  progress: number;
  duration: number;
  brewQualityGrade: string;
}

export interface SyncedTable {
  id: string;
  tileX: number;
  tileY: number;
  seats: number;
  dirtyDishes: number;
}

export interface SyncedOrder {
  id: string;
  customerId: string;
  recipeId: string;
  servingPreference: ServingPreference;
  lockedBy: string;
}

export interface SyncedPlacedDecor {
  id: string;
  decorId: string;
  tileX: number;
  tileY: number;
}

export interface SyncedPastrySlot {
  pastryId: string;
  freshCount: number;
  staleCount: number;
}

export interface SyncedCafeState {
  roomCode: string;
  money: number;
  reputation: number;
  day: number;
  level: number;
  completedDays: number;
  lastDayLeveledUp: boolean;
  lastDayNewlyUnlocked: Iterable<string>;
  dayTimeRemaining: number;
  dayDuration: number;
  phase: DayPhase;
  paused: boolean;
  windowCleanedToday: boolean;
  dailyRevenue: number;
  dailyTips: number;
  dailyWages: number;
  dailyWasteCount: number;
  dailyWasteValue: number;
  dailyServed: number;
  dailyLost: number;
  dailyReputationDelta: number;
  players: Map<string, SyncedPlayer>;
  staff: Map<string, SyncedStaff>;
  customers: Map<string, SyncedCustomer>;
  stations: Map<string, SyncedStation>;
  tables: Map<string, SyncedTable>;
  orders: Iterable<SyncedOrder>;
  unlockedEquipment: Iterable<string>;
  unlockedRecipes: Iterable<string>;
  unlockedSkills: Iterable<string>;
  inventory: Map<string, number>;
  placedDecor: Map<string, SyncedPlacedDecor>;
  ownedDecorInventory: Map<string, number>;
  unlockedExpansions: Iterable<string>;
  decorScore: number;
  porcelainTier: string;
  cleanPorcelain: number;
  maxPorcelain: number;
  dirtyInSink: number;
  sinkWashProgress: number;
  sinkWashDuration: number;
  sinkWashing: boolean;
  pastryDisplay: Map<string, SyncedPastrySlot>;
  unlockedPastrySources: Iterable<string>;
}

type ToastListener = (payload: ToastEventPayload) => void;
type DaySummaryListener = (payload: DaySummaryEventPayload) => void;
type BubbleListener = (payload: BubbleEventPayload) => void;

export interface ConnectionStatusEvent {
  status: "connected" | "reconnecting" | "disconnected";
  attempt?: number;
  maxAttempts?: number;
}
type ConnectionStatusListener = (event: ConnectionStatusEvent) => void;

const MAX_RECONNECT_ATTEMPTS = 5;

function resolveServerUrl(): string {
  const envUrl = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (envUrl && envUrl.length > 0) {
    return envUrl;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.hostname}:2567`;
}

function resolveServerHttpUrl(): string {
  return resolveServerUrl().replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
}

/**
 * Colyseus sunucu bağlantısını, ortam bazlı URL çözümünü ve kopma sonrası
 * otomatik yeniden bağlanmayı yöneten istemci sarmalayıcısı.
 */
export class NetworkClient {
  private readonly client: Client;
  private room: Room<SyncedCafeState> | null = null;
  private lastReconnectionToken = "";
  private isReconnecting = false;
  private readonly toastListeners = new Set<ToastListener>();
  private readonly summaryListeners = new Set<DaySummaryListener>();
  private readonly bubbleListeners = new Set<BubbleListener>();
  private readonly connectionListeners = new Set<ConnectionStatusListener>();

  constructor() {
    this.client = new Client(resolveServerUrl());
  }

  public async fetchSaveInfo(): Promise<SaveSummaryInfo> {
    try {
      const res = await fetch(`${resolveServerHttpUrl()}/save-info`);
      if (!res.ok) {
        return { exists: false };
      }
      return (await res.json()) as SaveSummaryInfo;
    } catch {
      return { exists: false };
    }
  }

  public async connectToCafe(options?: { loadSave?: boolean }): Promise<Room<SyncedCafeState>> {
    if (this.room) {
      return this.room;
    }

    const room = await this.client.create<SyncedCafeState>("cafe", options ?? {});
    this.attachRoom(room);
    this.emitConnectionStatus({ status: "connected" });
    return room;
  }

  public async joinCafeByCode(roomCode: string): Promise<Room<SyncedCafeState>> {
    if (this.room) {
      await this.room.leave(true);
      this.room = null;
    }

    const room = await this.client.joinById<SyncedCafeState>(roomCode.trim());
    this.attachRoom(room);
    this.emitConnectionStatus({ status: "connected" });
    return room;
  }

  private attachRoom(room: Room<SyncedCafeState>): void {
    this.room = room;
    this.lastReconnectionToken = room.reconnectionToken ?? "";

    room.onMessage(ServerEvent.TOAST, (payload: ToastEventPayload) => {
      this.toastListeners.forEach((cb) => cb(payload));
    });

    room.onMessage(ServerEvent.DAY_SUMMARY, (payload: DaySummaryEventPayload) => {
      this.summaryListeners.forEach((cb) => cb(payload));
    });

    room.onMessage(ServerEvent.BUBBLE, (payload: BubbleEventPayload) => {
      this.bubbleListeners.forEach((cb) => cb(payload));
    });

    room.onLeave((code) => {
      // 1000 = normal istemli ayrılma
      if (code === 1000 || this.isReconnecting) {
        return;
      }
      this.room = null;
      void this.attemptReconnect();
    });
  }

  public async retryReconnect(): Promise<void> {
    if (this.isReconnecting || this.room) {
      return;
    }
    await this.attemptReconnect();
  }

  private async attemptReconnect(): Promise<void> {
    this.isReconnecting = true;

    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS; attempt += 1) {
      this.emitConnectionStatus({
        status: "reconnecting",
        attempt,
        maxAttempts: MAX_RECONNECT_ATTEMPTS,
      });

      await new Promise((resolve) => window.setTimeout(resolve, attempt * 1200));

      try {
        const room = this.lastReconnectionToken
          ? await this.client.reconnect<SyncedCafeState>(this.lastReconnectionToken)
          : await this.client.create<SyncedCafeState>("cafe");
        this.attachRoom(room);
        this.isReconnecting = false;
        this.emitConnectionStatus({ status: "connected" });
        return;
      } catch {
        // Token süresi dolduysa son denemelerde yeni oda oluşturmaya düş
        if (attempt >= 2) {
          this.lastReconnectionToken = "";
        }
      }
    }

    this.isReconnecting = false;
    this.emitConnectionStatus({ status: "disconnected" });
  }

  private emitConnectionStatus(event: ConnectionStatusEvent): void {
    this.connectionListeners.forEach((cb) => cb(event));
  }

  public getRoom(): Room<SyncedCafeState> | null {
    return this.room;
  }

  public getState(): SyncedCafeState | null {
    return this.room ? this.room.state : null;
  }

  public getSessionId(): string {
    return this.room ? this.room.sessionId : "";
  }

  public onToast(listener: ToastListener): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  public onDaySummary(listener: DaySummaryListener): () => void {
    this.summaryListeners.add(listener);
    return () => this.summaryListeners.delete(listener);
  }

  public onBubble(listener: BubbleListener): () => void {
    this.bubbleListeners.add(listener);
    return () => this.bubbleListeners.delete(listener);
  }

  public onConnectionStatus(listener: ConnectionStatusListener): () => void {
    this.connectionListeners.add(listener);
    return () => this.connectionListeners.delete(listener);
  }

  public sendMove(x: number, y: number): void {
    const payload: MovePlayerPayload = { x, y };
    this.room?.send(ClientMessage.MOVE_PLAYER, payload);
  }

  public sendInteractRegister(servingPreference?: ServingPreference): void {
    const payload: InteractRegisterPayload = servingPreference ? { servingPreference } : {};
    this.room?.send(ClientMessage.INTERACT_REGISTER, payload);
  }

  public sendStartBrew(stationId: string, recipeId: string, orderId?: string): void {
    const payload: StartBrewPayload = orderId
      ? { stationId, recipeId, orderId }
      : { stationId, recipeId };
    this.room?.send(ClientMessage.START_BREW, payload);
  }

  public sendCollectBrew(stationId: string): void {
    const payload: CollectBrewPayload = { stationId };
    this.room?.send(ClientMessage.COLLECT_BREW, payload);
  }

  public sendServeCustomer(customerId: string): void {
    const payload: ServeCustomerPayload = { customerId };
    this.room?.send(ClientMessage.SERVE_CUSTOMER, payload);
  }

  public sendStartNextDay(): void {
    this.room?.send(ClientMessage.START_NEXT_DAY, {});
  }

  public sendCleanWindow(): void {
    this.room?.send(ClientMessage.CLEAN_WINDOW, {});
  }

  public sendSetShopOpen(open: boolean): void {
    const payload: SetShopOpenPayload = { open };
    this.room?.send(ClientMessage.SET_SHOP_OPEN, payload);
  }

  public sendBuyEquipment(equipmentId: string): void {
    const payload: BuyEquipmentPayload = { equipmentId };
    this.room?.send(ClientMessage.BUY_EQUIPMENT, payload);
  }

  public sendBuyRecipe(recipeId: string): void {
    const payload: BuyRecipePayload = { recipeId };
    this.room?.send(ClientMessage.BUY_RECIPE, payload);
  }

  public sendBuyIngredient(ingredientId: string): void {
    const payload: BuyIngredientPayload = { ingredientId };
    this.room?.send(ClientMessage.BUY_INGREDIENT, payload);
  }

  public sendClaimEmergencySupply(): void {
    this.room?.send(ClientMessage.CLAIM_EMERGENCY_SUPPLY, {});
  }

  public sendBuyDecor(decorId: string): void {
    const payload: BuyDecorPayload = { decorId };
    this.room?.send(ClientMessage.BUY_DECOR, payload);
  }

  public sendPlaceDecor(decorId: string, tileX: number, tileY: number): void {
    const payload: PlaceDecorPayload = { decorId, tileX, tileY };
    this.room?.send(ClientMessage.PLACE_DECOR, payload);
  }

  public sendMoveDecor(placedId: string, tileX: number, tileY: number): void {
    const payload: MoveDecorPayload = { placedId, tileX, tileY };
    this.room?.send(ClientMessage.MOVE_DECOR, payload);
  }

  public sendRemoveDecor(placedId: string): void {
    const payload: RemoveDecorPayload = { placedId };
    this.room?.send(ClientMessage.REMOVE_DECOR, payload);
  }

  public sendBuyExpansion(expansionId: string): void {
    const payload: BuyExpansionPayload = { expansionId };
    this.room?.send(ClientMessage.BUY_EXPANSION, payload);
  }

  public sendSetRole(role: StaffRole): void {
    const payload: SetRolePayload = { role };
    this.room?.send(ClientMessage.SET_ROLE, payload);
  }

  public sendHireStaff(profileId: string): void {
    const payload: HireStaffPayload = { profileId };
    this.room?.send(ClientMessage.HIRE_STAFF, payload);
  }

  public sendFireStaff(staffId: string): void {
    const payload: FireStaffPayload = { staffId };
    this.room?.send(ClientMessage.FIRE_STAFF, payload);
  }

  public sendSaveGame(): void {
    this.room?.send(ClientMessage.SAVE_GAME, {});
  }

  public sendBuyPorcelainTier(tierId: string): void {
    const payload: BuyPorcelainTierPayload = { tierId };
    this.room?.send(ClientMessage.BUY_PORCELAIN_TIER, payload);
  }

  public sendCollectDirtyDishes(tableId?: string): void {
    const payload: CollectDirtyDishesPayload = tableId ? { tableId } : {};
    this.room?.send(ClientMessage.COLLECT_DIRTY_DISHES, payload);
  }

  public sendWashDishes(): void {
    this.room?.send(ClientMessage.WASH_DISHES, {});
  }

  public sendBuySkill(skillId: string): void {
    const payload: BuySkillPayload = { skillId };
    this.room?.send(ClientMessage.BUY_SKILL, payload);
  }

  public sendSetMinigameActive(active: boolean, stationId?: string): void {
    const payload: SetMinigameActivePayload = stationId ? { active, stationId } : { active };
    this.room?.send(ClientMessage.SET_MINIGAME_ACTIVE, payload);
  }

  public sendSubmitMinigameResult(
    minigameType: MinigameType,
    grade: MinigameGrade,
    stationId?: string,
  ): void {
    const payload: SubmitMinigameResultPayload = stationId
      ? { minigameType, grade, stationId }
      : { minigameType, grade };
    this.room?.send(ClientMessage.SUBMIT_MINIGAME_RESULT, payload);
  }

  public sendUnlockPastrySource(
    sourceId: "shop_ready" | "bakery_order" | "kitchen_bake",
  ): void {
    const payload: UnlockPastrySourcePayload = { sourceId };
    this.room?.send(ClientMessage.UNLOCK_PASTRY_SOURCE, payload);
  }

  public sendRestockPastry(
    pastryId: string,
    sourceId: "shop_ready" | "bakery_order" | "kitchen_bake",
  ): void {
    const payload: RestockPastryPayload = { pastryId, sourceId };
    this.room?.send(ClientMessage.RESTOCK_PASTRY, payload);
  }

  public sendPickPastry(pastryId: string): void {
    const payload: PickPastryPayload = { pastryId };
    this.room?.send(ClientMessage.PICK_PASTRY, payload);
  }

  public sendDiscardStalePastry(pastryId: string): void {
    const payload: DiscardStalePastryPayload = { pastryId };
    this.room?.send(ClientMessage.DISCARD_STALE_PASTRY, payload);
  }

  public sendDiscardHeld(): void {
    this.room?.send(ClientMessage.DISCARD_HELD, {});
  }
}

export const networkClient = new NetworkClient();

