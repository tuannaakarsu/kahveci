import Phaser from "phaser";
import { ECONOMY_DATA, t } from "@kahveciniz/shared";
import {
  CAFE_DOOR_RECT,
  CAFE_WINDOW_RECT,
  drawNeighborActivities,
  drawStreetBackdrop,
  drawStreetShops,
  drawStreetWalker,
} from "../entities/drawStreet.js";
import { networkClient } from "../network/NetworkClient.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { getViewportMetrics } from "../theme/viewport.js";

interface StreetWalker {
  x: number;
  y: number;
  speed: number;
  dir: 1 | -1;
  color: number;
  phase: number;
}

interface DirtSpot {
  x: number;
  y: number;
  radius: number;
  cleaned: boolean;
}

const WALKER_COLORS = [0xe07a5f, 0x457b9d, 0x81b29a, 0x9b5de5, 0xf4a261];

/**
 * Sokak / Cadde sahnesi:
 * - Ortada Kahveciniz, solda Fırın (ekmek dizen fırıncı), sağda Berber (tıraş eden berber)
 * - Yoldan geçen arka plan NPC'leri
 * - Sabah cam silme mini oyunu (lekeleri fareyle sil -> itibar + bahşiş bonusu)
 * - Kapıdan kafe içine dönüş
 */
export class StreetScene extends Phaser.Scene {
  private activityGraphics!: Phaser.GameObjects.Graphics;
  private walkersGraphics!: Phaser.GameObjects.Graphics;
  private windowOverlayGraphics!: Phaser.GameObjects.Graphics;
  private spongeGraphics!: Phaser.GameObjects.Graphics;
  private windowStatusText!: Phaser.GameObjects.Text;

  private walkers: StreetWalker[] = [];
  private dirtSpots: DirtSpot[] = [];
  private lastDirtDay = -1;
  private cleanRequestSent = false;

  constructor() {
    super("StreetScene");
  }

