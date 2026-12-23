import { TUTORIAL_DATA, t } from "@kahveciniz/shared";
import type { SyncedCafeState } from "../network/NetworkClient.js";

const TUTORIAL_DONE_KEY = "kahveciniz_tutorial_done";
const SEEN_EQ_INTROS_KEY = "kahveciniz_seen_eq_intros";

export interface TutorialPrompt {
  kind: "step" | "equipment_intro";
  key: string;
  badge: string;
  title: string;
  body: string;
  showAckButton: boolean;
  ackLabel: string;
  showSkipButton: boolean;
}

/**
 * N1a: Gün 1 adım adım eğitim yöneticisi ve yeni seviyede açılan ekipman tanıtım balonları.
 * - Tüm metinler ve adımlar `tutorial.json` + `tr.ts` üzerinden gelir.
 * - Atlanabilir ve Ayarlar'dan (`resetTutorial`) tekrar açılabilir.
 */
class TutorialManager {
  private done: boolean;
  private stepIndex = 0;
  private seenEquipmentIntros: Set<string>;
  private activeEquipmentIntroId: string | null = null;

  constructor() {
    this.done = this.readDoneFlag();
    this.seenEquipmentIntros = this.readSeenEquipment();
  }

  public isDone(): boolean {
    return this.done;
  }

  public resetTutorial(): void {
    this.done = false;
    this.stepIndex = 0;
    this.activeEquipmentIntroId = null;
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

  public acknowledgeCurrent(): void {
    if (this.activeEquipmentIntroId) {
      this.seenEquipmentIntros.add(this.activeEquipmentIntroId);
      this.saveSeenEquipment();
      this.activeEquipmentIntroId = null;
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

    // 1) Öncelik: Yeni seviyede açılan ekipman için tek seferlik kısa tanıtım balonu
    if (!this.activeEquipmentIntroId) {
      for (const eqId of state.unlockedEquipment) {
        if (
          eqId in TUTORIAL_DATA.equipmentIntros &&
          !this.seenEquipmentIntros.has(eqId)
        ) {
          this.activeEquipmentIntroId = eqId;
          break;
        }
      }
    }
    if (this.activeEquipmentIntroId) {
      const bodyKey = TUTORIAL_DATA.equipmentIntros[this.activeEquipmentIntroId] ?? "";
      return {
        kind: "equipment_intro",
        key: `eq:${this.activeEquipmentIntroId}`,
        badge: t("hud.level", { level: state.level }),
        title: t("tutorial.newEquipmentTitle", {
          name: t(`equipment.${this.activeEquipmentIntroId}`),
        }),
        body: t(bodyKey),
        showAckButton: true,
        ackLabel: t("tutorial.ack"),
        showSkipButton: false,
      };
    }

    // 2) Gün 1 adım adım eğitim
    if (this.done) {
      return null;
    }

    // Adım otomatik ilerleme kontrolleri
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

  private readSeenEquipment(): Set<string> {
    try {
      const raw = window.localStorage.getItem(SEEN_EQ_INTROS_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === "string")) : new Set();
    } catch {
      return new Set();
    }
  }

  private saveSeenEquipment(): void {
    try {
      window.localStorage.setItem(
        SEEN_EQ_INTROS_KEY,
        JSON.stringify(Array.from(this.seenEquipmentIntros)),
      );
    } catch {
      // Yoksay
    }
  }
}

export const tutorialManager = new TutorialManager();

