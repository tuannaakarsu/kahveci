import Phaser from "phaser";
import { t } from "@kahveciniz/shared";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "./uiPrimitives.js";

/**
 * 4 haneli oda kodu girişi için ekran içi dokunmatik rakam tuş takımı.
 * Mobil sistem klavyesini tetiklemediği için canvas ölçeği ve yerleşimi bozulmaz.
 * (M5 Çok Oyunculu oda katılımında doğrudan kullanılacak.)
 */
export class CodeKeypadModal {
  private readonly scene: Phaser.Scene;
  private elements: Phaser.GameObjects.GameObject[] = [];
  private code = "";
  private displayText: Phaser.GameObjects.Text | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public open(onConfirm: (code: string) => void): void {
    this.close();
    this.code = "";

    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;

    const dim = this.scene.add
      .rectangle(cx, cy, LAYOUT_METRICS.gameWidth, LAYOUT_METRICS.gameHeight, 0x000000, 0.58)
      .setDepth(50)
      .setInteractive();
    dim.on("pointerdown", () => this.close());

    const panel = this.scene.add.graphics().setDepth(51);
    panel.fillStyle(PALETTE.uiPanelBg, 1);
    panel.fillRoundedRect(cx - 175, cy - 220, 350, 440, 20);
    panel.lineStyle(4, PALETTE.woodDark, 1);
    panel.strokeRoundedRect(cx - 175, cy - 220, 350, 440, 20);

    const blocker = this.scene.add
      .rectangle(cx, cy, 350, 440, 0x000000, 0)
      .setDepth(51)
      .setInteractive();

    const title = this.scene.add
      .text(cx, cy - 186, t("keypad.title"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(52);

    const codeBox = this.scene.add.graphics().setDepth(52);
    codeBox.fillStyle(0xf6ece0, 1);
    codeBox.fillRoundedRect(cx - 120, cy - 154, 240, 52, 12);
    codeBox.lineStyle(2, PALETTE.woodMain, 1);
    codeBox.strokeRoundedRect(cx - 120, cy - 154, 240, 52, 12);

    this.displayText = this.scene.add
      .text(cx, cy - 128, "_  _  _  _", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "28px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(53);

    this.elements = [dim, panel, blocker, title, codeBox, this.displayText];

    // 3x4 dokunmatik rakam tuş takımı (her tuş 84x48 >= 44px)
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "DEL", "0", "OK"];
    keys.forEach((key, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const kx = cx - 94 + col * 94;
      const ky = cy - 60 + row * 58;

      const label =
        key === "DEL" ? t("keypad.delete") : key === "OK" ? t("keypad.confirm") : key;
      const bg =
        key === "OK"
          ? PALETTE.success
          : key === "DEL"
            ? PALETTE.danger
            : PALETTE.woodMain;
      const hover =
        key === "OK"
          ? 0x40916c
          : key === "DEL"
            ? 0xc8553d
            : PALETTE.woodDark;

      const btn = createRoundedButton(
        this.scene,
        kx,
        ky,
        84,
        48,
        label,
        () => {
          if (key === "DEL") {
            this.code = this.code.slice(0, -1);
            this.refreshDisplay();
          } else if (key === "OK") {
            if (this.code.length === 4) {
              const result = this.code;
              this.close();
              onConfirm(result);
            }
          } else if (this.code.length < 4) {
            this.code += key;
            this.refreshDisplay();
          }
        },
        bg,
        hover,
      ).setDepth(54);

      this.elements.push(btn);
    });

    const cancelBtn = createRoundedButton(
      this.scene,
      cx,
      cy + 182,
      150,
      44,
      t("keypad.cancel"),
      () => this.close(),
      PALETTE.registerBody,
      0x2e3440,
    ).setDepth(54);
    this.elements.push(cancelBtn);
  }

  public close(): void {
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
    this.displayText = null;
  }

  private refreshDisplay(): void {
    if (!this.displayText) {
      return;
    }
    const chars = [0, 1, 2, 3].map((i) => this.code[i] ?? "_");
    this.displayText.setText(chars.join("  "));
  }
}

