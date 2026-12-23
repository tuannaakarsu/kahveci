import Phaser from "phaser";
import { CafeScene } from "./scenes/CafeScene.js";
import { CounterViewScene } from "./scenes/CounterViewScene.js";
import { HUDScene } from "./scenes/HUDScene.js";
import { LobbyScene } from "./scenes/LobbyScene.js";
import { StreetScene } from "./scenes/StreetScene.js";
import { PALETTE } from "./theme/palette.js";
import { computeLogicalGameSize } from "./theme/viewport.js";

const initialSize = computeLogicalGameSize();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  width: initialSize.width,
  height: initialSize.height,
  backgroundColor: PALETTE.canvasBg,
  antialias: true,
  input: {
    activePointers: 2,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [LobbyScene, CounterViewScene, CafeScene, StreetScene, HUDScene],
};

const game = new Phaser.Game(config);

let resizeRaf: number | null = null;
const scheduleViewportSync = (): void => {
  if (resizeRaf !== null) {
    window.cancelAnimationFrame(resizeRaf);
  }
  resizeRaf = window.requestAnimationFrame(() => {
    resizeRaf = null;
    const next = computeLogicalGameSize();
    if (game.scale.width !== next.width || game.scale.height !== next.height) {
      game.scale.setGameSize(next.width, next.height);
    }
    game.scale.refresh();
  });
};

window.addEventListener("resize", scheduleViewportSync);
window.addEventListener("orientationchange", () => {
  scheduleViewportSync();
  window.setTimeout(scheduleViewportSync, 180);
});
window.visualViewport?.addEventListener("resize", scheduleViewportSync);
window.visualViewport?.addEventListener("scroll", scheduleViewportSync);
