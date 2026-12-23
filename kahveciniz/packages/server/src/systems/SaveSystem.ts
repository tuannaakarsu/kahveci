import fs from "node:fs";
import path from "node:path";
import {
  DECOR_BY_ID,
  DISHWARE_BY_ID,
  ECONOMY_DATA,
  EXPANSIONS_BY_ID,
  INGREDIENTS_DATA,
  STAFF_BY_ID,
  clampPriceMultiplier,
  type CafeSaveData,
  type DayStatsRecord,
  type RegularCustomerRecord,
  type SaveSummaryInfo,
} from "@kahveciniz/shared";
import {
  PlacedDecorState,
  StaffState,
  StationState,
  TableState,
  type CafeState,
} from "../schema/CafeState.js";

const SAVE_VERSION = 1;

const EQUIPMENT_SLOTS: Record<string, { tileX: number; tileY: number }> = {
  filter_brewer: { tileX: 6, tileY: 2 },
  turkish_stove: { tileX: 5, tileY: 2 },
  espresso_machine: { tileX: 7, tileY: 2 },
  chocolate_machine: { tileX: 4, tileY: 2 },
  ice_machine: { tileX: 8, tileY: 2 },
  pastry_case: { tileX: 3, tileY: 2 },
};

/**
 * Kafe ilerlemesini sunucu tarafında JSON olarak kaydeden ve geri yükleyen otoriter kayıt sistemi.
 */
export class SaveSystem {
  private readonly saveDir: string;

  constructor(baseDir = process.cwd()) {
    const envDir = process.env.SAVE_DIR?.trim();
    this.saveDir = envDir ? path.resolve(envDir) : path.resolve(baseDir, "saves");
  }

  private resolveSlotPath(slotId?: string): string {
    const cleaned = (slotId ?? "default").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    const safeId = cleaned.length > 0 ? cleaned : "default";
    return path.join(this.saveDir, `cafe_${safeId}.json`);
  }

  public getSaveSummary(slotId?: string): SaveSummaryInfo {
    const save = this.loadSave(slotId);
    if (!save) {
      return { exists: false };
    }
    return {
      exists: true,
      day: save.day,
      money: save.money,
      reputation: save.reputation,
      savedAt: save.savedAt,
    };
  }

  public buildSnapshot(
    state: CafeState,
    dayHistory?: DayStatsRecord[],
    regulars?: RegularCustomerRecord[],
  ): CafeSaveData {
    const inventory: Record<string, number> = {};
    state.inventory.forEach((val, key) => {
      inventory[key] = val;
    });

    const ownedDecorInventory: Record<string, number> = {};
    state.ownedDecorInventory.forEach((val, key) => {
      ownedDecorInventory[key] = val;
    });

    const placedDecor: CafeSaveData["placedDecor"] = [];
    state.placedDecor.forEach((item) => {
      placedDecor.push({
        decorId: item.decorId,
        tileX: item.tileX,
        tileY: item.tileY,
      });
    });

    const staffProfileIds: string[] = [];
    state.staff.forEach((npc) => {
      staffProfileIds.push(npc.profileId);
    });

    const priceMultipliers: Record<string, number> = {};
    state.priceMultipliers.forEach((val, key) => {
      if (Math.abs(val - 1) > 0.001) {
        priceMultipliers[key] = clampPriceMultiplier(val);
      }
    });

    return {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      money: state.money,
      reputation: state.reputation,
      day: state.day,
      level: state.level,
      completedDays: state.completedDays,
      unlockedEquipment: Array.from(state.unlockedEquipment).filter(
        (x): x is string => typeof x === "string",
      ),
      unlockedRecipes: Array.from(state.unlockedRecipes).filter(
        (x): x is string => typeof x === "string",
      ),
      inventory,
      placedDecor,
      ownedDecorInventory,
      unlockedExpansions: Array.from(state.unlockedExpansions).filter(
        (x): x is string => typeof x === "string",
      ),
      staffProfileIds,
      porcelainTier: state.porcelainTier,
      unlockedSkills: Array.from(state.unlockedSkills).filter(
        (x): x is string => typeof x === "string",
      ),
      unlockedPastrySources: Array.from(state.unlockedPastrySources).filter(
        (x): x is string => typeof x === "string",
      ),
      dayHistory: Array.isArray(dayHistory) ? dayHistory.slice(-14) : [],
      priceMultipliers,
      regulars: Array.isArray(regulars) ? regulars.slice(0, 12) : [],
      unpaidExpensesDebt: Math.max(0, Math.round(state.unpaidExpensesDebt)),
    };
  }

  public saveState(
    state: CafeState,
    slotId?: string,
    dayHistory?: DayStatsRecord[],
    regulars?: RegularCustomerRecord[],
  ): CafeSaveData | null {
    try {
      fs.mkdirSync(this.saveDir, { recursive: true });
      const payload = this.buildSnapshot(state, dayHistory, regulars);
      fs.writeFileSync(this.resolveSlotPath(slotId), JSON.stringify(payload, null, 2), "utf8");
      return payload;
    } catch (err) {
      console.error("[SaveSystem] Kayıt hatası:", err);
      return null;
    }
  }

