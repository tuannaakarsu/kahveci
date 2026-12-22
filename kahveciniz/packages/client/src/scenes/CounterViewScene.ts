import Phaser from "phaser";
import { ECONOMY_DATA, EXPANSIONS_BY_ID, MINIGAME_SKILLS_BY_ID, t } from "@kahveciniz/shared";
import type { ArtId } from "../art/ArtManifest.js";
import { artProvider } from "../art/ArtProvider.js";
import {
  BACK_EQUIPMENT_SLOTS,
  BACK_METRICS,
  BACK_VIEW_OFFSET_X,
} from "../entities/drawBackView.js";
import {
  COUNTER_EQUIPMENT_SLOTS,
  COUNTER_METRICS,
  COUNTER_WINDOW_RECT,
} from "../entities/drawCounterView.js";
import {
  networkClient,
  type SyncedCustomer,
  type SyncedPlayer,
  type SyncedStaff,
  type SyncedStation,
} from "../network/NetworkClient.js";
import { BubbleSystem } from "../systems/BubbleSystem.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";
import { BrewSelectModal } from "../ui/BrewSelectModal.js";
import { LatteArtModal } from "../ui/LatteArtModal.js";
import { PastryShowcaseModal } from "../ui/PastryShowcaseModal.js";
import { RegisterOrderModal } from "../ui/RegisterOrderModal.js";
import { StationCloseupModal } from "../ui/StationCloseupModal.js";
import { TurkishFoamModal } from "../ui/TurkishFoamModal.js";
import { createRoundedButton } from "../ui/uiPrimitives.js";

type CounterFacing = "front" | "back";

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

interface CustomerViewVisual {
  container: Phaser.GameObjects.Container;
  graphics: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  curX: number;
  curY: number;
  curScale: number;
}

interface CounterStationVisual {
  graphics: Phaser.GameObjects.Graphics;
  nameLabel: Phaser.GameObjects.Text;
  statusLabel: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  zoomBtn: Phaser.GameObjects.Text;
  prevStatus: string;
}

const WALKER_COLORS = [0xe07a5f, 0x457b9d, 0x81b29a, 0x9b5de5, 0xf4a261];

/**
 * Çift Görünümlü Tezgah Arkası Sahnesi (F2):
 * - Ön Görünüm (x: 0..960): Müşteriler, Kasa, Servis Altlığı, Pasta Vitrini, Büyük Vitrin Camı & Sokak, Çöp
 * - Arka Görünüm (x: 960..1920): Askılı Stok Rafları, Kahve Makineleri, Lavabo & Süzgeç, Pedallı Çöp, Mutfak/Tuvalet Kapıları
 * - Kenar okları veya yatay dokunmatik kaydırma (swipe) ile yumuşak kamera geçişi
 */
export class CounterViewScene extends Phaser.Scene {
  private facing: CounterFacing = "front";
  private isTransitioning = false;
  private swipeStartX: number | null = null;
  private swipeStartY: number | null = null;

  // Ön Görünüm katmanları
  private windowStreetGraphics!: Phaser.GameObjects.Graphics;
  private streetWalkersGraphics!: Phaser.GameObjects.Graphics;
  private windowDirtGraphics!: Phaser.GameObjects.Graphics;
  private decorCounterGraphics!: Phaser.GameObjects.Graphics;
  private extraTablesGraphics!: Phaser.GameObjects.Graphics;
  private dirtyTableGraphics!: Phaser.GameObjects.Graphics;
  private registerGraphics!: Phaser.GameObjects.Graphics;
  private frontHeldCupGraphics!: Phaser.GameObjects.Graphics;
  private frontTrashGraphics!: Phaser.GameObjects.Graphics;
  private spongeGraphics!: Phaser.GameObjects.Graphics;

  // Arka Görünüm katmanları
  private backStockGraphics!: Phaser.GameObjects.Graphics;
  private backDoorsGraphics!: Phaser.GameObjects.Graphics;
  private backTrashGraphics!: Phaser.GameObjects.Graphics;
  private backHeldCupGraphics!: Phaser.GameObjects.Graphics;
  private kitchenDoorLabel!: Phaser.GameObjects.Text;
  private restroomDoorLabel!: Phaser.GameObjects.Text;

  // Ortak / HUD bağlantılı öğeler
  private registerLabel!: Phaser.GameObjects.Text;
  private windowBadgeText!: Phaser.GameObjects.Text;
  private porcelainText!: Phaser.GameObjects.Text;
  private sinkBtnText!: Phaser.GameObjects.Text;
  private sinkBtnBg!: Phaser.GameObjects.Graphics;
  private toBackBtn!: Phaser.GameObjects.Container;
  private toFrontBtn!: Phaser.GameObjects.Container;

  private readonly dirtyTableBadges = new Map<string, Phaser.GameObjects.Text>();
  private readonly stockCountTexts = new Map<string, Phaser.GameObjects.Text>();

  private bubbleSystem!: BubbleSystem;
  private closeupModal!: StationCloseupModal;
  private latteArtModal!: LatteArtModal;
  private turkishFoamModal!: TurkishFoamModal;
  private pastryShowcaseModal!: PastryShowcaseModal;
  private registerOrderModal!: RegisterOrderModal;
  private brewSelectModal!: BrewSelectModal;
  private minigameActionBtn: Phaser.GameObjects.Container | null = null;
  private lastMinigamePromptKey = "";
  private unsubBubble: (() => void) | null = null;

  private readonly customerVisuals = new Map<string, CustomerViewVisual>();
  private readonly stationVisuals = new Map<string, CounterStationVisual>();
  private readonly crewVisuals = new Map<
    string,
    { container: Phaser.GameObjects.Container; graphics: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }
  >();

  private walkers: StreetWalker[] = [];
  private dirtSpots: DirtSpot[] = [];
  private lastDirtDay = -1;
  private cleanRequestSent = false;
  private trashLidTimer = 0;

  private lastStockFp = "";
  private lastDecorFp = "";
  private lastTablesFp = "";
  private lastDoorsFp = "";
  private lastRegisterOrdering: boolean | null = null;

  constructor() {
    super("CounterViewScene");
  }

