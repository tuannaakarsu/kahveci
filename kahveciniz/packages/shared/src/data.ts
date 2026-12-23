import economyJson from "../data/economy.json" with { type: "json" };
import equipmentJson from "../data/equipment.json" with { type: "json" };
import recipesJson from "../data/recipes.json" with { type: "json" };
import customersJson from "../data/customers.json" with { type: "json" };
import bubblesJson from "../data/bubbles.json" with { type: "json" };
import ingredientsJson from "../data/ingredients.json" with { type: "json" };
import decorJson from "../data/decor.json" with { type: "json" };
import expansionsJson from "../data/expansions.json" with { type: "json" };
import staffJson from "../data/staff.json" with { type: "json" };
import dishwareJson from "../data/dishware.json" with { type: "json" };
import minigamesJson from "../data/minigames.json" with { type: "json" };
import pastriesJson from "../data/pastries.json" with { type: "json" };
import levelsJson from "../data/levels.json" with { type: "json" };
import viewLayoutJson from "../data/viewLayout.json" with { type: "json" };
import tutorialJson from "../data/tutorial.json" with { type: "json" };
import playerIdentityJson from "../data/playerIdentity.json" with { type: "json" };
import profanityJson from "../data/profanity.json" with { type: "json" };
import reviewsJson from "../data/reviews.json" with { type: "json" };
import goalsJson from "../data/goals.json" with { type: "json" };
import eventsJson from "../data/events.json" with { type: "json" };
import regularsJson from "../data/regulars.json" with { type: "json" };
import type {
  BubblesDataConfig,
  CustomersDataConfig,
  DecorConfig,
  DishwareDataConfig,
  DishwareTierConfig,
  EconomyConfig,
  EquipmentConfig,
  EventsDataConfig,
  ExpansionConfig,
  GoalsDataConfig,
  IngredientsDataConfig,
  LevelConfig,
  MinigamesDataConfig,
  MinigameSkillConfig,
  PastriesDataConfig,
  PastryItemConfig,
  PastrySupplySourceConfig,
  PlayerIdentityDataConfig,
  ProfanityDataConfig,
  RecipeConfig,
  RegularsDataConfig,
  ReviewsDataConfig,
  StaffDataConfig,
  StaffProfileConfig,
  TutorialDataConfig,
  ViewLayoutConfig,
} from "./types/data.js";

export const ECONOMY_DATA: EconomyConfig = economyJson as EconomyConfig;
export const EQUIPMENT_DATA: EquipmentConfig[] = equipmentJson as EquipmentConfig[];
export const RECIPES_DATA: RecipeConfig[] = recipesJson as unknown as RecipeConfig[];
export const CUSTOMERS_DATA: CustomersDataConfig = customersJson as CustomersDataConfig;
export const BUBBLES_DATA: BubblesDataConfig = bubblesJson as BubblesDataConfig;
export const INGREDIENTS_DATA: IngredientsDataConfig = ingredientsJson as IngredientsDataConfig;
export const DECOR_DATA: DecorConfig[] = decorJson as DecorConfig[];
export const EXPANSIONS_DATA: ExpansionConfig[] = expansionsJson as unknown as ExpansionConfig[];
export const STAFF_DATA: StaffDataConfig = staffJson as StaffDataConfig;
export const DISHWARE_DATA: DishwareDataConfig = dishwareJson as DishwareDataConfig;
export const MINIGAMES_DATA: MinigamesDataConfig = minigamesJson as MinigamesDataConfig;
export const PASTRIES_DATA: PastriesDataConfig = pastriesJson as PastriesDataConfig;
export const LEVELS_DATA: LevelConfig[] = levelsJson as LevelConfig[];
export const VIEW_LAYOUT_DATA: ViewLayoutConfig = viewLayoutJson as ViewLayoutConfig;
export const TUTORIAL_DATA: TutorialDataConfig = tutorialJson as TutorialDataConfig;
export const PLAYER_IDENTITY_DATA: PlayerIdentityDataConfig =
  playerIdentityJson as PlayerIdentityDataConfig;
export const PROFANITY_DATA: ProfanityDataConfig = profanityJson as ProfanityDataConfig;
export const REVIEWS_DATA: ReviewsDataConfig = reviewsJson as ReviewsDataConfig;
export const GOALS_DATA: GoalsDataConfig = goalsJson as GoalsDataConfig;
export const EVENTS_DATA: EventsDataConfig = eventsJson as EventsDataConfig;
export const REGULARS_DATA: RegularsDataConfig = regularsJson as RegularsDataConfig;

export const EQUIPMENT_BY_ID: Record<string, EquipmentConfig> = Object.fromEntries(
  EQUIPMENT_DATA.map((item) => [item.id, item]),
);

export const RECIPES_BY_ID: Record<string, RecipeConfig> = Object.fromEntries(
  RECIPES_DATA.map((item) => [item.id, item]),
);

export const CUSTOMER_TYPES_BY_ID = Object.fromEntries(
  CUSTOMERS_DATA.types.map((item) => [item.id, item]),
);

export const INGREDIENTS_BY_ID = Object.fromEntries(
  INGREDIENTS_DATA.items.map((item) => [item.id, item]),
);

export const DECOR_BY_ID: Record<string, DecorConfig> = Object.fromEntries(
  DECOR_DATA.map((item) => [item.id, item]),
);

export const EXPANSIONS_BY_ID: Record<string, ExpansionConfig> = Object.fromEntries(
  EXPANSIONS_DATA.map((item) => [item.id, item]),
);

export const STAFF_BY_ID: Record<string, StaffProfileConfig> = Object.fromEntries(
  STAFF_DATA.profiles.map((item) => [item.id, item]),
);

export const DISHWARE_BY_ID: Record<string, DishwareTierConfig> = Object.fromEntries(
  DISHWARE_DATA.tiers.map((item) => [item.id, item]),
);

export const MINIGAME_SKILLS_BY_ID: Record<string, MinigameSkillConfig> = Object.fromEntries(
  MINIGAMES_DATA.skills.map((item) => [item.id, item]),
);

export const PASTRIES_BY_ID: Record<string, PastryItemConfig> = Object.fromEntries(
  PASTRIES_DATA.items.map((item) => [item.id, item]),
);

export const PASTRY_SOURCES_BY_ID: Record<string, PastrySupplySourceConfig> = Object.fromEntries(
  PASTRIES_DATA.supplySources.map((item) => [item.id, item]),
);

export const LEVELS_BY_NUMBER: Record<number, LevelConfig> = Object.fromEntries(
  LEVELS_DATA.map((item) => [item.level, item]),
);

export const WEATHERS_BY_ID = Object.fromEntries(
  EVENTS_DATA.weathers.map((item) => [item.id, item]),
);

export const DAILY_EVENTS_BY_ID = Object.fromEntries(
  EVENTS_DATA.events.map((item) => [item.id, item]),
);

