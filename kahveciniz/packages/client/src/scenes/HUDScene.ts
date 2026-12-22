import Phaser from "phaser";
import {
  INGREDIENTS_DATA,
  LEVELS_DATA,
  t,
  type DaySummaryEventPayload,
  type ToastEventPayload,
} from "@kahveciniz/shared";
import {
  networkClient,
  type ConnectionStatusEvent,
} from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { isAssistModeEnabled, setAssistModeEnabled } from "../ui/BrewSelectModal.js";
import { ShopModal } from "../ui/ShopModal.js";
import { createRoundedButton } from "../ui/uiPrimitives.js";

/**
 * Üst HUD barı (Para, İtibar, Gün, Süre, Eldeki İçecek), bildirimler ve Gün Sonu Özeti.
 */
export class HUDScene extends Phaser.Scene {
  private moneyText!: Phaser.GameObjects.Text;
  private repText!: Phaser.GameObjects.Text;
  private dayText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private holdingText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private viewToggleLabel!: Phaser.GameObjects.Text;
  private roomCodeText!: Phaser.GameObjects.Text;
  private roleLabelText!: Phaser.GameObjects.Text;
  private pausedBadge!: Phaser.GameObjects.Text;
  private stockAlertText!: Phaser.GameObjects.Text;
  private backOrderStrip!: Phaser.GameObjects.Container;
  private backOrderStripBg!: Phaser.GameObjects.Graphics;
  private backOrderStripText!: Phaser.GameObjects.Text;
  private shopModal!: ShopModal;

  private toastContainer!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer = 0;

  private summaryElements: Phaser.GameObjects.GameObject[] = [];
  private connectionElements: Phaser.GameObjects.GameObject[] = [];
  private unsubToast: (() => void) | null = null;
  private unsubConnection: (() => void) | null = null;

  constructor() {
    super("HUDScene");
  }