  public create(): void {
    const w = LAYOUT_METRICS.gameWidth;
    const h = LAYOUT_METRICS.gameHeight;

    this.cameras.main.setBackgroundColor(PALETTE.canvasBg);
    this.cameras.main.setBounds(0, 0, w * 2, h);
    this.cameras.main.scrollX = 0;
    this.facing = "front";
    this.registry.set("counterFacing", "front");

    // ================= ÖN GÖRÜNÜM (x: 0..960) =================
    this.windowStreetGraphics = this.add.graphics().setDepth(0);
    this.streetWalkersGraphics = this.add.graphics().setDepth(1);
    this.initWalkers();

    this.windowDirtGraphics = this.add.graphics().setDepth(2);

    const frontShellKey = artProvider.ensureBakedLayer(
      this,
      "front_interior_shell",
      "counter_interior_shell_f3",
    );
    this.add.image(0, 0, frontShellKey).setOrigin(0, 0).setDepth(3);

    this.decorCounterGraphics = this.add.graphics().setDepth(5.5);
    this.extraTablesGraphics = this.add.graphics().setDepth(4);
    this.dirtyTableGraphics = this.add.graphics().setDepth(6);

    // Ön görünüm tabelaları (Fırın, Berber, Kara Tahta Menü)
    this.add
      .text(COUNTER_WINDOW_RECT.x + 118, COUNTER_WINDOW_RECT.y + 56, t("street.bakery"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5)
      .setDepth(3);

    this.add
      .text(
        COUNTER_WINDOW_RECT.x + COUNTER_WINDOW_RECT.w - 118,
        COUNTER_WINDOW_RECT.y + 56,
        t("street.barber"),
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
        },
      )
      .setOrigin(0.5)
      .setDepth(3);

    this.add
      .text(738, 136, t("view.chalkboardTitle"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: "#F6EFE6",
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.windowBadgeText = this.add
      .text(
        COUNTER_WINDOW_RECT.x + COUNTER_WINDOW_RECT.w / 2,
        COUNTER_WINDOW_RECT.y + COUNTER_WINDOW_RECT.h + 4,
        "",
        {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
          backgroundColor: "#FFF8EEDD",
          padding: { x: 8, y: 2 },
        },
      )
      .setOrigin(0.5)
      .setDepth(4);

    const frontCounterKey = artProvider.ensureBakedLayer(
      this,
      "front_counter_wood",
      "counter_fg_wood_f3",
    );
    this.add.image(0, 0, frontCounterKey).setOrigin(0, 0).setDepth(10);

    // Kasa (Ön Görünüm sol)
    this.registerGraphics = this.add.graphics().setDepth(12);
    this.registerLabel = this.add
      .text(COUNTER_METRICS.registerX, COUNTER_METRICS.registerY + 48, t("register.label"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
        backgroundColor: "#FFF8EEEE",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(14);

    const regMetrics = artProvider.getMetrics("register");
    const registerZone = this.add
      .zone(
        COUNTER_METRICS.registerX + regMetrics.hitOffsetX,
        COUNTER_METRICS.registerY + regMetrics.hitOffsetY,
        regMetrics.hitWidth,
        regMetrics.hitHeight,
      )
      .setInteractive({ useHandCursor: true })
      .setDepth(15);

    registerZone.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.paused || st.phase !== "open" || this.anyModalOpen()) return;
      soundSystem.playClick();
      this.openRegisterOrFallback(st);
    });

    this.frontHeldCupGraphics = this.add.graphics().setDepth(13);
    this.frontTrashGraphics = this.add.graphics().setDepth(17);
    this.createTrashZone(COUNTER_METRICS.frontTrashX, COUNTER_METRICS.frontTrashY);

    this.spongeGraphics = this.add.graphics().setDepth(20);

    // ================= ARKA GÖRÜNÜM (x: 960..1920) =================
    const backShellKey = artProvider.ensureBakedLayer(
      this,
      "back_view_shell",
      "back_view_static_f3",
    );
    this.add.image(BACK_VIEW_OFFSET_X, 0, backShellKey).setOrigin(0, 0).setDepth(3);

    // ================= F3 ATMOSFER & VİNYET (ArtProvider Önbellekli Texture) =================
    const frontAtmKey = artProvider.ensureBakedLayer(
      this,
      "front_atmosphere",
      "front_atmosphere_f3",
    );
    this.add.image(0, 0, frontAtmKey).setOrigin(0, 0).setDepth(19);

    const backAtmKey = artProvider.ensureBakedLayer(
      this,
      "back_atmosphere",
      "back_atmosphere_f3",
    );
    this.add.image(BACK_VIEW_OFFSET_X, 0, backAtmKey).setOrigin(0, 0).setDepth(19);

    const vignetteKey = artProvider.ensureBakedLayer(
      this,
      "cafe_vignette",
      "cafe_vignette_f3",
    );
    this.add.image(0, 0, vignetteKey).setOrigin(0, 0).setScrollFactor(0).setDepth(21);

    this.backDoorsGraphics = this.add.graphics().setDepth(4);
    this.backStockGraphics = this.add.graphics().setDepth(6);
    this.backTrashGraphics = this.add.graphics().setDepth(17);
    this.backHeldCupGraphics = this.add.graphics().setDepth(13);

    this.createTrashZone(BACK_METRICS.trashX, BACK_METRICS.trashY);

    // Mutfak & Tuvalet Kapıları (tıklanabilir)
    this.kitchenDoorLabel = this.add
      .text(BACK_METRICS.kitchenDoorX, BACK_METRICS.kitchenDoorY - 52, t("view.kitchenDoor"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(6);

    const kDoorM = artProvider.getMetrics("kitchen_door");
    const kitchenDoorZone = this.add
      .zone(
        BACK_METRICS.kitchenDoorX + kDoorM.hitOffsetX,
        BACK_METRICS.kitchenDoorY + kDoorM.hitOffsetY,
        kDoorM.hitWidth,
        kDoorM.hitHeight,
      )
      .setInteractive({ useHandCursor: true })
      .setDepth(8);
    kitchenDoorZone.on("pointerdown", () => this.handleRoomDoorTap("kitchen"));

    this.restroomDoorLabel = this.add
      .text(BACK_METRICS.restroomDoorX, BACK_METRICS.restroomDoorY - 52, t("view.restroomDoor"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(6);

    const rDoorM = artProvider.getMetrics("restroom_door");
    const restroomDoorZone = this.add
      .zone(
        BACK_METRICS.restroomDoorX + rDoorM.hitOffsetX,
        BACK_METRICS.restroomDoorY + rDoorM.hitOffsetY,
        rDoorM.hitWidth,
        rDoorM.hitHeight,
      )
      .setInteractive({ useHandCursor: true })
      .setDepth(8);
    restroomDoorZone.on("pointerdown", () => this.handleRoomDoorTap("restroom"));

    // Arka raf stok sayaç etiketleri
    const shelfSpecs: Array<[string, number, number, string]> = [
      ["coffee_beans", BACK_VIEW_OFFSET_X + 124, 172, t("counter.beans")],
      ["cup", BACK_VIEW_OFFSET_X + 228, 172, t("counter.cups")],
      ["turkish_coffee", BACK_VIEW_OFFSET_X + 96, 238, t("counter.turkish")],
      ["cocoa", BACK_VIEW_OFFSET_X + 188, 238, t("counter.cocoa")],
      ["milk", BACK_VIEW_OFFSET_X + 372, 172, t("counter.milk")],
      ["ice", BACK_VIEW_OFFSET_X + 462, 172, t("counter.ice")],
    ];
    for (const [id, lx, ly, label] of shelfSpecs) {
      const txt = this.add
        .text(lx, ly, `${label}: 0`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "10px",
          fontStyle: "bold",
          color: PALETTE.uiTextLight,
          backgroundColor: "#3E2C23CC",
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(13);
      this.stockCountTexts.set(id, txt);
    }

    // Arka görünüm Lavabo & Porselen kontrolü
    this.porcelainText = this.add
      .text(BACK_METRICS.sinkX, 434, t("dish.porcelainCount", { clean: 4, max: 4 }), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: PALETTE.uiTextDark,
        backgroundColor: "#FFF8EEEE",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(14);

    const sinkBtn = this.add.container(BACK_METRICS.sinkX, 578).setDepth(18);
    this.sinkBtnBg = this.add.graphics();
    this.sinkBtnText = this.add
      .text(0, 0, t("dish.sinkClean"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    sinkBtn.add([this.sinkBtnBg, this.sinkBtnText]);
    sinkBtn.setSize(156, 44).setInteractive({ useHandCursor: true });
    sinkBtn.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.paused || st.phase !== "open") return;
      if (st.dirtyInSink > 0 && !st.sinkWashing) {
        soundSystem.playClick();
        networkClient.sendWashDishes();
      }
    });

    // ================= EKRAN KENARI DÖN OKLARI (Sabit Ekran) =================
    this.toBackBtn = createRoundedButton(
      this,
      w - 64,
      316,
      104,
      48,
      t("view.toBack"),
      () => this.switchFacing("back"),
      PALETTE.uiButtonPrimary,
      PALETTE.uiButtonHover,
    )
      .setScrollFactor(0)
      .setDepth(26);

    this.toFrontBtn = createRoundedButton(
      this,
      64,
      316,
      108,
      48,
      t("view.toFront"),
      () => this.switchFacing("front"),
      PALETTE.warning,
      0xe08b46,
    )
      .setScrollFactor(0)
      .setDepth(26)
      .setVisible(false);

    // ================= MODALLAR & BALONLAR =================
    this.bubbleSystem = new BubbleSystem(this);
    this.brewSelectModal = new BrewSelectModal(this);
    this.closeupModal = new StationCloseupModal(this, (stId, eqId) => {
      this.brewSelectModal.open(stId, eqId);
    });
    this.latteArtModal = new LatteArtModal(this);
    this.turkishFoamModal = new TurkishFoamModal(this);
    this.pastryShowcaseModal = new PastryShowcaseModal(this);
    this.registerOrderModal = new RegisterOrderModal(this);

    this.unsubBubble = networkClient.onBubble((payload) => {
      const vis = this.customerVisuals.get(payload.customerId);
      const ax = vis ? vis.curX : w / 2;
      const ay = vis ? vis.curY - 12 : 340;
      this.bubbleSystem.spawn(payload, ax, ay);
    });

    // Cam silme + Dokunmatik yatay kaydırma (swipe)
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.handleWindowPointer(pointer);
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.handleWindowPointer(pointer);
      if (!this.anyModalOpen() && !this.isOverFrontWindow(pointer)) {
        this.swipeStartX = pointer.x;
        this.swipeStartY = pointer.y;
      } else {
        this.swipeStartX = null;
        this.swipeStartY = null;
      }
    });
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.spongeGraphics.clear();
      if (this.swipeStartX !== null && this.swipeStartY !== null && !this.anyModalOpen()) {
        const dx = pointer.x - this.swipeStartX;
        const dy = pointer.y - this.swipeStartY;
        if (Math.abs(dx) > 75 && Math.abs(dy) < 64) {
          if (dx < 0 && this.facing === "front") {
            this.switchFacing("back");
          } else if (dx > 0 && this.facing === "back") {
            this.switchFacing("front");
          }
        }
      }
      this.swipeStartX = null;
      this.swipeStartY = null;
    });
    this.input.on("gameout", () => {
      this.spongeGraphics.clear();
      this.swipeStartX = null;
      this.swipeStartY = null;
    });

    this.events.on("switchToFront", () => this.switchFacing("front"));

    this.resetDirtSpotsIfNeeded();
    this.scene.bringToTop("HUDScene");
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.lastDecorFp = "";
      this.lastTablesFp = "";
      this.scene.bringToTop("HUDScene");
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubBubble?.();
      this.bubbleSystem.clear();
      this.closeupModal.close();
      this.latteArtModal.close();
      this.turkishFoamModal.close();
      this.pastryShowcaseModal.close();
    });
  }

