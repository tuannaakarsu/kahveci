import {
  BUBBLES_DATA,
  CUSTOMER_TYPES_BY_ID,
  CUSTOMERS_DATA,
  ECONOMY_DATA,
  REGULARS_DATA,
  t,
  tileToWorld,
  type BubbleEventPayload,
} from "@kahveciniz/shared";
import type { CafeState, CustomerState } from "../schema/CafeState.js";
import type { CleaningSystem } from "./CleaningSystem.js";
import type { DishwareSystem } from "./DishwareSystem.js";
import type { EconomySystem } from "./EconomySystem.js";
import type { OrderSystem } from "./OrderSystem.js";

export interface CustomerAngryEvent {
  customerId: string;
  customerTypeId: string;
  recipeId: string;
  authorName?: string;
  reputationDelta: number;
}

export interface CustomerTickResult {
  angryEvents: CustomerAngryEvent[];
  bubbles: BubbleEventPayload[];
}

interface CustomerBubbleFlags {
  orderBubbleSent: boolean;
  impatientBubbleSent: boolean;
}

/**
 * Müşteri state machine:
 * entering -> queuing -> ordering -> waiting_order -> walking_to_seat -> seated -> leaving
 * Ayrıca sipariş, sabırsızlık ve kızgınlık anlarında konuşma/emoji balonu olayları üretir.
 */
export class CustomerAISystem {
  private readonly bubbleFlags = new Map<string, CustomerBubbleFlags>();

  public reset(): void {
    this.bubbleFlags.clear();
  }

  public update(
    state: CafeState,
    dtSec: number,
    economy: EconomySystem,
    orderSystem: OrderSystem,
    dishware?: DishwareSystem,
    patienceMultiplier = 1,
    cleaning?: CleaningSystem,
  ): CustomerTickResult {
    const angryEvents: CustomerAngryEvent[] = [];
    const bubbles: BubbleEventPayload[] = [];

    const { tileSize } = ECONOMY_DATA.cafeGrid;
    const queueStart = tileToWorld(
      ECONOMY_DATA.layout.queueStartTile.x,
      ECONOMY_DATA.layout.queueStartTile.y,
      tileSize,
    );
    const door = tileToWorld(
      ECONOMY_DATA.layout.doorTile.x,
      ECONOMY_DATA.layout.doorTile.y,
      tileSize,
    );

    const queueList: CustomerState[] = [];
    state.customers.forEach((c) => {
      if (c.state === "entering" || c.state === "queuing" || c.state === "ordering") {
        queueList.push(c);
      }
    });

    queueList.forEach((customer, index) => {
      customer.targetX = queueStart.x;
      customer.targetY = queueStart.y + index * 46;
    });

    const toRemove: string[] = [];

    state.customers.forEach((customer) => {
      const arrived = this.moveTowardTarget(customer, dtSec);
      const flags = this.getFlags(customer.id);

      switch (customer.state) {
        case "entering": {
          if (arrived) {
            if (queueList[0]?.id === customer.id) {
              customer.state = "ordering";
              this.tryEmitOrderBubble(customer, flags, bubbles);
            } else {
              customer.state = "queuing";
            }
          }
          break;
        }
        case "queuing": {
          if (queueList[0]?.id === customer.id && arrived) {
            customer.state = "ordering";
            this.tryEmitOrderBubble(customer, flags, bubbles);
          }
          break;
        }
        case "ordering":
        case "waiting_order": {
          customer.patience = Math.max(0, customer.patience - dtSec * patienceMultiplier);
          const ratio = customer.maxPatience > 0 ? customer.patience / customer.maxPatience : 0;

          if (!flags.impatientBubbleSent && ratio <= BUBBLES_DATA.impatientThresholdRatio && ratio > 0) {
            flags.impatientBubbleSent = true;
            this.emitImpatientBubble(customer, bubbles);
          }

          if (customer.patience <= 0) {
            orderSystem.removeOrderForCustomer(state, customer.id);
            let repDelta = economy.recordLostCustomer(state);
            // N2f: Eleştirmen kızgın ayrılırsa ekstra itibar cezası (tek ziyaret tavanı: -maxReputationDelta, örn. -4)
            const typeCfg = CUSTOMER_TYPES_BY_ID[customer.typeId];
            if (typeCfg?.reputationMultiplier && typeCfg.reputationMultiplier > 1) {
              const cap = typeCfg.maxReputationDelta ?? 4;
              const targetTotal = -Math.min(
                cap,
                Math.round(Math.abs(ECONOMY_DATA.reputation.angryLoss) * typeCfg.reputationMultiplier),
              );
              const extraDelta = targetTotal - repDelta;
              if (extraDelta < 0) {
                repDelta += economy.grantBonusReputation(state, extraDelta);
              }
            }
            customer.state = "leaving";
            customer.targetX = door.x;
            customer.targetY = door.y + 12;
            angryEvents.push({
              customerId: customer.id,
              customerTypeId: customer.typeId,
              recipeId: customer.desiredRecipeId,
              authorName: customer.displayName || undefined,
              reputationDelta: repDelta,
            });
            bubbles.push({
              customerId: customer.id,
              text: this.pickRandom(BUBBLES_DATA.angryLines) ?? "😡",
              kind: "speech",
              durationSec: BUBBLES_DATA.displayDurationSec,
            });
          }
          break;
        }
        case "walking_to_seat": {
          if (arrived) {
            const typeCfg = CUSTOMER_TYPES_BY_ID[customer.typeId];
            customer.drinkTimer = typeCfg ? typeCfg.drinkDurationSec : 8;
            customer.state = "seated";
          }
          break;
        }
        case "seated": {
          customer.drinkTimer -= dtSec;
          if (customer.drinkTimer <= 0) {
            if (customer.usedPorcelain && customer.seatTableId && dishware) {
              dishware.leaveDirtyAtTable(state, customer.seatTableId);
              customer.usedPorcelain = false;
            }
            cleaning?.maybeSpawnTableCrumb(state);
            orderSystem.releaseSeat(state, customer);
            customer.state = "leaving";
            customer.targetX = door.x;
            customer.targetY = door.y + 12;
          }
          break;
        }
        case "leaving": {
          if (arrived) {
            toRemove.push(customer.id);
          }
          break;
        }
      }
    });

    for (const id of toRemove) {
      state.customers.delete(id);
      this.bubbleFlags.delete(id);
    }

    return { angryEvents, bubbles };
  }