  public validateClientSave(raw: unknown): CafeSaveData | null {
    if (!raw || typeof raw !== "object") return null;
    const parsed = raw as Partial<CafeSaveData>;
    if (
      typeof parsed.day !== "number" ||
      !Number.isFinite(parsed.day) ||
      typeof parsed.money !== "number" ||
      !Number.isFinite(parsed.money) ||
      typeof parsed.reputation !== "number" ||
      !Number.isFinite(parsed.reputation)
    ) {
      return null;
    }
    return {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
      money: Math.max(ECONOMY_DATA.softFail.debtLimit, Math.min(999999, Math.round(parsed.money))),
      reputation: Math.max(
        ECONOMY_DATA.reputation.minReputation,
        Math.min(ECONOMY_DATA.reputation.maxReputation, Math.round(parsed.reputation)),
      ),
      day: Math.max(1, Math.min(999, Math.round(parsed.day))),
      level: typeof parsed.level === "number" ? Math.max(1, Math.min(20, Math.round(parsed.level))) : 1,
      completedDays:
        typeof parsed.completedDays === "number"
          ? Math.max(0, Math.min(999, Math.round(parsed.completedDays)))
          : Math.max(0, Math.round(parsed.day) - 1),
      unlockedEquipment: Array.isArray(parsed.unlockedEquipment)
        ? parsed.unlockedEquipment.filter((x): x is string => typeof x === "string")
        : ["filter_brewer"],
      unlockedRecipes: Array.isArray(parsed.unlockedRecipes)
        ? parsed.unlockedRecipes.filter((x): x is string => typeof x === "string")
        : ["filter_coffee"],
      inventory: parsed.inventory && typeof parsed.inventory === "object" ? parsed.inventory : {},
      placedDecor: Array.isArray(parsed.placedDecor) ? parsed.placedDecor : [],
      ownedDecorInventory:
        parsed.ownedDecorInventory && typeof parsed.ownedDecorInventory === "object"
          ? parsed.ownedDecorInventory
          : {},
      unlockedExpansions: Array.isArray(parsed.unlockedExpansions)
        ? parsed.unlockedExpansions.filter((x): x is string => typeof x === "string")
        : [],
      staffProfileIds: Array.isArray(parsed.staffProfileIds)
        ? parsed.staffProfileIds.filter((x): x is string => typeof x === "string")
        : [],
      porcelainTier: typeof parsed.porcelainTier === "string" ? parsed.porcelainTier : "",
      unlockedSkills: Array.isArray(parsed.unlockedSkills)
        ? parsed.unlockedSkills.filter((x): x is string => typeof x === "string")
        : [],
      unlockedPastrySources: Array.isArray(parsed.unlockedPastrySources)
        ? parsed.unlockedPastrySources.filter((x): x is string => typeof x === "string")
        : [],
      // N2a: Eski kayıtlarda dayHistory yoksa boş dizi ile güvenle yüklenir
      dayHistory: Array.isArray(parsed.dayHistory)
        ? parsed.dayHistory
            .filter(
              (entry): entry is DayStatsRecord =>
                Boolean(entry && typeof entry === "object" && typeof entry.day === "number"),
            )
            .slice(-14)
        : [],
      priceMultipliers:
        parsed.priceMultipliers && typeof parsed.priceMultipliers === "object"
          ? Object.fromEntries(
              Object.entries(parsed.priceMultipliers)
                .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
                .map(([k, v]) => [k, clampPriceMultiplier(v as number)]),
            )
          : {},
      // N2f: Eski kayıtlarda regulars yoksa boş havuzla güvenle yüklenir
      regulars: Array.isArray(parsed.regulars)
        ? parsed.regulars
            .filter(
              (r): r is RegularCustomerRecord =>
                Boolean(r && typeof r === "object" && typeof r.id === "string" && typeof r.name === "string"),
            )
            .slice(0, 12)
        : [],
      unpaidExpensesDebt:
        typeof parsed.unpaidExpensesDebt === "number" && Number.isFinite(parsed.unpaidExpensesDebt)
          ? Math.max(0, Math.min(50000, Math.round(parsed.unpaidExpensesDebt)))
          : 0,
    };
  }

  public loadSave(slotId?: string): CafeSaveData | null {
    try {
      const filePath = this.resolveSlotPath(slotId);
      if (!fs.existsSync(filePath)) {
        return null;
      }
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      return this.validateClientSave(parsed);
    } catch {
      return null;
    }
  }

