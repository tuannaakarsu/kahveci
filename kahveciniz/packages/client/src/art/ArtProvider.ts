import type Phaser from "phaser";
import {
  drawBackAtmosphereOverlay,
  drawFrontAtmosphereOverlay,
  drawVignetteOverlay,
} from "../entities/drawAtmosphere.js";
import {
  drawBackDoors,
  drawBackStockOnShelves,
  drawBackViewStaticShell,
} from "../entities/drawBackView.js";
import { drawPlayerCharacter } from "../entities/drawCharacter.js";
import {
  drawCafeInteriorShell,
  drawDetailedRegister,
  drawForegroundCounter,
  drawHeldCupOnTray,
  drawTrashBin,
  drawWindowStreetBackground,
} from "../entities/drawCounterView.js";
import { drawCustomerCharacter, type CustomerDrawParams } from "../entities/drawCustomer.js";
import { drawDecorInCounterView, drawDecorItemTopDown } from "../entities/drawDecor.js";
import { drawTable } from "../entities/drawFurniture.js";
import {
  drawDetailedCoffeeMachine,
  type DetailedMachineDrawParams,
} from "../entities/drawMachineDetailed.js";
import { drawStreetWalker } from "../entities/drawStreet.js";
import type { SyncedPlacedDecor } from "../network/NetworkClient.js";
import { LAYOUT_METRICS } from "../theme/palette.js";
import {
  ART_MANIFEST,
  type ArtAssetMetrics,
  type ArtId,
  type BackgroundLayerId,
} from "./ArtManifest.js";

/**
 * G5: Görsel Katman Soyutlaması (ArtProvider).
 * Sahneler doğrudan `entities/draw*.ts` çizim fonksiyonlarını çağırmak yerine bu arayüzü kullanır.
 * Böylece ileride PNG/WebP sprite paketleri yüklendiğinde oynanış ve sahne mantığı değişmeden
 * görsel katman değiştirilebilir.
 */
export interface IArtProvider {
  getMetrics(id: ArtId): ArtAssetMetrics;
  hasExternalSprite(scene: Phaser.Scene, id: ArtId): boolean;
  ensureBakedLayer(
    scene: Phaser.Scene,
    layerId: BackgroundLayerId,
    proceduralTextureKey: string,
  ): string;

  drawWindowStreet(g: Phaser.GameObjects.Graphics, timeSec: number): void;
  drawStreetWalker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    shirtColor: number,
    bobOffset: number,
  ): void;
  drawEquipment(g: Phaser.GameObjects.Graphics, params: DetailedMachineDrawParams): void;
  drawRegister(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    hasOrderingCustomer: boolean,
  ): void;
  drawTrashBin(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    lidOpenRatio: number,
    highlight: boolean,
  ): void;
  drawHeldCupOnTray(
    g: Phaser.GameObjects.Graphics,
    holdingRecipeId: string,
    timeSec: number,
  ): void;
  drawBackDoors(
    g: Phaser.GameObjects.Graphics,
    kitchenOpen: boolean,
    restroomOpen: boolean,
  ): void;
  drawBackStockOnShelves(g: Phaser.GameObjects.Graphics, inventory: Map<string, number>): void;
  drawCustomer(g: Phaser.GameObjects.Graphics, params: CustomerDrawParams): void;
  drawPlayer(
    g: Phaser.GameObjects.Graphics,
    shirtColorHex: string,
    holdingRecipeId: string,
  ): void;
  drawDecorInCounterView(
    g: Phaser.GameObjects.Graphics,
    placedDecor: Map<string, SyncedPlacedDecor>,
  ): void;
  drawDecorTopDown(
    g: Phaser.GameObjects.Graphics,
    decorId: string,
    cx: number,
    cy: number,
  ): void;
  drawTableTopDown(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    seats: number,
  ): void;
}

/**
 * Varsayılan prosedürel görsel sağlayıcı:
 * Tüm çizimleri mevcut `entities/draw*.ts` Phaser Graphics modülleriyle üretir.
 */
export class ProceduralArtProvider implements IArtProvider {
  public getMetrics(id: ArtId): ArtAssetMetrics {
    return ART_MANIFEST[id];
  }

  public hasExternalSprite(scene: Phaser.Scene, id: ArtId): boolean {
    const key = ART_MANIFEST[id].textureKey;
    return scene.textures.exists(key);
  }

