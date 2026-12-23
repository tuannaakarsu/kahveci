import Phaser from "phaser";
import { t, type WeatherId } from "@kahveciniz/shared";
import { networkClient } from "../network/NetworkClient.js";
import { soundSystem } from "../systems/SoundSystem.js";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

const WEATHER_OPTIONS: { id: WeatherId; key: string }[] = [
  { id: "sunny", key: "weather.sunny" },
  { id: "rainy", key: "weather.rainy" },
  { id: "cold", key: "weather.cold" },
  { id: "hot", key: "weather.hot" },
];

const EVENT_OPTIONS: { id: string; key: string }[] = [
  { id: "", key: "event.none" },
  { id: "school_rush", key: "event.school_rush" },
  { id: "rush_hour", key: "event.rush_hour" },
  { id: "delivery_delay", key: "event.delivery_delay" },
  { id: "neighborhood_discount", key: "event.neighborhood_discount" },
  { id: "coffee_festival", key: "event.coffee_festival" },
];

/**
 * N2-Dev: Sadece development build'de yüklenen geliştirici test paneli.
 * Production build'de HUDScene içindeki `import.meta.env.DEV` korumasıyla bundle'a dahil edilmez.
 */
export class DevPanelModal {
  private readonly scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public isOpen(): boolean {
    return this.root !== null;
  }

  public open(): void {
    if (!import.meta.env.DEV) return;
    if (this.root) {
      this.close();
    }
    this.render();
  }

  public close(): void {
    if (!this.root) return;
    this.root.destroy(true);
    this.root = null;
  }

  private render(): void {
    if (this.root) {
      this.root.destroy(true);
      this.root = null;
    }

    const st = networkClient.getState();
    const cx = LAYOUT_METRICS.gameWidth / 2;
    const cy = LAYOUT_METRICS.gameHeight / 2;
    const panelW = 700;
    const panelH = 490;
    const leftX = cx - panelW / 2;
    const topY = cy - panelH / 2;

    const root = this.scene.add.container(0, 0).setDepth(320);
    this.root = root;

    // Arka karartma (N0 geniş ekran uyumlu)
    const dim = this.scene.add
      .rectangle(cx, cy, 2000, LAYOUT_METRICS.gameHeight, 0x000000, 0.56)
      .setInteractive();
    dim.on("pointerdown", () => this.close());
    root.add(dim);

    // Panel gövdesi
    const bg = this.scene.add.graphics();
    bg.fillStyle(PALETTE.uiPanelBg, 0.99);
    bg.fillRoundedRect(leftX, topY, panelW, panelH, 16);
    bg.lineStyle(3, 0x7c3aed, 1);
    bg.strokeRoundedRect(leftX, topY, panelW, panelH, 16);
    // Panel içine tıklamalar dim'e düşmesin
    const blocker = this.scene.add.rectangle(cx, cy, panelW, panelH, 0x000000, 0).setInteractive();
    root.add([blocker, bg]);

    // Başlık & kapat
    root.add(
      this.scene.add
        .text(leftX + 20, topY + 24, `🛠 ${t("dev.title")}`, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "18px",
          fontStyle: "bold",
          color: "#5B21B6",
        })
        .setOrigin(0, 0.5),
    );

    const closeBtn = this.makeChip(leftX + panelW - 36, topY + 24, 44, 34, "✕", 0xe76f51, () => {
      soundSystem.playClick();
      this.close();
    });
    root.add(closeBtn);

    let rowY = topY + 70;

    // 1) Seviye (L1 - L8)
    this.addSectionLabel(root, leftX + 20, rowY, `${t("dev.level")} (Şu an: L${st?.level ?? 1})`);
    rowY += 32;
    for (let lvl = 1; lvl <= 8; lvl++) {
      const active = (st?.level ?? 1) === lvl;
      const chip = this.makeChip(
        leftX + 54 + (lvl - 1) * 78,
        rowY,
        68,
        36,
        `L${lvl}`,
        active ? 0x7c3aed : PALETTE.woodMain,
        () => {
          soundSystem.playClick();
          networkClient.sendDevSetState({ level: lvl });
          this.scene.time.delayedCall(120, () => {
            if (this.root) this.render();
          });
        },
      );
      root.add(chip);
    }

    // 2) Gün & Akış + Para (yan yana iki blok)
    rowY += 54;
    this.addSectionLabel(root, leftX + 20, rowY, `${t("dev.day")} (Gün ${st?.day ?? 1})`);
    this.addSectionLabel(root, leftX + 360, rowY, `${t("dev.money")} (${st?.money ?? 0} TL)`);
    rowY += 32;