  public create(): void {
    this.scene.bringToTop();
    const w = LAYOUT_METRICS.gameWidth;
    const insetX = LAYOUT_METRICS.safeInsetX;
    const insetY = LAYOUT_METRICS.safeInsetY;
    const barY = insetY + 27;

    // Üst HUD çubuğu (çentik/güvenli alan boşluklu)
    const bar = this.add.graphics();
    bar.fillStyle(PALETTE.uiHeaderBg, 0.96);
    bar.fillRoundedRect(insetX, insetY, w - insetX * 2, 54, 14);
    bar.lineStyle(2, PALETTE.woodDark, 1);
    bar.strokeRoundedRect(insetX, insetY, w - insetX * 2, 54, 14);

    // Başlık
    this.add
      .text(insetX + 16, barY, t("app.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "19px",
        fontStyle: "bold",
        color: "#F6BD60",
      })
      .setOrigin(0, 0.5);

    this.moneyText = this.createStatBadge(204, barY, PALETTE.gold, PALETTE.uiTextDark, 102);
    this.repText = this.createStatBadge(316, barY, PALETTE.success, PALETTE.uiTextLight, 108);
    this.dayText = this.createStatBadge(424, barY, PALETTE.woodMain, PALETTE.uiTextLight, 92);
    this.timeText = this.createStatBadge(522, barY, PALETTE.registerBody, PALETTE.uiTextLight, 88);

    // Mağaza paneli butonu (44px dokunmatik alan)
    const shopBtn = createRoundedButton(
      this,
      628,
      barY,
      96,
      38,
      t("hud.shopBtn"),
      () => {
        if (this.shopModal.isOpen()) {
          this.shopModal.close();
        } else {
          this.shopModal.open("equipment");
        }
      },
      PALETTE.warning,
      0xe08b46,
    );
    shopBtn.setDepth(10);

    // Tezgah Arkası <-> Kuş Bakışı Plan geçiş butonu (44px dokunmatik alan)
    const toggleBtn = this.add.container(732, barY);
    const toggleBg = this.add.graphics();
    const drawToggle = (color: number): void => {
      toggleBg.clear();
      toggleBg.fillStyle(color, 1);
      toggleBg.fillRoundedRect(-42, -19, 84, 38, 10);
      toggleBg.lineStyle(1.5, PALETTE.outline, 0.8);
      toggleBg.strokeRoundedRect(-42, -19, 84, 38, 10);
    };
    drawToggle(PALETTE.uiButtonPrimary);
    this.viewToggleLabel = this.add
      .text(0, 0, t("hud.planBtn"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    toggleBtn.add([toggleBg, this.viewToggleLabel]);
    toggleBtn.setSize(88, 44).setInteractive({ useHandCursor: true });
    toggleBtn.on("pointerover", () => drawToggle(PALETTE.uiButtonHover));
    toggleBtn.on("pointerout", () => drawToggle(PALETTE.uiButtonPrimary));
    toggleBtn.on("pointerdown", () => this.toggleMainView());

    this.holdingText = this.add
      .text(w - insetX - 12, barY, t("hud.holdingNone"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(1, 0.5);

    // 4 haneli Oda Kodu rozeti (sol üst, çubuğun hemen altında)
    this.roomCodeText = this.add
      .text(insetX + 8, insetY + 68, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
        backgroundColor: "#F6BD60EE",
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    // Tezgah rol değiştirici (Kasa <-> Barista, 44px dokunmatik alan)
    const roleBtn = this.add.container(insetX + 158, insetY + 68).setDepth(22);
    const roleBg = this.add.graphics();
    const drawRoleBg = (color: number): void => {
      roleBg.clear();
      roleBg.fillStyle(color, 0.96);
      roleBg.fillRoundedRect(-56, -13, 112, 26, 8);
      roleBg.lineStyle(1.5, PALETTE.outline, 0.85);
      roleBg.strokeRoundedRect(-56, -13, 112, 26, 8);
    };
    drawRoleBg(PALETTE.registerBody);
    this.roleLabelText = this.add
      .text(0, 0, t("hud.roleCashier"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    roleBtn.add([roleBg, this.roleLabelText]);
    roleBtn.setSize(112, 44).setInteractive({ useHandCursor: true });
    roleBtn.on("pointerdown", () => {
      const me = networkClient.getState()?.players.get(networkClient.getSessionId());
      if (!me) return;
      soundSystem.playClick();
      const nextRole =
        me.role === "cashier"
          ? "barista"
          : me.role === "barista"
            ? "dishwasher"
            : "cashier";
      networkClient.sendSetRole(nextRole);
    });

    // Kaydet butonu (44px dokunmatik alan)
    const saveBtn = this.add.container(insetX + 258, insetY + 68).setDepth(22);
    const saveBg = this.add.graphics();
    saveBg.fillStyle(PALETTE.success, 0.95);
    saveBg.fillRoundedRect(-38, -13, 76, 26, 8);
    saveBg.lineStyle(1.5, PALETTE.outline, 0.85);
    saveBg.strokeRoundedRect(-38, -13, 76, 26, 8);
    const saveTxt = this.add
      .text(0, 0, t("hud.saveBtn"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    saveBtn.add([saveBg, saveTxt]);
    saveBtn.setSize(76, 44).setInteractive({ useHandCursor: true });
    saveBtn.on("pointerdown", () => {
      soundSystem.playClick();
      networkClient.sendSaveGame();
    });

    // Ses Aç / Kapat butonu (44px dokunmatik alan)
    const soundBtn = this.add.container(insetX + 320, insetY + 68).setDepth(22);
    const soundBg = this.add.graphics();
    soundBg.fillStyle(PALETTE.woodMain, 0.95);
    soundBg.fillRoundedRect(-18, -13, 36, 26, 8);
    soundBg.lineStyle(1.5, PALETTE.outline, 0.85);
    soundBg.strokeRoundedRect(-18, -13, 36, 26, 8);
    const soundTxt = this.add
      .text(0, 0, t("hud.soundOn"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
      })
      .setOrigin(0.5);
    soundBtn.add([soundBg, soundTxt]);
    soundBtn.setSize(44, 44).setInteractive({ useHandCursor: true });
    soundBtn.on("pointerdown", () => {
      const muted = soundSystem.toggleMute();
      soundTxt.setText(muted ? t("hud.soundOff") : t("hud.soundOn"));
      if (!muted) {
        soundSystem.playClick();
      }
    });

    // G4: Yardımcı Mod (Açık/Kapalı) anahtarı (44px dokunmatik alan)
    const assistBtn = this.add.container(insetX + 408, insetY + 68).setDepth(22);
    const assistBg = this.add.graphics();
    const drawAssistBg = (enabled: boolean): void => {
      assistBg.clear();
      assistBg.fillStyle(enabled ? PALETTE.uiButtonPrimary : PALETTE.registerBody, 0.95);
      assistBg.fillRoundedRect(-58, -13, 116, 26, 8);
      assistBg.lineStyle(1.5, PALETTE.outline, 0.85);
      assistBg.strokeRoundedRect(-58, -13, 116, 26, 8);
    };
    let assistEnabled = isAssistModeEnabled();
    drawAssistBg(assistEnabled);
    const assistTxt = this.add
      .text(0, 0, assistEnabled ? t("hud.assistOn") : t("hud.assistOff"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    assistBtn.add([assistBg, assistTxt]);
    assistBtn.setSize(116, 44).setInteractive({ useHandCursor: true });
    assistBtn.on("pointerdown", () => {
      soundSystem.playClick();
      assistEnabled = !assistEnabled;
      setAssistModeEnabled(assistEnabled);
      drawAssistBg(assistEnabled);
      assistTxt.setText(assistEnabled ? t("hud.assistOn") : t("hud.assistOff"));
    });

    this.pausedBadge = this.add
      .text(522, insetY + 56, t("hud.paused"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: "#E76F51EE",
        padding: { x: 6, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.stockAlertText = this.add
      .text(w - insetX - 10, insetY + 68, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: "#E76F51EE",
        padding: { x: 8, y: 3 },
      })
      .setOrigin(1, 0.5)
      .setDepth(25)
      .setVisible(false);

    // Arka Görünüm HUD Sipariş & Sabır Uyarı Şeridi (dokununca ön tarafa döner)
    this.backOrderStrip = this.add
      .container(w / 2, insetY + 98)
      .setDepth(24)
      .setVisible(false);
    this.backOrderStripBg = this.add.graphics();
    this.backOrderStripText = this.add
      .text(0, 0, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    this.backOrderStrip.add([this.backOrderStripBg, this.backOrderStripText]);
    this.backOrderStrip.setSize(560, 44).setInteractive({ useHandCursor: true });
    this.backOrderStrip.on("pointerdown", () => {
      const counterScene = this.scene.get("CounterViewScene");
      counterScene?.events.emit("switchToFront");
    });

    this.shopModal = new ShopModal(this);

    // Alt kontrol ipucu barı (güvenli alt boşluklu)
    this.hintText = this.add
      .text(w / 2, LAYOUT_METRICS.gameHeight - insetY - 4, t("hud.hint"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        color: "#E8DCCB",
      })
      .setOrigin(0.5);

    // Toast bildirim kutusu
    this.toastContainer = this.add.container(w / 2, insetY + 80).setDepth(30).setVisible(false);
    this.toastBg = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    this.toastContainer.add([this.toastBg, this.toastText]);

    this.unsubToast = networkClient.onToast((payload) => this.showToast(payload));
    this.unsubConnection = networkClient.onConnectionStatus((ev) =>
      this.handleConnectionStatus(ev),
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubToast?.();
      this.unsubConnection?.();
      this.clearConnectionBanner();
      this.shopModal.close();
    });
  }

  public override update(_time: number, delta: number): void {
    const state = networkClient.getState();
    if (!state) {
      return;
    }

    this.moneyText.setText(t("hud.money", { amount: state.money }));
    this.repText.setText(t("hud.reputation", { value: state.reputation }));
    this.dayText.setText(`${t("hud.day", { day: state.day })} • ${t("hud.level", { level: state.level })}`);
    this.timeText.setText(t("hud.time", { time: this.formatTime(state.dayTimeRemaining) }));
    this.roomCodeText.setText(t("hud.roomCode", { code: state.roomCode || "----" }));

    const me = state.players.get(networkClient.getSessionId());
    if (me) {
      this.roleLabelText.setText(
        me.role === "cashier"
          ? t("hud.roleCashier")
          : me.role === "barista"
            ? t("hud.roleBarista")
            : t("hud.roleDishwasher"),
      );
    }
    if (me && me.holdingRecipeId !== "") {
      this.holdingText.setText(
        t("hud.holding", { item: t(`recipe.${me.holdingRecipeId}`) }),
      );
    } else {
      this.holdingText.setText(t("hud.holdingNone"));
    }

    this.pausedBadge.setVisible(state.paused);
    this.shopModal.update(state);

    // Tükenen temel stok uyarısı (yalnızca açık tariflerde kullanılan malzemeler için)
    const unlockedRecs = Array.from(state.unlockedRecipes);
    const emptyItem = INGREDIENTS_DATA.items.find((item) => {
      const count = state.inventory.get(item.id) ?? 0;
      if (count > 0) {
        return false;
      }
      return (
        item.id === "coffee_beans" ||
        item.id === "cup" ||
        (item.id === "turkish_coffee" && unlockedRecs.includes("turkish_coffee")) ||
        (item.id === "cocoa" &&
          (unlockedRecs.includes("hot_chocolate") || unlockedRecs.includes("mocha"))) ||
        (item.id === "milk" &&
          unlockedRecs.some((r) =>
            ["cortado", "hot_chocolate", "cappuccino", "latte", "flat_white", "mocha", "iced_latte"].includes(r),
          )) ||
        (item.id === "ice" && unlockedRecs.includes("iced_latte")) ||
        (item.id === "pastry" && unlockedRecs.includes("croissant"))
      );
    });
    if (emptyItem) {
      this.stockAlertText
        .setText(t("hud.stockAlert", { item: t(emptyItem.nameKey) }))
        .setVisible(true);
    } else {
      this.stockAlertText.setVisible(false);
    }

    // Gün sonu özeti doğrudan otoriter state.phase üzerinden yönetilir (broadcast/patch yarışını önler)
    if (state.phase === "summary" && this.summaryElements.length === 0) {
      const nextLvl = LEVELS_DATA.find((l) => l.level === state.level + 1);
      this.showDaySummary({
        day: state.day,
        level: state.level,
        completedDays: state.completedDays,
        leveledUp: state.lastDayLeveledUp,
        newlyUnlockedKeys: Array.from(state.lastDayNewlyUnlocked),
        nextLevelNumber: nextLvl ? nextLvl.level : null,
        nextLevelMissingDays: nextLvl
          ? Math.max(0, nextLvl.requiredCompletedDays - state.completedDays)
          : 0,
        nextLevelMissingRep: nextLvl
          ? Math.max(0, nextLvl.minReputation - state.reputation)
          : 0,
        revenue: state.dailyRevenue,
        tips: state.dailyTips,
        wages: state.dailyWages,
        wasteCount: state.dailyWasteCount,
        wasteValue: state.dailyWasteValue,
        servedCount: state.dailyServed,
        lostCount: state.dailyLost,
        reputationDelta: state.dailyReputationDelta,
      });
    } else if (state.phase === "open" && this.summaryElements.length > 0) {
      this.clearDaySummary();
    }

    const isCounterActive = this.scene.isActive("CounterViewScene");
    const isStreetActive = this.scene.isActive("StreetScene");
    const isBackFacing = isCounterActive && this.registry.get("counterFacing") === "back";

    if (isCounterActive) {
      this.hintText.setText(isBackFacing ? t("view.hintBack") : t("view.hintFront"));
      this.viewToggleLabel.setText(t("hud.planBtn"));
    } else if (isStreetActive) {
      this.hintText.setText(t("street.hint"));
      this.viewToggleLabel.setText(t("hud.counterBtn"));
    } else {
      this.hintText.setText(t("plan.hint"));
      this.viewToggleLabel.setText(t("hud.counterBtn"));
    }

    // Arka görünümdeyken bekleyen siparişler ve sabrı azalan müşteri uyarısı
    if (isBackFacing && state.phase === "open") {
      let queueCount = 0;
      let urgent = false;
      const waitingCounts = new Map<string, number>();

      state.customers.forEach((c) => {
        if (c.state === "ordering" || c.state === "queuing") {
          queueCount += 1;
        }
        if (c.state === "waiting_order") {
          waitingCounts.set(c.desiredRecipeId, (waitingCounts.get(c.desiredRecipeId) ?? 0) + 1);
        }
        if (
          (c.state === "ordering" || c.state === "waiting_order") &&
          c.maxPatience > 0 &&
          c.patience / c.maxPatience < 0.42
        ) {
          urgent = true;
        }
      });

      const orderParts: string[] = [];
      waitingCounts.forEach((cnt, recId) => {
        orderParts.push(`${cnt}x ${t(`recipe.${recId}`)}`);
      });

      let label: string;
      let stripColor: number;
      if (urgent) {
        label = t("view.backStripUrgent");
        stripColor = PALETTE.danger;
      } else if (queueCount > 0 || orderParts.length > 0) {
        label = t("view.backStripOrders", {
          queue: queueCount,
          orders: orderParts.length > 0 ? orderParts.join(", ") : "-",
        });
        stripColor = PALETTE.uiHeaderBg;
      } else {
        label = t("view.backStripIdle");
        stripColor = PALETTE.registerBody;
      }

      this.backOrderStripText.setText(label);
      const bw = Math.max(320, Math.min(620, this.backOrderStripText.width + 36));
      this.backOrderStripBg.clear();
      this.backOrderStripBg.fillStyle(stripColor, 0.94);
      this.backOrderStripBg.fillRoundedRect(-bw / 2, -15, bw, 30, 10);
      this.backOrderStripBg.lineStyle(2, urgent ? PALETTE.gold : PALETTE.woodMain, 0.9);
      this.backOrderStripBg.strokeRoundedRect(-bw / 2, -15, bw, 30, 10);
      this.backOrderStrip.setVisible(true);
    } else {
      this.backOrderStrip.setVisible(false);
    }

    // Toast zamanlayıcısı
    if (this.toastTimer > 0) {
      this.toastTimer -= delta / 1000;
      if (this.toastTimer <= 0) {
        this.toastContainer.setVisible(false);
      }
    }
  }

  private createStatBadge(
    x: number,
    y: number,
    bgColor: number,
    textColor: string,
    width = 112,
  ): Phaser.GameObjects.Text {
    const bg = this.add.graphics();
    bg.fillStyle(bgColor, 1);
    bg.fillRoundedRect(x - width / 2, y - 16, width, 32, 10);
    bg.lineStyle(1.5, PALETTE.outline, 0.7);
    bg.strokeRoundedRect(x - width / 2, y - 16, width, 32, 10);

    return this.add
      .text(x, y, "-", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: textColor,
      })
      .setOrigin(0.5);
  }

  private showToast(payload: ToastEventPayload): void {
    // Olay türüne göre yumuşak Web Audio ses efekti
    if (payload.textKey === "toast.served") {
      soundSystem.playCash();
    } else if (payload.textKey === "toast.windowCleaned") {
      soundSystem.playClean();
    } else if (payload.textKey === "toast.customerAngry" || payload.kind === "error") {
      soundSystem.playAlert();
    }

    // Parametre içinde i18n anahtarı varsa (örn. recipe.filter_coffee) çevir
    const resolvedParams: Record<string, string | number> = {};
    if (payload.params) {
      for (const [k, v] of Object.entries(payload.params)) {
        resolvedParams[k] = typeof v === "string" && v.includes(".") ? t(v) : v;
      }
    }

    const message = t(payload.textKey, resolvedParams);
    this.toastText.setText(message);

    const padW = Math.max(200, this.toastText.width + 36);
    const padH = 34;
    const color =
      payload.kind === "success"
        ? PALETTE.success
        : payload.kind === "warning"
          ? PALETTE.warning
          : payload.kind === "error"
            ? PALETTE.danger
            : PALETTE.info;

    this.toastBg.clear();
    this.toastBg.fillStyle(color, 0.96);
    this.toastBg.fillRoundedRect(-padW / 2, -padH / 2, padW, padH, 10);
    this.toastBg.lineStyle(2, PALETTE.outline, 0.85);
    this.toastBg.strokeRoundedRect(-padW / 2, -padH / 2, padW, padH, 10);

    this.toastContainer.setVisible(true);
    this.toastTimer = 2.6;
  }

  private clearDaySummary(): void {
    for (const el of this.summaryElements) {
      el.destroy();
    }
    this.summaryElements = [];
  }

  private showDaySummary(summary: DaySummaryEventPayload): void {
    this.clearDaySummary();
    this.scene.bringToTop();

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;

    // Karartma arka planı
    const dim = this.add
      .rectangle(cx, cy, LAYOUT_METRICS.gameWidth, LAYOUT_METRICS.gameHeight, 0x000000, 0.55)
      .setDepth(40)
      .setInteractive();

    // Özet kartı (seviye ilerlemesi ve "Yeni Açıldı" bölümü için genişletilmiş)
    const cardW = 480;
    const cardH = summary.leveledUp ? 430 : 390;
    const card = this.add.graphics().setDepth(41);
    card.fillStyle(PALETTE.uiPanelBg, 1);
    card.fillRoundedRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 20);
    card.lineStyle(4, summary.leveledUp ? PALETTE.gold : PALETTE.woodDark, 1);
    card.strokeRoundedRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 20);

    const title = this.add
      .text(cx, cy - cardH / 2 + 34, t("summary.title", { day: summary.day }), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(42);

    const repSign =
      summary.reputationDelta >= 0 ? `+${summary.reputationDelta}` : `${summary.reputationDelta}`;
    const lines = [
      t("summary.levelProgress", { level: summary.level, days: summary.completedDays }),
      t("summary.revenue", { amount: summary.revenue }),
      t("summary.tips", { amount: summary.tips }),
      ...(summary.wages > 0 ? [t("summary.wages", { amount: summary.wages })] : []),
      ...(summary.wasteCount > 0
        ? [t("summary.waste", { count: summary.wasteCount, value: summary.wasteValue })]
        : []),
      t("summary.served", { count: summary.servedCount }),
      t("summary.lost", { count: summary.lostCount }),
      t("summary.reputation", { delta: repSign }),
    ];

    const statsText = this.add
      .text(cx, cy - cardH / 2 + 144, lines.join("\n"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "15px",
        lineSpacing: 6,
        align: "center",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(42);

    const extraElements: Phaser.GameObjects.GameObject[] = [];
    const infoBoxY = cy + cardH / 2 - 116;

    if (summary.leveledUp) {
      const box = this.add.graphics().setDepth(42);
      box.fillStyle(PALETTE.success, 0.16);
      box.fillRoundedRect(cx - 210, infoBoxY - 40, 420, 74, 12);
      box.lineStyle(2, PALETTE.success, 0.9);
      box.strokeRoundedRect(cx - 210, infoBoxY - 40, 420, 74, 12);

      const lvlTitle = this.add
        .text(cx, infoBoxY - 22, t("summary.levelUpTitle", { level: summary.level }), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#1B6B46",
        })
        .setOrigin(0.5)
        .setDepth(43);

      const unlockedList = summary.newlyUnlockedKeys.map((k) => t(k)).join(" • ");
      const lvlItems = this.add
        .text(cx, infoBoxY + 8, unlockedList || "-", {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
          align: "center",
          wordWrap: { width: 396 },
        })
        .setOrigin(0.5)
        .setDepth(43);

      extraElements.push(box, lvlTitle, lvlItems);
    } else if (summary.nextLevelNumber !== null) {
      const missingParts: string[] = [];
      if (summary.nextLevelMissingDays > 0) {
        missingParts.push(t("summary.missingDays", { count: summary.nextLevelMissingDays }));
      }
      if (summary.nextLevelMissingRep > 0) {
        missingParts.push(t("summary.missingRep", { count: summary.nextLevelMissingRep }));
      }
      const needTxt = this.add
        .text(
          cx,
          infoBoxY - 4,
          t("summary.nextLevelNeed", {
            next: summary.nextLevelNumber,
            missing: missingParts.join(" ve ") || "-",
          }),
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "13px",
            fontStyle: "bold",
            color: "#9A3412",
            backgroundColor: "#FEF3C7",
            padding: { x: 10, y: 6 },
            align: "center",
            wordWrap: { width: 410 },
          },
        )
        .setOrigin(0.5)
        .setDepth(43);
      extraElements.push(needTxt);
    } else {
      const maxTxt = this.add
        .text(cx, infoBoxY - 4, t("summary.maxLevel"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#1B6B46",
        })
        .setOrigin(0.5)
        .setDepth(43);
      extraElements.push(maxTxt);
    }

    const nextBtn = createRoundedButton(
      this,
      cx,
      cy + cardH / 2 - 42,
      260,
      48,
      t("summary.nextDay", { nextDay: summary.day + 1 }),
      () => {
        networkClient.sendStartNextDay();
      },
    ).setDepth(45);

    this.summaryElements = [dim, card, title, statsText, ...extraElements, nextBtn];
  }

  private toggleMainView(): void {
    const state = networkClient.getState();
    if (!state || state.phase !== "open") {
      return;
    }
    if (this.scene.isActive("CounterViewScene")) {
      this.scene.sleep("CounterViewScene");
      if (this.scene.isSleeping("CafeScene")) {
        this.scene.wake("CafeScene");
      } else {
        this.scene.launch("CafeScene");
      }
    } else {
      if (this.scene.isActive("CafeScene")) {
        this.scene.sleep("CafeScene");
      }
      if (this.scene.isActive("StreetScene")) {
        this.scene.sleep("StreetScene");
      }
      if (this.scene.isSleeping("CounterViewScene")) {
        this.scene.wake("CounterViewScene");
      } else {
        this.scene.launch("CounterViewScene");
      }
    }
    this.scene.bringToTop();
  }

  private clearConnectionBanner(): void {
    for (const el of this.connectionElements) {
      el.destroy();
    }
    this.connectionElements = [];
  }

  private handleConnectionStatus(ev: ConnectionStatusEvent): void {
    this.clearConnectionBanner();

    if (ev.status === "connected") {
      this.showToast({ textKey: "net.reconnected", kind: "success" });
      return;
    }

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;

    const dim = this.add
      .rectangle(cx, cy, LAYOUT_METRICS.gameWidth, LAYOUT_METRICS.gameHeight, 0x000000, 0.55)
      .setDepth(60)
      .setInteractive();

    const card = this.add.graphics().setDepth(61);
    card.fillStyle(PALETTE.uiPanelBg, 1);
    card.fillRoundedRect(cx - 210, cy - 84, 420, 168, 18);
    card.lineStyle(4, PALETTE.danger, 1);
    card.strokeRoundedRect(cx - 210, cy - 84, 420, 168, 18);

    const msg =
      ev.status === "reconnecting"
        ? t("net.reconnecting", { attempt: ev.attempt ?? 1, max: ev.maxAttempts ?? 5 })
        : t("net.disconnected");

    const txt = this.add
      .text(cx, cy - (ev.status === "disconnected" ? 24 : 0), msg, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "16px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
        align: "center",
        wordWrap: { width: 360 },
      })
      .setOrigin(0.5)
      .setDepth(62);

    this.connectionElements = [dim, card, txt];

    if (ev.status === "disconnected") {
      const retryBtn = createRoundedButton(
        this,
        cx,
        cy + 34,
        170,
        44,
        t("net.retry"),
        () => {
          void networkClient.retryReconnect();
        },
        PALETTE.uiButtonPrimary,
        PALETTE.uiButtonHover,
      ).setDepth(63);
      this.connectionElements.push(retryBtn);
    }
  }

  private formatTime(seconds: number): string {
    const total = Math.max(0, Math.ceil(seconds));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }
}

