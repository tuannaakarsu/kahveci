import {
  DISHWARE_BY_ID,
  EQUIPMENT_BY_ID,
  LEVELS_DATA,
  MINIGAME_SKILLS_BY_ID,
  PASTRY_SOURCES_BY_ID,
  RECIPES_BY_ID,
  STAFF_BY_ID,
  type LevelConfig,
} from "@kahveciniz/shared";
import { StationState, type CafeState } from "../schema/CafeState.js";
import type { DishwareSystem } from "./DishwareSystem.js";
import { EQUIPMENT_COUNTER_SLOTS } from "./ProgressionSystem.js";

export interface LevelProgressInfo {
  nextLevelNumber: number | null;
  nextLevelMissingDays: number;
  nextLevelMissingRep: number;
}

export interface DayEndLevelResult extends LevelProgressInfo {
  leveledUp: boolean;
  newlyUnlockedKeys: string[];
}

/**
 * R1: Seviye tabanlı ilerleme sistemi (`levels.json`).
 * - Seviye tamamlanan gün + minimum itibar koşullarıyla yükselir.
 * - Açılan ekipman, tarif, beceri, tatlı kaynağı ve ücretsiz porselen seti otomatik verilir.
 * - Çok oyunculuda seviye kafe genelidir ve tüm oyunculara senkronize edilir.
 */
export class LevelSystem {
  public applyUnlocksUpToLevel(
    state: CafeState,
    targetLevel: number,
    dishware: DishwareSystem,
  ): string[] {
    const newlyUnlockedKeys: string[] = [];

    for (const lvlCfg of LEVELS_DATA) {
      if (lvlCfg.level > targetLevel) {
        continue;
      }
      const u = lvlCfg.unlocks;

      for (const eqId of u.equipment) {
        if (!state.unlockedEquipment.includes(eqId)) {
          state.unlockedEquipment.push(eqId);
          this.ensureStationForEquipment(state, eqId);
          const cfg = EQUIPMENT_BY_ID[eqId];
          if (cfg) newlyUnlockedKeys.push(cfg.nameKey);
        } else {
          this.ensureStationForEquipment(state, eqId);
        }
      }

      for (const recId of u.recipes) {
        if (!state.unlockedRecipes.includes(recId)) {
          state.unlockedRecipes.push(recId);
          const cfg = RECIPES_BY_ID[recId];
          if (cfg) newlyUnlockedKeys.push(cfg.nameKey);
        }
      }

      for (const skillId of u.skills) {
        if (!state.unlockedSkills.includes(skillId)) {
          state.unlockedSkills.push(skillId);
          const cfg = MINIGAME_SKILLS_BY_ID[skillId];
          if (cfg) newlyUnlockedKeys.push(cfg.nameKey);
        }
      }

      for (const srcId of u.pastrySources) {
        if (!state.unlockedPastrySources.includes(srcId)) {
          state.unlockedPastrySources.push(srcId);
          const cfg = PASTRY_SOURCES_BY_ID[srcId];
          if (cfg) newlyUnlockedKeys.push(cfg.nameKey);
          if (srcId === "shop_ready") {
            // Pasta vitrini ilk açıldığında vitrine 2 taze kruvasan hediye koy
            const slot = state.pastryDisplay.get("croissant");
            if (slot && slot.freshCount === 0) {
              slot.freshCount = 2;
            }
          }
        }
      }

      for (const tierId of u.porcelainTiers) {
        const tierCfg = DISHWARE_BY_ID[tierId];
        if (!tierCfg) continue;
        if (tierCfg.price === 0 && state.porcelainTier === "") {
          dishware.grantFreeTier(state, tierId);
          newlyUnlockedKeys.push(tierCfg.nameKey);
        } else if (tierCfg.price > 0 && lvlCfg.level === targetLevel) {
          // Üst fincan seti artık mağazada satın alınabilir oldu
          newlyUnlockedKeys.push(tierCfg.nameKey);
        }
      }

      for (const staffId of u.staffProfiles) {
        if (lvlCfg.level === targetLevel) {
          const cfg = STAFF_BY_ID[staffId];
          if (cfg) newlyUnlockedKeys.push(cfg.nameKey);
        }
      }
    }

    return newlyUnlockedKeys;
  }

  public evaluateDayEndLevelUp(
    state: CafeState,
    dishware: DishwareSystem,
  ): DayEndLevelResult {
    state.completedDays += 1;
    state.lastDayLeveledUp = false;
    state.lastDayNewlyUnlocked.clear();

    let leveledUp = false;
    const allNewKeys: string[] = [];

    while (true) {
      const nextCfg = this.getNextLevelConfig(state.level);
      if (!nextCfg) {
        break;
      }
      if (
        state.completedDays >= nextCfg.requiredCompletedDays &&
        state.reputation >= nextCfg.minReputation
      ) {
        state.level = nextCfg.level;
        leveledUp = true;
        const keys = this.applyUnlocksUpToLevel(state, state.level, dishware);
        for (const k of keys) {
          if (!allNewKeys.includes(k)) {
            allNewKeys.push(k);
          }
        }
      } else {
        break;
      }
    }

    state.lastDayLeveledUp = leveledUp;
    for (const k of allNewKeys) {
      state.lastDayNewlyUnlocked.push(k);
    }

    const progress = this.getNextLevelProgress(state);
    return {
      leveledUp,
      newlyUnlockedKeys: allNewKeys,
      ...progress,
    };
  }

  public getNextLevelProgress(state: CafeState): LevelProgressInfo {
    const nextCfg = this.getNextLevelConfig(state.level);
    if (!nextCfg) {
      return {
        nextLevelNumber: null,
        nextLevelMissingDays: 0,
        nextLevelMissingRep: 0,
      };
    }
    return {
      nextLevelNumber: nextCfg.level,
      nextLevelMissingDays: Math.max(0, nextCfg.requiredCompletedDays - state.completedDays),
      nextLevelMissingRep: Math.max(0, nextCfg.minReputation - state.reputation),
    };
  }

  private getNextLevelConfig(currentLevel: number): LevelConfig | undefined {
    return LEVELS_DATA.find((l) => l.level === currentLevel + 1);
  }

  private ensureStationForEquipment(state: CafeState, equipmentId: string): void {
    for (const s of state.stations.values()) {
      if (s.equipmentId === equipmentId) {
        return;
      }
    }
    const slot = EQUIPMENT_COUNTER_SLOTS[equipmentId] ?? { tileX: 6, tileY: 2 };
    const station = new StationState();
    station.id = equipmentId === "filter_brewer" ? "station-filter-1" : `station-${equipmentId}`;
    station.equipmentId = equipmentId;
    station.tileX = slot.tileX;
    station.tileY = slot.tileY;
    station.status = "idle";
    state.stations.set(station.id, station);
  }
}

