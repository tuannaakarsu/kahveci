import {
  CUSTOMER_TYPES_BY_ID,
  REVIEWS_DATA,
  t,
  type ReviewMood,
  type ReviewRecord,
} from "@kahveciniz/shared";
import { ReviewEntryState, type CafeState } from "../schema/CafeState.js";

export interface RecordReviewParams {
  customerTypeId: string;
  recipeId: string;
  mood: ReviewMood;
  priceMultiplier: number;
  authorName?: string;
  isCritic?: boolean;
}

/**
 * N2c: Müşteri ayrılırken memnuniyetine ve fiyat algısına göre Türkçe kısa yorum üreten sunucu sistemi.
 * Günlük en fazla `REVIEWS_DATA.maxDailyReviews` yorum tutar; eleştirmen yorumları önceliklidir.
 */
export class ReviewSystem {
  public resetDaily(state: CafeState): void {
    state.dailyReviews.clear();
  }

  public recordReview(state: CafeState, params: RecordReviewParams): void {
    const isCritic = Boolean(params.isCritic || params.customerTypeId === "critic");
    const drinkName = t(`recipe.${params.recipeId}`);
    const typeCfg = CUSTOMER_TYPES_BY_ID[params.customerTypeId];
    const author =
      params.authorName && params.authorName.trim().length > 0
        ? params.authorName.trim()
        : typeCfg
          ? t(typeCfg.nameKey)
          : t("customer.regular");

    const pool = this.pickTemplatePool(params.mood, params.priceMultiplier, isCritic);
    const tpl = pool[Math.floor(Math.random() * pool.length)] ?? "{drink} fena değildi.";
    const text = tpl.replace("{drink}", drinkName).replace("{author}", author);

    const stars = this.computeStarsForReview(params.mood, params.priceMultiplier);

    const entry = new ReviewEntryState();
    entry.author = author;
    entry.text = text;
    entry.stars = stars;
    entry.mood = params.mood;
    entry.isCritic = isCritic;

    const maxCount = REVIEWS_DATA.maxDailyReviews;
    if (state.dailyReviews.length < maxCount) {
      state.dailyReviews.push(entry);
      return;
    }

    // Kapasite doluysa eleştirmen yorumu her zaman sıradan bir yorumun yerine geçer
    if (isCritic) {
      const idx = state.dailyReviews.findIndex((r) => !r.isCritic);
      if (idx >= 0) {
        state.dailyReviews.splice(idx, 1);
        state.dailyReviews.push(entry);
      }
      return;
    }

    // Sıradan müşteri: %35 şansla en eski sıradan yorumu tazele (gün sonu çeşitliliği)
    if (Math.random() < 0.35) {
      const idx = state.dailyReviews.findIndex((r) => !r.isCritic);
      if (idx >= 0) {
        state.dailyReviews.splice(idx, 1);
        state.dailyReviews.push(entry);
      }
    }
  }

  public exportDaily(state: CafeState): ReviewRecord[] {
    const list: ReviewRecord[] = [];
    for (const r of state.dailyReviews) {
      list.push({
        author: r.author,
        text: r.text,
        stars: r.stars,
        mood: (r.mood === "happy" || r.mood === "angry" ? r.mood : "neutral") as ReviewMood,
        isCritic: r.isCritic,
      });
    }
    // Eleştirmen yorumlarını en üstte göster
    list.sort((a, b) => Number(Boolean(b.isCritic)) - Number(Boolean(a.isCritic)));
    return list;
  }

  private pickTemplatePool(mood: ReviewMood, priceMult: number, isCritic: boolean): string[] {
    const tpls = REVIEWS_DATA.templates;
    if (isCritic) {
      return mood === "angry" ? tpls.critic_angry : tpls.critic_happy;
    }
    if (mood === "angry") {
      return tpls.angry;
    }
    if (priceMult >= 1.25 && Math.random() < 0.55) {
      return tpls.price_high;
    }
    if (priceMult <= 0.9 && mood === "happy" && Math.random() < 0.55) {
      return tpls.price_good;
    }
    return mood === "happy" ? tpls.happy : tpls.neutral;
  }

  private computeStarsForReview(mood: ReviewMood, priceMult: number): number {
    if (mood === "angry") return Math.random() < 0.5 ? 1 : 2;
    if (mood === "neutral") return priceMult >= 1.25 ? 3 : Math.random() < 0.5 ? 3 : 4;
    return priceMult >= 1.3 ? 4 : 5;
  }
}

