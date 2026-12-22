import Phaser from "phaser";
import { BUBBLES_DATA, type BubbleEventPayload } from "@kahveciniz/shared";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

interface ActiveBubble {
  customerId: string;
  kind: "speech" | "emoji";
  container: Phaser.GameObjects.Container;
  width: number;
  height: number;
  remainingSec: number;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
}

/**
 * Konuşma balonları ve emoji tepkileri (🙄 😡 😍 ☕) sistemi.
 * Kısa süre görünür, üst üste binmeyi dikey kaydırma ile önler ve yumuşakça kaybolur.
 */
export class BubbleSystem {
  private readonly scene: Phaser.Scene;
  private readonly bubbles: ActiveBubble[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public spawn(payload: BubbleEventPayload, anchorX: number, anchorY: number): void {
    const duration = payload.durationSec ?? BUBBLES_DATA.displayDurationSec;
    const isEmoji = payload.kind === "emoji";

    const container = this.scene.add.container(anchorX, anchorY).setDepth(28);
    const bg = this.scene.add.graphics();
    const text = this.scene.add
      .text(0, 0, payload.text, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: isEmoji ? "18px" : "12px",
        fontStyle: isEmoji ? "normal" : "bold",
        color: PALETTE.uiTextDark,
        align: "center",
        wordWrap: { width: 170 },
      })
      .setOrigin(0.5);

    const width = isEmoji ? 34 : Math.max(64, Math.min(186, text.width + 20));
    const height = isEmoji ? 34 : Math.max(26, text.height + 12);

    bg.fillStyle(PALETTE.uiPanelBg, 0.97);
    if (isEmoji) {
      bg.fillCircle(0, 0, width / 2);
      bg.lineStyle(2, PALETTE.outline, 0.9);
      bg.strokeCircle(0, 0, width / 2);
    } else {
      bg.fillRoundedRect(-width / 2, -height / 2, width, height, 10);
      bg.lineStyle(2, PALETTE.outline, 0.85);
      bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 10);
      // Küçük konuşma kuyruğu
      bg.fillStyle(PALETTE.uiPanelBg, 0.97);
      bg.fillTriangle(-5, height / 2 - 1, 5, height / 2 - 1, 0, height / 2 + 6);
    }

    container.add([bg, text]);

    // Aynı müşteride aynı türde eski balon varsa değiştir (birikmeyi önle)
    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      const existing = this.bubbles[i];
      if (existing && existing.customerId === payload.customerId && existing.kind === payload.kind) {
        existing.container.destroy();
        this.bubbles.splice(i, 1);
      }
    }

    this.bubbles.push({
      customerId: payload.customerId,
      kind: payload.kind,
      container,
      width,
      height,
      remainingSec: duration,
      x: anchorX,
      y: anchorY,
      anchorX,
      anchorY,
    });
  }

  public update(
    dtSec: number,
    getAnchor: (customerId: string) => { x: number; y: number } | null,
  ): void {
    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      const b = this.bubbles[i];
      if (!b) {
        continue;
      }

      b.remainingSec -= dtSec;
      if (b.remainingSec <= 0) {
        b.container.destroy();
        this.bubbles.splice(i, 1);
        continue;
      }

      const fresh = getAnchor(b.customerId);
      if (fresh) {
        b.anchorX = fresh.x;
        b.anchorY = fresh.y;
      }

      if (b.kind === "emoji") {
        b.x = b.anchorX + 26;
        b.y = b.anchorY - 38;
      } else {
        b.x = b.anchorX;
        b.y = b.anchorY - 62;
      }

      // Ekran kenarlarına taşmayı önle
      const halfW = b.width / 2;
      b.x = Math.max(halfW + 12, Math.min(LAYOUT_METRICS.gameWidth - halfW - 12, b.x));
      b.y = Math.max(84, b.y);

      // Son 0.5 saniyede yumuşak kaybolma
      b.container.setAlpha(b.remainingSec < 0.5 ? b.remainingSec / 0.5 : 1);
    }

    // Üst üste binmeyi önle (basit AABB dikey ayırma)
    for (let i = 0; i < this.bubbles.length; i += 1) {
      const a = this.bubbles[i];
      if (!a) {
        continue;
      }
      for (let j = i + 1; j < this.bubbles.length; j += 1) {
        const b = this.bubbles[j];
        if (!b) {
          continue;
        }
        const overlapX = Math.abs(a.x - b.x) < (a.width + b.width) / 2 + 6;
        const overlapY = Math.abs(a.y - b.y) < (a.height + b.height) / 2 + 6;
        if (overlapX && overlapY) {
          b.y = Math.max(84, a.y - (a.height + b.height) / 2 - 8);
        }
      }
    }

    for (const b of this.bubbles) {
      b.container.setPosition(b.x, b.y);
    }
  }

  public clear(): void {
    for (const b of this.bubbles) {
      b.container.destroy();
    }
    this.bubbles.length = 0;
  }
}

