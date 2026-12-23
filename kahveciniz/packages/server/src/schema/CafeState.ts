import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";
import type {
  CustomerBehaviorState,
  DayPhase,
  ServingPreference,
  StaffRole,
  StationStatus,
  WeatherId,
} from "@kahveciniz/shared";

export class PlayerState extends Schema {
  @type("string") sessionId = "";
  @type("string") name = "Barista";
  @type("string") role: StaffRole = "cashier";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("number") targetX = 0;
  @type("number") targetY = 0;
  @type("string") holdingRecipeId = "";
  @type("string") holdingOrderId = "";
  @type("number") holdingQualityTipBonus = 0;
  @type("number") holdingQualityRepBonus = 0;
  @type("boolean") holdingEnhanced = false;
  @type("boolean") holdingUsesPorcelain = false;
  @type("string") color = "#2A9D8F";
  @type("string") symbol = "☕";
  @type("boolean") connected = true;
}

export class CustomerState extends Schema {
  @type("string") id = "";
  @type("string") typeId = "regular";
  @type("string") state: CustomerBehaviorState = "entering";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("number") targetX = 0;
  @type("number") targetY = 0;
  @type("number") patience = 30;
  @type("number") maxPatience = 30;
  @type("string") desiredRecipeId = "filter_coffee";
  @type("boolean") orderTaken = false;
  @type("string") seatTableId = "";
  @type("number") seatIndex = -1;
  @type("string") shirtColor = "#E07A5F";
  @type("string") hairColor = "#4A3525";
  @type("string") accessory = "none";
  @type("string") groupId = "";
  @type("string") lockedBy = "";
  @type("number") drinkTimer = 0;
  @type("boolean") served = false;
  @type("boolean") usedPorcelain = false;
  @type("string") wantedServingPreference: ServingPreference = "cup";
  @type("boolean") expressedPreference = false;
  @type("string") servingPreference: ServingPreference = "cup";
  @type("string") regularId = "";
  @type("string") displayName = "";
  @type("number") loyaltyLevel = 0;
  @type("boolean") isSpecial = false;
}

export class StationState extends Schema {
  @type("string") id = "";
  @type("string") equipmentId = "";
  @type("number") tileX = 0;
  @type("number") tileY = 0;
  @type("string") status: StationStatus = "idle";
  @type("string") recipeId = "";
  @type("string") orderId = "";
  @type("string") lockedBy = "";
  @type("number") lockedAtMs = 0;
  @type("number") progress = 0;
  @type("number") duration = 0;
  @type("string") brewQualityGrade = "standard";
  @type("number") brewTipBonus = 0;
  @type("number") brewRepBonus = 0;
}

export class TableState extends Schema {
  @type("string") id = "";
  @type("number") tileX = 0;
  @type("number") tileY = 0;
  @type("number") seats = 2;
  @type("number") dirtyDishes = 0;
  @type(["string"]) occupantIds = new ArraySchema<string>();
}

export class OrderState extends Schema {
  @type("string") id = "";
  @type("string") customerId = "";
  @type("string") recipeId = "";
  @type("string") servingPreference: ServingPreference = "cup";
  @type("string") lockedBy = "";
  @type("number") lockedAtMs = 0;
}

export class PlacedDecorState extends Schema {
  @type("string") id = "";
  @type("string") decorId = "";
  @type("number") tileX = 0;
  @type("number") tileY = 0;
}

export class StaffState extends Schema {
  @type("string") id = "";
  @type("string") profileId = "";
  @type("string") nameKey = "";
  @type("string") role: StaffRole = "cashier";
  @type("number") dailyWage = 40;
  @type("string") holdingRecipeId = "";
  @type("string") shirtColor = "#4EA8DE";
  @type("boolean") working = false;
  @type("boolean") onStrikeToday = false;
}

export class PastryDisplaySlotState extends Schema {
  @type("string") pastryId = "";
  @type("number") freshCount = 0;
  @type("number") staleCount = 0;
}

export class DayHistoryEntryState extends Schema {
  @type("number") day = 1;
  @type("number") revenue = 0;
  @type("number") tips = 0;
  @type("number") expenses = 0;
  @type("number") wages = 0;
  @type("number") netProfit = 0;
  @type("string") topSellerRecipeId = "";
  @type("number") topSellerCount = 0;
  @type("number") happyCount = 0;
  @type("number") neutralCount = 0;
  @type("number") angryCount = 0;
  @type("number") lostCount = 0;
  @type("number") avgWaitTimeSec = 0;
  @type("number") wasteCount = 0;
  @type("number") wasteValue = 0;
  @type("string") priceImpactSummary = "";
}

