import type Phaser from "phaser";
import type { CustomerBehaviorState } from "@kahveciniz/shared";
import { hexStringToNumber, PALETTE } from "../theme/palette.js";
import { drawCoffeeCupIcon } from "./drawCharacter.js";

export interface CustomerDrawParams {
  shirtColorHex: string;
  hairColorHex: string;
  accessory: string;
  state: CustomerBehaviorState;
  patienceRatio: number;
  served: boolean;
}

/**
 * Müşteri karakterini tipine göre renk ve aksesuarla çizer:
 * - headphones: ergen grup (kulaklık)
 * - glasses: yaşlı amca/teyze (gözlük + beyaz saç)
 * - laptop: öğrenci (otururken önünde laptop, yürürken sırt çantası)
 * - briefcase: iş insanı (kravat + evrak çantası)
 */
export function drawCustomerCharacter(
  g: Phaser.GameObjects.Graphics,
  params: CustomerDrawParams,
): void {
  g.clear();
  const shirtColor = hexStringToNumber(params.shirtColorHex, 0xe07a5f);
  const hairColor = hexStringToNumber(params.hairColorHex, 0x4a3525);

  // Zemin gölgesi
  g.fillStyle(PALETTE.shadow, 0.2);
  g.fillEllipse(0, 17, 28, 10);

  // Servis bekliyorsa tıklanabilir vurgu halkası
  if (params.state === "waiting_order") {
    g.lineStyle(2.5, PALETTE.info, 0.9);
    g.strokeCircle(0, 2, 23);
  }

  // Öğrenci sırt çantası (oturmuyorsa)
  if (params.accessory === "laptop" && params.state !== "seated") {
    g.fillStyle(0x2b2d42, 1);
    g.fillRoundedRect(-17, -2, 7, 16, 3);
  }

  // Gövde
  g.fillStyle(shirtColor, 1);
  g.fillRoundedRect(-13, -4, 26, 20, 9);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeRoundedRect(-13, -4, 26, 20, 9);

  // İş insanı kravatı ve evrak çantası
  if (params.accessory === "briefcase") {
    g.fillStyle(0xe76f51, 1);
    g.fillTriangle(-3, -2, 3, -2, 0, 11);

    // Evrak çantası
    g.fillStyle(0x5c3a21, 1);
    g.fillRoundedRect(-24, 5, 13, 10, 2);
    g.lineStyle(1.5, PALETTE.outline, 0.9);
    g.strokeRoundedRect(-24, 5, 13, 10, 2);
  }

  // Kafa
  g.fillStyle(PALETTE.skin, 1);
  g.fillCircle(0, -14, 12);
  g.lineStyle(2, PALETTE.outline, 0.95);
  g.strokeCircle(0, -14, 12);

  // Saç şapkası (üst yay)
  g.fillStyle(hairColor, 1);
  g.fillEllipse(0, -23, 20, 8);

  // Gözler
  g.fillStyle(PALETTE.outline, 1);
  g.fillCircle(-3.8, -15, 1.9);
  g.fillCircle(3.8, -15, 1.9);

  // Yaşlı amca/teyze gözlüğü
  if (params.accessory === "glasses") {
    g.lineStyle(1.6, PALETTE.outline, 0.95);
    g.strokeCircle(-4, -15, 3.8);
    g.strokeCircle(4, -15, 3.8);
    g.lineBetween(-0.4, -15, 0.4, -15);
  }

  // Ergen kulaklığı
  if (params.accessory === "headphones") {
    g.lineStyle(3, 0x2b2d42, 1);
    g.beginPath();
    g.arc(0, -14, 13.5, Math.PI * 1.05, Math.PI * 1.95, false);
    g.strokePath();
    g.fillStyle(0xffbe0b, 1);
    g.fillRoundedRect(-15, -18, 4, 9, 2);
    g.fillRoundedRect(11, -18, 4, 9, 2);
  }

  // Öğrenci oturuyorsa önünde laptop
  if (params.accessory === "laptop" && params.state === "seated") {
    g.fillStyle(0x64748b, 1);
    g.fillRoundedRect(-11, 8, 22, 11, 2);
    g.fillStyle(0x93c5fd, 0.9);
    g.fillRect(-9, 10, 18, 7);
    g.lineStyle(1.5, PALETTE.outline, 0.9);
    g.strokeRoundedRect(-11, 8, 22, 11, 2);
  }

  // N2f: Yemek Eleştirmeni (bere şapka + not defteri)
  if (params.accessory === "notebook") {
    g.fillStyle(0x581c87, 1);
    g.fillEllipse(0, -26, 22, 7);
    g.lineStyle(1.5, PALETTE.outline, 0.95);
    g.strokeEllipse(0, -26, 22, 7);
    g.fillStyle(0xfef3c7, 1);
    g.fillRoundedRect(12, 0, 10, 13, 2);
    g.lineStyle(1.4, PALETTE.outline, 0.9);
    g.strokeRoundedRect(12, 0, 10, 13, 2);
  }

  // N2f: VIP Müşteri (altın taç + güneş gözlüğü)
  if (params.accessory === "crown") {
    g.fillStyle(0xf59e0b, 1);
    g.fillTriangle(-9, -24, -6, -32, -2, -24);
    g.fillTriangle(-3, -24, 0, -34, 3, -24);
    g.fillTriangle(2, -24, 6, -32, 9, -24);
    g.lineStyle(1.3, PALETTE.outline, 0.9);
    g.strokeRect(-8, -26, 16, 3);
    g.fillStyle(0x111827, 0.95);
    g.fillRoundedRect(-8, -17, 7, 4, 1);
    g.fillRoundedRect(1, -17, 7, 4, 1);
  }

  // Sabır çubuğu (sipariş verirken veya kahvesini beklerken)
  if (params.state === "ordering" || params.state === "waiting_order") {
    const barW = 34;
    const barH = 6;
    const bx = -barW / 2;
    const by = -36;
    const clamped = Math.max(0, Math.min(1, params.patienceRatio));
    const barColor =
      clamped > 0.6
        ? PALETTE.success
        : clamped > 0.3
          ? PALETTE.warning
          : PALETTE.danger;

    g.fillStyle(PALETTE.outline, 0.85);
    g.fillRoundedRect(bx, by, barW, barH, 3);
    g.fillStyle(barColor, 1);
    g.fillRoundedRect(bx + 1, by + 1, Math.max(2, (barW - 2) * clamped), barH - 2, 2);
  }

  // Siparişini aldıysa elinde kahve bardağı
  if (params.served && (params.state === "walking_to_seat" || params.state === "seated")) {
    drawCoffeeCupIcon(g, 16, 2);
  }
}