    const dayBtns: { label: string; color: number; onClick: () => void }[] = [
      {
        label: "-1",
        color: PALETTE.registerBody,
        onClick: () => networkClient.sendDevSetState({ day: Math.max(1, (st?.day ?? 1) - 1) }),
      },
      {
        label: "+1",
        color: PALETTE.registerBody,
        onClick: () => networkClient.sendDevSetState({ day: (st?.day ?? 1) + 1 }),
      },
      {
        label: "+5",
        color: PALETTE.registerBody,
        onClick: () => networkClient.sendDevSetState({ day: (st?.day ?? 1) + 5 }),
      },
      {
        label: t("dev.endDay"),
        color: 0xe76f51,
        onClick: () => {
          networkClient.sendDevSetState({ endDayNow: true });
          this.close();
        },
      },
    ];
    dayBtns.forEach((b, idx) => {
      const w = idx === 3 ? 104 : 62;
      const x = idx === 3 ? leftX + 276 : leftX + 52 + idx * 68;
      root.add(
        this.makeChip(x, rowY, w, 36, b.label, b.color, () => {
          soundSystem.playClick();
          b.onClick();
          if (idx !== 3) {
            this.scene.time.delayedCall(120, () => {
              if (this.root) this.render();
            });
          }
        }),
      );
    });

    const moneyBtns: { label: string; payload: { money?: number; moneyDelta?: number } }[] = [
      { label: "-100", payload: { moneyDelta: -100 } },
      { label: "0 TL", payload: { money: 0 } },
      { label: "+100", payload: { moneyDelta: 100 } },
      { label: "+500", payload: { moneyDelta: 500 } },
    ];
    moneyBtns.forEach((b, idx) => {
      root.add(
        this.makeChip(leftX + 394 + idx * 78, rowY, 70, 36, b.label, PALETTE.success, () => {
          soundSystem.playClick();
          networkClient.sendDevSetState(b.payload);
          this.scene.time.delayedCall(120, () => {
            if (this.root) this.render();
          });
        }),
      );
    });

    // 3) İtibar
    rowY += 54;
    this.addSectionLabel(root, leftX + 20, rowY, `${t("dev.reputation")} (${st?.reputation ?? 10})`);
    rowY += 32;
    const repBtns: { label: string; delta: number }[] = [
      { label: "-5", delta: -5 },
      { label: "+5", delta: 5 },
      { label: "+15", delta: 15 },
      { label: "+30", delta: 30 },
    ];
    repBtns.forEach((b, idx) => {
      root.add(
        this.makeChip(leftX + 58 + idx * 82, rowY, 74, 36, b.label, PALETTE.uiButtonPrimary, () => {
          soundSystem.playClick();
          networkClient.sendDevSetState({ reputationDelta: b.delta });
          this.scene.time.delayedCall(120, () => {
            if (this.root) this.render();
          });
        }),
      );
    });

    // 4) Hava Durumu
    rowY += 54;
    this.addSectionLabel(root, leftX + 20, rowY, t("dev.weather"));
    rowY += 32;
    WEATHER_OPTIONS.forEach((opt, idx) => {
      const active = (st?.weatherId ?? "sunny") === opt.id;
      root.add(
        this.makeChip(
          leftX + 98 + idx * 164,
          rowY,
          152,
          36,
          t(opt.key),
          active ? 0x0284c7 : PALETTE.woodMain,
          () => {
            soundSystem.playClick();
            networkClient.sendDevSetState({ weatherId: opt.id });
            this.scene.time.delayedCall(120, () => {
              if (this.root) this.render();
            });
          },
        ),
      );
    });

    // 5) Günlük Olay (2 satır × 3 buton)
    rowY += 54;
    this.addSectionLabel(root, leftX + 20, rowY, t("dev.event"));
    rowY += 32;
    EVENT_OPTIONS.forEach((opt, idx) => {
      const col = idx % 3;
      const r = Math.floor(idx / 3);
      const active = (st?.activeEventId ?? "") === opt.id;
      root.add(
        this.makeChip(
          leftX + 124 + col * 222,
          rowY + r * 44,
          208,
          36,
          t(opt.key),
          active ? 0xd97706 : PALETTE.registerBody,
          () => {
            soundSystem.playClick();
            networkClient.sendDevSetState({ activeEventId: opt.id });
            this.scene.time.delayedCall(120, () => {
              if (this.root) this.render();
            });
          },
        ),
      );
    });
  }

  private addSectionLabel(
    root: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
  ): void {
    root.add(
      this.scene.add
        .text(x, y, text, {
          fontFamily: "Segoe UI, system-ui, sans-serif",
          fontSize: "13px",
          fontStyle: "bold",
          color: PALETTE.uiTextDark,
        })
        .setOrigin(0, 0.5),
    );
  }

  private makeChip(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    color: number,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const c = this.scene.add.container(x, y);
    const g = this.scene.add.graphics();
    g.fillStyle(color, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    g.lineStyle(1.5, PALETTE.outline, 0.85);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: "Segoe UI, system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: PALETTE.uiTextLight,
      })
      .setOrigin(0.5);
    c.add([g, txt]);
    // Dokunmatik uyum: hit alanı en az 44px
    c.setSize(Math.max(44, w), Math.max(44, h)).setInteractive({ useHandCursor: true });
    c.on("pointerdown", onClick);
    return c;
  }
}

