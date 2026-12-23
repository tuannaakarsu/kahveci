import {
  REGULARS_DATA,
  type RegularCustomerRecord,
} from "@kahveciniz/shared";
import type { CafeState } from "../schema/CafeState.js";

/**
 * N2f: Müdavim havuzu ve sadakat yöneticisi.
 * - Gerçek oyuncu isimleriyle çakışmayan uydurma Türkçe isimler seçer.
 * - Kayda yazılır ve eski kayıtlarda yoksa boş havuzla başlar.
 */
export class RegularSystem {
  private regulars: RegularCustomerRecord[] = [];
  private seq = 0;

  public loadRegulars(saved?: RegularCustomerRecord[]): void {
    if (!Array.isArray(saved)) {
      this.regulars = [];
      return;
    }
    this.regulars = saved
      .filter(
        (r): r is RegularCustomerRecord =>
          Boolean(r && typeof r.id === "string" && typeof r.name === "string"),
      )
      .slice(0, REGULARS_DATA.maxRegulars)
      .map((r) => ({
        ...r,
        loyaltyLevel: Math.max(1, Math.min(REGULARS_DATA.maxLoyalty, Math.round(r.loyaltyLevel || 1))),
        happyVisits: Math.max(0, Math.round(r.happyVisits || 0)),
      }));
    this.seq = this.regulars.length;
  }

  public exportRegulars(): RegularCustomerRecord[] {
    return this.regulars.map((r) => ({ ...r }));
  }

  /**
   * Müdavim dönüşü veya yeni müdavim kazanımı dener.
   * Aynı anda kafede olan bir müdavimi tekrar çağırmaz ve gerçek oyuncu isimlerini kullanmaz.
   */
  public tryPickRegularForSpawn(
    state: CafeState,
    unlockedRecipeIds: string[],
  ): RegularCustomerRecord | null {
    const activeRegularIds = new Set<string>();
    state.customers.forEach((c) => {
      if (c.regularId) activeRegularIds.add(c.regularId);
    });

    // 1) Mevcut müdavimlerden birini çağır
    const available = this.regulars.filter(
      (r) => !activeRegularIds.has(r.id) && unlockedRecipeIds.includes(r.favoriteRecipeId),
    );
    if (available.length > 0 && Math.random() < REGULARS_DATA.returningSpawnChance) {
      return available[Math.floor(Math.random() * available.length)] ?? null;
    }

    // 2) Havuzda yer varsa yeni bir müdavim oluştur
    if (
      this.regulars.length < REGULARS_DATA.maxRegulars &&
      unlockedRecipeIds.length > 0 &&
      Math.random() < REGULARS_DATA.newRegularChance
    ) {
      const name = this.pickUniqueNpcName(state);
      if (!name) return null;

      const fav =
        unlockedRecipeIds[Math.floor(Math.random() * unlockedRecipeIds.length)] ?? "filter_coffee";
      const shirts = ["#E07A5F", "#81B29A", "#6D597A", "#457B9D", "#D97706", "#52B788"];
      const hairs = ["#4A3525", "#2B2D42", "#6B4226", "#1F2937"];
      const accs = ["none", "glasses", "none", "none"];

      this.seq += 1;
      const rec: RegularCustomerRecord = {
        id: `reg-${this.seq}`,
        name,
        favoriteRecipeId: fav,
        loyaltyLevel: 1,
        happyVisits: 0,
        shirtColor: shirts[Math.floor(Math.random() * shirts.length)] ?? "#E07A5F",
        hairColor: hairs[Math.floor(Math.random() * hairs.length)] ?? "#4A3525",
        accessory: accs[Math.floor(Math.random() * accs.length)] ?? "none",
      };
      this.regulars.push(rec);
      return rec;
    }

    return null;
  }

  public recordVisit(regularId: string, mood: "happy" | "neutral" | "angry"): void {
    if (!regularId) return;
    const rec = this.regulars.find((r) => r.id === regularId);
    if (!rec) return;

    if (mood === "happy") {
      rec.happyVisits += 1;
      const targetLvl =
        1 + Math.floor(rec.happyVisits / Math.max(1, REGULARS_DATA.visitsPerLoyaltyLevel));
      rec.loyaltyLevel = Math.min(REGULARS_DATA.maxLoyalty, Math.max(rec.loyaltyLevel, targetLvl));
    }
  }

  public getTipBonus(loyaltyLevel: number): number {
    if (loyaltyLevel <= 0) return 0;
    return Math.min(REGULARS_DATA.maxLoyalty, loyaltyLevel) * REGULARS_DATA.tipBonusPerLevel;
  }

  public getPatienceBonusRatio(loyaltyLevel: number): number {
    if (loyaltyLevel <= 0) return 0;
    return Math.min(REGULARS_DATA.maxLoyalty, loyaltyLevel) * REGULARS_DATA.patienceBonusPerLevel;
  }

  private pickUniqueNpcName(state: CafeState): string | null {
    const used = new Set<string>();
    for (const r of this.regulars) {
      used.add(r.name.toLocaleLowerCase("tr-TR"));
    }
    // Gerçek oyuncu isimleriyle çakışmayı engelle
    state.players.forEach((p) => {
      if (p.name) used.add(p.name.trim().toLocaleLowerCase("tr-TR"));
    });

    const candidates = REGULARS_DATA.names.filter(
      (n) => !used.has(n.trim().toLocaleLowerCase("tr-TR")),
    );
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
  }
}

