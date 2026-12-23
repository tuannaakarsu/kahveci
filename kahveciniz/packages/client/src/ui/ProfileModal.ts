import Phaser from "phaser";
import {
  PLAYER_IDENTITY_DATA,
  findPlayerColor,
  formatPlayerBadge,
  t,
  validatePlayerName,
} from "@kahveciniz/shared";
import { profileStore } from "../systems/ProfileStore.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { hexStringToNumber, LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

export interface ProfileModalOptions {
  /** Odadaki diğer oyuncuların kullandığı renkler (pasif/seçilemez görünür) */
  takenColors?: Set<string>;
  onSaved?: (profile: { name: string; color: string }) => void;
}

/**
 * N1e: Dokunmatik uyumlu Oyuncu Kimliği (İsim + 8 Renk & Renk Körlüğü Sembolü) Paneli.
 * - İsim 2-12 karakter, TR+EN küfür filtresi istemcide ve sunucuda doğrulanır.
 * - Odada başka oyuncunun seçtiği renkler kilitli/pasif gösterilir.
 */
export class ProfileModal {
  private readonly scene: Phaser.Scene;
  private openFlag = false;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private draftName = "";
  private draftColor = "";
  private errorText = "";
  private options: ProfileModalOptions = {};

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(options: ProfileModalOptions = {}): void {
    this.close();
    this.openFlag = true;
    this.options = options;
    const saved = profileStore.get();
    this.draftName = saved.name;
    this.draftColor = saved.color;
    this.errorText = "";
    this.render();
  }

  public close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.clearElements();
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
    const cy = LAYOUT_METRICS.gameHeight / 2 + 6;
    const panelW = 470;
    const panelH = 400;

    const taken = this.options.takenColors ?? new Set<string>();
    const activeColorCfg = findPlayerColor(this.draftColor) ?? PLAYER_IDENTITY_DATA.colors[0]!;

    const dim = this.scene.add
      .rectangle(cx, LAYOUT_METRICS.gameHeight / 2, 2000, LAYOUT_METRICS.gameHeight + 100, 0x000000, 0.62)
      .setDepth(52)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setDepth(53);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 20);

    const blocker = this.scene.add
      .rectangle(cx, cy, panelW, panelH, 0x000000, 0)
      .setDepth(53)
      .setInteractive();

    const title = this.scene.add
      .text(cx, cy - panelH / 2 + 30, t("profile.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(54);

    // Önizleme rozeti (Renk + Sembol + İsim + Baş harf)
    const previewName = this.draftName.trim() || "Barista";
    const previewBadge = this.scene.add
      .text(cx - 56, cy - panelH / 2 + 78, formatPlayerBadge(previewName, activeColorCfg.symbol), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "16px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: activeColorCfg.hex,
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setDepth(54);

    const editNameBtn = createRoundedButton(
      this.scene,
      cx + 128,
      cy - panelH / 2 + 78,
      142,
      44,
      t("profile.changeNameBtn"),
      () => {
        soundSystem.playClick();
        const entered = window.prompt(t("profile.namePrompt"), this.draftName);
        if (entered === null) return;
        const check = validatePlayerName(entered);
        if (!check.ok) {
          this.errorText = t(check.errorKey);
          this.render();
          return;
        }
        this.draftName = check.cleaned;
        this.errorText = "";
        this.render();
      },
      PALETTE.woodMain,
      PALETTE.woodDark,
    ).setDepth(55);

    const colorLabel = this.scene.add
      .text(cx, cy - panelH / 2 + 124, t("profile.colorLabel"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5)
      .setDepth(54);

    this.elements.push(dim, panel, blocker, title, previewBadge, editNameBtn, colorLabel);

    // 8 renkli önlük & renk körlüğü sembol ızgarası (2 satır × 4 sütun, >=52px dokunmatik)
    const cols = 4;
    const swW = 92;
    const swH = 54;
    const gapX = 14;
    const gapY = 12;
    const startX = cx - ((cols * swW + (cols - 1) * gapX) / 2) + swW / 2;
    const startY = cy - 20;

    PLAYER_IDENTITY_DATA.colors.forEach((c, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const sx = startX + col * (swW + gapX);
      const sy = startY + row * (swH + gapY);
      const isTaken = taken.has(c.hex.toUpperCase());
      const isSelected = c.hex.toUpperCase() === activeColorCfg.hex.toUpperCase();

      const cont = this.scene.add.container(sx, sy).setDepth(55);
      const bg = this.scene.add.graphics();
      bg.fillStyle(hexStringToNumber(c.hex), isTaken ? 0.35 : 1);
      bg.fillRoundedRect(-swW / 2, -swH / 2, swW, swH, 12);
      bg.lineStyle(isSelected ? 4 : 2, isSelected ? PALETTE.gold : PALETTE.outline, isTaken ? 0.45 : 0.95);
      bg.strokeRoundedRect(-swW / 2, -swH / 2, swW, swH, 12);

      const symTxt = this.scene.add
        .text(0, -7, isTaken ? "🔒" : c.symbol, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "16px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
        })
        .setOrigin(0.5);

      const lblTxt = this.scene.add
        .text(0, 12, c.label, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
        })
        .setOrigin(0.5);

      cont.add([bg, symTxt, lblTxt]);
      if (!isTaken) {
        cont.setSize(swW, swH).setInteractive({ useHandCursor: true });
        cont.on("pointerdown", () => {
          soundSystem.playClick();
          this.draftColor = c.hex;
          this.errorText = "";
          this.render();
        });
      }
      this.elements.push(cont);
    });

    if (this.errorText) {
      const err = this.scene.add
        .text(cx, cy + panelH / 2 - 90, this.errorText, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: "#B91C1C",
        })
        .setOrigin(0.5)
        .setDepth(54);
      this.elements.push(err);
    }

    const saveBtn = createRoundedButton(
      this.scene,
      cx - 76,
      cy + panelH / 2 - 40,
      180,
      46,
      t("profile.saveBtn"),
      () => {
        const check = validatePlayerName(this.draftName);
        if (!check.ok) {
          this.errorText = t(check.errorKey);
          this.render();
          return;
        }
        if (taken.has(activeColorCfg.hex.toUpperCase())) {
          this.errorText = t("profile.colorTaken");
          this.render();
          return;
        }
        soundSystem.playClick();
        const saved = profileStore.save({
          name: check.cleaned,
          color: activeColorCfg.hex,
          initialized: true,
        });
        const cb = this.options.onSaved;
        this.close();
        cb?.({ name: saved.name, color: saved.color });
      },
      PALETTE.success,
      0x40916c,
    ).setDepth(55);

    const cancelBtn = createRoundedButton(
      this.scene,
      cx + 112,
      cy + panelH / 2 - 40,
      132,
      46,
      t("shop.close"),
      () => {
        soundSystem.playClick();
        this.close();
      },
      PALETTE.woodDark,
      0x7d5330,
    ).setDepth(55);

    this.elements.push(saveBtn, cancelBtn);
  }
}

