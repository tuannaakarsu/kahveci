/**
 * Oyun verisi JSON şemaları için TypeScript tipleri.
 * Tüm denge sabitleri packages/shared/data/*.json dosyalarından okunur.
 */

export interface GridPoint {
  x: number;
  y: number;
}

export interface TableConfig {
  id: string;
  tileX: number;
  tileY: number;
  seats: number;
}

export interface EconomyConfig {
  startingMoney: number;
  startingReputation: number;
  dayDurationSec: number;
  tickRateHz: number;
  playerMoveSpeed: number;
  interactDistance: number;
  tip: {
    highPatienceThreshold: number;
    mediumPatienceThreshold: number;
    highTipRate: number;
    mediumTipRate: number;
    lowTipRate: number;
  };
  reputation: {
    happyGain: number;
    neutralGain: number;
    angryLoss: number;
    minReputation: number;
    maxReputation: number;
  };
  windowCleanBonus: {
    reputationGain: number;
    tipBonusRate: number;
    dirtSpotCount: number;
  };
  waste: {
    costMultiplier: number;
  };
  wrongDrinkPenalty: {
    patienceDropRatio: number;
    reputationDelta: number;
  };
  multiplayer: {
    reconnectTimeoutSec: number;
    lockTimeoutSec: number;
  };
  softFail: {
    debtLimit: number;
    lowReputationThreshold: number;
    lowRepSpawnPenaltyMultiplier: number;
    hardTimesMoneyThreshold: number;
    hardTimesRepThreshold: number;
    recoveryGrantMoney: number;
  };
  cafeGrid: {
    cols: number;
    rows: number;
    tileSize: number;
  };
  layout: {
    counterRow: number;
    counterStartCol: number;
    counterEndCol: number;
    doorTile: GridPoint;
    registerTile: GridPoint;
    brewStationTile: GridPoint;
    pickupTile: GridPoint;
    queueStartTile: GridPoint;
    maxQueueLength: number;
    playerSpawnTile: GridPoint;
    initialTables: TableConfig[];
  };
}

export interface UnlockRequirements {
  minLevel: number;
}

export interface LevelUnlocksConfig {
  equipment: string[];
  recipes: string[];
  skills: string[];
  pastrySources: Array<"shop_ready" | "bakery_order" | "kitchen_bake">;
  porcelainTiers: string[];
  staffProfiles: string[];
}

export interface LevelConfig {
  level: number;
  requiredCompletedDays: number;
  minReputation: number;
  unlocks: LevelUnlocksConfig;
}

export interface EquipmentConfig {
  id: string;
  nameKey: string;
  descriptionKey: string;
  unlockedByDefault: boolean;
  unlockRequirements: UnlockRequirements | null;
}

export interface RecipeConfig {
  id: string;
  nameKey: string;
  equipmentId: string;
  secondaryEquipmentId?: string;
  price: number;
  brewTimeSec: number;
  ingredients: Record<string, number>;
  unlockedByDefault: boolean;
  unlockRequirements: UnlockRequirements | null;
}

export interface CustomerSpawnerScaling {
  intervalReductionPerRecipeSec: number;
  intervalReductionPer10RepSec: number;
  minEffectiveIntervalSec: number;
  extraActivePer2Recipes: number;
  maxEffectiveActiveCustomers: number;
}

export interface CustomerSpawnerConfig {
  firstSpawnDelaySec: number;
  minSpawnIntervalSec: number;
  maxSpawnIntervalSec: number;
  maxActiveCustomers: number;
  moveSpeed: number;
  scaling: CustomerSpawnerScaling;
}

export type ServingPreference = "cup" | "porcelain";

export interface CustomerTypeConfig {
  id: string;
  nameKey: string;
  enabled: boolean;
  spawnWeight: number;
  patienceSec: number;
  drinkDurationSec: number;
  tipMultiplier: number;
  groupSizeMin: number;
  groupSizeMax: number;
  shirtPalette: string[];
  accessory: "none" | "glasses" | "cap" | "headphones" | "laptop" | "briefcase";
  hairColor: string;
  impatientEmoji: string;
  defaultServingPreference: ServingPreference;
  expressPreferenceChance: number;
}

export interface IngredientConfig {
  id: string;
  nameKey: string;
  startingStock: number;
  maxStock: number;
  lowThreshold: number;
  packAmount: number;
  packCost: number;
}

export interface IngredientsDataConfig {
  items: IngredientConfig[];
  emergencySupply: {
    cost: number;
    grants: Record<string, number>;
  };
}

export interface BubblesDataConfig {
  displayDurationSec: number;
  impatientThresholdRatio: number;
  orderLines: Record<string, string[]>;
  impatientLines: Record<string, string[]>;
  angryLines: string[];
  thankLines: {
    happy: string[];
    neutral: string[];
  };
  preferenceSuffixes: Record<ServingPreference, string>;
  preferenceMismatchLines: Record<ServingPreference, string[]>;
  wrongDrinkLines: string[];
}

export interface DecorConfig {
  id: string;
  nameKey: string;
  descriptionKey: string;
  price: number;
  decorScore: number;
  tipBonus: number;
  patienceBonusSec: number;
  counterZone: "window_side" | "wall" | "ceiling" | "floor" | "seating";
}

