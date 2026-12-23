/**
 * İstemci <-> Sunucu Colyseus mesaj sabitleri ve payload tipleri.
 * İstemci yalnızca niyet (intent) gönderir; doğrulama sunucuda yapılır.
 */

import type {
  DayStatsRecord,
  MinigameGrade,
  MinigameType,
  ReviewRecord,
  ServingPreference,
  StaffRole,
} from "../types/data.js";
import type { ToastKind, WeatherId } from "../types/game.js";

export const ClientMessage = {
  MOVE_PLAYER: "MOVE_PLAYER",
  INTERACT_REGISTER: "INTERACT_REGISTER",
  START_BREW: "START_BREW",
  COLLECT_BREW: "COLLECT_BREW",
  SERVE_CUSTOMER: "SERVE_CUSTOMER",
  START_NEXT_DAY: "START_NEXT_DAY",
  CLEAN_WINDOW: "CLEAN_WINDOW",
  BUY_EQUIPMENT: "BUY_EQUIPMENT",
  BUY_RECIPE: "BUY_RECIPE",
  BUY_INGREDIENT: "BUY_INGREDIENT",
  CLAIM_EMERGENCY_SUPPLY: "CLAIM_EMERGENCY_SUPPLY",
  CLAIM_RECOVERY_GRANT: "CLAIM_RECOVERY_GRANT",
  SET_SHOP_OPEN: "SET_SHOP_OPEN",
  SET_PAUSED: "SET_PAUSED",
  SET_GAME_SPEED: "SET_GAME_SPEED",
  UPDATE_PROFILE: "UPDATE_PROFILE",
  BUY_DECOR: "BUY_DECOR",
  PLACE_DECOR: "PLACE_DECOR",
  MOVE_DECOR: "MOVE_DECOR",
  REMOVE_DECOR: "REMOVE_DECOR",
  BUY_EXPANSION: "BUY_EXPANSION",
  SET_ROLE: "SET_ROLE",
  HIRE_STAFF: "HIRE_STAFF",
  FIRE_STAFF: "FIRE_STAFF",
  SAVE_GAME: "SAVE_GAME",
  BUY_PORCELAIN_TIER: "BUY_PORCELAIN_TIER",
  COLLECT_DIRTY_DISHES: "COLLECT_DIRTY_DISHES",
  WASH_DISHES: "WASH_DISHES",
  BUY_SKILL: "BUY_SKILL",
  SET_MINIGAME_ACTIVE: "SET_MINIGAME_ACTIVE",
  SUBMIT_MINIGAME_RESULT: "SUBMIT_MINIGAME_RESULT",
  UNLOCK_PASTRY_SOURCE: "UNLOCK_PASTRY_SOURCE",
  RESTOCK_PASTRY: "RESTOCK_PASTRY",
  PICK_PASTRY: "PICK_PASTRY",
  DISCARD_STALE_PASTRY: "DISCARD_STALE_PASTRY",
  DISCARD_HELD: "DISCARD_HELD",
  SET_RECIPE_PRICE: "SET_RECIPE_PRICE",
  RESET_RECIPE_PRICES: "RESET_RECIPE_PRICES",
  CLEAN_MESS: "CLEAN_MESS",
  DEV_SET_STATE: "DEV_SET_STATE",
} as const;

export const ServerEvent = {
  TOAST: "TOAST",
  DAY_SUMMARY: "DAY_SUMMARY",
  BUBBLE: "BUBBLE",
  SAVE_SNAPSHOT: "SAVE_SNAPSHOT",
} as const;

export interface MovePlayerPayload {
  x: number;
  y: number;
}

export interface InteractRegisterPayload {
  servingPreference?: ServingPreference;
}

export interface StartBrewPayload {
  stationId: string;
  recipeId: string;
  orderId?: string;
}

export interface BuyEquipmentPayload {
  equipmentId: string;
}

export interface BuyRecipePayload {
  recipeId: string;
}

export interface BuyIngredientPayload {
  ingredientId: string;
}

export interface SetShopOpenPayload {
  open: boolean;
}

export interface SetPausedPayload {
  paused: boolean;
}

export interface SetGameSpeedPayload {
  speed: 1 | 2;
}

export interface UpdateProfilePayload {
  name?: string;
  color?: string;
}

export interface BuyDecorPayload {
  decorId: string;
}

export interface PlaceDecorPayload {
  decorId: string;
  tileX: number;
  tileY: number;
}

export interface MoveDecorPayload {
  placedId: string;
  tileX: number;
  tileY: number;
}

export interface RemoveDecorPayload {
  placedId: string;
}

export interface BuyExpansionPayload {
  expansionId: string;
}

export interface SetRolePayload {
  role: StaffRole;
}

export interface HireStaffPayload {
  profileId: string;
}

export interface FireStaffPayload {
  staffId: string;
}

export interface BuyPorcelainTierPayload {
  tierId: string;
}

export interface CollectDirtyDishesPayload {
  tableId?: string;
}

export interface BuySkillPayload {
  skillId: string;
}

export interface SetMinigameActivePayload {
  active: boolean;
  stationId?: string;
}

export interface SubmitMinigameResultPayload {
  minigameType: MinigameType;
  grade: MinigameGrade;
  stationId?: string;
}

export interface UnlockPastrySourcePayload {
  sourceId: "shop_ready" | "bakery_order" | "kitchen_bake";
}

export interface RestockPastryPayload {
  pastryId: string;
  sourceId: "shop_ready" | "bakery_order" | "kitchen_bake";
}

export interface PickPastryPayload {
  pastryId: string;
}

export interface DiscardStalePastryPayload {
  pastryId: string;
}

export interface SetRecipePricePayload {
  recipeId: string;
  multiplier: number;
}

export interface CleanMessPayload {
  messId: string;
}

export interface DevSetStatePayload {
  level?: number;
  day?: number;
  money?: number;
  moneyDelta?: number;
  reputation?: number;
  reputationDelta?: number;
  weatherId?: WeatherId;
  activeEventId?: string;
  endDayNow?: boolean;
}

export interface CollectBrewPayload {
  stationId: string;
}

export interface ServeCustomerPayload {
  customerId: string;
}

export interface ToastEventPayload {
  textKey: string;
  params?: Record<string, string | number>;
  kind: ToastKind;
}

export interface DaySummaryEventPayload {
  day: number;
  level: number;
  completedDays: number;
  leveledUp: boolean;
  newlyUnlockedKeys: string[];
  nextLevelNumber: number | null;
  nextLevelMissingDays: number;
  nextLevelMissingRep: number;
  revenue: number;
  tips: number;
  wages: number;
  fixedExpenses: number;
  unpaidExpensesDebt: number;
  wasteCount: number;
  wasteValue: number;
  servedCount: number;
  lostCount: number;
  reputationDelta: number;
  stats: DayStatsRecord;
  recentHistory: DayStatsRecord[];
  reviews: ReviewRecord[];
}

export type BubbleKind = "speech" | "emoji";

export interface BubbleEventPayload {
  customerId: string;
  text: string;
  kind: BubbleKind;
  durationSec?: number;
}

