import { ECONOMY_DATA, TUTORIAL_DATA, t } from "@kahveciniz/shared";
import type { SyncedCafeState } from "../network/NetworkClient.js";

const TUTORIAL_DONE_KEY = "kahveciniz_tutorial_done";
const SEEN_EQ_INTROS_KEY = "kahveciniz_seen_eq_intros";
const SEEN_FEAT_INTROS_KEY = "kahveciniz_seen_feat_intros";

export interface TutorialPrompt {
  kind: "step" | "equipment_intro" | "feature_intro";
  key: string;
  badge: string;
  title: string;
  body: string;
  showAckButton: boolean;
  ackLabel: string;
  showSkipButton: boolean;
}

interface QueuedIntro {
  kind: "equipment_intro" | "feature_intro";
  id: string;
}

/**
 * N1a + N2: Gün 1 adım adım eğitim yöneticisi ve kuyruklu tanıtım balonları.
 * - Ekipman ve yeni N2 sistem tanıtımları kuyruğa girer, sırayla tek tek gösterilir.
 * - Atlanabilir ve Ayarlar'dan (`resetTutorial`) tekrar açılabilir.
 */
class TutorialManager {
  private done: boolean;
  private stepIndex = 0;
  private seenEquipmentIntros: Set<string>;
  private seenFeatureIntros: Set<string>;
  private introQueue: QueuedIntro[] = [];

  constructor() {
    this.done = this.readDoneFlag();
    this.seenEquipmentIntros = this.readStringSet(SEEN_EQ_INTROS_KEY);
    this.seenFeatureIntros = this.readStringSet(SEEN_FEAT_INTROS_KEY);
  }

  public isDone(): boolean {
    return this.done;
  }

  public resetTutorial(): void {
    this.done = false;
    this.stepIndex = 0;
    this.introQueue = [];
    this.seenFeatureIntros.clear();
    this.saveStringSet(SEEN_FEAT_INTROS_KEY, this.seenFeatureIntros);
    try {
      window.localStorage.setItem(TUTORIAL_DONE_KEY, "false");
    } catch {
      // Depolama erişilemezse bellekte devam et
    }
  }

  public skipTutorial(): void {
    this.done = true;
    try {
      window.localStorage.setItem(TUTORIAL_DONE_KEY, "true");
    } catch {
      // Yoksay
    }
  }

  /** Yeni bir N2 sistem tanıtımını (daha önce görülmediyse) kuyruğa ekler. */
  public enqueueFeatureIntro(featureId: string): void {
    if (this.seenFeatureIntros.has(featureId)) return;
    if (!TUTORIAL_DATA.featureIntros || !(featureId in TUTORIAL_DATA.featureIntros)) return;
    const alreadyQueued = this.introQueue.some(
      (q) => q.kind === "feature_intro" && q.id === featureId,
    );
    if (!alreadyQueued) {
      this.introQueue.push({ kind: "feature_intro", id: featureId });
    }
  }

  public acknowledgeCurrent(): void {
    const head = this.introQueue[0];
    if (head) {
      this.introQueue.shift();
      if (head.kind === "equipment_intro") {
        this.seenEquipmentIntros.add(head.id);
        this.saveStringSet(SEEN_EQ_INTROS_KEY, this.seenEquipmentIntros);
      } else {
        this.seenFeatureIntros.add(head.id);
        this.saveStringSet(SEEN_FEAT_INTROS_KEY, this.seenFeatureIntros);
      }
      return;
    }

    if (!this.done) {
      this.stepIndex += 1;
      if (this.stepIndex >= TUTORIAL_DATA.steps.length) {
        this.skipTutorial();
      }
    }
  }