export interface ExpansionArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExpansionConfig {
  id: string;
  nameKey: string;
  descriptionKey: string;
  kind: "table" | "room";
  cost: number;
  reputationGain: number;
  patienceBonusSec?: number;
  brewSpeedMultiplier?: number;
  requires: string[];
  table?: TableConfig;
  area?: ExpansionArea;
}

export type StaffRole = "cashier" | "barista" | "dishwasher";

export interface DishwareTierConfig {
  id: string;
  nameKey: string;
  descriptionKey: string;
  unlockLevel: number;
  price: number;
  capacity: number;
  tipBonus: number;
  cupColor: string;
  rimColor: string;
}

export interface DishwareDataConfig {
  startingPorcelainTier: string;
  washTimeSec: number;
  mismatchPenalty: {
    tipMultiplier: number;
    reputationDelta: number;
  };
  tiers: DishwareTierConfig[];
}

export type MinigameGrade = "perfect" | "good" | "miss" | "burned";
export type MinigameType = "latte_art" | "turkish_foam";

export interface MinigameSkillConfig {
  id: string;
  nameKey: string;
  descriptionKey: string;
  unlockLevel: number;
  applicableRecipes: string[];
}

export interface MinigamesDataConfig {
  patienceSlowFactor: number;
  skills: MinigameSkillConfig[];
  grades: Record<MinigameGrade, { tipBonus: number; reputationBonus: number }>;
  latteArt: {
    patterns: Array<"heart" | "leaf">;
    perfectCoverage: number;
    goodCoverage: number;
    hitRadiusPx: number;
  };
  turkishFoam: {
    riseSpeedPerSec: number;
    perfectMin: number;
    perfectMax: number;
    goodMin: number;
    goodMax: number;
  };
}

export interface StaffProfileConfig {
  id: string;
  nameKey: string;
  role: StaffRole;
  unlockLevel: number;
  hireCost: number;
  dailyWage: number;
  actionIntervalSec: number;
  errorRate: number;
  shirtColor: string;
}

export interface StaffDataConfig {
  maxStaff: number;
  profiles: StaffProfileConfig[];
}

export interface PastrySupplySourceConfig {
  id: "shop_ready" | "bakery_order" | "kitchen_bake";
  nameKey: string;
  descriptionKey: string;
  unlockLevel: number;
}

export interface PastryItemConfig {
  id: string;
  nameKey: string;
  packAmount: number;
  maxPerSlot: number;
  costs: Record<"shop_ready" | "bakery_order" | "kitchen_bake", number>;
  color: string;
}

export interface PastriesDataConfig {
  freshness: {
    freshTipBonus: number;
    staleTipPenalty: number;
  };
  supplySources: PastrySupplySourceConfig[];
  items: PastryItemConfig[];
}

export interface SavedDecorEntry {
  decorId: string;
  tileX: number;
  tileY: number;
}

export interface CafeSaveData {
  version: number;
  savedAt: string;
  money: number;
  reputation: number;
  day: number;
  level?: number;
  completedDays?: number;
  unlockedEquipment: string[];
  unlockedRecipes: string[];
  inventory: Record<string, number>;
  placedDecor: SavedDecorEntry[];
  ownedDecorInventory: Record<string, number>;
  unlockedExpansions: string[];
  staffProfileIds: string[];
  porcelainTier?: string;
  unlockedSkills?: string[];
  unlockedPastrySources?: string[];
}

export interface SaveSummaryInfo {
  exists: boolean;
  day?: number;
  money?: number;
  reputation?: number;
  savedAt?: string;
}

export interface ViewSlotPosition {
  x: number;
  y: number;
  scale?: number;
}

export interface ViewLayoutConfig {
  viewport: {
    baseHeight: number;
    safeWidth: number;
    minWidth: number;
    maxWidth: number;
    bleedX: number;
  };
  mainView: {
    counterTopY: number;
    register: ViewSlotPosition;
    serveTray: ViewSlotPosition;
    trashBin: ViewSlotPosition;
    seatTable: ViewSlotPosition;
    pastryCase: Required<ViewSlotPosition>;
    drinkMachineTiers: {
      single: Required<ViewSlotPosition>[];
      medium: Required<ViewSlotPosition>[];
      full: Required<ViewSlotPosition>[];
    };
  };
  storageView: {
    sink: ViewSlotPosition;
    trashBin: ViewSlotPosition;
    shelfStart: ViewSlotPosition;
    tray: ViewSlotPosition;
  };
}

export interface TutorialStepConfig {
  id: string;
  titleKey: string;
  bodyKey: string;
  requiresManualAck: boolean;
}

export interface TutorialDataConfig {
  firstCustomerDelayOnDay1Sec: number;
  steps: TutorialStepConfig[];
  equipmentIntros: Record<string, string>;
}

export interface PlayerColorConfig {
  id: string;
  hex: string;
  label: string;
  symbol: string;
}

export interface PlayerIdentityDataConfig {
  minNameLength: number;
  maxNameLength: number;
  colors: PlayerColorConfig[];
}

export interface ProfanityDataConfig {
  words: string[];
}

export interface CustomersDataConfig {
  spawner: CustomerSpawnerConfig;
  types: CustomerTypeConfig[];
}