  public switchFacing(target: CounterFacing): void {
    if (this.facing === target || this.isTransitioning || this.anyModalOpen()) {
      return;
    }
    this.facing = target;
    this.registry.set("counterFacing", target);
    this.isTransitioning = true;
    soundSystem.playClick();

    const targetScrollX = target === "back" ? BACK_VIEW_OFFSET_X : 0;
    this.toBackBtn.setVisible(target === "front");
    this.toFrontBtn.setVisible(target === "back");

    this.tweens.add({
      targets: this.cameras.main,
      scrollX: targetScrollX,
      duration: 280,
      ease: "Sine.easeInOut",
      onComplete: () => {
        this.isTransitioning = false;
      },
    });
  }

  public override update(time: number, delta: number): void {
    const state = networkClient.getState();
    const isPaused = Boolean(state?.paused);
    const dtSec = isPaused ? 0 : delta / 1000;
    const timeSec = time / 1000;

    // Ön görünüm pencere sokağı yalnızca ön görünümde veya geçiş sırasında güncellenir
    if (this.facing === "front" || this.isTransitioning) {
      this.windowStreetGraphics.clear();
      artProvider.drawWindowStreet(this.windowStreetGraphics, isPaused ? 0 : timeSec);
      this.updateWalkers(dtSec, timeSec);
      this.resetDirtSpotsIfNeeded();
      this.drawWindowDirtAndShine();
    }

    if (!state) {
      return;
    }

    if (state.phase !== "open") {
      if (this.closeupModal.isOpen()) this.closeupModal.close();
      if (this.latteArtModal.isOpen()) this.latteArtModal.close();
      if (this.turkishFoamModal.isOpen()) this.turkishFoamModal.close();
      if (this.pastryShowcaseModal.isOpen()) this.pastryShowcaseModal.close();
      if (this.registerOrderModal.isOpen()) this.registerOrderModal.close();
      if (this.brewSelectModal.isOpen()) this.brewSelectModal.close();
    }

    this.turkishFoamModal.update(dtSec, timeSec);
    this.pastryShowcaseModal.update(state);
    this.registerOrderModal.update(state);
    this.syncMinigamePrompt(state);
    this.syncCustomers(state.customers, dtSec);
    this.syncStations(state.stations, timeSec);
    this.syncStockShelves(state.inventory);
    this.syncBackDoors(state);
    this.syncDishware(state);
    this.syncCrewBar(state.players, state.staff);

    const decorFp = this.computeDecorFingerprint(state.placedDecor);
    if (decorFp !== this.lastDecorFp) {
      this.lastDecorFp = decorFp;
      artProvider.drawDecorInCounterView(this.decorCounterGraphics, state.placedDecor);
    }

    const tablesFp = Array.from(state.tables.keys()).join(",");
    if (tablesFp !== this.lastTablesFp) {
      this.lastTablesFp = tablesFp;
      this.drawExtraTablesInCounterView(state.tables);
    }

    let hasOrdering = false;
    state.customers.forEach((c) => {
      if (c.state === "ordering" && !c.orderTaken) {
        hasOrdering = true;
      }
    });
    if (this.lastRegisterOrdering !== hasOrdering) {
      this.lastRegisterOrdering = hasOrdering;
      artProvider.drawRegister(
        this.registerGraphics,
        COUNTER_METRICS.registerX,
        COUNTER_METRICS.registerY,
        hasOrdering,
      );
      this.registerLabel.setText(hasOrdering ? t("register.takeOrder") : t("register.label"));
    }

    // Eldeki bardak hem Ön hem Arka tepside görünür
    const me = state.players.get(networkClient.getSessionId());
    const holdingId = me ? me.holdingRecipeId : "";
    artProvider.drawHeldCupOnTray(this.frontHeldCupGraphics, holdingId, timeSec);
    this.drawBackHeldCup(holdingId, timeSec);

    if (this.trashLidTimer > 0) {
      this.trashLidTimer = Math.max(0, this.trashLidTimer - dtSec);
    }
    const lidRatio = this.trashLidTimer > 0 ? Math.sin((this.trashLidTimer / 0.42) * Math.PI) : 0;
    artProvider.drawTrashBin(
      this.frontTrashGraphics,
      COUNTER_METRICS.frontTrashX,
      COUNTER_METRICS.frontTrashY,
      lidRatio,
      holdingId !== "",
    );
    artProvider.drawTrashBin(
      this.backTrashGraphics,
      BACK_METRICS.trashX,
      BACK_METRICS.trashY,
      lidRatio,
      holdingId !== "",
    );

    this.bubbleSystem.update(dtSec, (customerId) => {
      const vis = this.customerVisuals.get(customerId);
      return vis ? { x: vis.curX, y: vis.curY - 12 } : null;
    });
  }

