import Phaser from "phaser";
import { t } from "@kahveciniz/shared";
import { networkClient } from "../network/NetworkClient.js";
import { settingsStore } from "../systems/SettingsStore.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { tutorialManager } from "../systems/TutorialManager.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { ProfileModal } from "./ProfileModal.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * N1b: Dokunmatik uyumlu Ayarlar Paneli.
 * - Ses efektleri, Müzik, Titreşim (iOS'ta desteklenmediğini belirtir),
 *   Yardımcı Mod, Yazı Boyutu ve Eğitimi Tekrar Göster.
 * - Tek oyunculuda açıldığında sunucuda oyunu duraklatır; çok oyunculuda duraklatmaz.
 */
export class SettingsModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private pausedByModal = false;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private readonly profileModal: ProfileModal;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.profileModal = new ProfileModal(scene);
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(): void {
    if (this.openFlag) {
      return;
    }
    this.openFlag = true;
    const state = networkClient.getState();
    const isSinglePlayer = !state || state.players.size <= 1;
    if (isSinglePlayer && state && !state.paused) {
      this.pausedByModal = true;
      networkClient.sendSetPaused(true);
    } else {
      this.pausedByModal = false;
    }
    this.render();
  }

  public close(): void {
    if (!this.openFlag) {
      return;
    }
    this.openFlag = false;
    this.profileModal.close();
    this.clearElements();
    if (this.pausedByModal) {
      this.pausedByModal = false;
      networkClient.sendSetPaused(false);
    }
  }

  private clearElements(): void {
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
  }

  private render(): void {
    this.clearElements();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2 + 8;
    const panelW = 470;
    const panelH = 446;

    const settings = settingsStore.get();
    const state = networkClient.getState();
    const isMultiplayer = Boolean(state && state.players.size > 1);
    const hapticsSupported = settingsStore.isHapticsSupported();

    const dim = this.scene.add
      .rectangle(cx, LAYOUT_METRICS.gameHeight / 2, 2000, LAYOUT_METRICS.gameHeight + 100, 0x000000, 0.58)
      .setDepth(45)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setDepth(46);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);

    const blocker = this.scene.add
      .rectangle(cx, cy, panelW, panelH, 0x000000, 0)
      .setDepth(46)
      .setInteractive();

    const title = this.scene.add
      .text(cx, cy - panelH / 2 + 30, t("settings.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(47);

    this.elements.push(dim, panel, blocker, title);

    if (isMultiplayer) {
      const mpNote = this.scene.add
        .text(cx, cy - panelH / 2 + 56, t("settings.multiplayerNoPause"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: "#9A3412",
        })
        .setOrigin(0.5)
        .setDepth(47);
      this.elements.push(mpNote);
    }

    const startY = cy - panelH / 2 + 94;
    const stepY = 54;

    // 1) Ses Efektleri
    this.addToggleRow(cx, startY, t("settings.sfx"), settings.sfxEnabled, () => {
      settingsStore.update({ sfxEnabled: !settings.sfxEnabled });
      soundSystem.playClick();
      this.render();
    });

    // 2) Müzik
    this.addToggleRow(cx, startY + stepY, t("settings.music"), settings.musicEnabled, () => {
      soundSystem.playClick();
      settingsStore.update({ musicEnabled: !settings.musicEnabled });
      this.render();
    });

    // 3) Titreşim (iOS'ta desteklenmez)
    if (hapticsSupported) {
      this.addToggleRow(cx, startY + stepY * 2, t("settings.haptics"), settings.hapticsEnabled, () => {
        const next = !settings.hapticsEnabled;
        settingsStore.update({ hapticsEnabled: next });
        soundSystem.playClick();
        if (next) soundSystem.vibrate(18);
        this.render();
      });
    } else {
      const lbl = this.scene.add
        .text(cx - 196, startY + stepY * 2, t("settings.haptics"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "15px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5)
        .setDepth(47);
      const unsupported = this.scene.add
        .text(cx + 128, startY + stepY * 2, t("settings.hapticsUnsupported"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextMuted,
          backgroundColor: "#E5DDD3",
          padding: { x: 10, y: 6 },
        })
        .setOrigin(0.5)
        .setDepth(47);
      this.elements.push(lbl, unsupported);
    }

    // 4) Yardımcı Mod
    this.addToggleRow(cx, startY + stepY * 3, t("settings.assistMode"), settings.assistMode, () => {
      soundSystem.playClick();
      settingsStore.update({ assistMode: !settings.assistMode });
      this.render();
    });

    // 5) Yazı Boyutu (Normal / Büyük)
    const fontLbl = this.scene.add
      .text(cx - 196, startY + stepY * 4, t("settings.fontSize"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(47);

    const fontBtn = createRoundedButton(
      this.scene,
      cx + 128,
      startY + stepY * 4,
      138,
      44,
      settings.fontScale === "large" ? t("settings.fontLarge") : t("settings.fontNormal"),
      () => {
        soundSystem.playClick();
        settingsStore.update({
          fontScale: settings.fontScale === "large" ? "normal" : "large",
        });
        this.render();
      },
      PALETTE.woodMain,
      PALETTE.woodDark,
    ).setDepth(48);
    this.elements.push(fontLbl, fontBtn);

    // Alt butonlar: Profil + Eğitimi Tekrar Göster + Kapat
    const canEditProfile = !isMultiplayer || state?.phase === "summary";
    const profBtn = createRoundedButton(
      this.scene,
      cx - 134,
      cy + panelH / 2 - 42,
      144,
      46,
      t("settings.editProfile"),
      () => {
        if (!canEditProfile) return;
        soundSystem.playClick();
        const taken = new Set<string>();
        const myId = networkClient.getSessionId();
        state?.players.forEach((p, sid) => {
          if (sid !== myId) taken.add(p.color.toUpperCase());
        });
        this.profileModal.open({
          takenColors: taken,
          onSaved: ({ name, color }) => {
            networkClient.sendUpdateProfile(name, color);
          },
        });
      },
      canEditProfile ? PALETTE.uiButtonPrimary : 0x9ca3af,
      canEditProfile ? PALETTE.uiButtonHover : 0x9ca3af,
    ).setDepth(48);

    const tutBtn = createRoundedButton(
      this.scene,
      cx + 14,
      cy + panelH / 2 - 42,
      138,
      46,
      t("settings.resetTutorial"),
      () => {
        soundSystem.playClick();
        tutorialManager.resetTutorial();
        this.close();
      },
      PALETTE.info,
      0x3b82f6,
    ).setDepth(48);

    const closeBtn = createRoundedButton(
      this.scene,
      cx + 150,
      cy + panelH / 2 - 42,
      118,
      46,
      t("shop.close"),
      () => {
        soundSystem.playClick();
        this.close();
      },
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(48);

    const saveNote = this.scene.add
      .text(cx, cy + panelH / 2 - 82, t("settings.saveNote"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        color: PALETTE.uiTextMuted,
        align: "center",
        wordWrap: { width: 420 },
      })
      .setOrigin(0.5)
      .setDepth(47);

    this.elements.push(saveNote, profBtn, tutBtn, closeBtn);
  }

  private addToggleRow(
    cx: number,
    y: number,
    label: string,
    enabled: boolean,
    onToggle: () => void,
  ): void {
    const txt = this.scene.add
      .text(cx - 196, y, label, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0, 0.5)
      .setDepth(47);

    const btn = createRoundedButton(
      this.scene,
      cx + 128,
      y,
      138,
      44,
      enabled ? t("settings.on") : t("settings.off"),
      onToggle,
      enabled ? PALETTE.success : PALETTE.registerBody,
      enabled ? 0x40916c : 0x4c566a,
    ).setDepth(48);

    this.elements.push(txt, btn);
  }
}

