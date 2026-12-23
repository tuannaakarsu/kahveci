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
  type CafeSaveData,
  type CleanMessPayload,
  type CollectBrewPayload,
  type CollectDirtyDishesPayload,
  type CustomerBehaviorState,
  type DayPhase,
  type DaySummaryEventPayload,
  type DevSetStatePayload,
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
  type SetGameSpeedPayload,
  type SetMinigameActivePayload,
  type SetPausedPayload,
  type SetRecipePricePayload,
  type SetRolePayload,
  type SetShopOpenPayload,
  type StaffRole,
  type StartBrewPayload,
  type StationStatus,
  type SubmitMinigameResultPayload,
  type ToastEventPayload,
  type UnlockPastrySourcePayload,
  type UpdateProfilePayload,
  type WeatherId,
} from "@kahveciniz/shared";
import { profileStore } from "../systems/ProfileStore.js";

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
  symbol: string;
  connected: boolean;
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
  onStrikeToday: boolean;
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
  regularId: string;
  displayName: string;
  loyaltyLevel: number;
  isSpecial: boolean;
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

export interface SyncedDayHistoryEntry {
  day: number;
  revenue: number;
  tips: number;
  expenses: number;
  wages: number;
  netProfit: number;
  topSellerRecipeId: string;
  topSellerCount: number;
  happyCount: number;
  neutralCount: number;
  angryCount: number;
  lostCount: number;
  avgWaitTimeSec: number;
  wasteCount: number;
  wasteValue: number;
  priceImpactSummary: string;
}

export interface SyncedReviewEntry {
  author: string;
  text: string;
  stars: number;
  mood: string;
  isCritic: boolean;
}

export interface SyncedDailyGoal {
  id: string;
  kind: string;
  type: string;
  recipeId: string;
  target: number;
  progress: number;
  completed: boolean;
  rewardMoney: number;
  rewardRep: number;
  rewardDecorId: string;
  evaluateAtDayEnd: boolean;
}

export interface SyncedMessSpot {
  id: string;
  kind: string;
  slotIndex: number;
}

export interface SyncedCafeState {
  roomCode: string;
  hostSessionId: string;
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
  gameSpeed: number;
  windowCleanedToday: boolean;
  recoveryClaimedToday: boolean;
  weatherId: WeatherId;
  activeEventId: string;
  dailyRevenue: number;
  dailyTips: number;
  dailyWages: number;
  dailyExpenses: number;
  dailyFixedExpenses: number;
  unpaidExpensesDebt: number;
  dailyWasteCount: number;
  dailyWasteValue: number;
  dailyServed: number;
  dailyLost: number;
  dailyHappyCount: number;
  dailyNeutralCount: number;
  dailyAngryCount: number;
  dailyReputationDelta: number;
  dayHistory: Iterable<SyncedDayHistoryEntry>;
  dailyReviews: Iterable<SyncedReviewEntry>;
  dailyGoals: Iterable<SyncedDailyGoal>;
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
  priceMultipliers: Map<string, number>;
  messSpots: Map<string, SyncedMessSpot>;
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
const DEVICE_SLOT_STORAGE_KEY = "kahveciniz_device_id";
const LOCAL_SAVE_STORAGE_KEY = "kahveciniz_local_save_v1";

function getDeviceSaveSlotId(): string {
  try {
    let existing = window.localStorage.getItem(DEVICE_SLOT_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,32}$/.test(existing)) {
      return existing;
    }
    const rand = Math.random().toString(36).slice(2, 10);
    existing = `dev_${Date.now().toString(36)}_${rand}`.slice(0, 28);
    window.localStorage.setItem(DEVICE_SLOT_STORAGE_KEY, existing);
    return existing;
  } catch {
    return "default";
  }
}

function saveLocalBackup(data: CafeSaveData): void {
  try {
    window.localStorage.setItem(LOCAL_SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Depolama erişilemezse yoksay
  }
}

function loadLocalBackup(): CafeSaveData | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CafeSaveData>;
    if (typeof parsed.day !== "number" || typeof parsed.money !== "number") {
      return null;
    }
    return parsed as CafeSaveData;
  } catch {
    return null;
  }
}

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
    const slotId = getDeviceSaveSlotId();
    const localBackup = loadLocalBackup();
    try {
      const res = await fetch(
        `${resolveServerHttpUrl()}/save-info?slot=${encodeURIComponent(slotId)}`,
      );
      if (res.ok) {
        const serverInfo = (await res.json()) as SaveSummaryInfo;
        if (serverInfo.exists) {
          return serverInfo;
        }
      }
    } catch {
      // Sunucu erişilemezse tarayıcı yedeğine bak
    }
    if (localBackup) {
      return {
        exists: true,
        day: localBackup.day,
        money: localBackup.money,
        reputation: localBackup.reputation,
        savedAt: localBackup.savedAt,
      };
    }
    return { exists: false };
  }

  public async connectToCafe(options?: { loadSave?: boolean }): Promise<Room<SyncedCafeState>> {
    if (this.room) {
      return this.room;
    }

    const prof = profileStore.get();
    const slotId = getDeviceSaveSlotId();
    const clientSaveData = options?.loadSave ? loadLocalBackup() ?? undefined : undefined;
    const room = await this.client.create<SyncedCafeState>("cafe", {
      ...(options ?? {}),
      saveSlotId: slotId,
      clientSaveData,
      name: prof.name,
      color: prof.color,
    });
    this.attachRoom(room);
    this.emitConnectionStatus({ status: "connected" });
    return room;
  }

  public async joinCafeByCode(roomCode: string): Promise<Room<SyncedCafeState>> {
    if (this.room) {
      await this.room.leave(true);
      this.room = null;
    }

    const prof = profileStore.get();
    const room = await this.client.joinById<SyncedCafeState>(roomCode.trim(), {
      name: prof.name,
      color: prof.color,
    });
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

    room.onMessage(ServerEvent.SAVE_SNAPSHOT, (payload: CafeSaveData) => {
      if (payload && typeof payload.day === "number") {
        saveLocalBackup(payload);
      }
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

  public sendSetPaused(paused: boolean): void {
    const payload: SetPausedPayload = { paused };
    this.room?.send(ClientMessage.SET_PAUSED, payload);
  }

  public sendSetGameSpeed(speed: 1 | 2): void {
    const payload: SetGameSpeedPayload = { speed };
    this.room?.send(ClientMessage.SET_GAME_SPEED, payload);
  }

  public sendUpdateProfile(name: string, color: string): void {
    const payload: UpdateProfilePayload = { name, color };
    this.room?.send(ClientMessage.UPDATE_PROFILE, payload);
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

  public sendClaimRecoveryGrant(): void {
    this.room?.send(ClientMessage.CLAIM_RECOVERY_GRANT, {});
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

  public sendSetRecipePrice(recipeId: string, multiplier: number): void {
    const payload: SetRecipePricePayload = { recipeId, multiplier };
    this.room?.send(ClientMessage.SET_RECIPE_PRICE, payload);
  }

  public sendResetRecipePrices(): void {
    this.room?.send(ClientMessage.RESET_RECIPE_PRICES, {});
  }

  public sendCleanMess(messId: string): void {
    const payload: CleanMessPayload = { messId };
    this.room?.send(ClientMessage.CLEAN_MESS, payload);
  }

  public sendDevSetState(payload: DevSetStatePayload): void {
    if (!import.meta.env.DEV) {
      return;
    }
    this.room?.send(ClientMessage.DEV_SET_STATE, payload);
  }
}

export const networkClient = new NetworkClient();

