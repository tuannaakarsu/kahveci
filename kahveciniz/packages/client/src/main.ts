import Phaser from "phaser";
import { CafeScene } from "./scenes/CafeScene.js";
import { CounterViewScene } from "./scenes/CounterViewScene.js";
import { HUDScene } from "./scenes/HUDScene.js";
import { LobbyScene } from "./scenes/LobbyScene.js";
import { StreetScene } from "./scenes/StreetScene.js";
import { LAYOUT_METRICS, PALETTE } from "./theme/palette.js";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  width: LAYOUT_METRICS.gameWidth,
  height: LAYOUT_METRICS.gameHeight,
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

new Phaser.Game(config);

