import Phaser from "phaser";
import {
  DECOR_DATA,
  ECONOMY_DATA,
  EXPANSIONS_DATA,
  t,
  tileToWorld,
} from "@kahveciniz/shared";
import { artProvider } from "../art/ArtProvider.js";
import { drawCounter } from "../entities/drawCounter.js";
import { drawCafeFloorAndWalls } from "../entities/drawFurniture.js";
import {
  networkClient,
  type SyncedCafeState,
} from "../network/NetworkClient.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { createRoundedButton } from "../ui/uiPrimitives.js";

/**
 * Kuş Bakışı Kafe Planı — Dekorasyon & Genişletme Modu (M4):
 * - Satın alınan dekorları grid üzerinde seçip yerleştirme veya sürükle-bırak taşıma
 * - Sağ tık ile dekoru çantaya geri alma
 * - Kilitli Tuvalet & Mutfak alanlarını ve Ek Masaları satın alıp açma
 */
export class CafeScene extends Phaser.Scene {
  private readonly offsetX = LAYOUT_METRICS.cafeOffsetX;
  private readonly offsetY = 78;

  private titleText!: Phaser.GameObjects.Text;
  private roomsGraphics!: Phaser.GameObjects.Graphics;
  private tablesGraphics!: Phaser.GameObjects.Graphics;
  private decorGraphics!: Phaser.GameObjects.Graphics;
  private hoverGraphics!: Phaser.GameObjects.Graphics;

  private roomOverlayElements: Phaser.GameObjects.GameObject[] = [];
  private toolbarElements: Phaser.GameObjects.GameObject[] = [];

  private selectedBagDecorId: string | null = null;
  private selectedPlacedId: string | null = null;
  private draggingPlacedId: string | null = null;
  private dragStartTile: { x: number; y: number } | null = null;
  private lastUiFingerprint = "";
  private lastTablesFp = "";
  private lastDecorFp = "";

  constructor() {
    super("CafeScene");
  }