  public getFrontOrderingCustomer(state: CafeState): CustomerState | null {
    for (const customer of state.customers.values()) {
      if (customer.state === "ordering" && !customer.orderTaken) {
        return customer;
      }
    }
    return null;
  }

  private getFlags(customerId: string): CustomerBubbleFlags {
    let flags = this.bubbleFlags.get(customerId);
    if (!flags) {
      flags = { orderBubbleSent: false, impatientBubbleSent: false };
      this.bubbleFlags.set(customerId, flags);
    }
    return flags;
  }

  private tryEmitOrderBubble(
    customer: CustomerState,
    flags: CustomerBubbleFlags,
    out: BubbleEventPayload[],
  ): void {
    if (flags.orderBubbleSent) {
      return;
    }
    flags.orderBubbleSent = true;
    const lines = customer.regularId
      ? REGULARS_DATA.orderLines
      : (BUBBLES_DATA.orderLines[customer.typeId] ?? BUBBLES_DATA.orderLines.regular ?? []);
    const template = this.pickRandom(lines) ?? "Bir {recipe} alabilir miyim?";
    const recipeName = t(`recipe.${customer.desiredRecipeId}`);
    const baseText = template.replace("{recipe}", recipeName);
    const prefSuffix = customer.expressedPreference
      ? (BUBBLES_DATA.preferenceSuffixes[customer.wantedServingPreference] ?? "")
      : "";
    out.push({
      customerId: customer.id,
      text: `${baseText}${prefSuffix}`,
      kind: "speech",
      durationSec: BUBBLES_DATA.displayDurationSec,
    });
  }

  private emitImpatientBubble(customer: CustomerState, out: BubbleEventPayload[]): void {
    const typeCfg = CUSTOMER_TYPES_BY_ID[customer.typeId];
    const lines =
      BUBBLES_DATA.impatientLines[customer.typeId] ?? BUBBLES_DATA.impatientLines.regular ?? [];
    const text = this.pickRandom(lines);

    if (customer.typeId === "teen_group") {
      // Ergen grupta özellikle göz deviren emoji (🙄) tepkisi
      out.push({
        customerId: customer.id,
        text: typeCfg?.impatientEmoji ?? "🙄",
        kind: "emoji",
        durationSec: BUBBLES_DATA.displayDurationSec,
      });
    }

    if (text) {
      out.push({
        customerId: customer.id,
        text,
        kind: "speech",
        durationSec: BUBBLES_DATA.displayDurationSec,
      });
    }
  }

  private pickRandom(items: string[]): string | null {
    if (items.length === 0) {
      return null;
    }
    return items[Math.floor(Math.random() * items.length)] ?? null;
  }

  private moveTowardTarget(customer: CustomerState, dtSec: number): boolean {
    const dx = customer.targetX - customer.x;
    const dy = customer.targetY - customer.y;
    const dist = Math.hypot(dx, dy);
    const step = CUSTOMERS_DATA.spawner.moveSpeed * dtSec;

    if (dist <= step || dist < 1) {
      customer.x = customer.targetX;
      customer.y = customer.targetY;
      return true;
    }

    customer.x += (dx / dist) * step;
    customer.y += (dy / dist) * step;
    return false;
  }
}
