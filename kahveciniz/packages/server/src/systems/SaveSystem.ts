import fs from "node:fs";
import path from "node:path";
import {
  DECOR_BY_ID,
  DISHWARE_BY_ID,
  ECONOMY_DATA,
  EXPANSIONS_BY_ID,
  INGREDIENTS_DATA,
  STAFF_BY_ID,
  type CafeSaveData,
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
  private readonly saveFilePath: string;

  constructor(baseDir = process.cwd()) {
    const envDir = process.env.SAVE_DIR?.trim();
    this.saveDir = envDir ? path.resolve(envDir) : path.resolve(baseDir, "saves");
    this.saveFilePath = path.join(this.saveDir, "default_cafe.json");
  }

  public getSaveSummary(): SaveSummaryInfo {
    const save = this.loadSave();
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

  public saveState(state: CafeState): boolean {
    try {
      fs.mkdirSync(this.saveDir, { recursive: true });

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

      const payload: CafeSaveData = {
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
      };

      fs.writeFileSync(this.saveFilePath, JSON.stringify(payload, null, 2), "utf8");
      return true;
    } catch (err) {
      console.error("[SaveSystem] Kayıt hatası:", err);
      return false;
    }
  }

  public loadSave(): CafeSaveData | null {
    try {
      if (!fs.existsSync(this.saveFilePath)) {
        return null;
      }
      const raw = fs.readFileSync(this.saveFilePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<CafeSaveData>;
      if (typeof parsed.day !== "number" || typeof parsed.money !== "number") {
        return null;
      }
      return parsed as CafeSaveData;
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

    // Genişletmeler ve masalar
    state.unlockedExpansions.clear();
    for (const expId of save.unlockedExpansions ?? []) {
      state.unlockedExpansions.push(expId);
      const exp = EXPANSIONS_BY_ID[expId];
      if (exp?.kind === "table" && exp.table && !state.tables.has(exp.table.id)) {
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
  }
}

export const saveSystem = new SaveSystem();