  public create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.canvasBg);
    this.input.mouse?.disableContextMenu();

    // Statik zemin, duvarlar ve tezgahı tek seferlik texture'a çevir (performans)
    if (!this.textures.exists("plan_static_bg")) {
      const tempBg = this.make.graphics({ x: 0, y: 0 }, false);
      drawCafeFloorAndWalls(tempBg, this.offsetX, this.offsetY);
      drawCounter(tempBg, this.offsetX, this.offsetY);
      tempBg.generateTexture(
        "plan_static_bg",
        LAYOUT_METRICS.gameWidth,
        LAYOUT_METRICS.gameHeight,
      );
      tempBg.destroy();
    }
    this.add.image(0, 0, "plan_static_bg").setOrigin(0, 0).setDepth(0);

    this.roomsGraphics = this.add.graphics().setDepth(2);
    this.tablesGraphics = this.add.graphics().setDepth(4);
    this.decorGraphics = this.add.graphics().setDepth(6);
    this.hoverGraphics = this.add.graphics().setDepth(8);

    this.titleText = this.add
      .text(LAYOUT_METRICS.gameWidth / 2, 74, "", {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: "#3E2C23DD",
        padding: { x: 10, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(15);

    // Grid etkileşimi (yerleştirme, sürükle-bırak taşıma, sağ tık kaldırma)
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.drawTileHover(pointer);
    });

    this.input.on(
      "pointerdown",
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        // Toolbar veya oda butonlarına tıklandıysa grid'e geçme (click-through engeli)
        if (currentlyOver.length > 0 || pointer.y >= 572) {
          return;
        }
        const state = networkClient.getState();
        if (!state || state.paused || state.phase !== "open") {
          return;
        }

        const tile = this.screenToTile(pointer.x, pointer.y);
        if (!tile) {
          return;
        }

        // Masada kirli fincan varsa dokunarak topla
        for (const table of state.tables.values()) {
          if (table.tileX === tile.x && table.tileY === tile.y && table.dirtyDishes > 0) {
            networkClient.sendCollectDirtyDishes(table.id);
            return;
          }
        }

        // Bu karoda zaten bir dekor var mı?
        const existing = this.findPlacedDecorAt(state, tile.x, tile.y);
        if (existing) {
          if (pointer.rightButtonDown()) {
            networkClient.sendRemoveDecor(existing.id);
            this.selectedPlacedId = null;
            return;
          }
          // Dokunmatik ve fare: seç + sürükleyerek taşıma başlat
          this.selectedPlacedId = existing.id;
          this.draggingPlacedId = existing.id;
          this.dragStartTile = tile;
          this.selectedBagDecorId = null;
          this.lastUiFingerprint = "";
          return;
        }

        this.selectedPlacedId = null;

        // Çantadan seçili dekor varsa boş karoya yerleştir
        if (this.selectedBagDecorId) {
          networkClient.sendPlaceDecor(this.selectedBagDecorId, tile.x, tile.y);
          const remaining = (state.ownedDecorInventory.get(this.selectedBagDecorId) ?? 0) - 1;
          if (remaining <= 0) {
            this.selectedBagDecorId = null;
          }
          this.lastUiFingerprint = "";
        }
      },
    );

    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.hoverGraphics.clear();
      if (!this.draggingPlacedId) {
        return;
      }
      const placedId = this.draggingPlacedId;
      const startTile = this.dragStartTile;
      this.draggingPlacedId = null;
      this.dragStartTile = null;

      const tile = this.screenToTile(pointer.x, pointer.y);
      if (tile && (!startTile || tile.x !== startTile.x || tile.y !== startTile.y)) {
        networkClient.sendMoveDecor(placedId, tile.x, tile.y);
      }
    });

    this.scene.bringToTop("HUDScene");
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.lastUiFingerprint = "";
      this.lastDecorFp = "";
      this.lastTablesFp = "";
      this.scene.bringToTop("HUDScene");
    });
  }

  public override update(): void {
    const state = networkClient.getState();
    if (!state) {
      return;
    }

    const baseTitle = t("plan.title", { score: state.decorScore });
    this.titleText.setText(
      this.selectedBagDecorId
        ? `${baseTitle} • Seçili: ${t(`decor.${this.selectedBagDecorId}`)} (Boş karoya dokun)`
        : baseTitle,
    );

    const tablesFp = Array.from(state.tables.values())
      .map((tb) => `${tb.id}:${tb.dirtyDishes}`)
      .join(",");
    if (tablesFp !== this.lastTablesFp) {
      this.lastTablesFp = tablesFp;
      this.drawTables(state);
    }

    const decorFp = this.computeDecorDrawFingerprint(state);
    if (decorFp !== this.lastDecorFp) {
      this.lastDecorFp = decorFp;
      this.drawPlacedDecor(state);
    }

    const fp = this.computeUiFingerprint(state);
    if (fp !== this.lastUiFingerprint) {
      this.lastUiFingerprint = fp;
      this.rebuildRoomOverlays(state);
      this.rebuildToolbar(state);
    }
  }

  private drawTables(state: SyncedCafeState): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    this.tablesGraphics.clear();
    state.tables.forEach((table) => {
      const world = tileToWorld(table.tileX, table.tileY, tileSize);
      const cx = this.offsetX + world.x;
      const cy = this.offsetY + world.y;
      artProvider.drawTableTopDown(this.tablesGraphics, cx, cy, table.seats);
      if (table.dirtyDishes > 0) {
        this.tablesGraphics.fillStyle(PALETTE.danger, 1);
        this.tablesGraphics.fillCircle(cx, cy - 4, 11);
        this.tablesGraphics.fillStyle(0xfffdf9, 1);
        this.tablesGraphics.fillRoundedRect(cx - 5, cy - 8, 10, 8, 2);
      }
    });
  }

  private drawPlacedDecor(state: SyncedCafeState): void {
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    this.decorGraphics.clear();
    state.placedDecor.forEach((placed) => {
      const world = tileToWorld(placed.tileX, placed.tileY, tileSize);
      artProvider.drawDecorTopDown(
        this.decorGraphics,
        placed.decorId,
        this.offsetX + world.x,
        this.offsetY + world.y,
      );
      if (placed.id === this.draggingPlacedId || placed.id === this.selectedPlacedId) {
        this.decorGraphics.lineStyle(3, PALETTE.gold, 1);
        this.decorGraphics.strokeRoundedRect(
          this.offsetX + placed.tileX * tileSize + 4,
          this.offsetY + placed.tileY * tileSize + 4,
          tileSize - 8,
          tileSize - 8,
          8,
        );
      }
    });
  }

  private rebuildRoomOverlays(state: SyncedCafeState): void {
    for (const el of this.roomOverlayElements) {
      el.destroy();
    }
    this.roomOverlayElements = [];
    this.roomsGraphics.clear();

    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const unlocked = Array.from(state.unlockedExpansions);

    for (const exp of EXPANSIONS_DATA) {
      if (exp.kind !== "room" || !exp.area) {
        continue;
      }
      const rx = this.offsetX + exp.area.x * tileSize;
      const ry = this.offsetY + exp.area.y * tileSize;
      const rw = exp.area.w * tileSize;
      const rh = exp.area.h * tileSize;
      const isOpen = unlocked.includes(exp.id);

      if (isOpen) {
        const roomTint = exp.id === "restroom" ? 0xdbeafe : 0xfef3c7;
        this.roomsGraphics.fillStyle(roomTint, 0.72);
        this.roomsGraphics.fillRoundedRect(rx + 2, ry + 2, rw - 4, rh - 4, 8);
        this.roomsGraphics.lineStyle(2.5, PALETTE.success, 0.9);
        this.roomsGraphics.strokeRoundedRect(rx + 2, ry + 2, rw - 4, rh - 4, 8);

        const openLbl = this.add
          .text(
            rx + rw / 2,
            exp.id === "kitchen" ? ry + 26 : ry + rh / 2,
            t("plan.openRoom", { name: t(exp.nameKey) }),
            {
              fontFamily: "Segoe UI, system-ui, sans-serif",
              fontSize: "12px",
              fontStyle: "bold",
              color: PALETTE.uiTextDark,
              align: "center",
            },
          )
          .setOrigin(0.5)
          .setDepth(11);
        this.roomOverlayElements.push(openLbl);

        // Mutfak alanında Lavabo / Bulaşık istasyonu
        if (exp.id === "kitchen") {
          const sinkX = rx + rw / 2;
          const sinkY = ry + rh / 2 + 12;
          this.roomsGraphics.fillStyle(0xcbd5e1, 1);
          this.roomsGraphics.fillRoundedRect(sinkX - 42, sinkY - 24, 84, 48, 8);
          this.roomsGraphics.fillStyle(0x93c5fd, 0.85);
          this.roomsGraphics.fillRoundedRect(sinkX - 32, sinkY - 14, 64, 28, 5);
          this.roomsGraphics.lineStyle(2, PALETTE.outline, 0.9);
          this.roomsGraphics.strokeRoundedRect(sinkX - 42, sinkY - 24, 84, 48, 8);

          const washLabel = state.sinkWashing
            ? t("dish.sinkWashing", { count: state.dirtyInSink })
            : state.dirtyInSink > 0
              ? t("dish.sinkWash", { count: state.dirtyInSink })
              : t("dish.sinkClean");

          const washBtn = createRoundedButton(
            this,
            sinkX,
            ry + rh - 24,
            rw - 12,
            34,
            washLabel,
            () => networkClient.sendWashDishes(),
            state.dirtyInSink > 0 ? PALETTE.info : 0x6b7280,
            state.dirtyInSink > 0 ? 0x3b82f6 : 0x6b7280,
          ).setDepth(14);
          this.roomOverlayElements.push(washBtn);
        }
      } else {
        this.roomsGraphics.fillStyle(0x2b211b, 0.72);
        this.roomsGraphics.fillRoundedRect(rx + 2, ry + 2, rw - 4, rh - 4, 8);
        this.roomsGraphics.lineStyle(2.5, PALETTE.warning, 0.9);
        this.roomsGraphics.strokeRoundedRect(rx + 2, ry + 2, rw - 4, rh - 4, 8);

        const canAfford = state.money >= exp.cost;
        const btn = createRoundedButton(
          this,
          rx + rw / 2,
          ry + rh / 2,
          rw - 14,
          56,
          t("plan.lockedRoom", { name: t(exp.nameKey), cost: exp.cost }),
          () => networkClient.sendBuyExpansion(exp.id),
          canAfford ? PALETTE.warning : 0x6b7280,
          canAfford ? 0xe08b46 : 0x6b7280,
        ).setDepth(14);
        this.roomOverlayElements.push(btn);
      }
    }
  }

  private rebuildToolbar(state: SyncedCafeState): void {
    for (const el of this.toolbarElements) {
      el.destroy();
    }
    this.toolbarElements = [];

    const barY = 594;
    const unlocked = Array.from(state.unlockedExpansions);

    // Sol: Ek Masa genişletme butonları
    let cursorX = 112;
    for (const exp of EXPANSIONS_DATA) {
      if (exp.kind !== "table") {
        continue;
      }
      const owned = unlocked.includes(exp.id);
      if (owned) {
        continue;
      }
      const reqsMet = exp.requires.every((r) => unlocked.includes(r));
      const canBuy = reqsMet && state.money >= exp.cost;

      const btn = createRoundedButton(
        this,
        cursorX,
        barY,
        152,
        32,
        `+ ${t(exp.nameKey)} (${exp.cost} TL)`,
        () => networkClient.sendBuyExpansion(exp.id),
        canBuy ? PALETTE.success : 0x6b7280,
        canBuy ? 0x40916c : 0x6b7280,
      ).setDepth(16);
      this.toolbarElements.push(btn);
      cursorX += 162;
    }

    // Sağ: Çantadaki yerleştirilebilir dekor eşyaları
    let bagCountTotal = 0;
    let bagX = Math.max(cursorX + 20, 420);
    for (const item of DECOR_DATA) {
      const count = state.ownedDecorInventory.get(item.id) ?? 0;
      if (count <= 0) {
        continue;
      }
      bagCountTotal += count;
      const isSelected = this.selectedBagDecorId === item.id;
      const btn = createRoundedButton(
        this,
        bagX,
        barY,
        128,
        32,
        `${t(item.nameKey)} (${count})`,
        () => {
          this.selectedBagDecorId = isSelected ? null : item.id;
          this.draggingPlacedId = null;
          this.lastUiFingerprint = "";
        },
        isSelected ? PALETTE.gold : PALETTE.uiButtonPrimary,
        isSelected ? PALETTE.warning : PALETTE.uiButtonHover,
      ).setDepth(16);
      this.toolbarElements.push(btn);
      bagX += 136;
    }

    // Dokunmatik uyumlu: seçili yerleşik dekor varsa "Çantaya Al" butonu göster
    if (this.selectedPlacedId && state.placedDecor.has(this.selectedPlacedId)) {
      const placedIdToRemove = this.selectedPlacedId;
      const removeBtn = createRoundedButton(
        this,
        LAYOUT_METRICS.gameWidth - 96,
        barY,
        120,
        36,
        t("plan.removeBtn"),
        () => {
          networkClient.sendRemoveDecor(placedIdToRemove);
          this.selectedPlacedId = null;
          this.lastUiFingerprint = "";
        },
        PALETTE.danger,
        0xc8553d,
      ).setDepth(17);
      this.toolbarElements.push(removeBtn);
    }

    if (bagCountTotal === 0) {
      const emptyMsg = this.add
        .text(640, barY, t("plan.emptyBag"), {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          color: "#E8DCCB",
        })
        .setOrigin(0.5)
        .setDepth(16);
      this.toolbarElements.push(emptyMsg);
    }
  }

  private drawTileHover(pointer: Phaser.Input.Pointer): void {
    this.hoverGraphics.clear();
    if (!this.selectedBagDecorId && !this.draggingPlacedId) {
      return;
    }
    const tile = this.screenToTile(pointer.x, pointer.y);
    if (!tile) {
      return;
    }
    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const sx = this.offsetX + tile.x * tileSize;
    const sy = this.offsetY + tile.y * tileSize;

    this.hoverGraphics.fillStyle(PALETTE.success, 0.25);
    this.hoverGraphics.fillRoundedRect(sx + 2, sy + 2, tileSize - 4, tileSize - 4, 8);
    this.hoverGraphics.lineStyle(2.5, PALETTE.success, 0.95);
    this.hoverGraphics.strokeRoundedRect(sx + 2, sy + 2, tileSize - 4, tileSize - 4, 8);
  }

  private screenToTile(screenX: number, screenY: number): { x: number; y: number } | null {
    const { cols, rows, tileSize } = ECONOMY_DATA.cafeGrid;
    const tx = Math.floor((screenX - this.offsetX) / tileSize);
    const ty = Math.floor((screenY - this.offsetY) / tileSize);
    if (tx < 0 || tx >= cols || ty < 0 || ty >= rows) {
      return null;
    }
    return { x: tx, y: ty };
  }

  private findPlacedDecorAt(
    state: SyncedCafeState,
    tileX: number,
    tileY: number,
  ): { id: string; decorId: string } | null {
    for (const placed of state.placedDecor.values()) {
      if (placed.tileX === tileX && placed.tileY === tileY) {
        return { id: placed.id, decorId: placed.decorId };
      }
    }
    return null;
  }

  private computeDecorDrawFingerprint(state: SyncedCafeState): string {
    const parts: string[] = [];
    state.placedDecor.forEach((p) => {
      parts.push(`${p.id}:${p.decorId}:${p.tileX},${p.tileY}`);
    });
    return `${parts.join("|")}|${this.draggingPlacedId ?? ""}|${this.selectedPlacedId ?? ""}`;
  }

  private computeUiFingerprint(state: SyncedCafeState): string {
    const exp = Array.from(state.unlockedExpansions).join(",");
    const bag = DECOR_DATA.map((d) => `${d.id}:${state.ownedDecorInventory.get(d.id) ?? 0}`).join(",");
    return `${state.money}|${exp}|${bag}|${this.selectedBagDecorId ?? ""}|${this.selectedPlacedId ?? ""}|${state.dirtyInSink}|${state.sinkWashing}`;
  }
}
