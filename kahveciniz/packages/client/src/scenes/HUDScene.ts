import Phaser from "phaser";
import {
  DAILY_EVENTS_BY_ID,
  DECOR_BY_ID,
  ECONOMY_DATA,
  INGREDIENTS_DATA,
  LEVELS_DATA,
  WEATHERS_BY_ID,
  computeCafeStars,
  t,
  type DaySummaryEventPayload,
  type ReviewMood,
  type ToastEventPayload,
} from "@kahveciniz/shared";
import {
  networkClient,
  type ConnectionStatusEvent,
  type SyncedDailyGoal,
} from "../network/NetworkClient.js";
import { settingsStore } from "../systems/SettingsStore.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { tutorialManager, type TutorialPrompt } from "../systems/TutorialManager.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { getViewportMetrics } from "../theme/viewport.js";
import { DaySummaryModal } from "../ui/DaySummaryModal.js";
import { SettingsModal } from "../ui/SettingsModal.js";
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
  private goalStripContainer!: Phaser.GameObjects.Container;
  private goalStripBg!: Phaser.GameObjects.Graphics;
  private goalStripText!: Phaser.GameObjects.Text;
  private goalDetailOpen = false;
  private goalDetailElements: Phaser.GameObjects.GameObject[] = [];
  private lastGoalFingerprint = "";
  private morningCardElements: Phaser.GameObjects.GameObject[] = [];
  private morningCardTimer = 0;
  private lastMorningBannerKey = "";
  private shopModal!: ShopModal;
  private settingsModal!: SettingsModal;
  private daySummaryModal!: DaySummaryModal;
  private devPanelModal: { isOpen: () => boolean; open: () => void; close: () => void } | null =
    null;
  private pauseBtnContainer!: Phaser.GameObjects.Container;
  private pauseBtnLabel!: Phaser.GameObjects.Text;
  private speedBtnContainer!: Phaser.GameObjects.Container;
  private speedBtnBg!: Phaser.GameObjects.Graphics;
  private speedBtnLabel!: Phaser.GameObjects.Text;
  private hardTimesBtn!: Phaser.GameObjects.Container;
  private lastRenderedSpeed = 1;
  private lastSummaryPhase: "open" | "summary" = "open";
  private unsubSettings: (() => void) | null = null;

  private toastContainer!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer = 0;

  private connectionElements: Phaser.GameObjects.GameObject[] = [];
  private tutorialElements: Phaser.GameObjects.GameObject[] = [];
  private lastTutorialKey = "";
  private unsubToast: (() => void) | null = null;
  private unsubConnection: (() => void) | null = null;

  constructor() {
    super("HUDScene");
  }

  public create(): void {
    this.scene.bringToTop();
    const w = LAYOUT_METRICS.gameWidth;
    const vm = getViewportMetrics(this);
    this.cameras.main.scrollX = -vm.sideBleed;
    const insetX = LAYOUT_METRICS.safeInsetX;
    const insetY = Math.max(LAYOUT_METRICS.safeInsetY, vm.insets.top + 4);
    const barY = insetY + 27;

    const onResize = (): void => {
      const m = getViewportMetrics(this);
      this.cameras.main.scrollX = -m.sideBleed;
      if (this.hintText) {
        this.hintText.setY(
          LAYOUT_METRICS.gameHeight - Math.max(LAYOUT_METRICS.safeInsetY, m.insets.bottom + 6) - 4,
        );
      }
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
    });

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

    // N1b: Ayarlar butonu (44px dokunmatik alan)
    const settingsBtn = this.add.container(insetX + 392, insetY + 68).setDepth(22);
    const settingsBg = this.add.graphics();
    settingsBg.fillStyle(PALETTE.registerBody, 0.95);
    settingsBg.fillRoundedRect(-44, -13, 88, 26, 8);
    settingsBg.lineStyle(1.5, PALETTE.outline, 0.85);
    settingsBg.strokeRoundedRect(-44, -13, 88, 26, 8);
    const settingsTxt = this.add
      .text(0, 0, t("hud.settingsBtn"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    settingsBtn.add([settingsBg, settingsTxt]);
    settingsBtn.setSize(88, 44).setInteractive({ useHandCursor: true });
    settingsBtn.on("pointerdown", () => {
      soundSystem.playClick();
      if (this.settingsModal.isOpen()) {
        this.settingsModal.close();
      } else {
        if (this.shopModal.isOpen()) this.shopModal.close();
        this.settingsModal.open();
      }
    });

    // N1b: Tek oyunculu Duraklat/Devam butonu (çok oyunculuda gizlenir)
    this.pauseBtnContainer = this.add.container(insetX + 462, insetY + 68).setDepth(22);
    const pauseBg = this.add.graphics();
    pauseBg.fillStyle(PALETTE.warning, 0.95);
    pauseBg.fillRoundedRect(-18, -13, 36, 26, 8);
    pauseBg.lineStyle(1.5, PALETTE.outline, 0.85);
    pauseBg.strokeRoundedRect(-18, -13, 36, 26, 8);
    this.pauseBtnLabel = this.add
      .text(0, 0, t("hud.pauseBtn"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    this.pauseBtnContainer.add([pauseBg, this.pauseBtnLabel]);
    this.pauseBtnContainer.setSize(44, 44).setInteractive({ useHandCursor: true });
    this.pauseBtnContainer.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.players.size > 1 || st.phase !== "open") return;
      soundSystem.playClick();
      networkClient.sendSetPaused(!st.paused);
    });

    // N1d: Tek oyunculu 1x / 2x Hız düğmesi (çok oyunculuda gizlenir)
    this.speedBtnContainer = this.add.container(insetX + 510, insetY + 68).setDepth(22);
    this.speedBtnBg = this.add.graphics();
    this.drawSpeedBtnBg(1);
    this.speedBtnLabel = this.add
      .text(0, 0, "1x", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    this.speedBtnContainer.add([this.speedBtnBg, this.speedBtnLabel]);
    this.speedBtnContainer.setSize(48, 44).setInteractive({ useHandCursor: true });
    this.speedBtnContainer.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.players.size > 1 || st.phase !== "open") return;
      soundSystem.playClick();
      networkClient.sendSetGameSpeed(st.gameSpeed === 2 ? 1 : 2);
    });

    // N2a: Kompakt geçmiş istatistik/grafik butonu (44px dokunmatik alan)
    const statsBtn = this.add.container(insetX + 558, insetY + 68).setDepth(22);
    const statsBg = this.add.graphics();
    statsBg.fillStyle(PALETTE.woodMain, 0.95);
    statsBg.fillRoundedRect(-18, -13, 36, 26, 8);
    statsBg.lineStyle(1.5, PALETTE.outline, 0.85);
    statsBg.strokeRoundedRect(-18, -13, 36, 26, 8);
    const statsIcon = this.add
      .text(0, 0, "📊", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
      })
      .setOrigin(0.5);
    statsBtn.add([statsBg, statsIcon]);
    statsBtn.setSize(44, 44).setInteractive({ useHandCursor: true });
    statsBtn.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.phase !== "open") return;
      soundSystem.playClick();
      if (this.daySummaryModal.isOpen()) {
        this.daySummaryModal.close();
      } else {
        if (this.shopModal.isOpen()) this.shopModal.close();
        if (this.settingsModal.isOpen()) this.settingsModal.close();
        this.daySummaryModal.openHistoryModal(Array.from(st.dayHistory ?? []));
      }
    });

    // N2-Dev: Geliştirici paneli butonu SADECE development build'de oluşturulur (production'da tree-shake edilir)
    if (import.meta.env.DEV) {
      const devBtn = this.add.container(insetX + 608, insetY + 68).setDepth(22);
      const devBg = this.add.graphics();
      devBg.fillStyle(0x7c3aed, 0.95);
      devBg.fillRoundedRect(-22, -13, 44, 26, 8);
      devBg.lineStyle(1.5, PALETTE.outline, 0.85);
      devBg.strokeRoundedRect(-22, -13, 44, 26, 8);
      const devTxt = this.add
        .text(0, 0, t("dev.btn"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
        })
        .setOrigin(0.5);
      devBtn.add([devBg, devTxt]);
      devBtn.setSize(48, 44).setInteractive({ useHandCursor: true });
      devBtn.on("pointerdown", async () => {
        soundSystem.playClick();
        if (!this.devPanelModal) {
          const mod = await import("../ui/DevPanelModal.js");
          this.devPanelModal = new mod.DevPanelModal(this);
        }
        if (this.devPanelModal.isOpen()) {
          this.devPanelModal.close();
        } else {
          if (this.shopModal.isOpen()) this.shopModal.close();
          if (this.settingsModal.isOpen()) this.settingsModal.close();
          this.devPanelModal.open();
        }
      });
    }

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

    // N1g: Zor Günler toparlanma desteği butonu (günde 1 kez, başlangıç değerlerinde görünmez)
    this.hardTimesBtn = createRoundedButton(
      this,
      w - insetX - 108,
      insetY + 98,
      204,
      36,
      t("hud.hardTimesBtn", { amount: ECONOMY_DATA.softFail.recoveryGrantMoney }),
      () => {
        soundSystem.playClick();
        networkClient.sendClaimRecoveryGrant();
      },
      PALETTE.danger,
      0xc8553d,
    )
      .setDepth(25)
      .setVisible(false);

    // N2d: Kompakt Gün Hedefleri ilerleme şeridi (dokununca detay kartı açılır/kapanır)
    this.goalStripContainer = this.add
      .container(insetX + 8, insetY + 96)
      .setDepth(23)
      .setVisible(false);
    this.goalStripBg = this.add.graphics();
    this.goalStripText = this.add
      .text(10, 0, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5);
    this.goalStripContainer.add([this.goalStripBg, this.goalStripText]);
    this.goalStripContainer.setSize(280, 44).setInteractive(
      new Phaser.Geom.Rectangle(0, -22, 280, 44),
      Phaser.Geom.Rectangle.Contains,
    );
    this.goalStripContainer.on("pointerdown", () => {
      soundSystem.playClick();
      this.goalDetailOpen = !this.goalDetailOpen;
      this.lastGoalFingerprint = "";
      if (!this.goalDetailOpen) {
        this.clearGoalDetailCard();
      }
    });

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
    this.settingsModal = new SettingsModal(this);
    this.daySummaryModal = new DaySummaryModal(this);

    const applyFontScale = (scale: "normal" | "large"): void => {
      const large = scale === "large";
      if (this.hintText) this.hintText.setFontSize(large ? "14px" : "12px");
      if (this.toastText) this.toastText.setFontSize(large ? "16px" : "14px");
    };
    this.unsubSettings = settingsStore.onChange((s) => {
      soundTxt.setText(s.sfxEnabled ? t("hud.soundOn") : t("hud.soundOff"));
      applyFontScale(s.fontScale);
    });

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
      this.unsubSettings?.();
      this.clearConnectionBanner();
      this.clearTutorialBanner();
      this.clearGoalDetailCard();
      this.clearMorningCard();
      this.shopModal.close();
      this.settingsModal.close();
    });
  }

  public override update(_time: number, delta: number): void {
    const state = networkClient.getState();
    if (!state) {
      return;
    }

    this.moneyText.setText(t("hud.money", { amount: state.money }));
    this.moneyText.setColor(state.money < 0 ? "#B91C1C" : PALETTE.uiTextDark);
    const stars = computeCafeStars(
      state.reputation,
      state.level,
      Array.from(state.dayHistory ?? []),
    );
    this.repText.setText(`${t("hud.reputation", { value: state.reputation })} ★${stars.toFixed(1)}`);

    const sf = ECONOMY_DATA.softFail;
    const inHardTimes =
      state.phase === "open" &&
      !state.recoveryClaimedToday &&
      (state.money <= sf.hardTimesMoneyThreshold || state.reputation <= sf.hardTimesRepThreshold);
    this.hardTimesBtn.setVisible(inHardTimes);
    this.dayText.setText(`${t("hud.day", { day: state.day })} • ${t("hud.level", { level: state.level })}`);
    this.timeText.setText(t("hud.time", { time: this.formatTime(state.dayTimeRemaining) }));
    this.roomCodeText.setText(t("hud.roomCode", { code: state.roomCode || "----" }));

    const me = state.players.get(networkClient.getSessionId());
    if (me) {
      const roleStr = t(`role.${me.role}`);
      this.roleLabelText.setText(`${me.symbol} ${me.name.slice(0, 7)} • ${roleStr}`);
    }
    if (me && me.holdingRecipeId !== "") {
      this.holdingText.setText(
        t("hud.holding", { item: t(`recipe.${me.holdingRecipeId}`) }),
      );
    } else {
      this.holdingText.setText(t("hud.holdingNone"));
    }

    this.pausedBadge.setVisible(state.paused);
    const isSinglePlayer = state.players.size <= 1;
    this.pauseBtnContainer.setVisible(isSinglePlayer && state.phase === "open");
    this.pauseBtnLabel.setText(state.paused ? t("hud.resumeBtn") : t("hud.pauseBtn"));
    this.speedBtnContainer.setVisible(isSinglePlayer && state.phase === "open");
    const curSpeed = state.gameSpeed === 2 ? 2 : 1;
    if (curSpeed !== this.lastRenderedSpeed) {
      this.lastRenderedSpeed = curSpeed;
      this.drawSpeedBtnBg(curSpeed);
      this.speedBtnLabel.setText(`${curSpeed}x`);
    }
    this.shopModal.update(state);
    if (state.phase !== "open" && this.settingsModal.isOpen()) {
      this.settingsModal.close();
    }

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
    if (state.phase === "summary" && !this.daySummaryModal.isOpen()) {
      const nextLvl = LEVELS_DATA.find((l) => l.level === state.level + 1);
      const historyArr = Array.from(state.dayHistory ?? []).map((h) => ({
        day: h.day,
        revenue: h.revenue,
        tips: h.tips,
        expenses: h.expenses,
        wages: h.wages,
        netProfit: h.netProfit,
        itemsSold: {},
        topSellerRecipeId: h.topSellerRecipeId,
        topSellerCount: h.topSellerCount,
        happyCount: h.happyCount,
        neutralCount: h.neutralCount,
        angryCount: h.angryCount,
        lostCount: h.lostCount,
        avgWaitTimeSec: h.avgWaitTimeSec,
        wasteCount: h.wasteCount,
        wasteValue: h.wasteValue,
        priceImpactSummary: h.priceImpactSummary || undefined,
      }));
      const lastStats = historyArr[historyArr.length - 1] ?? {
        day: state.day,
        revenue: state.dailyRevenue,
        tips: state.dailyTips,
        expenses: state.dailyExpenses + state.dailyWages,
        wages: state.dailyWages,
        netProfit: state.dailyRevenue + state.dailyTips - (state.dailyExpenses + state.dailyWages),
        itemsSold: {},
        topSellerRecipeId: "",
        topSellerCount: 0,
        happyCount: state.dailyHappyCount,
        neutralCount: state.dailyNeutralCount,
        angryCount: state.dailyAngryCount,
        lostCount: state.dailyLost,
        avgWaitTimeSec: 0,
        wasteCount: state.dailyWasteCount,
        wasteValue: state.dailyWasteValue,
      };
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
        fixedExpenses: state.dailyFixedExpenses,
        unpaidExpensesDebt: state.unpaidExpensesDebt,
        wasteCount: state.dailyWasteCount,
        wasteValue: state.dailyWasteValue,
        servedCount: state.dailyServed,
        lostCount: state.dailyLost,
        reputationDelta: state.dailyReputationDelta,
        stats: lastStats,
        recentHistory: historyArr,
        reviews: Array.from(state.dailyReviews ?? []).map((r) => ({
          author: r.author,
          text: r.text,
          stars: r.stars,
          mood: (r.mood === "happy" || r.mood === "angry" ? r.mood : "neutral") as ReviewMood,
          isCritic: r.isCritic,
        })),
      });
    } else if (state.phase === "open" && this.daySummaryModal.isOpen() && this.lastSummaryPhase === "summary") {
      this.clearDaySummary();
    }
    this.lastSummaryPhase = state.phase;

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

    // N2d + N2e: Hava, olay ve gün hedefleri kompakt şeridi + açılır detay kartı
    const goalsList = Array.from(state.dailyGoals ?? []);
    if (state.phase === "open" && goalsList.length > 0 && isCounterActive) {
      this.goalStripContainer.setVisible(true);
      const goalFp =
        goalsList
          .map((g) => `${g.id}:${g.progress}/${g.target}:${g.completed ? 1 : 0}`)
          .join("|") +
        `|w:${state.weatherId}|e:${state.activeEventId}|open:${this.goalDetailOpen ? 1 : 0}`;
      if (goalFp !== this.lastGoalFingerprint) {
        this.lastGoalFingerprint = goalFp;
        this.renderGoalStripAndDetail(goalsList, state.weatherId, state.activeEventId);
      }
    } else {
      this.goalStripContainer.setVisible(false);
      if (this.goalDetailElements.length > 0) {
        this.clearGoalDetailCard();
      }
    }

    // N2e: Gün başı (veya hava/olay değişiminde) Sabah Bülteni bildirim kartı
    if (state.phase === "open" && isCounterActive) {
      const morningKey = `${state.day}|${state.weatherId}|${state.activeEventId}`;
      if (morningKey !== this.lastMorningBannerKey) {
        this.lastMorningBannerKey = morningKey;
        if (state.day >= 2 || state.weatherId !== "sunny" || state.activeEventId !== "") {
          this.showMorningCard(state.day, state.weatherId, state.activeEventId);
        }
      }
    }
    if (this.morningCardTimer > 0) {
      this.morningCardTimer -= delta / 1000;
      if (this.morningCardTimer <= 0) {
        this.clearMorningCard();
      }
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

    // N1a: Adım adım eğitim / yeni ekipman tanıtım balonu (mağaza, ayarlar ve gün sonu özeti kapalıyken)
    if (
      this.shopModal.isOpen() ||
      this.settingsModal.isOpen() ||
      this.daySummaryModal.isOpen() ||
      !isCounterActive
    ) {
      if (this.lastTutorialKey !== "") {
        this.clearTutorialBanner();
      }
    } else {
      const prompt = tutorialManager.evaluate(
        state,
        networkClient.getSessionId(),
        isBackFacing,
      );
      const nextKey = prompt ? prompt.key : "";
      if (nextKey !== this.lastTutorialKey) {
        if (prompt) {
          this.renderTutorialBanner(prompt);
        } else {
          this.clearTutorialBanner();
        }
      }
    }
  }

  private clearTutorialBanner(): void {
    for (const el of this.tutorialElements) {
      el.destroy();
    }
    this.tutorialElements = [];
    this.lastTutorialKey = "";
  }

  private renderTutorialBanner(prompt: TutorialPrompt): void {
    this.clearTutorialBanner();
    this.lastTutorialKey = prompt.key;

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = 148;
    const cardW = 540;
    const cardH = 74;

    const bg = this.add.graphics().setDepth(28);
    bg.fillStyle(PALETTE.uiPanelBg, 0.97);
    bg.fillRoundedRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 14);
    bg.lineStyle(3, prompt.kind === "equipment_intro" ? PALETTE.success : PALETTE.gold, 1);
    bg.strokeRoundedRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 14);

    const badge = this.add
      .text(cx - cardW / 2 + 14, cy - 18, prompt.badge, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor:
          prompt.kind === "equipment_intro" || prompt.kind === "feature_intro"
            ? "#2A9D8F"
            : "#C99363",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0, 0.5)
      .setDepth(29);

    const titleTxt = this.add
      .text(cx - cardW / 2 + 94, cy - 18, prompt.title, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(29);

    const bodyMaxW = prompt.showAckButton ? 330 : 410;
    const bodyTxt = this.add
      .text(cx - cardW / 2 + 14, cy + 12, prompt.body, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        color: PALETTE.uiTextMuted,
        wordWrap: { width: bodyMaxW },
      })
      .setOrigin(0, 0.5)
      .setDepth(29);

    this.tutorialElements.push(bg, badge, titleTxt, bodyTxt);

    if (prompt.showAckButton) {
      const ackBtn = createRoundedButton(
        this,
        cx + cardW / 2 - (prompt.showSkipButton ? 128 : 64),
        cy,
        96,
        44,
        prompt.ackLabel,
        () => {
          soundSystem.playClick();
          tutorialManager.acknowledgeCurrent();
          this.clearTutorialBanner();
        },
        PALETTE.success,
        0x40916c,
      ).setDepth(30);
      this.tutorialElements.push(ackBtn);
    }

    if (prompt.showSkipButton) {
      const skipBtn = createRoundedButton(
        this,
        cx + cardW / 2 - 42,
        cy,
        64,
        44,
        t("tutorial.skip"),
        () => {
          soundSystem.playClick();
          tutorialManager.skipTutorial();
          this.clearTutorialBanner();
        },
        PALETTE.woodDark,
        0x7d5330,
      ).setDepth(30);
      this.tutorialElements.push(skipBtn);
    }
  }

  private drawSpeedBtnBg(speed: 1 | 2): void {
    this.speedBtnBg.clear();
    this.speedBtnBg.fillStyle(speed === 2 ? PALETTE.success : PALETTE.registerBody, 0.95);
    this.speedBtnBg.fillRoundedRect(-22, -13, 44, 26, 8);
    this.speedBtnBg.lineStyle(1.5, speed === 2 ? PALETTE.gold : PALETTE.outline, 0.9);
    this.speedBtnBg.strokeRoundedRect(-22, -13, 44, 26, 8);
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
    if (payload.textKey === "toast.orderTaken") {
      soundSystem.playOrderTaken();
    } else if (payload.textKey === "toast.served") {
      soundSystem.playServe();
    } else if (payload.textKey === "toast.windowCleaned") {
      soundSystem.playClean();
    } else if (
      payload.textKey === "toast.goalCompleted" ||
      payload.textKey === "toast.goalCompletedDecor"
    ) {
      soundSystem.playLevelUp();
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

  private clearGoalDetailCard(): void {
    for (const el of this.goalDetailElements) {
      el.destroy();
    }
    this.goalDetailElements = [];
  }

  private formatGoalDescription(goal: SyncedDailyGoal): string {
    const key = `goals.desc.${goal.type}`;
    const params: Record<string, string | number> = { target: goal.target };
    if (goal.recipeId) {
      params.recipe = t(`recipe.${goal.recipeId}`);
    }
    return t(key, params);
  }

  private clearMorningCard(): void {
    for (const el of this.morningCardElements) {
      el.destroy();
    }
    this.morningCardElements = [];
    this.morningCardTimer = 0;
  }

  private showMorningCard(day: number, weatherId: string, activeEventId: string): void {
    this.clearMorningCard();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const vm = getViewportMetrics(this);
    const insetY = Math.max(LAYOUT_METRICS.safeInsetY, vm.insets.top + 4);
    const cardW = 390;
    const hasEvent = Boolean(activeEventId && DAILY_EVENTS_BY_ID[activeEventId]);
    const cardH = hasEvent ? 104 : 74;
    const topY = insetY + 96;

    const weatherCfg = WEATHERS_BY_ID[weatherId];
    const eventCfg = activeEventId ? DAILY_EVENTS_BY_ID[activeEventId] : undefined;

    const bg = this.add.graphics().setDepth(32);
    bg.fillStyle(PALETTE.uiPanelBg, 0.97);
    bg.fillRoundedRect(cx - cardW / 2, topY, cardW, cardH, 14);
    bg.lineStyle(2.5, hasEvent ? PALETTE.warning : PALETTE.gold, 1);
    bg.strokeRoundedRect(cx - cardW / 2, topY, cardW, cardH, 14);

    const hit = this.add
      .rectangle(cx, topY + cardH / 2, cardW, cardH, 0x000000, 0)
      .setDepth(33)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.clearMorningCard());

    const title = this.add
      .text(cx, topY + 18, t("morning.cardTitle", { day }), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(33);

    const weatherLine = this.add
      .text(
        cx,
        topY + 44,
        `${weatherCfg ? t(weatherCfg.nameKey) : t("weather.sunny")} — ${weatherCfg ? t(weatherCfg.descKey) : ""}`,
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          color: PALETTE.uiTextMuted,
          align: "center",
          wordWrap: { width: cardW - 24 },
        },
      )
      .setOrigin(0.5)
      .setDepth(33);

    this.morningCardElements = [bg, hit, title, weatherLine];

    if (eventCfg) {
      const evLine = this.add
        .text(
          cx,
          topY + 78,
          `${t("morning.eventPrefix", { name: t(eventCfg.nameKey) })} — ${t(eventCfg.descKey)}`,
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: "#9A3412",
            align: "center",
            wordWrap: { width: cardW - 24 },
          },
        )
        .setOrigin(0.5)
        .setDepth(33);
      this.morningCardElements.push(evLine);
    }

    this.morningCardTimer = 4.5;
  }

  private renderGoalStripAndDetail(
    goals: SyncedDailyGoal[],
    weatherId: string,
    activeEventId: string,
  ): void {
    const weatherIcon =
      weatherId === "rainy"
        ? "🌧️"
        : weatherId === "cold"
          ? "❄️"
          : weatherId === "hot"
            ? "🔥"
            : "☀️";
    const eventBadge = activeEventId ? "⚡" : "";
    const parts = goals.map((g) => {
      const icon = g.kind === "main" ? "🎯" : "⭐";
      if (g.completed) return `${icon} ✓`;
      if (g.evaluateAtDayEnd) return `${icon} …`;
      return `${icon} ${g.progress}/${g.target}`;
    });
    const summaryLabel = `${weatherIcon}${eventBadge} · ${parts.join(" · ")} ${this.goalDetailOpen ? "▲" : "▼"}`;
    this.goalStripText.setText(summaryLabel);

    const stripW = Math.max(176, Math.ceil(this.goalStripText.width) + 22);
    const allDone = goals.every((g) => g.completed);
    this.goalStripBg.clear();
    this.goalStripBg.fillStyle(allDone ? 0xd1fae5 : 0xfef3c7, 0.94);
    this.goalStripBg.fillRoundedRect(0, -12, stripW, 24, 8);
    this.goalStripBg.lineStyle(1.5, allDone ? PALETTE.success : PALETTE.woodDark, 0.85);
    this.goalStripBg.strokeRoundedRect(0, -12, stripW, 24, 8);
    this.goalStripContainer.setInteractive(
      new Phaser.Geom.Rectangle(0, -22, stripW, 44),
      Phaser.Geom.Rectangle.Contains,
    );

    this.clearGoalDetailCard();
    if (!this.goalDetailOpen) return;

    const insetX = LAYOUT_METRICS.safeInsetX;
    const vm = getViewportMetrics(this);
    const insetY = Math.max(LAYOUT_METRICS.safeInsetY, vm.insets.top + 4);
    const cardX = insetX + 8;
    const cardY = insetY + 114;
    const cardW = 326;
    const weatherCfg = WEATHERS_BY_ID[weatherId];
    const eventCfg = activeEventId ? DAILY_EVENTS_BY_ID[activeEventId] : undefined;
    const weatherBlockH = eventCfg ? 46 : 26;
    const cardH = 38 + weatherBlockH + goals.length * 58;

    const bg = this.add.graphics().setDepth(27);
    bg.fillStyle(PALETTE.uiPanelBg, 0.98);
    bg.fillRoundedRect(cardX, cardY, cardW, cardH, 12);
    bg.lineStyle(2, PALETTE.woodDark, 0.95);
    bg.strokeRoundedRect(cardX, cardY, cardW, cardH, 12);
    this.goalDetailElements.push(bg);

    const header = this.add
      .text(cardX + 12, cardY + 16, t("goals.panelTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(28);
    this.goalDetailElements.push(header);

    const wTxt = this.add
      .text(
        cardX + 12,
        cardY + 34,
        `${weatherCfg ? t(weatherCfg.nameKey) : t("weather.sunny")} — ${weatherCfg ? t(weatherCfg.descKey) : ""}`,
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          color: PALETTE.uiTextMuted,
          wordWrap: { width: cardW - 24 },
        },
      )
      .setOrigin(0, 0.5)
      .setDepth(28);
    this.goalDetailElements.push(wTxt);

    if (eventCfg) {
      const eTxt = this.add
        .text(
          cardX + 12,
          cardY + 54,
          `${t("morning.eventPrefix", { name: t(eventCfg.nameKey) })} — ${t(eventCfg.descKey)}`,
          {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "10px",
            fontStyle: "bold",
            color: "#9A3412",
            wordWrap: { width: cardW - 24 },
          },
        )
        .setOrigin(0, 0.5)
        .setDepth(28);
      this.goalDetailElements.push(eTxt);
    }

    goals.forEach((goal, idx) => {
      const y = cardY + 34 + weatherBlockH + idx * 58;
      const rowG = this.add.graphics().setDepth(28);
      rowG.fillStyle(goal.completed ? 0xd1fae5 : PALETTE.floorLight, 0.95);
      rowG.fillRoundedRect(cardX + 10, y, cardW - 20, 50, 8);
      rowG.lineStyle(1, goal.completed ? PALETTE.success : PALETTE.woodDark, 0.5);
      rowG.strokeRoundedRect(cardX + 10, y, cardW - 20, 50, 8);

      const kindLabel = goal.kind === "main" ? t("goals.mainLabel") : t("goals.bonusLabel");
      const statusStr = goal.completed
        ? t("goals.done")
        : goal.evaluateAtDayEnd
          ? "Gün sonu"
          : `${goal.progress}/${goal.target}`;

      const topTxt = this.add
        .text(cardX + 18, y + 14, `${kindLabel}: ${this.formatGoalDescription(goal)}`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
          wordWrap: { width: cardW - 86 },
        })
        .setOrigin(0, 0.5)
        .setDepth(29);

      const statTxt = this.add
        .text(cardX + cardW - 18, y + 14, statusStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: goal.completed ? "#1B6B46" : "#9A3412",
        })
        .setOrigin(1, 0.5)
        .setDepth(29);

      const decorCfg = goal.rewardDecorId ? DECOR_BY_ID[goal.rewardDecorId] : undefined;
      const rewardStr = decorCfg
        ? t("goals.rewardDecor", {
            money: goal.rewardMoney,
            rep: goal.rewardRep,
            decor: t(decorCfg.nameKey),
          })
        : t("goals.reward", { money: goal.rewardMoney, rep: goal.rewardRep });
      const rewardTxt = this.add
        .text(cardX + 18, y + 36, rewardStr, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          color: PALETTE.uiTextMuted,
        })
        .setOrigin(0, 0.5)
        .setDepth(29);

      this.goalDetailElements.push(rowG, topTxt, statTxt, rewardTxt);
    });
  }

  private clearDaySummary(): void {
    this.daySummaryModal.close();
  }

  private showDaySummary(summary: DaySummaryEventPayload): void {
    this.scene.bringToTop();
    this.daySummaryModal.openDaySummary(summary);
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
      .rectangle(cx, cy, 2000, LAYOUT_METRICS.gameHeight + 100, 0x000000, 0.55)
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