  public create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.canvasBg);
    this.cameras.main.scrollX = -getViewportMetrics(this).sideBleed;
    const onResize = (): void => {
      this.cameras.main.scrollX = -getViewportMetrics(this).sideBleed;
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
    });

    // Statik sokak ve dükkanlar
    const staticG = this.add.graphics().setDepth(0);
    drawStreetBackdrop(staticG);
    drawStreetShops(staticG);

    // Dükkan tabelaları
    this.addShopSign(166, 196, t("street.bakery"), "#FFFDF9");
    this.addShopSign(474, 178, t("app.title").toUpperCase(), "#FFFDF9");
    this.addShopSign(788, 196, t("street.barber"), "#FFFDF9");

    // Esnaf alt bilgi etiketleri
    this.add
      .text(166, 392, t("street.bakeryAction"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(5);

    this.add
      .text(792, 392, t("street.barberAction"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        color: PALETTE.uiTextDark,
      })
      .setOrigin(0.5)
      .setDepth(5);

    // Kafe kapısı etiketi + tıklanabilir alan (Kafeye Gir)
    const doorCx = CAFE_DOOR_RECT.x + CAFE_DOOR_RECT.w / 2;
    const doorCy = CAFE_DOOR_RECT.y + CAFE_DOOR_RECT.h / 2;

    this.add
      .text(doorCx, CAFE_DOOR_RECT.y - 12, t("street.enterCafe"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: "#2A9D8FEE",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(12);

    const doorZone = this.add
      .zone(doorCx, doorCy, CAFE_DOOR_RECT.w + 10, CAFE_DOOR_RECT.h + 10)
      .setInteractive({ useHandCursor: true })
      .setDepth(14);

    doorZone.on("pointerdown", () => {
      this.scene.switch("CafeScene");
    });

    // Esnaf animasyon katmanı
    this.activityGraphics = this.add.graphics().setDepth(4);

    // Cam silme katmanı ve durum yazısı
    this.windowOverlayGraphics = this.add.graphics().setDepth(6);
    this.spongeGraphics = this.add.graphics().setDepth(16);

    this.windowStatusText = this.add
      .text(
        CAFE_WINDOW_RECT.x + CAFE_WINDOW_RECT.w / 2,
        CAFE_WINDOW_RECT.y + CAFE_WINDOW_RECT.h + 16,
        "",
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
          backgroundColor: "#FFF8EECC",
          padding: { x: 8, y: 3 },
        },
      )
      .setOrigin(0.5)
      .setDepth(12);

    // Kaldırımda yürüyen NPC'ler
    this.walkersGraphics = this.add.graphics().setDepth(10);
    this.initWalkers();

    // Cam üzerinde fare hareketi / sürükleme ile silme
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.handleWindowPointer(pointer);
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.handleWindowPointer(pointer);
    });

    this.resetDirtSpotsIfNeeded();
    this.scene.bringToTop("HUDScene");
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.scene.bringToTop("HUDScene");
    });
  }

  public override update(time: number, delta: number): void {
    const dtSec = delta / 1000;
    const timeSec = time / 1000;

    this.resetDirtSpotsIfNeeded();
    drawNeighborActivities(this.activityGraphics, timeSec);
    this.updateWalkers(dtSec, timeSec);
    this.drawWindowState();
  }

  private addShopSign(x: number, y: number, label: string, color: string): void {
    this.add
      .text(x, y, label, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "19px",
        fontStyle: "bold",
        color,
      })
      .setOrigin(0.5)
      .setDepth(5);
  }

  private initWalkers(): void {
    this.walkers = [];
    for (let i = 0; i < 5; i += 1) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      this.walkers.push({
        x: 80 + i * 190,
        y: 446 + (i % 3) * 20,
        speed: 38 + i * 9,
        dir,
        color: WALKER_COLORS[i % WALKER_COLORS.length] ?? 0xe07a5f,
        phase: i * 1.4,
      });
    }
  }

  private updateWalkers(dtSec: number, timeSec: number): void {
    this.walkersGraphics.clear();
    const w = LAYOUT_METRICS.gameWidth;

    for (const npc of this.walkers) {
      npc.x += npc.dir * npc.speed * dtSec;
      if (npc.x > w + 40) {
        npc.x = -40;
      } else if (npc.x < -40) {
        npc.x = w + 40;
      }
      const bob = Math.sin(timeSec * 7 + npc.phase) * 2.2;
      drawStreetWalker(this.walkersGraphics, npc.x, npc.y, npc.color, bob);
    }
  }

  private resetDirtSpotsIfNeeded(): void {
    const state = networkClient.getState();
    const currentDay = state ? state.day : 1;

    if (state?.windowCleanedToday) {
      this.cleanRequestSent = true;
      for (const spot of this.dirtSpots) {
        spot.cleaned = true;
      }
      return;
    }

    if (this.lastDirtDay === currentDay && this.dirtSpots.length > 0) {
      return;
    }

    this.lastDirtDay = currentDay;
    this.cleanRequestSent = false;
    this.dirtSpots = [];

    const count = ECONOMY_DATA.windowCleanBonus.dirtSpotCount;
    const cols = 3;
    const rows = Math.max(1, Math.ceil(count / cols));
    const cellW = (CAFE_WINDOW_RECT.w - 36) / cols;
    const cellH = (CAFE_WINDOW_RECT.h - 32) / rows;

    for (let i = 0; i < count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const jitterX = (Math.random() - 0.5) * 14;
      const jitterY = (Math.random() - 0.5) * 10;
      this.dirtSpots.push({
        x: CAFE_WINDOW_RECT.x + 26 + col * cellW + cellW / 2 + jitterX,
        y: CAFE_WINDOW_RECT.y + 18 + row * cellH + cellH / 2 + jitterY,
        radius: 16 + Math.random() * 5,
        cleaned: false,
      });
    }
  }

  private handleWindowPointer(pointer: Phaser.Input.Pointer): void {
    const state = networkClient.getState();
    const overWindow =
      pointer.x >= CAFE_WINDOW_RECT.x &&
      pointer.x <= CAFE_WINDOW_RECT.x + CAFE_WINDOW_RECT.w &&
      pointer.y >= CAFE_WINDOW_RECT.y &&
      pointer.y <= CAFE_WINDOW_RECT.y + CAFE_WINDOW_RECT.h;

    this.spongeGraphics.clear();
    if (!overWindow || !state || state.phase !== "open" || state.windowCleanedToday) {
      return;
    }

    // Sünger görseli
    this.spongeGraphics.fillStyle(0xf6bd60, 0.95);
    this.spongeGraphics.fillRoundedRect(pointer.x - 14, pointer.y - 10, 28, 20, 6);
    this.spongeGraphics.lineStyle(2, PALETTE.outline, 0.9);
    this.spongeGraphics.strokeRoundedRect(pointer.x - 14, pointer.y - 10, 28, 20, 6);

    // Fare basılıyken veya cam üzerinde gezdirirken lekeleri temizle
    let remaining = 0;
    for (const spot of this.dirtSpots) {
      if (!spot.cleaned) {
        const dist = Math.hypot(pointer.x - spot.x, pointer.y - spot.y);
        if (dist <= spot.radius + 14) {
          spot.cleaned = true;
        }
      }
      if (!spot.cleaned) {
        remaining += 1;
      }
    }

    if (remaining === 0 && !this.cleanRequestSent) {
      this.cleanRequestSent = true;
      networkClient.sendCleanWindow();
    }
  }

  private drawWindowState(): void {
    const state = networkClient.getState();
    const g = this.windowOverlayGraphics;
    g.clear();

    // Cam parlama çizgileri
    g.lineStyle(3, 0xffffff, 0.45);
    g.lineBetween(
      CAFE_WINDOW_RECT.x + 16,
      CAFE_WINDOW_RECT.y + 42,
      CAFE_WINDOW_RECT.x + 48,
      CAFE_WINDOW_RECT.y + 12,
    );
    g.lineBetween(
      CAFE_WINDOW_RECT.x + 30,
      CAFE_WINDOW_RECT.y + 52,
      CAFE_WINDOW_RECT.x + 62,
      CAFE_WINDOW_RECT.y + 22,
    );

    if (state?.windowCleanedToday) {
      this.windowStatusText.setText(t("street.windowClean"));
      return;
    }

    let remaining = 0;
    for (const spot of this.dirtSpots) {
      if (spot.cleaned) {
        continue;
      }
      remaining += 1;
      g.fillStyle(0x8d7b68, 0.55);
      g.fillCircle(spot.x, spot.y, spot.radius);
      g.fillStyle(0x6e5d4c, 0.4);
      g.fillCircle(spot.x + 5, spot.y - 3, spot.radius * 0.55);
    }

    if (remaining > 0) {
      this.windowStatusText.setText(t("street.cleanHint", { remaining }));
    } else {
      this.windowStatusText.setText(t("street.windowClean"));
    }
  }
}