  public applySave(state: CafeState, save: CafeSaveData): void {
    state.money = save.money;
    state.reputation = save.reputation;
    state.day = Math.max(1, save.day);
    state.level = Math.max(1, save.level ?? 1);
    state.completedDays = Math.max(0, save.completedDays ?? Math.max(0, state.day - 1));
    state.lastDayLeveledUp = false;
    state.lastDayNewlyUnlocked.clear();
    state.dayDuration = ECONOMY_DATA.dayDurationSec;
    state.dayTimeRemaining = ECONOMY_DATA.dayDurationSec;
    state.phase = "open";
    state.windowCleanedToday = false;

    // Açık ekipmanlar & tezgah istasyonları
    state.unlockedEquipment.clear();
    state.stations.clear();
    const eqIds = save.unlockedEquipment.length > 0 ? save.unlockedEquipment : ["filter_brewer"];
    for (const eqId of eqIds) {
      state.unlockedEquipment.push(eqId);
      const slot = EQUIPMENT_SLOTS[eqId] ?? { tileX: 6, tileY: 2 };
      const station = new StationState();
      station.id = eqId === "filter_brewer" ? "station-filter-1" : `station-${eqId}`;
      station.equipmentId = eqId;
      station.tileX = slot.tileX;
      station.tileY = slot.tileY;
      station.status = "idle";
      state.stations.set(station.id, station);
    }

    // Açık tarifler
    state.unlockedRecipes.clear();
    const recIds = save.unlockedRecipes.length > 0 ? save.unlockedRecipes : ["filter_coffee"];
    for (const recId of recIds) {
      state.unlockedRecipes.push(recId);
    }

    // Stoklar
    state.inventory.clear();
    for (const item of INGREDIENTS_DATA.items) {
      const savedQty = save.inventory?.[item.id];
      state.inventory.set(item.id, typeof savedQty === "number" ? savedQty : item.startingStock);
    }

    // Genişletmeler ve masalar (R2: eski restroom/kitchen kayıtlarını yoksay)
    state.unlockedExpansions.clear();
    for (const expId of save.unlockedExpansions ?? []) {
      const exp = EXPANSIONS_BY_ID[expId];
      if (!exp) {
        continue;
      }
      state.unlockedExpansions.push(expId);
      if (exp.kind === "table" && exp.table && !state.tables.has(exp.table.id)) {
        const table = new TableState();
        table.id = exp.table.id;
        table.tileX = exp.table.tileX;
        table.tileY = exp.table.tileY;
        table.seats = exp.table.seats;
        state.tables.set(table.id, table);
      }
    }

    // Dekor çantası ve yerleştirilmiş dekorlar
    state.ownedDecorInventory.clear();
    for (const [decorId, count] of Object.entries(save.ownedDecorInventory ?? {})) {
      if (count > 0) {
        state.ownedDecorInventory.set(decorId, count);
      }
    }

    state.placedDecor.clear();
    let score = 0;
    (save.placedDecor ?? []).forEach((entry, idx) => {
      const cfg = DECOR_BY_ID[entry.decorId];
      if (!cfg) {
        return;
      }
      const placed = new PlacedDecorState();
      placed.id = `decor-saved-${idx + 1}`;
      placed.decorId = entry.decorId;
      placed.tileX = entry.tileX;
      placed.tileY = entry.tileY;
      state.placedDecor.set(placed.id, placed);
      score += cfg.decorScore;
    });
    state.decorScore = score;

    // NPC çalışanlar
    state.staff.clear();
    (save.staffProfileIds ?? []).forEach((profileId, idx) => {
      const cfg = STAFF_BY_ID[profileId];
      if (!cfg) {
        return;
      }
      const npc = new StaffState();
      npc.id = `staff-saved-${idx + 1}`;
      npc.profileId = cfg.id;
      npc.nameKey = cfg.nameKey;
      npc.role = cfg.role;
      npc.dailyWage = cfg.dailyWage;
      npc.shirtColor = cfg.shirtColor;
      npc.working = false;
      state.staff.set(npc.id, npc);
    });

    // Porselen seti
    if (save.porcelainTier && DISHWARE_BY_ID[save.porcelainTier]) {
      const tier = DISHWARE_BY_ID[save.porcelainTier];
      if (tier) {
        state.porcelainTier = tier.id;
        state.maxPorcelain = tier.capacity;
        state.cleanPorcelain = tier.capacity;
      }
    }

    // Açık beceriler (Latte Art / Türk Kahvesi Köpük)
    state.unlockedSkills.clear();
    for (const skillId of save.unlockedSkills ?? []) {
      state.unlockedSkills.push(skillId);
    }

    // Tatlı tedarik kaynakları
    if (save.unlockedPastrySources && save.unlockedPastrySources.length > 0) {
      state.unlockedPastrySources.clear();
      for (const srcId of save.unlockedPastrySources) {
        state.unlockedPastrySources.push(srcId);
      }
    }

    // N2b: Tarif fiyat çarpanları (eski kayıtlarda yoksa varsayılan %100)
    state.priceMultipliers.clear();
    for (const [recId, mult] of Object.entries(save.priceMultipliers ?? {})) {
      if (typeof mult === "number" && Number.isFinite(mult)) {
        state.priceMultipliers.set(recId, clampPriceMultiplier(mult));
      }
    }

    // N2g: Ertelenmiş gider borcu (eski kayıtlarda yoksa 0)
    state.unpaidExpensesDebt = Math.max(0, Math.round(save.unpaidExpensesDebt ?? 0));
  }
}

export const saveSystem = new SaveSystem();

