import Phaser from "phaser";
import { LAYOUT_METRICS, PALETTE } from "../theme/palette.js";

/**
 * Yuvarlak köşeli, düz renkli ve dokunmatik uyumlu (min. 44px tıklama alanı) Phaser butonu.
 */
export function createRoundedButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  onClick: () => void,
  bgColor: number = PALETTE.uiButtonPrimary,
  hoverColor: number = PALETTE.uiButtonHover,
): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y);
  const bg = scene.add.graphics();

  const drawBg = (color: number, pressed = false): void => {
    const yOff = pressed ? 2 : 0;
    bg.clear();
    bg.fillStyle(PALETTE.shadow, 0.25);
    bg.fillRoundedRect(-width / 2, -height / 2 + 4, width, height, 12);
    bg.fillStyle(color, 1);
    bg.fillRoundedRect(-width / 2, -height / 2 + yOff, width, height, 12);
    bg.lineStyle(2, PALETTE.outline, 0.9);
    bg.strokeRoundedRect(-width / 2, -height / 2 + yOff, width, height, 12);
  };

  drawBg(bgColor);

  const fontSize = height <= 36 ? "13px" : "16px";
  const text = scene.add
    .text(0, 0, label, {
      fontFamily: "Segoe UI, system-ui, sans-serif",
      fontSize,
      fontStyle: "bold",
      color: PALETTE.uiTextLight,
      align: "center",
    })
    .setOrigin(0.5);

  container.add([bg, text]);

  // Parmakla rahat basım için minimum 44x44px etkileşim alanı
  const hitW = Math.max(width, LAYOUT_METRICS.minTouchSize);
  const hitH = Math.max(height, LAYOUT_METRICS.minTouchSize);
  container.setSize(hitW, hitH);
  container.setInteractive({ useHandCursor: true });

  container.on("pointerover", () => drawBg(hoverColor, false));
  container.on("pointerout", () => drawBg(bgColor, false));
  container.on(
    "pointerdown",
    (
      _pointer: Phaser.Input.Pointer,
      _localX: number,
      _localY: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      drawBg(hoverColor, true);
      onClick();
    },
  );
  container.on("pointerup", () => drawBg(bgColor, false));

  return container;
}
