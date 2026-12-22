import Phaser from "phaser";
import { t } from "@kahveciniz/shared";
import { networkClient } from "../network/NetworkClient.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { CodeKeypadModal } from "../ui/CodeKeypadModal.js";
import { createRoundedButton } from "../ui/uiPrimitives.js";

/**
 * Giriş / Lobi ekranı (M5):
 * - Oda Oluştur (4 haneli oda kodu üretir)
 * - Oda Koduyla Katıl (mobil uyumlu ekran içi 4 haneli rakam tuş takımı)
 */
export class LobbyScene extends Phaser.Scene {
  private statusText!: Phaser.GameObjects.Text;
  private keypadModal!: CodeKeypadModal;
  private isConnecting = false;

  constructor() {
    super("LobbyScene");
  }

  public create(): void {
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;

    this.cameras.main.setBackgroundColor(PALETTE.canvasBg);

    const card = this.add.graphics();
    card.fillStyle(PALETTE.uiPanelBg, 1);
    card.fillRoundedRect(cx - 260, cy - 220, 520, 440, 22);
    card.lineStyle(4, PALETTE.uiPanelBorder, 1);
    card.strokeRoundedRect(cx - 260, cy - 220, 520, 440, 22);

    this.drawLogoCup(cx, cy - 144);

    this.add
      .text(cx, cy - 72, t("app.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "40px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, cy - 32, t("app.subtitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "15px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5);

    this.keypadModal = new CodeKeypadModal(this);

    createRoundedButton(
      this,
      cx,
      cy + 78,
      250,
      46,
      t("lobby.play"),
      () => {
        void this.handleCreateRoom(false);
      },
      PALETTE.uiButtonPrimary,
      PALETTE.uiButtonHover,
    );

    createRoundedButton(
      this,
      cx,
      cy + 134,
      250,
      46,
      t("lobby.joinRoom"),
      () => {
        if (this.isConnecting) {
          return;
        }
        this.keypadModal.open((code) => {
          void this.handleJoinByCode(code);
        });
      },
      PALETTE.woodMain,
      PALETTE.woodDark,
    );

    this.statusText = this.add
      .text(cx, cy + 186, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        color: PALETTE.uiTextMuted,
      })
      .setOrigin(0.5);

    // Kayıtlı kafe varsa "Kayıttan Devam Et" butonunu göster
    void networkClient.fetchSaveInfo().then((info) => {
      if (!info.exists || !this.scene.isActive("LobbyScene")) {
        return;
      }
      createRoundedButton(
        this,
        cx,
        cy + 20,
        360,
        46,
        t("lobby.continue", { day: info.day ?? 1, money: info.money ?? 0 }),
        () => {
          void this.handleCreateRoom(true);
        },
        PALETTE.success,
        0x40916c,
      );
    });
  }

  private drawLogoCup(x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(PALETTE.woodTop, 1);
    g.fillEllipse(x, y + 24, 72, 18);
    g.lineStyle(2.5, PALETTE.outline, 0.9);
    g.strokeEllipse(x, y + 24, 72, 18);

    g.lineStyle(5, PALETTE.outline, 0.9);
    g.strokeCircle(x + 24, y + 4, 10);

    g.fillStyle(PALETTE.uiButtonPrimary, 1);
    g.fillRoundedRect(x - 24, y - 16, 48, 38, 12);
    g.lineStyle(2.5, PALETTE.outline, 0.95);
    g.strokeRoundedRect(x - 24, y - 16, 48, 38, 12);

    g.fillStyle(PALETTE.coffeeLiquid, 1);
    g.fillEllipse(x, y - 12, 40, 10);

    g.lineStyle(2.5, PALETTE.uiPanelBorder, 0.9);
    g.lineBetween(x - 8, y - 24, x - 6, y - 34);
    g.lineBetween(x + 6, y - 24, x + 8, y - 34);
  }

  private async handleCreateRoom(loadSave: boolean): Promise<void> {
    if (this.isConnecting) {
      return;
    }
    this.isConnecting = true;
    this.statusText.setColor(PALETTE.uiTextMuted);
    this.statusText.setText(t("lobby.connecting"));

    try {
      await networkClient.connectToCafe({ loadSave });
      this.scene.start("CounterViewScene");
      this.scene.launch("HUDScene");
    } catch (err) {
      console.error("[Kahveciniz] Oda oluşturma hatası:", err);
      this.statusText.setColor("#C44536");
      this.statusText.setText(t("lobby.error"));
      this.isConnecting = false;
    }
  }

  private async handleJoinByCode(code: string): Promise<void> {
    if (this.isConnecting) {
      return;
    }
    this.isConnecting = true;
    this.statusText.setColor(PALETTE.uiTextMuted);
    this.statusText.setText(t("lobby.connecting"));

    try {
      await networkClient.joinCafeByCode(code);
      this.scene.start("CounterViewScene");
      this.scene.launch("HUDScene");
    } catch (err) {
      console.error("[Kahveciniz] Odaya katılma hatası:", err);
      this.statusText.setColor("#C44536");
      this.statusText.setText(t("lobby.roomNotFound"));
      this.isConnecting = false;
    }
  }
}