  public ensureBakedLayer(
    scene: Phaser.Scene,
    layerId: BackgroundLayerId,
    proceduralTextureKey: string,
  ): string {
    // Harici PNG/WebP arka plan önceden yüklenmişse doğrudan onu kullan
    const externalKey = ART_MANIFEST[layerId].textureKey;
    if (scene.textures.exists(externalKey)) {
      return externalKey;
    }

    if (!scene.textures.exists(proceduralTextureKey)) {
      const w = LAYOUT_METRICS.gameWidth;
      const h = LAYOUT_METRICS.gameHeight;
      const temp = scene.make.graphics({ x: 0, y: 0 }, false);
      this.drawBackgroundLayer(layerId, temp);
      temp.generateTexture(proceduralTextureKey, w, h);
      temp.destroy();
    }
    return proceduralTextureKey;
  }

  protected drawBackgroundLayer(
    layerId: BackgroundLayerId,
    g: Phaser.GameObjects.Graphics,
  ): void {
    switch (layerId) {
      case "front_interior_shell":
        drawCafeInteriorShell(g);
        break;
      case "front_counter_wood":
        drawForegroundCounter(g);
        break;
      case "back_view_shell":
        drawBackViewStaticShell(g);
        break;
      case "front_atmosphere":
        drawFrontAtmosphereOverlay(g);
        break;
      case "back_atmosphere":
        drawBackAtmosphereOverlay(g);
        break;
      case "cafe_vignette":
        drawVignetteOverlay(g);
        break;
    }
  }

  public drawWindowStreet(g: Phaser.GameObjects.Graphics, timeSec: number): void {
    drawWindowStreetBackground(g, timeSec);
  }

  public drawStreetWalker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    shirtColor: number,
    bobOffset: number,
  ): void {
    drawStreetWalker(g, x, y, shirtColor, bobOffset);
  }

  public drawEquipment(g: Phaser.GameObjects.Graphics, params: DetailedMachineDrawParams): void {
    drawDetailedCoffeeMachine(g, params);
  }

  public drawRegister(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    hasOrderingCustomer: boolean,
  ): void {
    drawDetailedRegister(g, cx, cy, hasOrderingCustomer);
  }

  public drawTrashBin(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    lidOpenRatio: number,
    highlight: boolean,
  ): void {
    drawTrashBin(g, cx, cy, lidOpenRatio, highlight);
  }

  public drawHeldCupOnTray(
    g: Phaser.GameObjects.Graphics,
    holdingRecipeId: string,
    timeSec: number,
  ): void {
    drawHeldCupOnTray(g, holdingRecipeId, timeSec);
  }

  public drawBackDoors(
    g: Phaser.GameObjects.Graphics,
    kitchenOpen: boolean,
    restroomOpen: boolean,
  ): void {
    drawBackDoors(g, kitchenOpen, restroomOpen);
  }

  public drawBackStockOnShelves(
    g: Phaser.GameObjects.Graphics,
    inventory: Map<string, number>,
  ): void {
    drawBackStockOnShelves(g, inventory);
  }

  public drawCustomer(g: Phaser.GameObjects.Graphics, params: CustomerDrawParams): void {
    drawCustomerCharacter(g, params);
  }

  public drawPlayer(
    g: Phaser.GameObjects.Graphics,
    shirtColorHex: string,
    holdingRecipeId: string,
  ): void {
    drawPlayerCharacter(g, shirtColorHex, holdingRecipeId);
  }

  public drawDecorInCounterView(
    g: Phaser.GameObjects.Graphics,
    placedDecor: Map<string, SyncedPlacedDecor>,
  ): void {
    drawDecorInCounterView(g, placedDecor);
  }

  public drawDecorTopDown(
    g: Phaser.GameObjects.Graphics,
    decorId: string,
    cx: number,
    cy: number,
  ): void {
    drawDecorItemTopDown(g, decorId, cx, cy);
  }

  public drawTableTopDown(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    seats: number,
  ): void {
    drawTable(g, cx, cy, seats);
  }
}

/**
 * İleride şeffaf PNG/WebP sprite paketleri yüklendiğinde harici texture'ları otomatik
 * kullanan, yüklü olmayan varlıklarda prosedürel çizime düşen (fallback) sağlayıcı.
 */
export class SpriteArtProvider extends ProceduralArtProvider {
  public createSpriteIfAvailable(
    scene: Phaser.Scene,
    id: ArtId,
    x: number,
    y: number,
  ): Phaser.GameObjects.Image | null {
    const metrics = this.getMetrics(id);
    if (!scene.textures.exists(metrics.textureKey)) {
      return null;
    }
    return scene.add
      .image(x, y, metrics.textureKey)
      .setOrigin(metrics.anchorX, metrics.anchorY)
      .setDisplaySize(metrics.width, metrics.height);
  }
}

export const artProvider: IArtProvider = new SpriteArtProvider();