  public evaluate(
    state: SyncedCafeState,
    mySessionId: string,
    isBackFacing: boolean,
  ): TutorialPrompt | null {
    if (state.phase !== "open") {
      return null;
    }

    // Açılan ekipmanları sırayla kuyruğa ekle
    for (const eqId of state.unlockedEquipment) {
      if (eqId in TUTORIAL_DATA.equipmentIntros && !this.seenEquipmentIntros.has(eqId)) {
        const queued = this.introQueue.some(
          (q) => q.kind === "equipment_intro" && q.id === eqId,
        );
        if (!queued) {
          this.introQueue.push({ kind: "equipment_intro", id: eqId });
        }
      }
    }

    // N2a: İlk gün tamamlanıp geçmiş oluşunca istatistik ve yorum tanıtımlarını kuyruğa ekle
    const hasHistory = Array.from(state.dayHistory ?? []).length > 0;
    if (hasHistory) {
      this.enqueueFeatureIntro("stats_intro");
      this.enqueueFeatureIntro("reviews_intro");
    }

    // N2b: Seviye 2'ye ulaşınca fiyat belirleme tanıtımını kuyruğa ekle
    if (state.level >= ECONOMY_DATA.pricing.unlockLevel) {
      this.enqueueFeatureIntro("pricing_intro");
    }

    // N2d: Gün hedefleri tanıtımı (eğitim bittiyse veya ilk servis yapıldıysa kuyruğa girer)
    const hasGoals = Array.from(state.dailyGoals ?? []).length > 0;
    if (hasGoals && (this.done || state.dailyServed >= 1)) {
      this.enqueueFeatureIntro("goals_intro");
    }

    // N2e: Hava durumu & günlük olaylar tanıtımı (Gün 2+ veya güneşli dışına çıkınca kuyruğa girer)
    if (state.day >= 2 || state.weatherId !== "sunny" || state.activeEventId !== "") {
      this.enqueueFeatureIntro("weather_events_intro");
    }

    // N2f: İlk müdavim veya özel müşteri (Eleştirmen/VIP) kafeye geldiğinde tanıtım balonunu kuyruğa ekle
    let hasRegularOrSpecial = false;
    state.customers.forEach((c) => {
      if (c.regularId || c.isSpecial) hasRegularOrSpecial = true;
    });
    if (hasRegularOrSpecial) {
      this.enqueueFeatureIntro("regulars_special_intro");
    }

    // N2g: Temizlik (L3) ve Sabit Giderler (L4) tanıtımları kuyruğa eklenir
    if (state.level >= ECONOMY_DATA.cleaning.unlockLevel) {
      this.enqueueFeatureIntro("cleaning_intro");
    }
    if (state.level >= ECONOMY_DATA.fixedExpenses.unlockLevel) {
      this.enqueueFeatureIntro("expenses_intro");
    }

    // 1) Öncelik: Kuyruktaki tanıtım balonları (sırayla tek tek gösterilir)
    const activeIntro = this.introQueue[0];
    if (activeIntro) {
      if (activeIntro.kind === "equipment_intro") {
        const bodyKey = TUTORIAL_DATA.equipmentIntros[activeIntro.id] ?? "";
        return {
          kind: "equipment_intro",
          key: `eq:${activeIntro.id}`,
          badge: t("hud.level", { level: state.level }),
          title: t("tutorial.newEquipmentTitle", {
            name: t(`equipment.${activeIntro.id}`),
          }),
          body: t(bodyKey),
          showAckButton: true,
          ackLabel: t("tutorial.ack"),
          showSkipButton: false,
        };
      }

      const featCfg = TUTORIAL_DATA.featureIntros?.[activeIntro.id];
      if (featCfg) {
        return {
          kind: "feature_intro",
          key: `feat:${activeIntro.id}`,
          badge: t("hud.level", { level: state.level }),
          title: t(featCfg.titleKey),
          body: t(featCfg.bodyKey),
          showAckButton: true,
          ackLabel: t("tutorial.ack"),
          showSkipButton: false,
        };
      }
      this.introQueue.shift();
    }

    // 2) Gün 1 adım adım eğitim
    if (this.done) {
      return null;
    }

    this.advanceStepsFromState(state, mySessionId, isBackFacing);
    if (this.done) {
      return null;
    }

    const step = TUTORIAL_DATA.steps[this.stepIndex];
    if (!step) {
      this.skipTutorial();
      return null;
    }

    const isLast = this.stepIndex === TUTORIAL_DATA.steps.length - 1;
    return {
      kind: "step",
      key: `step:${step.id}`,
      badge: t("tutorial.badge", {
        cur: this.stepIndex + 1,
        total: TUTORIAL_DATA.steps.length,
      }),
      title: t(step.titleKey),
      body: t(step.bodyKey),
      showAckButton: step.requiresManualAck,
      ackLabel: isLast ? t("tutorial.finish") : t("tutorial.ack"),
      showSkipButton: true,
    };
  }

  private advanceStepsFromState(
    state: SyncedCafeState,
    mySessionId: string,
    isBackFacing: boolean,
  ): void {
    const me = state.players.get(mySessionId);
    const ordersCount = Array.from(state.orders).length;
    let hasWaitingCustomer = false;
    state.customers.forEach((c) => {
      if (c.state === "waiting_order") hasWaitingCustomer = true;
    });

    let hasActiveBrew = false;
    state.stations.forEach((st) => {
      if (st.status === "brewing" || st.status === "ready") hasActiveBrew = true;
    });

    const holdingSomething = Boolean(me && me.holdingRecipeId !== "");

    while (!this.done && this.stepIndex < TUTORIAL_DATA.steps.length) {
      const step = TUTORIAL_DATA.steps[this.stepIndex];
      if (!step) break;

      if (
        step.id === "take_order" &&
        (ordersCount > 0 || hasWaitingCustomer || state.dailyServed > 0)
      ) {
        this.stepIndex += 1;
        continue;
      }
      if (
        step.id === "brew_drink" &&
        (hasActiveBrew || holdingSomething || state.dailyServed > 0)
      ) {
        this.stepIndex += 1;
        continue;
      }
      if (step.id === "serve_customer" && state.dailyServed > 0) {
        this.stepIndex += 1;
        continue;
      }
      if (step.id === "trash_info" && state.dailyWasteCount > 0) {
        this.stepIndex += 1;
        continue;
      }
      if (step.id === "storage_info" && isBackFacing) {
        this.stepIndex += 1;
        continue;
      }
      break;
    }

    if (this.stepIndex >= TUTORIAL_DATA.steps.length) {
      this.skipTutorial();
    }
  }

  private readDoneFlag(): boolean {
    try {
      return window.localStorage.getItem(TUTORIAL_DONE_KEY) === "true";
    } catch {
      return false;
    }
  }

  private readStringSet(storageKey: string): Set<string> {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((x): x is string => typeof x === "string"))
        : new Set();
    } catch {
      return new Set();
    }
  }

  private saveStringSet(storageKey: string, values: Set<string>): void {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(Array.from(values)));
    } catch {
      // Yoksay
    }
  }
}

export const tutorialManager = new TutorialManager();