export class ReviewEntryState extends Schema {
  @type("string") author = "";
  @type("string") text = "";
  @type("number") stars = 5;
  @type("string") mood = "happy";
  @type("boolean") isCritic = false;
}

export class DailyGoalState extends Schema {
  @type("string") id = "";
  @type("string") kind = "main";
  @type("string") type = "serve_count";
  @type("string") recipeId = "";
  @type("number") target = 3;
  @type("number") progress = 0;
  @type("boolean") completed = false;
  @type("number") rewardMoney = 40;
  @type("number") rewardRep = 1;
  @type("string") rewardDecorId = "";
  @type("boolean") evaluateAtDayEnd = false;
}

export class MessSpotState extends Schema {
  @type("string") id = "";
  @type("string") kind = "crumb";
  @type("number") slotIndex = 0;
}

export class CafeState extends Schema {
  @type("string") roomCode = "";
  @type("string") hostSessionId = "";
  @type("number") money = 0;
  @type("number") reputation = 0;
  @type("number") day = 1;
  @type("number") level = 1;
  @type("number") completedDays = 0;
  @type("boolean") lastDayLeveledUp = false;
  @type(["string"]) lastDayNewlyUnlocked = new ArraySchema<string>();
  @type("number") dayTimeRemaining = 180;
  @type("number") dayDuration = 180;
  @type("string") phase: DayPhase = "open";
  @type("boolean") paused = false;
  @type("number") gameSpeed = 1;
  @type("boolean") windowCleanedToday = false;
  @type("boolean") recoveryClaimedToday = false;
  @type("string") weatherId: WeatherId = "sunny";
  @type("string") activeEventId = "";

  @type("number") dailyRevenue = 0;
  @type("number") dailyTips = 0;
  @type("number") dailyWages = 0;
  @type("number") dailyExpenses = 0;
  @type("number") dailyFixedExpenses = 0;
  @type("number") unpaidExpensesDebt = 0;
  @type("number") dailyWasteCount = 0;
  @type("number") dailyWasteValue = 0;
  @type("number") dailyServed = 0;
  @type("number") dailyLost = 0;
  @type("number") dailyHappyCount = 0;
  @type("number") dailyNeutralCount = 0;
  @type("number") dailyAngryCount = 0;
  @type("number") dailyReputationDelta = 0;
  @type([DayHistoryEntryState]) dayHistory = new ArraySchema<DayHistoryEntryState>();
  @type([ReviewEntryState]) dailyReviews = new ArraySchema<ReviewEntryState>();
  @type([DailyGoalState]) dailyGoals = new ArraySchema<DailyGoalState>();

  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: StaffState }) staff = new MapSchema<StaffState>();
  @type({ map: CustomerState }) customers = new MapSchema<CustomerState>();
  @type({ map: StationState }) stations = new MapSchema<StationState>();
  @type({ map: TableState }) tables = new MapSchema<TableState>();
  @type([OrderState]) orders = new ArraySchema<OrderState>();

  @type(["string"]) unlockedEquipment = new ArraySchema<string>();
  @type(["string"]) unlockedRecipes = new ArraySchema<string>();
  @type(["string"]) unlockedSkills = new ArraySchema<string>();
  @type({ map: "number" }) inventory = new MapSchema<number>();

  @type({ map: PlacedDecorState }) placedDecor = new MapSchema<PlacedDecorState>();
  @type({ map: "number" }) ownedDecorInventory = new MapSchema<number>();
  @type(["string"]) unlockedExpansions = new ArraySchema<string>();
  @type("number") decorScore = 0;

  @type("string") porcelainTier = "basic_porcelain";
  @type("number") cleanPorcelain = 4;
  @type("number") maxPorcelain = 4;
  @type("number") dirtyInSink = 0;
  @type("number") sinkWashProgress = 0;
  @type("number") sinkWashDuration = 0;
  @type("boolean") sinkWashing = false;

  @type({ map: PastryDisplaySlotState }) pastryDisplay = new MapSchema<PastryDisplaySlotState>();
  @type(["string"]) unlockedPastrySources = new ArraySchema<string>();
  @type({ map: "number" }) priceMultipliers = new MapSchema<number>();
  @type({ map: MessSpotState }) messSpots = new MapSchema<MessSpotState>();
}