  private anyModalOpen(): boolean {
    return (
      this.closeupModal.isOpen() ||
      this.latteArtModal.isOpen() ||
      this.turkishFoamModal.isOpen() ||
      this.pastryShowcaseModal.isOpen() ||
      this.registerOrderModal.isOpen() ||
      this.brewSelectModal.isOpen()
    );
  }

  private openRegisterOrFallback(
    state: NonNullable<ReturnType<typeof networkClient.getState>>,
  ): void {
    let front: SyncedCustomer | null = null;
    state.customers.forEach((c) => {
      if (!front && c.state === "ordering" && !c.orderTaken) {
        front = c;
      }
    });
    if (front) {
      this.registerOrderModal.open(front, state.cleanPorcelain);
    } else {
      networkClient.sendInteractRegister();
    }
  }

  private createTrashZone(x: number, y: number): void {
    this.add
      .text(x, y + 32, t("trash.label"), {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
        backgroundColor: "#3E2C23CC",
        padding: { x: 5, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(18);

    const trashM = artProvider.getMetrics("trash_bin");
    const zone = this.add
      .zone(x + trashM.hitOffsetX, y + trashM.hitOffsetY, trashM.hitWidth, trashM.hitHeight)
      .setInteractive({ useHandCursor: true })
      .setDepth(19);

    zone.on("pointerdown", () => {
      const st = networkClient.getState();
      if (!st || st.paused || st.phase !== "open" || this.anyModalOpen()) return;
      const myP = st.players.get(networkClient.getSessionId());
      if (myP && myP.holdingRecipeId) {
        this.trashLidTimer = 0.42;
        soundSystem.playTrash();
      } else {
        soundSystem.playClick();
      }
      networkClient.sendDiscardHeld();
    });
  }

  private handleRoomDoorTap(roomId: "kitchen" | "restroom"): void {
    const state = networkClient.getState();
    if (!state || state.paused || state.phase !== "open" || this.anyModalOpen()) {
      return;
    }
    const unlocked = Array.from(state.unlockedExpansions);
    soundSystem.playClick();
    if (unlocked.includes(roomId)) {
      // Açık odaya tıklayınca Dekorasyon / Plan görünümüne geç
      this.scene.sleep("CounterViewScene");
      if (this.scene.isSleeping("CafeScene")) {
        this.scene.wake("CafeScene");
      } else {
        this.scene.launch("CafeScene");
      }
      this.scene.bringToTop("HUDScene");
    } else {
      networkClient.sendBuyExpansion(roomId);
    }
  }

  private syncBackDoors(state: NonNullable<ReturnType<typeof networkClient.getState>>): void {
    const unlocked = Array.from(state.unlockedExpansions);
    const kitchenOpen = unlocked.includes("kitchen");
    const restroomOpen = unlocked.includes("restroom");
    const fp = `${kitchenOpen}|${restroomOpen}`;
    if (fp === this.lastDoorsFp) {
      return;
    }
    this.lastDoorsFp = fp;
    artProvider.drawBackDoors(this.backDoorsGraphics, kitchenOpen, restroomOpen);

    const kCost = EXPANSIONS_BY_ID.kitchen?.cost ?? 320;
    const rCost = EXPANSIONS_BY_ID.restroom?.cost ?? 220;
    this.kitchenDoorLabel.setText(
      kitchenOpen ? t("view.kitchenDoor") : `${t("view.kitchenDoor")}\n${kCost} TL`,
    );
    this.restroomDoorLabel.setText(
      restroomOpen ? t("view.restroomDoor") : `${t("view.restroomDoor")}\n${rCost} TL`,
    );
  }

  private drawBackHeldCup(holdingRecipeId: string, timeSec: number): void {
    this.backHeldCupGraphics.clear();
    if (!holdingRecipeId) {
      return;
    }
    const x = BACK_METRICS.trayX;
    const y = BACK_METRICS.trayY - 12;
    this.backHeldCupGraphics.lineStyle(2.2, 0xffffff, 0.72);
    for (let i = -1; i <= 1; i += 2) {
      const sway = Math.sin(timeSec * 4 + i) * 4;
      this.backHeldCupGraphics.lineBetween(x + i * 7, y - 22, x + i * 7 + sway, y - 36);
    }
    this.backHeldCupGraphics.fillStyle(0xfffdf9, 1);
    this.backHeldCupGraphics.fillRoundedRect(x - 14, y - 16, 28, 32, 6);
    this.backHeldCupGraphics.fillStyle(PALETTE.woodMain, 1);
    this.backHeldCupGraphics.fillRect(x - 13, y - 4, 26, 12);
    this.backHeldCupGraphics.fillStyle(PALETTE.outline, 1);
    this.backHeldCupGraphics.fillRoundedRect(x - 16, y - 20, 32, 7, 3);
    this.backHeldCupGraphics.lineStyle(2, PALETTE.outline, 0.95);
    this.backHeldCupGraphics.strokeRoundedRect(x - 14, y - 16, 28, 32, 6);
  }

  private syncStations(stations: Map<string, SyncedStation>, timeSec: number): void {
    stations.forEach((station) => {
      // Pasta vitrini Ön Görünümde, tüm içecek makineleri Arka Görünümde konumlanır
      const slot =
        station.equipmentId === "pastry_case"
          ? COUNTER_EQUIPMENT_SLOTS.pastry_case ?? { x: 702, y: 468 }
          : BACK_EQUIPMENT_SLOTS[station.equipmentId] ?? { x: BACK_VIEW_OFFSET_X + 394, y: 472 };

      let vis = this.stationVisuals.get(station.id);

      if (!vis) {
        const graphics = this.add.graphics().setDepth(12);
        const nameLabel = this.add
          .text(slot.x, slot.y + 44, t(`equipment.${station.equipmentId}`), {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "10px",
            fontStyle: "bold",
            color: PALETTE.uiTextLight,
            backgroundColor: "#3E2C23CC",
            padding: { x: 4, y: 1 },
          })
          .setOrigin(0.5)
          .setDepth(13);

        const statusLabel = this.add
          .text(slot.x, slot.y + 60, "", {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
            backgroundColor: "#FFF8EEEE",
            padding: { x: 5, y: 1 },
          })
          .setOrigin(0.5)
          .setDepth(14);

        const eqArtId = (
          station.equipmentId in
            {
              filter_brewer: 1,
              turkish_stove: 1,
              espresso_machine: 1,
              chocolate_machine: 1,
              ice_machine: 1,
              pastry_case: 1,
            }
            ? station.equipmentId
            : "filter_brewer"
        ) as ArtId;
        const eqMetrics = artProvider.getMetrics(eqArtId);
        const zone = this.add
          .zone(
            slot.x + eqMetrics.hitOffsetX,
            slot.y + eqMetrics.hitOffsetY,
            eqMetrics.hitWidth,
            eqMetrics.hitHeight,
          )
          .setInteractive({ useHandCursor: true })
          .setDepth(15);

        zone.on("pointerdown", () => {
          const st = networkClient.getState();
          if (!st || st.paused || st.phase !== "open" || this.anyModalOpen()) {
            return;
          }
          const latest = st.stations.get(station.id);
          if (!latest) return;

          if (latest.equipmentId === "pastry_case") {
            soundSystem.playClick();
            this.pastryShowcaseModal.open(slot.x, slot.y);
            return;
          }
          if (latest.status === "idle") {
            soundSystem.playClick();
            this.brewSelectModal.open(latest.id, latest.equipmentId);
          } else if (latest.status === "ready") {
            soundSystem.playClick();
            networkClient.sendCollectBrew(latest.id);
          } else if (
            latest.equipmentId === "turkish_stove" &&
            latest.recipeId === "turkish_coffee" &&
            Array.from(st.unlockedSkills).includes("turkish_foam_course")
          ) {
            soundSystem.playClick();
            const ratio = latest.duration > 0 ? latest.progress / latest.duration : 0.08;
            this.turkishFoamModal.open(latest.id, ratio);
          } else {
            this.closeupModal.open(latest.id);
          }
        });

        const zoomBtn = this.add
          .text(slot.x + 36, slot.y - 40, t("closeup.zoomHint"), {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "13px",
            backgroundColor: "#FFF8EEEE",
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5)
          .setDepth(16)
          .setInteractive({ useHandCursor: true });

        zoomBtn.on(
          "pointerdown",
          (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
            ev.stopPropagation();
            const st = networkClient.getState();
            if (!st || st.paused || st.phase !== "open" || this.anyModalOpen()) return;
            soundSystem.playClick();
            if (station.equipmentId === "pastry_case") {
              this.pastryShowcaseModal.open(slot.x, slot.y);
            } else {
              this.closeupModal.open(station.id);
            }
          },
        );

        vis = { graphics, nameLabel, statusLabel, zone, zoomBtn, prevStatus: station.status };
        this.stationVisuals.set(station.id, vis);
      }

      if (vis.prevStatus === "brewing" && station.status === "ready") {
        soundSystem.playBrewReady();
      }
      vis.prevStatus = station.status;

      const ratio = station.duration > 0 ? station.progress / station.duration : 0;
      vis.graphics.clear();
      artProvider.drawEquipment(vis.graphics, {
        equipmentId: station.equipmentId,
        cx: slot.x,
        cy: slot.y,
        scale: station.equipmentId === "pastry_case" ? 0.68 : 0.6,
        status: station.status,
        progressRatio: ratio,
        timeSec,
        highlight: station.status === "ready",
      });

      if (station.equipmentId === "pastry_case") {
        vis.statusLabel.setText(t("pastry.pickBtn"));
      } else if (station.status === "idle") {
        vis.statusLabel.setText(t("counter.machineClick"));
      } else if (station.status === "brewing") {
        const unlockedSkills = Array.from(networkClient.getState()?.unlockedSkills ?? []);
        if (
          station.equipmentId === "turkish_stove" &&
          station.recipeId === "turkish_coffee" &&
          unlockedSkills.includes("turkish_foam_course")
        ) {
          vis.statusLabel.setText(t("minigame.foamBrewBtn"));
        } else {
          vis.statusLabel.setText(
            station.recipeId ? t(`recipe.${station.recipeId}`) : t("counter.machineBrewing"),
          );
        }
      } else if (station.brewQualityGrade === "perfect") {
        vis.statusLabel.setText(t("counter.foamPerfect"));
      } else if (station.brewQualityGrade === "burned") {
        vis.statusLabel.setText(t("counter.foamBurned"));
      } else {
        vis.statusLabel.setText(t("counter.machineReady"));
      }
    });

    const activeId = this.closeupModal.getActiveStationId();
    if (activeId) {
      this.closeupModal.update(timeSec, stations.get(activeId));
    }
  }

  private syncStockShelves(inventory: Map<string, number>): void {
    const fp = `${inventory.get("coffee_beans") ?? 0}|${inventory.get("milk") ?? 0}|${inventory.get("cup") ?? 0}|${inventory.get("ice") ?? 0}|${inventory.get("turkish_coffee") ?? 0}|${inventory.get("cocoa") ?? 0}`;
    if (fp === this.lastStockFp) {
      return;
    }
    this.lastStockFp = fp;

    artProvider.drawBackStockOnShelves(this.backStockGraphics, inventory);

    const labels: Record<string, string> = {
      coffee_beans: t("counter.beans"),
      milk: t("counter.milk"),
      cup: t("counter.cups"),
      ice: t("counter.ice"),
      turkish_coffee: t("counter.turkish"),
      cocoa: t("counter.cocoa"),
    };

    for (const [id, textObj] of this.stockCountTexts.entries()) {
      const count = inventory.get(id) ?? 0;
      textObj.setText(`${labels[id] ?? id}: ${count}`);
      textObj.setBackgroundColor(count === 0 ? "#E76F51EE" : "#3E2C23CC");
    }
  }

  private computeDecorFingerprint(placedDecor: Map<string, { decorId: string }>): string {
    const parts: string[] = [];
    placedDecor.forEach((item, id) => {
      parts.push(`${id}:${item.decorId}`);
    });
    return parts.join("|");
  }

  private syncCustomers(customers: Map<string, SyncedCustomer>, dtSec: number): void {
    this.customerVisuals.forEach((vis, id) => {
      if (!customers.has(id)) {
        vis.container.destroy();
        this.customerVisuals.delete(id);
      }
    });

    const queuingIds: string[] = [];
    const waitingIds: string[] = [];
    customers.forEach((c) => {
      if (c.state === "queuing") queuingIds.push(c.id);
      else if (c.state === "waiting_order") waitingIds.push(c.id);
    });

    const lerp = dtSec > 0 ? Math.min(1, dtSec * 8) : 0;

    customers.forEach((customer, id) => {
      const slot = this.computeCustomerCounterSlot(customer, queuingIds, waitingIds);

      let vis = this.customerVisuals.get(id);
      if (!vis) {
        const container = this.add.container(slot.x, slot.y);
        const graphics = this.add.graphics();
        const label = this.add
          .text(0, -48, "", {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: PALETTE.uiTextDark,
            backgroundColor: "#FFFDF9EE",
            padding: { x: 5, y: 2 },
          })
          .setOrigin(0.5);

        const custM = artProvider.getMetrics("customer");
        const hitZone = this.add
          .zone(custM.hitOffsetX, custM.hitOffsetY, custM.hitWidth, custM.hitHeight)
          .setInteractive({ useHandCursor: true });
        hitZone.on("pointerdown", () => {
          const st = networkClient.getState();
          if (!st || st.paused || st.phase !== "open" || this.anyModalOpen()) return;
          const latest = st.customers.get(id);
          if (!latest) return;
          if (latest.state === "ordering") {
            soundSystem.playClick();
            this.openRegisterOrFallback(st);
          } else if (latest.state === "waiting_order") {
            networkClient.sendServeCustomer(latest.id);
          }
        });

        container.add([graphics, label, hitZone]);
        vis = { container, graphics, label, curX: slot.x, curY: slot.y, curScale: slot.scale };
        this.customerVisuals.set(id, vis);
      }

      if (lerp > 0) {
        vis.curX += (slot.x - vis.curX) * lerp;
        vis.curY += (slot.y - vis.curY) * lerp;
        vis.curScale += (slot.scale - vis.curScale) * lerp;
      }

      vis.container.setPosition(vis.curX, vis.curY);
      vis.container.setScale(vis.curScale);
      vis.container.setDepth(slot.depth);

      const patienceRatio = customer.maxPatience > 0 ? customer.patience / customer.maxPatience : 0;
      artProvider.drawCustomer(vis.graphics, {
        shirtColorHex: customer.shirtColor,
        hairColorHex: customer.hairColor,
        accessory: customer.accessory,
        state: customer.state,
        patienceRatio,
        served: customer.served,
      });

      if (customer.state === "ordering") {
        vis.label.setText(t("register.takeOrder")).setVisible(true);
      } else if (customer.state === "waiting_order") {
        vis.label.setText(t(`recipe.${customer.desiredRecipeId}`)).setVisible(true);
      } else {
        vis.label.setVisible(false);
      }
    });
  }

  private computeCustomerCounterSlot(
    customer: SyncedCustomer,
    queuingIds: string[],
    waitingIds: string[],
  ): { x: number; y: number; scale: number; depth: number } {
    switch (customer.state) {
      case "ordering":
        return { x: 146, y: 404, scale: 1.32, depth: 8 };
      case "queuing": {
        const idx = Math.max(0, queuingIds.indexOf(customer.id));
        return {
          x: 242 + idx * 54,
          y: 368 - idx * 10,
          scale: Math.max(0.85, 1.05 - idx * 0.1),
          depth: 6 - idx * 0.1,
        };
      }
      case "waiting_order": {
        const idx = Math.max(0, waitingIds.indexOf(customer.id));
        return { x: 420 + idx * 78, y: 404, scale: 1.3, depth: 8 };
      }
      case "walking_to_seat":
      case "seated": {
        const seatOffset = customer.seatIndex === 1 ? 30 : -30;
        const tablePos = this.getCounterTablePosition(customer.seatTableId);
        return { x: tablePos.x + seatOffset, y: tablePos.y - 12, scale: 0.8, depth: 5 };
      }
      case "entering":
        return { x: 320, y: 344, scale: 0.84, depth: 5 };
      case "leaving":
        return { x: 360, y: 336, scale: 0.78, depth: 4.5 };
    }
  }

  private syncCrewBar(
    players: Map<string, SyncedPlayer>,
    staff: Map<string, SyncedStaff>,
  ): void {
    interface CrewEntry {
      key: string;
      label: string;
      color: string;
      holding: string;
      role: "cashier" | "barista" | "dishwasher";
    }

    const entries: CrewEntry[] = [];
    const mySessionId = networkClient.getSessionId();

    players.forEach((p, sid) => {
      const displayName = sid === mySessionId ? t("player.you") : p.name;
      entries.push({
        key: `p:${sid}`,
        label: `${displayName} • ${t(`role.${p.role}`)}`,
        color: p.color,
        holding: p.holdingRecipeId,
        role: p.role,
      });
    });

    staff.forEach((s) => {
      entries.push({
        key: `s:${s.id}`,
        label: `${t(s.nameKey)} (NPC)`,
        color: s.shirtColor,
        holding: s.holdingRecipeId,
        role: s.role,
      });
    });

    const activeKeys = new Set(entries.map((e) => e.key));
    this.crewVisuals.forEach((vis, key) => {
      if (!activeKeys.has(key)) {
        vis.container.destroy();
        this.crewVisuals.delete(key);
      }
    });

    // Kasiyerler Ön Görünümde, Barista & Bulaşıkçılar Arka Görünümde kendi çalışma bölgelerinde dizilir
    let cashierIdx = 0;
    let baristaIdx = 0;
    let dishwasherIdx = 0;

    for (const entry of entries) {
      const x =
        entry.role === "cashier"
          ? 126 + cashierIdx++ * 124
          : entry.role === "barista"
            ? BACK_VIEW_OFFSET_X + 440 + baristaIdx++ * 124
            : BACK_VIEW_OFFSET_X + 148 + dishwasherIdx++ * 116;
      const y = 588;

      let vis = this.crewVisuals.get(entry.key);
      if (!vis) {
        const container = this.add.container(x, y).setDepth(18);
        const graphics = this.add.graphics();
        const label = this.add
          .text(0, 20, entry.label, {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "10px",
            fontStyle: "bold",
            color: PALETTE.uiTextLight,
            backgroundColor: "#3E2C23DD",
            padding: { x: 5, y: 1 },
          })
          .setOrigin(0.5);
        container.add([graphics, label]);
        vis = { container, graphics, label };
        this.crewVisuals.set(entry.key, vis);
      }

      vis.container.setPosition(x, y);
      vis.container.setScale(0.86);
      vis.label.setText(entry.label);
      artProvider.drawPlayer(vis.graphics, entry.color, entry.holding);
    }
  }

  private syncMinigamePrompt(state: NonNullable<ReturnType<typeof networkClient.getState>>): void {
    const me = state.players.get(networkClient.getSessionId());
    const unlockedSkills = Array.from(state.unlockedSkills);

    let promptKind: "latte_art" | "turkish_foam" | null = null;
    let foamStationId = "";

    if (state.phase === "open") {
      // G1: Türk kahvesi cezve ocakta demlenirken (brewing) köpük mini oyunu önerilir
      const foamSkill = MINIGAME_SKILLS_BY_ID.turkish_foam_course;
      if (foamSkill && unlockedSkills.includes(foamSkill.id)) {
        state.stations.forEach((st) => {
          if (
            !foamStationId &&
            st.equipmentId === "turkish_stove" &&
            st.status === "brewing" &&
            st.recipeId === "turkish_coffee"
          ) {
            foamStationId = st.id;
            promptKind = "turkish_foam";
          }
        });
      }

      // Latte art elde tutulan sütlü kahve için
      if (!promptKind && me && me.holdingRecipeId && !me.holdingEnhanced) {
        const latteSkill = MINIGAME_SKILLS_BY_ID.latte_art_kit;
        if (
          latteSkill &&
          unlockedSkills.includes(latteSkill.id) &&
          latteSkill.applicableRecipes.includes(me.holdingRecipeId)
        ) {
          promptKind = "latte_art";
        }
      }
    }

    const key = promptKind ? `${promptKind}:${foamStationId}` : "";
    if (key === this.lastMinigamePromptKey) {
      return;
    }
    this.lastMinigamePromptKey = key;

    this.minigameActionBtn?.destroy();
    this.minigameActionBtn = null;

    if (!promptKind) return;

    const label =
      promptKind === "latte_art" ? t("minigame.latteArtBtn") : t("minigame.foamBrewBtn");
    const targetStationId = foamStationId;
    // Hem ön hem arka görünümde erişilebilsin diye ekran-sabit konumda
    this.minigameActionBtn = createRoundedButton(
      this,
      LAYOUT_METRICS.gameWidth / 2,
      416,
      176,
      44,
      label,
      () => {
        if (this.anyModalOpen()) return;
        soundSystem.playClick();
        if (promptKind === "latte_art") {
          this.latteArtModal.open();
        } else if (targetStationId) {
          const st = networkClient.getState()?.stations.get(targetStationId);
          const ratio = st && st.duration > 0 ? st.progress / st.duration : 0.08;
          this.turkishFoamModal.open(targetStationId, ratio);
        }
      },
      PALETTE.gold,
      PALETTE.warning,
    )
      .setScrollFactor(0)
      .setDepth(24);
  }

  private syncDishware(state: NonNullable<ReturnType<typeof networkClient.getState>>): void {
    this.porcelainText.setText(
      t("dish.porcelainCount", { clean: state.cleanPorcelain, max: state.maxPorcelain }),
    );

    this.dirtyTableGraphics.clear();
    const activeDirtyTables = new Set<string>();

    state.tables.forEach((table) => {
      if (table.dirtyDishes <= 0) return;
      activeDirtyTables.add(table.id);
      const pos = this.getCounterTablePosition(table.id);

      for (let i = 0; i < Math.min(3, table.dirtyDishes); i += 1) {
        const cx = pos.x - 12 + i * 12;
        const cy = pos.y - 14;
        this.dirtyTableGraphics.fillStyle(0xd6ccc2, 1);
        this.dirtyTableGraphics.fillRoundedRect(cx - 5, cy - 6, 10, 10, 3);
        this.dirtyTableGraphics.lineStyle(1.4, PALETTE.outline, 0.9);
        this.dirtyTableGraphics.strokeRoundedRect(cx - 5, cy - 6, 10, 10, 3);
      }

      let badge = this.dirtyTableBadges.get(table.id);
      if (!badge) {
        badge = this.add
          .text(pos.x, pos.y - 34, "", {
            fontFamily: "Segoe UI, system-ui, sans-serif",
            fontSize: "11px",
            fontStyle: "bold",
            color: PALETTE.uiTextLight,
            backgroundColor: "#E76F51EE",
            padding: { x: 6, y: 3 },
          })
          .setOrigin(0.5)
          .setDepth(16)
          .setInteractive({ useHandCursor: true });

        badge.on("pointerdown", () => {
          const st = networkClient.getState();
          if (!st || st.paused || st.phase !== "open") return;
          soundSystem.playClick();
          networkClient.sendCollectDirtyDishes(table.id);
        });
        this.dirtyTableBadges.set(table.id, badge);
      }
      badge.setText(t("dish.dirtyTable", { count: table.dirtyDishes }));
    });

    this.dirtyTableBadges.forEach((badge, tableId) => {
      if (!activeDirtyTables.has(tableId)) {
        badge.destroy();
        this.dirtyTableBadges.delete(tableId);
      }
    });

    this.sinkBtnBg.clear();
    const bgColor = state.sinkWashing
      ? PALETTE.info
      : state.dirtyInSink > 0
        ? PALETTE.warning
        : PALETTE.registerBody;
    this.sinkBtnBg.fillStyle(bgColor, 0.96);
    this.sinkBtnBg.fillRoundedRect(-76, -16, 152, 32, 10);
    if (state.sinkWashing && state.sinkWashDuration > 0) {
      const ratio = Math.min(1, state.sinkWashProgress / state.sinkWashDuration);
      this.sinkBtnBg.fillStyle(PALETTE.success, 0.95);
      this.sinkBtnBg.fillRoundedRect(-74, 10, Math.max(4, 148 * ratio), 5, 2);
    }
    this.sinkBtnBg.lineStyle(1.8, PALETTE.outline, 0.9);
    this.sinkBtnBg.strokeRoundedRect(-76, -16, 152, 32, 10);

    if (state.sinkWashing) {
      this.sinkBtnText.setText(t("dish.sinkWashing", { count: state.dirtyInSink }));
    } else if (state.dirtyInSink > 0) {
      this.sinkBtnText.setText(t("dish.sinkWash", { count: state.dirtyInSink }));
    } else {
      this.sinkBtnText.setText(t("dish.sinkClean"));
    }
  }

  private getCounterTablePosition(tableId: string): { x: number; y: number } {
    if (tableId === "table-2") return { x: 616, y: 368 };
    if (tableId === "table-3") return { x: 862, y: 368 };
    return { x: COUNTER_METRICS.seatTableX, y: COUNTER_METRICS.seatTableY };
  }

  private drawExtraTablesInCounterView(tables: Map<string, { id: string }>): void {
    this.extraTablesGraphics.clear();
    for (const extraId of ["table-2", "table-3"]) {
      if (!tables.has(extraId)) continue;
      const pos = this.getCounterTablePosition(extraId);
      const g = this.extraTablesGraphics;
      g.fillStyle(PALETTE.shadow, 0.16);
      g.fillEllipse(pos.x, pos.y + 24, 96, 18);
      g.fillStyle(PALETTE.woodDark, 1);
      g.fillRect(pos.x - 24, pos.y, 7, 22);
      g.fillRect(pos.x + 17, pos.y, 7, 22);
      g.fillStyle(PALETTE.woodTop, 1);
      g.fillRoundedRect(pos.x - 42, pos.y - 9, 84, 16, 7);
      g.lineStyle(2, PALETTE.outline, 0.9);
      g.strokeRoundedRect(pos.x - 42, pos.y - 9, 84, 16, 7);
    }
  }

  private initWalkers(): void {
    this.walkers = [];
    const baseY = COUNTER_WINDOW_RECT.y + COUNTER_WINDOW_RECT.h - 26;
    for (let i = 0; i < 3; i += 1) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      this.walkers.push({
        x: COUNTER_WINDOW_RECT.x + 50 + i * 160,
        y: baseY + (i % 2) * 10,
        speed: 32 + i * 8,
        dir,
        color: WALKER_COLORS[i % WALKER_COLORS.length] ?? 0xe07a5f,
        phase: i * 1.5,
      });
    }
  }

  private updateWalkers(dtSec: number, timeSec: number): void {
    this.streetWalkersGraphics.clear();
    const minX = COUNTER_WINDOW_RECT.x + 12;
    const maxX = COUNTER_WINDOW_RECT.x + COUNTER_WINDOW_RECT.w - 12;

    for (const npc of this.walkers) {
      npc.x += npc.dir * npc.speed * dtSec;
      if (npc.x > maxX) npc.x = minX;
      else if (npc.x < minX) npc.x = maxX;
      const bob = Math.sin(timeSec * 6.5 + npc.phase) * 2;
      artProvider.drawStreetWalker(this.streetWalkersGraphics, npc.x, npc.y, npc.color, bob);
    }
  }

  private resetDirtSpotsIfNeeded(): void {
    const state = networkClient.getState();
    const currentDay = state ? state.day : 1;

    if (state?.windowCleanedToday) {
      this.cleanRequestSent = true;
      for (const spot of this.dirtSpots) spot.cleaned = true;
      return;
    }

    if (this.lastDirtDay === currentDay && this.dirtSpots.length > 0) return;

    this.lastDirtDay = currentDay;
    this.cleanRequestSent = false;
    this.dirtSpots = [];

    const count = ECONOMY_DATA.windowCleanBonus.dirtSpotCount;
    const stepX = (COUNTER_WINDOW_RECT.w - 80) / Math.max(1, count);
    for (let i = 0; i < count; i += 1) {
      this.dirtSpots.push({
        x: COUNTER_WINDOW_RECT.x + 48 + i * stepX + (Math.random() - 0.5) * 18,
        y: COUNTER_WINDOW_RECT.y + 62 + (i % 2) * 74 + (Math.random() - 0.5) * 20,
        radius: 20 + Math.random() * 5,
        cleaned: false,
      });
    }
  }

  private isOverFrontWindow(pointer: Phaser.Input.Pointer): boolean {
    if (this.facing !== "front") return false;
    const wx = pointer.worldX;
    const wy = pointer.worldY;
    return (
      wx >= COUNTER_WINDOW_RECT.x &&
      wx <= COUNTER_WINDOW_RECT.x + COUNTER_WINDOW_RECT.w &&
      wy >= COUNTER_WINDOW_RECT.y &&
      wy <= COUNTER_WINDOW_RECT.y + COUNTER_WINDOW_RECT.h
    );
  }

  private handleWindowPointer(pointer: Phaser.Input.Pointer): void {
    const state = networkClient.getState();
    this.spongeGraphics.clear();

    if (
      this.facing !== "front" ||
      this.anyModalOpen() ||
      !state ||
      state.paused ||
      state.phase !== "open" ||
      state.windowCleanedToday
    ) {
      return;
    }

    if (!this.isOverFrontWindow(pointer)) return;

    const wx = pointer.worldX;
    const wy = pointer.worldY;
    this.spongeGraphics.fillStyle(0xf6bd60, 0.92);
    this.spongeGraphics.fillRoundedRect(wx - 16, wy - 11, 32, 22, 6);
    this.spongeGraphics.lineStyle(2, PALETTE.outline, 0.85);
    this.spongeGraphics.strokeRoundedRect(wx - 16, wy - 11, 32, 22, 6);

    let remaining = 0;
    for (const spot of this.dirtSpots) {
      if (!spot.cleaned && Math.hypot(wx - spot.x, wy - spot.y) <= spot.radius + 16) {
        spot.cleaned = true;
      }
      if (!spot.cleaned) remaining += 1;
    }

    if (remaining === 0 && !this.cleanRequestSent) {
      this.cleanRequestSent = true;
      networkClient.sendCleanWindow();
    }
  }

  private drawWindowDirtAndShine(): void {
    const state = networkClient.getState();
    const g = this.windowDirtGraphics;
    g.clear();

    g.lineStyle(4, 0xffffff, 0.25);
    g.lineBetween(COUNTER_WINDOW_RECT.x + 30, COUNTER_WINDOW_RECT.y + 80, COUNTER_WINDOW_RECT.x + 90, COUNTER_WINDOW_RECT.y + 18);
    g.lineBetween(COUNTER_WINDOW_RECT.x + 56, COUNTER_WINDOW_RECT.y + 92, COUNTER_WINDOW_RECT.x + 116, COUNTER_WINDOW_RECT.y + 30);

    if (state?.windowCleanedToday) {
      this.windowBadgeText.setText(t("street.windowClean"));
      return;
    }

    let remaining = 0;
    for (const spot of this.dirtSpots) {
      if (spot.cleaned) continue;
      remaining += 1;
      g.fillStyle(0x8d7b68, 0.48);
      g.fillCircle(spot.x, spot.y, spot.radius);
      g.fillStyle(0x6e5d4c, 0.34);
      g.fillCircle(spot.x + 7, spot.y - 4, spot.radius * 0.55);
    }

    if (remaining > 0) {
      this.windowBadgeText.setText(t("street.cleanHint", { remaining }));
    } else {
      this.windowBadgeText.setText(t("street.windowClean"));
    }
  }
}
