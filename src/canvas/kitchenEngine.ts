import { RECIPE_MAP } from '../data/recipes';
import { audio } from '../engine/audio';
import {
  canCookRecipe,
  consumeRecipeIngredients,
  getCookwareBonuses,
  getItemBuyPrice,
  getTodayEvent,
  grantPlayerXp,
  grantSkillXp,
  notifyQuestEvent,
} from '../engine/state';
import { addItemToGrid } from '../engine/stash';
import {
  ActiveOrder,
  BossDuelDef,
  CustomerArchetype,
  DaySettlement,
  DishWorkInProgress,
  GameState,
  HeatDevice,
  RecipeDef,
  SkillId,
  StationId,
} from '../types';
import { drawPlatedDish, drawRoundRect } from './foodRenderer';
import { getPrepSprite, getSideSprite } from './spriteBank';
import {
  drawBastingBrush,
  drawBoilingPastaBasket,
  drawBrassCookDial,
  drawChefKnife,
  drawDetailedCustomer,
  drawFinishingTool,
  drawHammeredWokWithFood,
  drawOvenFoodAndPeel,
  drawRealisticPrepIngredient,
  drawSizzlingGrillMeat,
  drawVisualOrderTicket,
  drawWireFryBasket,
  generateWokChunks,
  WokChunk,
} from './realisticArt';

// ============================================================================
// 60FPS V2.0 Realistic 4-Workstation Culinary & Service Canvas Engine
// Full-bleed Studio-Painted Kitchen Scenes + Realistic Animated Cookware +
// Papa's Burgeria Visual Order Tickets & Brass Analog Cooking Dials!
// ============================================================================

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'circle' | 'flame' | 'smoke' | 'spark' | 'text' | 'coin' | 'slice' | 'steam';
  text?: string;
}

interface CounterCoin {
  id: number;
  x: number;
  y: number;
  vy: number;
  value: number;
  age: number;
}

interface CutLine {
  x: number;
  cut: boolean;
}

interface HeatSlot {
  device: HeatDevice;
  wip: DishWorkInProgress | null;
  flameLevel: number; // 1..3 for wok
  tossAnim: number; // 0..1 parabolic arc / flip / shake
  smashHold: boolean;
  rotationAngle: number;
  lastSizzle: number;
  wokChunks: WokChunk[];
}

interface ReadyDish {
  wip: DishWorkInProgress;
  slotIndex: number;
}

const CUSTOMER_NAMES = [
  '老王', '林小姐', '大伟', '陈阿姨', '阿强', '苏晴', '周明', '张先生',
  '小雅', '马老板', '方老师', '陆宇', '韩姐', '程浩', '白露', '梁大叔',
];
const SKIN_TONES = ['#F7D5BA', '#EAC09E', '#D9A67E', '#F3CEB0', '#C9956D'];
const OUTFITS = ['#3A5A78', '#8C3B32', '#2F6E52', '#704B7A', '#B56E2D', '#4A5560', '#A3485A'];
const HAIR_COLORS = ['#1E1B1A', '#3D2A20', '#5E3B24', '#706C68', '#2C2320'];

const SIDE_ITEMS = [
  { id: 'plum_juice' as const, name: '酸梅汤', icon: '🧊', price: 18, color: '#8A2B3E', cuisine: 'chinese' },
  { id: 'cola' as const, name: '冰可乐', icon: '🥤', price: 18, color: '#3E2016', cuisine: 'american' },
  { id: 'espresso' as const, name: '意式浓缩', icon: '☕', price: 24, color: '#593420', cuisine: 'italian' },
  { id: 'fries_cup' as const, name: '脆薯杯', icon: '🍟', price: 22, color: '#E8A825', cuisine: 'american' },
  { id: 'spring_roll' as const, name: '小春卷', icon: '🥟', price: 22, color: '#D48A34', cuisine: 'chinese' },
];

export interface KitchenCallbacks {
  onStateChanged: () => void;
  onShiftComplete: (settlement: Omit<DaySettlement, 'craftsCompleted' | 'greenhouseHarvest' | 'questsReady'>) => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void;
}

export class KitchenCanvasEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState;
  private cb: KitchenCallbacks;
  private bossDuel: BossDuelDef | null;

  private rafId = 0;
  private lastTs = 0;
  private running = false;
  private paused = false;

  private readonly W = 1160;
  private readonly H = 650;

  // Studio-painted station backdrop images
  private bgImages: Record<StationId, HTMLImageElement>;
  private bgLoaded: Record<StationId, boolean> = {
    counter: false,
    prep: false,
    heat: false,
    assemble: false,
  };

  // Shift clock & stats
  public shiftDuration = 125;
  public shiftElapsed = 0;
  public currentStation: StationId = 'counter';
  private orderSeq = 1;
  private spawnCooldown = 1.5;

  public dishesServed = 0;
  public perfectDishes = 0;
  public failedOrders = 0;
  public combo = 0;
  public maxCombo = 0;
  public grossRevenue = 0;
  public tipsEarned = 0;
  public sideSales = 0;
  public ingredientCost = 0;
  public repDelta = 0;
  public xpGained = 0;
  public criticScore: number | undefined;
  public bossPlayerScore = 0;
  public bossRivalScore = 0;
  private skillGains: Partial<Record<SkillId, number>> = {};

  // Active gameplay entities
  public orders: ActiveOrder[] = [];
  public selectedOrderId: string | null = null;
  public prepWip: DishWorkInProgress | null = null;
  public prepCutLines: CutLine[] = [];
  public prepBrushPoints: { x: number; y: number; painted: boolean }[] = [];
  public prepDoughScale = 0.45;
  public heatSlots: Record<HeatDevice, HeatSlot>;
  public assembleWip: DishWorkInProgress | null = null;
  public assembleSwingX = 0;
  public assembleSwingDir = 1;
  public assembleDropY = 0;
  public assembleDropping = false;
  public assembleLayerIdx = 0;
  public assembleSwipeCount = 0;
  public readyDishes: ReadyDish[] = [];
  public selectedReadyIdx: number | null = null;
  public heldSideItem: typeof SIDE_ITEMS[number]['id'] | null = null;

  // Visual juice
  private particles: Particle[] = [];
  private coins: CounterCoin[] = [];
  private coinSeq = 1;
  private mouseX = 580;
  private mouseY = 340;
  private pointerDown = false;
  private dragStartY = 0;
  private knifeSlashAnim = 0;
  private screenShake = 0;
  private flashMsg = '';
  private flashTimer = 0;
  private ambientSteamTick = 0;

  constructor(
    canvas: HTMLCanvasElement,
    state: GameState,
    cb: KitchenCallbacks,
    bossDuel: BossDuelDef | null = null
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    this.ctx = ctx;
    this.state = state;
    this.cb = cb;
    this.bossDuel = bossDuel;
    this.shiftDuration = bossDuel ? 115 : Math.min(150, 105 + Math.min(35, state.day * 2));

    this.bgImages = {
      counter: this.loadBg('counter', 'assets/art/scene_counter.jpg'),
      prep: this.loadBg('prep', 'assets/art/scene_prep.jpg'),
      heat: this.loadBg('heat', 'assets/art/scene_heat.jpg'),
      assemble: this.loadBg('assemble', 'assets/art/scene_assemble.jpg'),
    };

    this.heatSlots = {
      wok: { device: 'wok', wip: null, flameLevel: 2, tossAnim: 0, smashHold: false, rotationAngle: 0, lastSizzle: 0, wokChunks: [] },
      grill: { device: 'grill', wip: null, flameLevel: 2, tossAnim: 0, smashHold: false, rotationAngle: 0, lastSizzle: 0, wokChunks: [] },
      fryer: { device: 'fryer', wip: null, flameLevel: 2, tossAnim: 0, smashHold: false, rotationAngle: 0, lastSizzle: 0, wokChunks: [] },
      oven: { device: 'oven', wip: null, flameLevel: 2, tossAnim: 0, smashHold: false, rotationAngle: 0, lastSizzle: 0, wokChunks: [] },
      pasta_pot: { device: 'pasta_pot', wip: null, flameLevel: 2, tossAnim: 0, smashHold: false, rotationAngle: 0, lastSizzle: 0, wokChunks: [] },
    };

    this.bindEvents();
  }

  private loadBg(key: StationId, src: string): HTMLImageElement {
    const img = new Image();
    img.onload = () => {
      this.bgLoaded[key] = true;
    };
    img.src = src;
    return img;
  }

  public start(): void {
    this.running = true;
    this.lastTs = performance.now();
    audio.setBgmMode('service');
    this.spawnCustomer(true);
    this.loop(this.lastTs);
  }

  public destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
  }

  public togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  public setStation(st: StationId): void {
    if (this.currentStation === st) return;
    this.currentStation = st;
    audio.playUiClick();
    this.cb.onStateChanged();
  }

  public endShiftEarly(): void {
    if (!this.running) return;
    this.concludeShift();
  }

  private toLogical(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.W,
      y: ((e.clientY - rect.top) / rect.height) * this.H,
    };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.running || this.paused) return;
    audio.unlock();
    const { x, y } = this.toLogical(e);
    this.mouseX = x;
    this.mouseY = y;
    this.pointerDown = true;
    this.dragStartY = y;
    this.handleCanvasClick(x, y);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.running || this.paused) return;
    const { x, y } = this.toLogical(e);
    const prevX = this.mouseX;
    const prevY = this.mouseY;
    this.mouseX = x;
    this.mouseY = y;

    if (this.currentStation === 'counter') {
      this.tryCollectCoinsNear(x, y, 48);
    }

    if (this.pointerDown) {
      if (this.currentStation === 'prep' && this.prepWip) {
        this.handlePrepDrag(prevX, prevY, x, y);
      } else if (this.currentStation === 'heat') {
        const wokSlot = this.heatSlots.wok;
        if (wokSlot.wip && x > 20 && x < 390 && this.dragStartY - y > 38 && wokSlot.tossAnim <= 0.12) {
          this.triggerWokToss();
          this.dragStartY = y;
        }
      } else if (this.currentStation === 'assemble' && this.assembleWip) {
        const rec = RECIPE_MAP[this.assembleWip.recipeId];
        if (rec && (rec.assembleMethod === 'wok_plate' || rec.assembleMethod === 'pasta_plate' || rec.assembleMethod === 'carve_plate')) {
          this.handleAssembleFinishSwipe(prevX, prevY, x, y);
        }
      }
    }
  };

  private onPointerUp = () => {
    this.pointerDown = false;
    this.heatSlots.grill.smashHold = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.running || this.paused) return;
    if (e.key === '1') this.setStation('counter');
    else if (e.key === '2') this.setStation('prep');
    else if (e.key === '3') this.setStation('heat');
    else if (e.key === '4') this.setStation('assemble');
    else if (e.code === 'Space') {
      e.preventDefault();
      this.handleSpaceAction();
    }
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (!this.paused) this.update(dt);
    this.render(ts / 1000);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.shiftElapsed += dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.knifeSlashAnim > 0) this.knifeSlashAnim = Math.max(0, this.knifeSlashAnim - dt * 5.2);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 18);

    // Subtle rising steam particles on ready dishes & hot ranges!
    this.ambientSteamTick += dt;
    if (this.ambientSteamTick > 0.35) {
      this.ambientSteamTick = 0;
      if (this.currentStation === 'counter' && this.readyDishes.length > 0) {
        const rd = this.readyDishes[Math.floor(Math.random() * this.readyDishes.length)];
        const idx = this.readyDishes.indexOf(rd);
        const dx = 875 + (idx % 2) * 145;
        const dy = 500 + Math.floor(idx / 2) * 86;
        this.spawnParticle(dx + (Math.random() - 0.5) * 26, dy - 18, (Math.random() - 0.5) * 10, -28, 1.1, 10, 'rgba(255,250,242,0.34)', 'steam');
      } else if (this.currentStation === 'heat') {
        // Constant gentle steam wisps over the boiling pasta range!
        this.spawnParticle(965 + (Math.random() - 0.5) * 80, 475, (Math.random() - 0.5) * 14, -36, 1.0, 12, 'rgba(240,248,255,0.28)', 'steam');
      }
    }

    if (this.bossDuel) {
      const rate = this.bossDuel.targetScore / this.shiftDuration;
      this.bossRivalScore = Math.min(
        this.bossDuel.targetScore,
        this.bossRivalScore + rate * dt * (0.85 + Math.sin(this.shiftElapsed * 0.7) * 0.2)
      );
    }

    const ev = getTodayEvent(this.state);
    const maxConcurrent = Math.min(4, 2 + Math.floor(this.state.hideout.dining_hall / 2) + (this.state.day >= 3 ? 1 : 0));
    if (this.shiftElapsed < this.shiftDuration - 16) {
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0 && this.orders.length < maxConcurrent) {
        this.spawnCustomer(false);
        const trafficMult = (ev.trafficMult || 1) * (1 + this.state.hideout.dining_hall * 0.08);
        this.spawnCooldown = Math.max(4.8, (11.5 - Math.min(4.2, this.state.day * 0.2)) / trafficMult);
      }
    }

    const stressLv = this.state.skills.stress.level;
    const diningLv = this.state.hideout.dining_hall;
    const secLv = this.state.hideout.security_counter;
    const patienceDecayFactor = Math.max(0.55, 1 - stressLv * 0.007 - diningLv * 0.05) / (ev.patienceMult || 1);

    for (let i = this.orders.length - 1; i >= 0; i--) {
      const ord = this.orders[i];
      const decayPerSec = (100 / ord.maxPatienceSec) * patienceDecayFactor;
      const eliteSlow = stressLv >= 51 && ord.patience < 25 ? 0.5 : 1;
      ord.patience -= decayPerSec * eliteSlow * dt;

      if (ord.archetype === 'thief' && secLv >= 2 && ord.patience < 72) {
        this.catchThief(i, true);
        continue;
      }

      if (ord.patience <= 0) {
        if (ord.archetype === 'thief') {
          const stolen = Math.min(this.state.money, 25);
          this.state.money -= stolen;
          this.showFlash(`🏃 逃单怪客溜走 -¥${stolen}`);
          audio.playError();
        } else {
          this.failedOrders++;
          this.combo = 0;
          this.repDelta -= 3;
          audio.playError();
          this.showFlash(`😠 ${ord.customerName} 离开`);
        }
        if (this.selectedOrderId === ord.orderId) this.selectedOrderId = null;
        this.orders.splice(i, 1);
        this.cb.onStateChanged();
      }
    }

    this.updateHeatDevices(dt);

    if (this.assembleWip) {
      const rec = RECIPE_MAP[this.assembleWip.recipeId];
      if (rec && rec.assembleMethod === 'burger_stack') {
        if (!this.assembleDropping) {
          const swingSpeed = 235 + this.assembleLayerIdx * 24;
          this.assembleSwingX += this.assembleSwingDir * swingSpeed * dt;
          if (this.assembleSwingX > 165) {
            this.assembleSwingX = 165;
            this.assembleSwingDir = -1;
          } else if (this.assembleSwingX < -165) {
            this.assembleSwingX = -165;
            this.assembleSwingDir = 1;
          }
        } else {
          this.assembleDropY += 1100 * dt;
          const targetY = 556 - this.assembleLayerIdx * 24;
          if (this.assembleDropY >= targetY) {
            this.landBurgerLayer();
          }
        }
      }
    }

    const autoCoins = this.state.hideout.sous_chef >= 1 || this.state.settings.autoCollectCoins;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.age += dt;
      c.vy += 650 * dt;
      c.y = Math.min(495, c.y + c.vy * dt);
      if (c.y >= 495 && Math.abs(c.vy) > 40) c.vy = -c.vy * 0.35;
      if (autoCoins && c.age > 0.75) this.collectCoin(i);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'slice' || p.kind === 'coin') p.vy += 450 * dt;
      else if (p.kind === 'flame' || p.kind === 'smoke' || p.kind === 'steam') p.vy -= 38 * dt;
    }

    if (this.shiftElapsed >= this.shiftDuration && (this.orders.length === 0 || this.shiftElapsed >= this.shiftDuration + 18)) {
      this.concludeShift();
    }
  }

  private updateHeatDevices(dt: number): void {
    const heatLv = this.state.skills.heat.level;
    const sousLv = this.state.hideout.sous_chef;

    for (const dev of Object.keys(this.heatSlots) as HeatDevice[]) {
      const slot = this.heatSlots[dev];
      if (!slot.wip) continue;
      const rec = RECIPE_MAP[slot.wip.recipeId];
      if (!rec) continue;

      if (slot.tossAnim > 0) slot.tossAnim = Math.max(0, slot.tossAnim - dt * 2.2);

      const modType = dev === 'wok' ? 'wok' : dev === 'grill' || dev === 'fryer' ? 'spatula' : 'peel';
      const mods = getCookwareBonuses(this.state, modType);
      const hideoutLv =
        rec.cuisine === 'chinese'
          ? this.state.hideout.wok_station
          : rec.cuisine === 'american'
          ? this.state.hideout.grill_smokehouse
          : this.state.hideout.brick_oven;

      const flameMult = dev === 'wok' ? (slot.flameLevel === 1 ? 0.65 : slot.flameLevel === 3 ? 1.4 : 1.0) : 1.0;
      const smashBoost = dev === 'grill' && slot.smashHold ? 1.45 : 1.0;
      const speedMult = (1 + mods.speed / 100 + hideoutLv * 0.12) * flameMult * smashBoost;
      let rate = (80 / rec.cookTimeSec) * speedMult;

      if (slot.wip.heatProgress >= rec.idealHeatMax) {
        const burnResist = Math.min(0.75, mods.burnResist / 100 + heatLv * 0.008 + (heatLv >= 51 ? 0.3 : 0));
        rate *= (1 - burnResist) * (sousLv >= 3 ? 0.45 : 0.85);
      }

      slot.wip.heatProgress = Math.min(118, slot.wip.heatProgress + rate * dt);

      const mid = (rec.idealHeatMin + rec.idealHeatMax) / 2;
      const halfWidth = ((rec.idealHeatMax - rec.idealHeatMin) / 2) * (1 + mods.sweetSpot / 100 + heatLv * 0.01);
      const dist = Math.abs(slot.wip.heatProgress - mid);
      let baseScore =
        dist <= halfWidth
          ? 96 - (dist / Math.max(1, halfWidth)) * 8
          : Math.max(25, 86 - (dist - halfWidth) * 2.4);

      if (rec.needsWokToss) baseScore += Math.min(10, slot.wip.wokTossCount * 3.5) - 6;
      if (rec.needsFlip && !slot.wip.flipped && slot.wip.heatProgress > 55) baseScore -= 10;
      if (rec.needsRotate) {
        const lit = slot.wip.rotatedQuadrants.filter(Boolean).length;
        baseScore += (lit - 2) * 3.5;
      }
      if (slot.wip.seasoningAdded) baseScore += 6;
      slot.wip.heatScore = Math.max(20, Math.min(100, Math.round(baseScore + mods.quality * 0.5)));

      // Live sizzling grease & rising steam / burning smoke right on the real fixtures!
      slot.lastSizzle += dt;
      if (slot.lastSizzle > 0.36 && this.currentStation === 'heat') {
        slot.lastSizzle = 0;
        const pos = this.getFixturePos(dev);
        const isBurning = slot.wip.heatProgress > 96;
        this.spawnParticle(
          pos.x + (Math.random() - 0.5) * 85,
          pos.y - 12,
          (Math.random() - 0.5) * 26,
          -38 - Math.random() * 42,
          0.72,
          isBurning ? 14 : 9,
          isBurning ? 'rgba(30,24,22,0.72)' : 'rgba(255,248,235,0.45)',
          'smoke'
        );
        if (dev === 'grill' || dev === 'wok' || dev === 'fryer') {
          this.spawnParticle(
            pos.x + (Math.random() - 0.5) * 70,
            pos.y,
            (Math.random() - 0.5) * 90,
            -60 - Math.random() * 55,
            0.35,
            3,
            '#FFD86B',
            'spark'
          );
        }
        if (Math.random() < 0.35) audio.playSizzle();
      }
    }
  }

  private getFixturePos(dev: HeatDevice): { x: number; y: number } {
    if (dev === 'wok') return { x: 205, y: 418 };
    if (dev === 'grill') return { x: 580, y: 266 };
    if (dev === 'fryer') return { x: 580, y: 504 };
    if (dev === 'oven') return { x: 966, y: 266 };
    return { x: 968, y: 502 };
  }

  private getCustomerSlotX(slot: number): number {
    return 240 + slot * 195;
  }

  // ---- Customer Spawning ----
  private spawnCustomer(firstCustomer: boolean): void {
    const occupied = new Set(this.orders.map((o) => o.customerSlot));
    const freeSlots = [0, 1, 2, 3].filter((s) => !occupied.has(s));
    if (freeSlots.length === 0) return;
    const slot = freeSlots[Math.floor(Math.random() * freeSlots.length)];

    const ev = getTodayEvent(this.state);
    let pool = this.state.activeMenu
      .map((id) => RECIPE_MAP[id])
      .filter((r): r is RecipeDef => Boolean(r));
    if (pool.length === 0) {
      pool = [RECIPE_MAP.cn_tomato_egg, RECIPE_MAP.us_classic_burger, RECIPE_MAP.it_pomodoro];
    }
    if (this.bossDuel && this.bossDuel.cuisine !== 'fusion') {
      const themed = pool.filter((r) => r.cuisine === this.bossDuel!.cuisine);
      if (themed.length > 0) pool = themed;
    } else if (ev.cuisineBoost && Math.random() < 0.62) {
      const boosted = pool.filter((r) => r.cuisine === ev.cuisineBoost);
      if (boosted.length > 0) pool = boosted;
    }

    const recipe = pool[Math.floor(Math.random() * pool.length)];

    let archetype: CustomerArchetype = 'regular';
    const r = Math.random();
    if (!firstCustomer && this.state.day >= 2 && r < 0.08 + (ev.thiefChanceBoost || 0) * 0.25) {
      archetype = 'thief';
    } else if (!firstCustomer && ev.criticGuaranteed && !this.criticScore && this.shiftElapsed > 25) {
      archetype = 'critic';
    } else if (!firstCustomer && (ev.deliverySurge ? r < 0.42 : r < 0.14)) {
      archetype = 'delivery_rider';
    } else if (!firstCustomer && this.state.day >= 2 && r < 0.25) {
      archetype = 'foodie_blogger';
    } else if (!firstCustomer && this.state.reputation >= 80 && r < 0.34) {
      archetype = 'vip_gourmet';
    } else if (r < 0.55) {
      archetype = 'office_rush';
    }

    const modifier =
      recipe.modifiers.length > 0 && (this.state.day >= 2 || Math.random() < 0.45)
        ? recipe.modifiers[Math.floor(Math.random() * recipe.modifiers.length)]
        : undefined;

    const wantsSide = archetype !== 'thief' && Math.random() < 0.48;
    const matchingSides = SIDE_ITEMS.filter((s) => s.cuisine === recipe.cuisine);
    const sidePool = matchingSides.length > 0 && Math.random() < 0.7 ? matchingSides : SIDE_ITEMS;
    const sideItem = wantsSide ? sidePool[Math.floor(Math.random() * sidePool.length)].id : undefined;

    const earlyGrace = this.state.day <= 3 ? 22 : 0;
    const basePatience =
      archetype === 'thief'
        ? 14 * (1 + this.state.hideout.security_counter * 0.6)
        : (archetype === 'delivery_rider'
            ? 48
            : archetype === 'office_rush'
            ? 58
            : archetype === 'critic'
            ? 68
            : 66) + earlyGrace;

    const priceMult =
      (archetype === 'vip_gourmet' ? 1.5 : archetype === 'critic' ? 1.4 : archetype === 'foodie_blogger' ? 1.3 : archetype === 'delivery_rider' ? 1.22 : 1.0) *
      (ev.priceMult || 1.0) *
      (modifier ? modifier.priceMult : 1.0);

    const order: ActiveOrder = {
      orderId: `ord_${this.orderSeq}`,
      ticketNumber: this.orderSeq++,
      customerSlot: slot,
      customerName:
        archetype === 'thief'
          ? '红衣逃单客'
          : archetype === 'critic'
          ? '沈食评家'
          : archetype === 'delivery_rider'
          ? '极速骑手'
          : archetype === 'foodie_blogger'
          ? '探店甜椒'
          : CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
      archetype,
      recipeId: recipe.id,
      modifier,
      sideItem,
      sideServed: !sideItem,
      patience: 100,
      maxPatienceSec: basePatience,
      createdAt: this.shiftElapsed,
      taken: this.state.hideout.sous_chef >= 1 && archetype !== 'thief',
      priceMultiplier: priceMult,
      avatarSeed: Math.random() * 100,
      skinTone: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
      outfitColor: OUTFITS[Math.floor(Math.random() * OUTFITS.length)],
      hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      mood: 'waiting',
      speechText: recipe.name,
    };

    this.orders.push(order);
    audio.playDing();
    this.cb.onStateChanged();
  }

  // ---- Input Dispatch ----
  private handleCanvasClick(x: number, y: number): void {
    // Overhead Magnetic Visual Order Rail (y: 8..96)
    if (y >= 8 && y <= 98) {
      const takenOrders = this.orders.filter((o) => o.taken && o.archetype !== 'thief');
      for (let i = 0; i < takenOrders.length; i++) {
        const tx = 18 + i * 212;
        if (x >= tx && x <= tx + 202) {
          const ord = takenOrders[i];
          this.selectedOrderId = ord.orderId;
          if (x >= tx + 132 && y >= 48) {
            this.startCookingOrder(ord);
          } else {
            audio.playUiClick();
          }
          return;
        }
      }
    }

    if (this.currentStation === 'counter') this.handleCounterClick(x, y);
    else if (this.currentStation === 'prep') this.handlePrepClick(x, y);
    else if (this.currentStation === 'heat') this.handleHeatClick(x, y);
    else if (this.currentStation === 'assemble') this.handleAssembleClick(x, y);
  }

  private handleCounterClick(x: number, y: number): void {
    if (this.tryCollectCoinsNear(x, y, 42)) return;

    // Ready Plated Dishes on the Oak Counter Right Pass (x 805..1145, y 445..640)
    for (let i = 0; i < this.readyDishes.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const dx = 875 + col * 155;
      const dy = 505 + row * 95;
      if (Math.hypot(x - dx, y - dy) <= 56) {
        this.selectedReadyIdx = this.selectedReadyIdx === i ? null : i;
        this.heldSideItem = null;
        audio.playUiClick();
        return;
      }
    }

    // Quick Side Drink/Snack Dispenser Bar (bottom-left on oak counter: x 22..778, y 542..638)
    if (y >= 540 && y <= 640 && x >= 22 && x <= 780) {
      for (let i = 0; i < SIDE_ITEMS.length; i++) {
        const bx = 28 + i * 150;
        if (x >= bx && x <= bx + 140) {
          const side = SIDE_ITEMS[i];
          audio.playPour();
          const match = this.orders.find((o) => o.sideItem === side.id && !o.sideServed);
          if (match) {
            this.serveSideToOrder(match, side);
          } else {
            this.heldSideItem = side.id;
            this.selectedReadyIdx = null;
          }
          return;
        }
      }
    }

    // Customers standing behind oak counter pass (y = 140..445)
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const ord = this.orders[i];
      const cx = this.getCustomerSlotX(ord.customerSlot);
      if (Math.abs(x - cx) <= 92 && y >= 135 && y <= 450) {
        if (ord.archetype === 'thief') {
          this.catchThief(i, false);
          return;
        }
        if (this.selectedReadyIdx !== null && this.readyDishes[this.selectedReadyIdx]) {
          this.serveDishToCustomer(i, this.selectedReadyIdx);
          return;
        }
        if (this.heldSideItem && ord.sideItem === this.heldSideItem && !ord.sideServed) {
          const sDef = SIDE_ITEMS.find((s) => s.id === this.heldSideItem)!;
          this.serveSideToOrder(ord, sDef);
          this.heldSideItem = null;
          return;
        }
        const autoReadyIdx = this.readyDishes.findIndex((rd) => rd.wip.recipeId === ord.recipeId);
        if (ord.taken && autoReadyIdx >= 0) {
          this.serveDishToCustomer(i, autoReadyIdx);
          return;
        }
        if (!ord.taken) {
          ord.taken = true;
          this.selectedOrderId = ord.orderId;
          audio.playDing();
          this.cb.onStateChanged();
          return;
        } else {
          this.selectedOrderId = ord.orderId;
          this.startCookingOrder(ord);
          return;
        }
      }
    }
  }

  public startCookingOrder(order: ActiveOrder): void {
    const rec = RECIPE_MAP[order.recipeId];
    if (!rec) return;

    if (!canCookRecipe(this.state, rec.id)) {
      let emergencyCost = 0;
      for (const req of rec.ingredients) {
        if (req.optional) continue;
        emergencyCost += Math.round(getItemBuyPrice(this.state, req.itemId) * 1.15) * req.qty;
      }
      if (this.state.money >= emergencyCost) {
        this.state.money -= emergencyCost;
        for (const req of rec.ingredients) {
          if (req.optional) continue;
          addItemToGrid(this.state.stash, req.itemId, req.qty, false, 95);
        }
        this.showFlash(`🚚 闪送补料 -¥${emergencyCost}`);
      } else {
        audio.playError();
        this.showFlash(`⚠️ 缺少「${rec.name}」原料`);
        return;
      }
    }

    const consumed = consumeRecipeIngredients(this.state, rec.id, order.modifier?.extraItemId);
    if (!consumed.ok) {
      audio.playError();
      return;
    }
    this.ingredientCost += consumed.cost;

    const wip: DishWorkInProgress = {
      wipId: `wip_${Date.now()}_${Math.random()}`,
      recipeId: rec.id,
      modifierId: order.modifier?.id,
      stage: rec.prepMethod === 'none' ? 'heat' : 'prep',
      prepProgress: rec.prepMethod === 'none' ? 1 : 0,
      prepScore: rec.prepMethod === 'none' ? 92 : 0,
      heatProgress: 0,
      heatScore: 0,
      wokTossCount: 0,
      flipped: false,
      rotatedQuadrants: [true, false, false, false],
      seasoningAdded: false,
      assembleProgress: 0,
      assembleScore: 0,
      stackOffsets: [],
      toppingsPlaced: [],
      ingredientQualityBonus: consumed.qualityBonus,
      usedFirBonus: consumed.usedFir,
      finalScore: 0,
    };

    if (rec.prepMethod === 'none') {
      if (!this.placeWipOnHeat(wip)) {
        this.prepWip = wip;
        this.prepWip.stage = 'prep';
        this.prepWip.prepProgress = 1;
        this.setStation('prep');
      }
    } else {
      if (this.prepWip) {
        audio.playError();
        this.showFlash('🔪 砧板正忙，请先送往灶台');
        return;
      }
      this.initPrepStation(wip, rec);
      this.setStation('prep');
    }
    this.cb.onStateChanged();
  }

  private initPrepStation(wip: DishWorkInProgress, rec: RecipeDef): void {
    this.prepWip = wip;
    const knifeLv = this.state.skills.knife.level;
    const sousDiscount = this.state.hideout.sous_chef >= 2 ? 0.65 : 1;
    const eliteHalf = knifeLv >= 51 ? 0.5 : 1;
    const cuts = Math.max(2, Math.round(rec.prepCutsRequired * sousDiscount * eliteHalf));

    this.prepCutLines = [];
    for (let i = 0; i < cuts; i++) {
      const frac = (i + 1) / (cuts + 1);
      this.prepCutLines.push({ x: 335 + frac * 490, cut: false });
    }

    this.prepBrushPoints = [];
    const totalPts = Math.max(5, cuts + 2);
    for (let i = 0; i < totalPts; i++) {
      const ang = (i / totalPts) * Math.PI * 2;
      const dist = i === 0 ? 0 : 76;
      this.prepBrushPoints.push({
        x: 580 + Math.cos(ang) * dist,
        y: 360 + Math.sin(ang) * dist * 0.7,
        painted: false,
      });
    }
    this.prepDoughScale = 0.46;
  }

  private handlePrepClick(x: number, y: number): void {
    if (!this.prepWip) {
      const waiting = this.orders.find((o) => o.taken && o.archetype !== 'thief');
      if (waiting && y > 200 && y < 560) this.startCookingOrder(waiting);
      return;
    }
    const rec = RECIPE_MAP[this.prepWip.recipeId];
    if (!rec) return;

    if (this.prepWip.prepProgress >= 1 && x >= 440 && x <= 720 && y >= 566 && y <= 634) {
      this.sendPrepToHeat();
      return;
    }

    if (this.state.hideout.sous_chef >= 4 && this.prepWip.prepProgress < 1 && x >= 880 && x <= 1120 && y >= 570 && y <= 628) {
      this.prepWip.prepProgress = 1;
      this.prepWip.prepScore = 96;
      this.prepCutLines.forEach((l) => (l.cut = true));
      this.prepBrushPoints.forEach((p) => (p.painted = true));
      this.prepDoughScale = 1.0;
      audio.playChop();
      return;
    }

    if (rec.prepMethod === 'chop') {
      const target = this.prepCutLines.find((l) => !l.cut && Math.abs(l.x - x) < 52);
      if (target && y >= 220 && y <= 520) {
        this.performCut(target, Math.abs(target.x - x));
      } else if (y >= 220 && y <= 520) {
        const next = this.prepCutLines.find((l) => !l.cut);
        if (next) this.performCut(next, Math.min(40, Math.abs(next.x - x)));
      }
    } else if (rec.prepMethod === 'dough') {
      if (Math.hypot(x - 580, y - 360) <= 185) this.performDoughStretch(x, y);
    } else {
      this.paintBrushNear(x, y);
    }
  }

  private handlePrepDrag(px: number, py: number, x: number, y: number): void {
    if (!this.prepWip || this.prepWip.prepProgress >= 1) return;
    const rec = RECIPE_MAP[this.prepWip.recipeId];
    if (!rec) return;

    if (rec.prepMethod === 'chop') {
      for (const line of this.prepCutLines) {
        if (line.cut) continue;
        const nearX = Math.abs(x - line.x) < 28 || (px < line.x && x >= line.x) || (px > line.x && x <= line.x);
        if (nearX && y > 230 && y < 500 && Math.hypot(x - px, y - py) > 5) {
          this.performCut(line, Math.abs(x - line.x));
          break;
        }
      }
    } else if (rec.prepMethod === 'dough') {
      if (Math.hypot(x - px, y - py) > 16 && Math.hypot(x - 580, y - 360) < 195) {
        this.performDoughStretch(x, y);
      }
    } else {
      this.paintBrushNear(x, y);
    }
  }

  private performCut(line: CutLine, errorPx: number): void {
    if (!this.prepWip || line.cut) return;
    line.cut = true;
    this.knifeSlashAnim = 1;
    audio.playChop();

    const mods = getCookwareBonuses(this.state, 'knife');
    const knifeLv = this.state.skills.knife.level;
    const accuracy = Math.max(72, 100 - errorPx * 0.45 + mods.sweetSpot * 0.35 + knifeLv * 0.4);
    const done = this.prepCutLines.filter((l) => l.cut).length;
    this.prepWip.prepProgress = done / this.prepCutLines.length;
    this.prepWip.prepScore = Math.min(
      100,
      Math.round(
        knifeLv >= 51
          ? Math.max(96, accuracy)
          : (this.prepWip.prepScore * (done - 1) + accuracy) / done + (this.state.hideout.sous_chef >= 3 ? 4 : 0)
      )
    );
    this.addSkill('knife', 7);
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(
        line.x,
        355 + (Math.random() - 0.5) * 65,
        (Math.random() - 0.5) * 200,
        -120 - Math.random() * 120,
        0.55,
        5,
        i % 2 === 0 ? '#FFE6A8' : '#F2785C',
        'slice'
      );
    }
    this.spawnTextParticle(line.x, 265, accuracy >= 92 ? '★ 精准' : '✓', '#FFE066');
    if (this.prepWip.prepProgress >= 1) audio.playDing();
  }

  private performDoughStretch(x: number, y: number): void {
    if (!this.prepWip) return;
    const rec = RECIPE_MAP[this.prepWip.recipeId];
    const step = 0.54 / Math.max(3, rec.prepCutsRequired);
    this.prepDoughScale = Math.min(1, this.prepDoughScale + step);
    this.prepWip.prepProgress = Math.min(1, (this.prepDoughScale - 0.46) / 0.54);
    const mods = getCookwareBonuses(this.state, 'peel');
    this.prepWip.prepScore = Math.min(100, Math.round(88 + mods.quality + this.state.skills.toss.level * 0.3));
    audio.playDoughStretch();
    this.addSkill('toss', 6);
    for (let i = 0; i < 8; i++) {
      this.spawnParticle(x, y, (Math.random() - 0.5) * 130, -45 - Math.random() * 65, 0.55, 9, 'rgba(255,252,245,0.75)', 'smoke');
    }
    if (this.prepWip.prepProgress >= 1) audio.playDing();
  }

  private paintBrushNear(x: number, y: number): void {
    if (!this.prepWip) return;
    let paintedAny = false;
    for (const pt of this.prepBrushPoints) {
      if (!pt.painted && Math.hypot(x - pt.x, y - pt.y) < 58) {
        pt.painted = true;
        paintedAny = true;
        this.spawnParticle(pt.x, pt.y, (Math.random() - 0.5) * 75, -45, 0.45, 6, '#D93B2B', 'circle');
      }
    }
    if (paintedAny) {
      audio.playPour();
      const done = this.prepBrushPoints.filter((p) => p.painted).length;
      this.prepWip.prepProgress = done / this.prepBrushPoints.length;
      this.prepWip.prepScore = Math.min(100, Math.round(90 + this.state.skills.palate.level * 0.35));
      this.addSkill('palate', 6);
      if (this.prepWip.prepProgress >= 1) audio.playDing();
    }
  }

  private sendPrepToHeat(): void {
    if (!this.prepWip) return;
    if (this.placeWipOnHeat(this.prepWip)) this.prepWip = null;
  }

  private placeWipOnHeat(wip: DishWorkInProgress): boolean {
    const rec = RECIPE_MAP[wip.recipeId];
    if (!rec) return false;
    const slot = this.heatSlots[rec.heatDevice];
    if (slot.wip) {
      audio.playError();
      this.showFlash('🔥 该灶位已有菜品，请先起锅');
      return false;
    }
    wip.stage = 'heat';
    slot.wip = wip;
    slot.flameLevel = 2;
    slot.rotationAngle = 0;
    slot.wokChunks = rec.heatDevice === 'wok' ? generateWokChunks(rec) : [];
    audio.playSizzle();
    this.setStation('heat');
    return true;
  }

  // ---- Station 3: Pixel-Aligned Clicks directly on the 5 Painted Fixtures! ----
  private handleHeatClick(x: number, y: number): void {
    // 1. Left Third: Chinese Wok Range (x 15..385)
    if (x >= 15 && x <= 385) {
      const slot = this.heatSlots.wok;
      if (!slot.wip) return;
      // Compact Flame Pips (x 28..184, y 576..626)
      if (y >= 574 && y <= 632) {
        if (x >= 24 && x < 76) { slot.flameLevel = 1; audio.playUiClick(); return; }
        if (x >= 76 && x < 128) { slot.flameLevel = 2; audio.playUiClick(); return; }
        if (x >= 128 && x < 184) { slot.flameLevel = 3; audio.playUiClick(); return; }
        if (x >= 190 && x < 280) {
          if (!slot.wip.seasoningAdded) {
            slot.wip.seasoningAdded = true;
            audio.playPour();
            this.addSkill('palate', 10);
            this.spawnTextParticle(205, 320, '🍶 料汁提香 +6', '#52E0A1');
          }
          return;
        }
        if (x >= 284 && x <= 380) {
          this.takeOffHeat('wok');
          return;
        }
      }
      // Click directly on the iron wok -> Wok Toss!
      if (y >= 240 && y <= 550) {
        this.triggerWokToss();
      }
      return;
    }

    // 2. Center Third: Upper = Flat-Top Griddle (y 110..382), Lower = Deep Fryer (y 386..640)
    if (x >= 395 && x <= 765) {
      if (y <= 382) {
        const slot = this.heatSlots.grill;
        if (!slot.wip) return;
        if (y >= 332 && y <= 380) {
          if (x <= 575) {
            slot.wip.flipped = true;
            slot.tossAnim = 1;
            audio.playFlip();
            this.addSkill('toss', 10);
            this.spawnTextParticle(580, 210, '↻ 漂亮翻面!', '#F5B027');
          } else {
            this.takeOffHeat('grill');
          }
          return;
        }
        slot.smashHold = true;
        audio.playSizzle();
        this.spawnTextParticle(x, y - 16, '压烤美拉德!', '#FF8C42');
      } else {
        const slot = this.heatSlots.fryer;
        if (!slot.wip) return;
        if (y >= 578 && y <= 632) {
          if (x <= 575) {
            slot.wip.seasoningAdded = true;
            slot.tossAnim = 1;
            audio.playSizzle();
            this.addSkill('heat', 8);
            this.spawnTextParticle(580, 448, '✨ 抖油金脆!', '#FFE066');
          } else {
            this.takeOffHeat('fryer');
          }
          return;
        }
        // Clicking fryer basket shakes it!
        slot.wip.seasoningAdded = true;
        slot.tossAnim = 1;
        audio.playSizzle();
      }
      return;
    }

    // 3. Right Third: Upper = Italian Brick Oven (y 110..382), Lower = Boiling Pasta Pot (y 386..640)
    if (x >= 775 && x <= 1150) {
      if (y <= 382) {
        const slot = this.heatSlots.oven;
        if (!slot.wip) return;
        if (y >= 332 && y <= 380) {
          if (x <= 960) this.rotateBrickOven();
          else this.takeOffHeat('oven');
          return;
        }
        this.rotateBrickOven();
      } else {
        const slot = this.heatSlots.pasta_pot;
        if (!slot.wip) return;
        if (y >= 578 && y <= 632) {
          if (x <= 960) {
            slot.wip.seasoningAdded = true;
            slot.tossAnim = 1;
            audio.playPour();
            this.addSkill('heat', 8);
            this.spawnTextParticle(968, 448, '🥄 顺滑乳化!', '#7CE0FF');
          } else {
            this.takeOffHeat('pasta_pot');
          }
          return;
        }
        slot.wip.seasoningAdded = true;
        slot.tossAnim = 1;
        audio.playPour();
      }
    }
  }

  private triggerWokToss(): void {
    const slot = this.heatSlots.wok;
    if (!slot.wip) return;
    slot.tossAnim = 1;
    slot.wip.wokTossCount++;
    audio.playWokToss();
    this.screenShake = 4.5;
    this.addSkill('toss', 9);
    this.addSkill('heat', 6);
    for (let i = 0; i < 18; i++) {
      this.spawnParticle(
        205 + (Math.random() - 0.5) * 125,
        395,
        (Math.random() - 0.5) * 85,
        -130 - Math.random() * 145,
        0.55,
        11 + Math.random() * 10,
        i % 2 === 0 ? '#FF6B2B' : '#FFD859',
        'flame'
      );
    }
    const elite = this.state.skills.toss.level >= 51;
    this.spawnTextParticle(205, 290, elite ? '🐉 龙焰锅气!' : `🔥 锅气 ×${slot.wip.wokTossCount}`, '#FFA842');
  }

  private rotateBrickOven(): void {
    const slot = this.heatSlots.oven;
    if (!slot.wip) return;
    slot.rotationAngle += Math.PI / 2;
    const nextIdx = slot.wip.rotatedQuadrants.findIndex((q) => !q);
    if (nextIdx >= 0) slot.wip.rotatedQuadrants[nextIdx] = true;
    audio.playOvenRotate();
    this.addSkill('toss', 8);
    this.spawnTextParticle(966, 200, '↻ 90°', '#FFE066');
  }

  private takeOffHeat(dev: HeatDevice): void {
    const slot = this.heatSlots[dev];
    if (!slot.wip) return;
    if (this.assembleWip) {
      audio.playError();
      this.showFlash('✨ 摆盘台正忙，请先完成摆盘');
      return;
    }
    const wip = slot.wip;
    slot.wip = null;
    slot.wokChunks = [];
    this.addSkill('heat', 14);
    this.initAssembleStation(wip);
    this.setStation('assemble');
  }

  private initAssembleStation(wip: DishWorkInProgress): void {
    wip.stage = 'assemble';
    this.assembleWip = wip;
    this.assembleSwingX = -120;
    this.assembleSwingDir = 1;
    this.assembleDropping = false;
    this.assembleDropY = 330;
    this.assembleLayerIdx = 0;
    this.assembleSwipeCount = 0;
    audio.playDing();
  }

  private handleAssembleClick(x: number, y: number): void {
    if (!this.assembleWip) return;
    const rec = RECIPE_MAP[this.assembleWip.recipeId];
    if (!rec) return;

    if (this.assembleWip.assembleProgress >= 1) {
      this.finishDishToCounter();
      return;
    }

    if (rec.assembleMethod === 'burger_stack') {
      if (!this.assembleDropping && y > 110) {
        this.assembleDropping = true;
        this.assembleDropY = 330;
      }
    } else if (rec.assembleMethod === 'pizza_top') {
      const dx = x - 580;
      const dy = y - 462;
      if (Math.hypot(dx, dy) <= 165) {
        this.assembleWip.toppingsPlaced.push({
          x: dx,
          y: dy,
          type: rec.layers[this.assembleWip.toppingsPlaced.length % rec.layers.length],
        });
        audio.playStackDrop(this.assembleWip.toppingsPlaced.length);
        this.addSkill('plating', 7);
        this.assembleWip.assembleProgress = Math.min(1, this.assembleWip.toppingsPlaced.length / 5);
        this.assembleWip.assembleScore = Math.min(100, Math.round(90 + this.state.skills.plating.level * 0.4));
        if (this.assembleWip.assembleProgress >= 1) this.finishDishToCounter();
      }
    } else {
      if (Math.hypot(x - 580, y - 462) <= 185) this.incrementFinishGarnish(x, y);
    }
  }

  private handleAssembleFinishSwipe(px: number, py: number, x: number, y: number): void {
    if (!this.assembleWip || this.assembleWip.assembleProgress >= 1) return;
    if (Math.hypot(x - px, y - py) > 22 && Math.hypot(x - 580, y - 462) <= 190) {
      this.incrementFinishGarnish(x, y);
    }
  }

  private incrementFinishGarnish(x: number, y: number): void {
    if (!this.assembleWip) return;
    const rec = RECIPE_MAP[this.assembleWip.recipeId];
    this.assembleSwipeCount++;
    audio.playPour();
    this.addSkill('plating', 8);

    const color =
      rec.cuisine === 'chinese' ? '#45B85A' : rec.cuisine === 'italian' ? '#FFF8DE' : '#F5C445';
    for (let i = 0; i < 12; i++) {
      this.spawnParticle(x, y, (Math.random() - 0.5) * 120, -65 - Math.random() * 65, 0.55, 5, color, 'spark');
    }
    this.assembleWip.assembleProgress = Math.min(1, this.assembleSwipeCount / 4);
    this.assembleWip.assembleScore = Math.min(100, Math.round(91 + this.state.skills.plating.level * 0.4));
    if (this.assembleWip.assembleProgress >= 1) this.finishDishToCounter();
  }

  private landBurgerLayer(): void {
    if (!this.assembleWip) return;
    const rec = RECIPE_MAP[this.assembleWip.recipeId];
    this.assembleDropping = false;
    const offset = Math.abs(this.assembleSwingX);
    this.assembleWip.stackOffsets.push(this.assembleSwingX);
    this.assembleLayerIdx++;
    audio.playStackDrop(this.assembleLayerIdx);
    this.addSkill('plating', 8);

    this.spawnTextParticle(
      580 + this.assembleSwingX,
      440 - this.assembleLayerIdx * 24,
      offset < 22 ? '★ 完美居中!' : offset < 55 ? '✓ 不错' : '微偏',
      offset < 22 ? '#52E0A1' : '#FFE066'
    );

    const totalLayers = Math.min(6, Math.max(4, rec.layers.length));
    this.assembleWip.assembleProgress = Math.min(1, this.assembleLayerIdx / totalLayers);
    const avg =
      this.assembleWip.stackOffsets.reduce((acc, off) => acc + Math.max(60, 100 - Math.abs(off) * 0.35), 0) /
      this.assembleWip.stackOffsets.length;
    this.assembleWip.assembleScore = Math.min(100, Math.round(avg + this.state.skills.plating.level * 0.35));

    if (this.assembleWip.assembleProgress >= 1) this.finishDishToCounter();
  }

  private finishDishToCounter(): void {
    if (!this.assembleWip) return;
    const wip = this.assembleWip;
    this.assembleWip = null;

    const sousBonus = this.state.hideout.sous_chef >= 4 ? 8 : 0;
    const palateBonus = this.state.skills.palate.level >= 51 ? 10 : this.state.skills.palate.level * 0.2;
    const raw =
      wip.prepScore * 0.26 +
      wip.heatScore * 0.44 +
      wip.assembleScore * 0.3 +
      wip.ingredientQualityBonus * 0.45 +
      sousBonus +
      palateBonus;
    wip.finalScore = Math.max(30, Math.min(100, Math.round(raw)));
    wip.stage = 'ready';

    this.readyDishes.push({ wip, slotIndex: this.readyDishes.length });
    this.selectedReadyIdx = this.readyDishes.length - 1;
    audio.playPerfectFanfare();
    this.showFlash(`🔔 出品 ${wip.finalScore} 分！快端给前厅食客`);
    this.setStation('counter');
  }

  private handleSpaceAction(): void {
    if (this.currentStation === 'heat') {
      if (this.heatSlots.wok.wip) this.triggerWokToss();
      else if (this.heatSlots.grill.wip) {
        this.heatSlots.grill.wip.flipped = true;
        this.heatSlots.grill.tossAnim = 1;
        audio.playFlip();
      } else if (this.heatSlots.oven.wip) this.rotateBrickOven();
    } else if (this.currentStation === 'assemble' && this.assembleWip) {
      const rec = RECIPE_MAP[this.assembleWip.recipeId];
      if (rec?.assembleMethod === 'burger_stack' && !this.assembleDropping) {
        this.assembleDropping = true;
        this.assembleDropY = 330;
      } else if (rec?.assembleMethod !== 'burger_stack') {
        this.incrementFinishGarnish(580, 462);
      }
    }
  }

  private serveSideToOrder(ord: ActiveOrder, side: typeof SIDE_ITEMS[number]): void {
    ord.sideServed = true;
    const bevLv = this.state.hideout.beverage_bar;
    const price = Math.round(side.price * (1 + bevLv * 0.33));
    this.sideSales += price;
    this.state.money += price;
    ord.patience = Math.min(100, ord.patience + 15 + bevLv * 4);
    audio.playCoin(this.combo + 1);
    const cx = this.getCustomerSlotX(ord.customerSlot);
    this.spawnTextParticle(cx, 240, `${side.icon} +¥${price}`, '#6EE0B8');
    this.cb.onStateChanged();
  }

  private serveDishToCustomer(orderIdx: number, readyIdx: number): void {
    const ord = this.orders[orderIdx];
    const ready = this.readyDishes[readyIdx];
    if (!ord || !ready) return;

    const rec = RECIPE_MAP[ready.wip.recipeId];
    const cx = this.getCustomerSlotX(ord.customerSlot);

    if (ready.wip.recipeId !== ord.recipeId) {
      audio.playError();
      this.showFlash(`❌ 上错菜！要点「${RECIPE_MAP[ord.recipeId]?.name}」`);
      return;
    }

    const score = ready.wip.finalScore;
    this.readyDishes.splice(readyIdx, 1);
    this.selectedReadyIdx = null;
    this.orders.splice(orderIdx, 1);
    if (this.selectedOrderId === ord.orderId) this.selectedOrderId = null;

    const diningLv = this.state.hideout.dining_hall;
    const platingElite = this.state.skills.plating.level >= 51 ? 1.15 : 1.0;
    const stationElite =
      (rec.cuisine === 'chinese' && this.state.hideout.wok_station >= 4) ||
      (rec.cuisine === 'american' && this.state.hideout.grill_smokehouse >= 4) ||
      (rec.cuisine === 'italian' && this.state.hideout.brick_oven >= 4)
        ? 1.15
        : 1.0;
    const qualityMult = score >= 95 ? 1.38 : score >= 90 ? 1.24 : score >= 80 ? 1.08 : score >= 65 ? 0.95 : 0.72;
    const baseSale = Math.round(rec.basePrice * ord.priceMultiplier * qualityMult * (diningLv >= 4 ? 1.2 : 1) * platingElite * stationElite);

    if (score >= 78) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.state.stats.highestCombo = Math.max(this.state.stats.highestCombo, this.combo);
      notifyQuestEvent(this.state, { type: 'combo', combo: this.combo });
    } else {
      this.combo = 0;
    }

    const charismaMult = 1 + this.state.skills.charisma.level * 0.012 + diningLv * 0.1;
    const speedBonus = ord.patience > 65 ? 1.25 : 1.0;
    const tip = Math.round(baseSale * (0.1 + Math.min(0.45, this.combo * 0.05)) * charismaMult * speedBonus);

    this.dishesServed++;
    if (score >= 90) {
      this.perfectDishes++;
      this.state.stats.totalPerfect++;
    }
    this.grossRevenue += baseSale;
    this.tipsEarned += tip;
    this.state.money += baseSale;
    this.state.stats.totalDishes++;
    this.state.stats.totalRevenue += baseSale + tip;
    this.state.stats.totalTips += tip;
    this.state.stats.cuisineServed[rec.cuisine]++;

    const mast = this.state.recipeMastery[rec.id] || { cooked: 0, bestScore: 0 };
    mast.cooked++;
    mast.bestScore = Math.max(mast.bestScore, score);
    this.state.recipeMastery[rec.id] = mast;

    const dishXp = Math.round(20 + rec.tier * 12 + (score >= 90 ? 16 : 0));
    this.xpGained += dishXp;
    grantPlayerXp(this.state, dishXp);
    this.addSkill('charisma', 8);
    this.addSkill('stamina', 7);

    const repGain = score >= 92 ? 6 : score >= 82 ? 3 : 1;
    const criticMult = ord.archetype === 'critic' ? 4 : ord.archetype === 'foodie_blogger' ? 2.5 : 1;
    const totalRep = Math.round(repGain * criticMult * (diningLv >= 4 ? 2 : 1));
    this.repDelta += totalRep;
    this.state.reputation += totalRep;

    if (ord.archetype === 'critic') this.criticScore = score;
    if (this.bossDuel) this.bossPlayerScore += Math.round(score * (1 + this.combo * 0.06));

    const coinCount = Math.min(6, Math.max(2, Math.round(tip / 12)));
    const eachVal = Math.max(1, Math.round(tip / coinCount));
    for (let c = 0; c < coinCount; c++) {
      this.coins.push({
        id: this.coinSeq++,
        x: cx + (Math.random() - 0.5) * 90,
        y: 410,
        vy: -175 - Math.random() * 140,
        value: eachVal,
        age: 0,
      });
    }

    notifyQuestEvent(this.state, { type: 'serve_dish', cuisine: rec.cuisine, recipeId: rec.id, score });
    audio.playCoin(this.combo);
    const grade = score >= 95 ? '👑 神品' : score >= 90 ? '⭐ 完美' : score >= 80 ? '👍 美味' : '🍽️ 合格';
    this.spawnTextParticle(cx, 210, `${grade} ${score}分 +¥${baseSale}`, score >= 90 ? '#FFE066' : '#6EE0B8');
    if (this.combo >= 3) this.spawnTextParticle(cx, 178, `🔥 ${this.combo} 连击!`, '#FF7A38');
    this.cb.onStateChanged();
  }

  private catchThief(orderIdx: number, auto: boolean): void {
    const ord = this.orders[orderIdx];
    if (!ord) return;
    const cx = this.getCustomerSlotX(ord.customerSlot);
    this.orders.splice(orderIdx, 1);
    const bounty = Math.round(45 * (1 + this.state.hideout.security_counter * 0.5 + this.state.skills.stress.level * 0.05));
    this.state.money += bounty;
    this.tipsEarned += bounty;
    this.state.stats.thievesCaught++;
    this.addSkill('stress', 18);
    audio.playThiefSlap();
    this.screenShake = 6;
    this.spawnTextParticle(cx, 260, auto ? `🚨 自动拦截 +¥${bounty}` : `🥊 拦截赏金 +¥${bounty}`, '#FFE066');
    this.cb.onStateChanged();
  }

  private tryCollectCoinsNear(x: number, y: number, rad: number): boolean {
    let hit = false;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      if (Math.hypot(x - this.coins[i].x, y - this.coins[i].y) <= rad) {
        this.collectCoin(i);
        hit = true;
      }
    }
    return hit;
  }

  private collectCoin(idx: number): void {
    const c = this.coins[idx];
    if (!c) return;
    this.state.money += c.value;
    this.spawnTextParticle(c.x, c.y - 16, `+¥${c.value}`, '#FFE066');
    this.coins.splice(idx, 1);
    audio.playCoin(Math.min(7, this.combo + 1));
  }

  private addSkill(id: SkillId, xp: number): void {
    grantSkillXp(this.state, id, xp);
    this.skillGains[id] = (this.skillGains[id] || 0) + xp;
  }

  private showFlash(msg: string): void {
    this.flashMsg = msg;
    this.flashTimer = 2.6;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    kind: Particle['kind']
  ): void {
    this.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind });
  }

  private spawnTextParticle(x: number, y: number, text: string, color: string): void {
    this.particles.push({ x, y, vx: 0, vy: -52, life: 1.25, maxLife: 1.25, size: 17, color, kind: 'text', text });
  }

  public getStationAlerts(): Record<StationId, string> {
    const waiting = this.orders.length;
    const thief = this.orders.some((o) => o.archetype === 'thief');
    let heatAlert = '';
    for (const dev of Object.keys(this.heatSlots) as HeatDevice[]) {
      const w = this.heatSlots[dev].wip;
      if (!w) continue;
      const rec = RECIPE_MAP[w.recipeId];
      if (w.heatProgress >= rec.idealHeatMax) heatAlert = '🔥 焦糊!';
      else if (w.heatProgress >= rec.idealHeatMin && !heatAlert) heatAlert = '✓ 可起锅!';
    }
    return {
      counter: thief ? '🥊 逃单!' : waiting > 0 ? `${waiting}位` : '',
      prep: this.prepWip ? (this.prepWip.prepProgress >= 1 ? '→灶台' : '备料') : '',
      heat: heatAlert,
      assemble: this.assembleWip ? '摆盘!' : '',
    };
  }

  private concludeShift(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);

    while (this.coins.length > 0) this.collectCoin(0);

    const hideoutCount = Object.values(this.state.hideout).reduce((a, b) => a + b, 0);
    const hideoutDiscount = Math.max(0.65, 1 - this.state.skills.hideout.level * 0.006);
    const upkeepCost = Math.round((25 + hideoutCount * 8) * hideoutDiscount);
    this.state.money = Math.max(0, this.state.money - upkeepCost);

    let bossResult: DaySettlement['bossResult'] | undefined;
    if (this.bossDuel) {
      const won = this.bossPlayerScore >= this.bossDuel.targetScore;
      bossResult = {
        bossName: this.bossDuel.name,
        won,
        playerScore: Math.round(this.bossPlayerScore),
        bossScore: this.bossDuel.targetScore,
      };
      if (won) {
        if (!this.state.defeatedBosses.includes(this.bossDuel.id)) this.state.defeatedBosses.push(this.bossDuel.id);
        this.state.money += this.bossDuel.rewardMoney;
        grantPlayerXp(this.state, this.bossDuel.rewardXp);
        addItemToGrid(this.state.stash, this.bossDuel.rewardItemId, 1, true, 100);
        notifyQuestEvent(this.state, { type: 'boss_win', bossId: this.bossDuel.id });
      }
    }

    const ev = getTodayEvent(this.state);
    this.cb.onShiftComplete({
      day: this.state.day,
      eventTitle: this.bossDuel ? `食神踢馆赛 · ${this.bossDuel.name}` : ev.title,
      dishesServed: this.dishesServed,
      perfectDishes: this.perfectDishes,
      failedOrders: this.failedOrders,
      maxCombo: this.maxCombo,
      grossRevenue: this.grossRevenue,
      tipsEarned: this.tipsEarned,
      sideSales: this.sideSales,
      ingredientCost: this.ingredientCost,
      upkeepCost,
      netProfit: this.grossRevenue + this.tipsEarned + this.sideSales - this.ingredientCost - upkeepCost,
      reputationDelta: this.repDelta,
      criticScore: this.criticScore,
      bossResult,
      xpGained: this.xpGained,
      skillGains: this.skillGains,
    });
  }

  // ==========================================================================
  // 60FPS Photorealistic-Painterly Scene Rendering Pipeline
  // ==========================================================================
  private render(t: number): void {
    const ctx = this.ctx;
    ctx.save();
    if (this.screenShake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
    }

    ctx.fillStyle = '#181310';
    ctx.fillRect(0, 0, this.W, this.H);

    // Draw station scene + live foreground objects
    if (this.currentStation === 'counter') this.renderCounterStation(ctx, t);
    else if (this.currentStation === 'prep') this.renderPrepStation(ctx, t);
    else if (this.currentStation === 'heat') this.renderHeatStation(ctx, t);
    else if (this.currentStation === 'assemble') this.renderAssembleStation(ctx, t);

    // Overhead Visual Order Ticket Rail
    this.renderOrderRail(ctx);

    if (this.bossDuel) this.renderBossBanner(ctx);
    this.renderParticles(ctx);

    if (this.flashTimer > 0 && this.flashMsg) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.flashTimer);
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(this.flashMsg).width + 36;
      ctx.fillStyle = 'rgba(20, 15, 12, 0.9)';
      drawRoundRect(ctx, (this.W - tw) / 2, 108, tw, 34, 17);
      ctx.fill();
      ctx.strokeStyle = '#E8B239';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FAF3E6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.flashMsg, this.W / 2, 125);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, key: StationId): void {
    const img = this.bgImages[key];
    if (this.bgLoaded[key] && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 100, this.W, this.H - 100);
    } else {
      const grad = ctx.createLinearGradient(0, 100, 0, this.H);
      grad.addColorStop(0, '#36271F');
      grad.addColorStop(1, '#1E1713');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 100, this.W, this.H - 100);
    }
  }

  private renderOrderRail(ctx: CanvasRenderingContext2D): void {
    // Brushed stainless steel & warm walnut overhead rail
    const railGrad = ctx.createLinearGradient(0, 0, 0, 100);
    railGrad.addColorStop(0, '#2B221C');
    railGrad.addColorStop(0.9, '#1C1612');
    railGrad.addColorStop(1, '#14100D');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, 0, this.W, 100);
    ctx.fillStyle = '#C99645';
    ctx.fillRect(0, 98, this.W, 2.5);

    // Metallic rail bar behind clips
    ctx.fillStyle = '#6E7780';
    ctx.fillRect(14, 6, this.W - 180, 5);

    const taken = this.orders.filter((o) => o.taken && o.archetype !== 'thief');
    if (taken.length === 0) {
      ctx.fillStyle = 'rgba(250,243,230,0.45)';
      ctx.font = '13.5px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('📋 点击前厅食客接单，图形化订单小票会自动夹在挂架上', 24, 54);
    } else {
      taken.forEach((ord, i) => {
        const tx = 18 + i * 212;
        const rec = RECIPE_MAP[ord.recipeId];
        const isReady = this.readyDishes.some((r) => r.wip.recipeId === ord.recipeId);
        const sideIcon = ord.sideItem ? SIDE_ITEMS.find((s) => s.id === ord.sideItem)?.icon || null : null;
        drawVisualOrderTicket(ctx, ord, rec, tx, ord.orderId === this.selectedOrderId, isReady, sideIcon);
      });
    }

    // Brass Wall Shift Clock (top-right)
    const rem = Math.max(0, Math.ceil(this.shiftDuration - this.shiftElapsed));
    const min = Math.floor(rem / 60);
    const sec = rem % 60;
    ctx.fillStyle = '#251D17';
    drawRoundRect(ctx, this.W - 152, 12, 138, 76, 10);
    ctx.fill();
    ctx.strokeStyle = '#C99645';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = rem <= 20 ? '#FF6B57' : '#FFF4DC';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${min}:${sec.toString().padStart(2, '0')}`, this.W - 83, 44);
    ctx.fillStyle = '#F0B63A';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.fillText(this.combo >= 2 ? `🔥${this.combo}连 · ¥${this.grossRevenue + this.tipsEarned}` : `💰 ¥${this.grossRevenue + this.tipsEarned}`, this.W - 83, 71);
  }

  private renderBossBanner(ctx: CanvasRenderingContext2D): void {
    if (!this.bossDuel) return;
    ctx.fillStyle = 'rgba(24, 15, 13, 0.9)';
    drawRoundRect(ctx, 290, 104, 580, 32, 8);
    ctx.fill();
    ctx.strokeStyle = '#F0B63A';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#52E0A1';
    ctx.textAlign = 'left';
    ctx.fillText(`我方: ${Math.round(this.bossPlayerScore)}`, 306, 124);
    ctx.fillStyle = '#FF6B57';
    ctx.textAlign = 'right';
    ctx.fillText(`${this.bossDuel.name}: ${Math.round(this.bossRivalScore)} / ${this.bossDuel.targetScore}`, 854, 124);
  }

  // ---- Station 1: Studio-Painted Front Service Counter! ----
  private renderCounterStation(ctx: CanvasRenderingContext2D, t: number): void {
    // 1. Draw the full painted dining room + pass window first
    this.drawBackdrop(ctx, 'counter');

    // Gentle golden-to-dusk atmospheric tint as day progresses
    const dusk = Math.max(0, (this.shiftElapsed / this.shiftDuration - 0.55) * 0.45);
    if (dusk > 0.01) {
      ctx.fillStyle = `rgba(36, 20, 48, ${dusk})`;
      ctx.fillRect(0, 100, this.W, 345);
    }

    // 2. Expressive blinking animated customers standing behind the REAL oak pass!
    for (const ord of this.orders) {
      const cx = this.getCustomerSlotX(ord.customerSlot);
      drawDetailedCustomer(ctx, ord, cx, 384, 1.12, t);

      // Compact Papa's-style Visual Order Speech Bubble (dish illustration + icon badges!)
      const rec = RECIPE_MAP[ord.recipeId];
      const bx = cx - 90;
      const by = 152;
      ctx.fillStyle = ord.archetype === 'thief' ? 'rgba(255, 232, 228, 0.96)' : 'rgba(255, 251, 242, 0.95)';
      drawRoundRect(ctx, bx, by, 180, 76, 14);
      ctx.fill();
      ctx.strokeStyle = ord.archetype === 'thief' ? '#D93B2B' : ord.taken ? '#2FB86A' : '#E05A2B';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Speech tail triangle
      ctx.beginPath();
      ctx.moveTo(cx - 8, by + 76);
      ctx.lineTo(cx + 8, by + 76);
      ctx.lineTo(cx, by + 87);
      ctx.closePath();
      ctx.fill();

      if (ord.archetype === 'thief') {
        ctx.fillStyle = '#C92B24';
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🥊 点击拦截逃单!', cx, by + 43);
      } else {
        // Real miniature dish illustration inside bubble!
        drawPlatedDish(ctx, rec, bx + 33, by + 38, 24, 0.78, true, false);
        ctx.fillStyle = '#241812';
        ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(rec.name.slice(0, 8), bx + 63, by + 26);

        const sideDef = ord.sideItem ? SIDE_ITEMS.find((s) => s.id === ord.sideItem) : null;
        if (ord.modifier) {
          ctx.fillStyle = '#A8431B';
          ctx.font = '11px "Microsoft YaHei", sans-serif';
          ctx.fillText(`★ ${ord.modifier.label.slice(0, 7)}`, bx + 66, by + 44);
        }
        if (sideDef && !ord.sideServed) {
          ctx.fillStyle = '#1D6FA8';
          ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
          ctx.fillText(`+ ${sideDef.icon} ${sideDef.name}`, bx + 66, by + 63);
        } else {
          ctx.fillStyle = ord.taken ? '#24874E' : '#D64531';
          ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
          ctx.fillText(ord.taken ? '🔥 点我下厨' : '👆 点击接单', bx + 66, by + 63);
        }
      }

      // Sleek patience meter bar
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      drawRoundRect(ctx, cx - 58, 244, 116, 8, 4);
      ctx.fill();
      ctx.fillStyle = ord.patience > 50 ? '#3EC478' : ord.patience > 25 ? '#F2B830' : '#E04334';
      drawRoundRect(ctx, cx - 58, 244, 116 * Math.max(0, ord.patience / 100), 8, 4);
      ctx.fill();
    }

    // 3. Re-crop the REAL oak foreground counter strip (bottom 30% of scene_counter.jpg) ON TOP of customers' waists so they stand naturally behind the wooden counter!
    if (this.bgLoaded.counter && this.bgImages.counter.naturalWidth > 0) {
      const img = this.bgImages.counter;
      const srcY = Math.round(img.naturalHeight * 0.67);
      const srcH = img.naturalHeight - srcY;
      const dstY = 100 + Math.round((this.H - 100) * 0.67);
      const dstH = this.H - dstY;
      ctx.drawImage(img, 0, srcY, img.naturalWidth, srcH, 0, dstY, this.W, dstH);
    }

    // 4. Bouncing Golden Tip Coins resting on the real oak counter!
    for (const c of this.coins) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(c.x + 2, 502, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
      const cg = ctx.createRadialGradient(c.x - 4, c.y - 4, 2, c.x, c.y, 13);
      cg.addColorStop(0, '#FFF2A6');
      cg.addColorStop(0.6, '#F2B830');
      cg.addColorStop(1, '#A66F12');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(c.x, c.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7A4F08';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#5E3804';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('¥', c.x, c.y + 1);
    }

    // 5. Sleek Oak-Integrated Quick Side-Drink/Snack Tray (Bottom-Left)
    ctx.fillStyle = 'rgba(26, 18, 13, 0.78)';
    drawRoundRect(ctx, 20, 536, 766, 102, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    SIDE_ITEMS.forEach((s, i) => {
      const bx = 28 + i * 150;
      const wanted = this.orders.some((o) => o.sideItem === s.id && !o.sideServed);
      ctx.fillStyle = wanted ? 'rgba(72, 52, 26, 0.95)' : 'rgba(38, 28, 22, 0.88)';
      drawRoundRect(ctx, bx, 545, 140, 84, 10);
      ctx.fill();
      ctx.strokeStyle = wanted ? '#F2C14E' : '#5E4632';
      ctx.lineWidth = wanted ? 2.5 : 1.4;
      ctx.stroke();

      const sideImg = getSideSprite(s.id);
      if (sideImg) {
        ctx.drawImage(sideImg, bx + 44, 545, 52, 52);
      } else {
        ctx.font = '28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.icon, bx + 70, 581);
      }
      ctx.fillStyle = '#FAF3E6';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.name, bx + 70, 608);
      ctx.fillStyle = wanted ? '#52E0A1' : '#D4B282';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(wanted ? '✨ 点我上饮品' : `+¥${Math.round(s.price * (1 + this.state.hideout.beverage_bar * 0.33))}`, bx + 70, 623);
    });

    // 6. Right Oak Pass-Through Ready Serving Area (Plated Realistic Dishes sitting directly on oak wood!)
    ctx.fillStyle = 'rgba(24, 17, 12, 0.62)';
    drawRoundRect(ctx, 804, 446, 340, 192, 14);
    ctx.fill();
    ctx.strokeStyle = '#C99645';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F5D689';
    ctx.font = 'bold 12.5px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🛎️ 出餐台', 974, 464);

    this.readyDishes.forEach((rd, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const dx = 875 + col * 155;
      const dy = 516 + row * 82;
      const rec = RECIPE_MAP[rd.wip.recipeId];
      const sel = this.selectedReadyIdx === idx;
      if (sel) {
        ctx.fillStyle = 'rgba(242, 193, 78, 0.28)';
        ctx.beginPath(); ctx.arc(dx, dy, 52, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#F2C14E'; ctx.lineWidth = 2.6; ctx.stroke();
      }
      drawPlatedDish(ctx, rec, dx, dy, 40, 0.78, true, false);
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${rd.wip.finalScore}分`, dx, dy + 44);
    });
  }

  // ---- Station 2: Studio-Painted Walnut Butcher Block Prep Station! ----
  private renderPrepStation(ctx: CanvasRenderingContext2D, t: number): void {
    this.drawBackdrop(ctx, 'prep');

    if (!this.prepWip) {
      // Subtle translucent brass badge right on the empty walnut board (no giant text box!)
      ctx.fillStyle = 'rgba(24, 17, 12, 0.72)';
      drawRoundRect(ctx, 430, 345, 300, 56, 28);
      ctx.fill();
      ctx.strokeStyle = '#C99645';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#FAF3E6';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔪 点击上方订单「🔥做菜」开始备料', 580, 378);
      return;
    }

    const rec = RECIPE_MAP[this.prepWip.recipeId];
    const knifeMods = getCookwareBonuses(this.state, 'knife');

    // Realistic Sculpted Raw Ingredient directly on the real end-grain walnut chopping board!
    drawRealisticPrepIngredient(ctx, rec, this.prepCutLines, this.prepDoughScale, this.prepBrushPoints, t);

    // Real Animated Tool following cursor!
    if (rec.prepMethod === 'chop') {
      drawChefKnife(ctx, this.mouseX, this.mouseY, this.knifeSlashAnim, knifeMods.bodyColor, knifeMods.accentColor);
    } else if (rec.prepMethod === 'sauce_brush' || rec.prepMethod === 'marinate') {
      drawBastingBrush(ctx, this.mouseX, this.mouseY, rec.cuisine === 'italian');
    }

    // Sleek compact Brass Progress Badge (bottom-left corner)
    ctx.fillStyle = 'rgba(22, 16, 12, 0.84)';
    drawRoundRect(ctx, 26, 568, 224, 60, 12);
    ctx.fill();
    ctx.strokeStyle = '#C99645';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FFF3DC';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${rec.name.slice(0, 8)}`, 40, 591);
    ctx.fillStyle = '#52E0A1';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillText(`进度 ${Math.round(this.prepWip.prepProgress * 100)}%  ·  ★ ${this.prepWip.prepScore || '--'}`, 40, 614);

    // Send to Heat CTA when ready!
    if (this.prepWip.prepProgress >= 1) {
      const pulse = 1 + Math.sin(t * 7) * 0.025;
      ctx.save();
      ctx.translate(580, 598);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#269454';
      drawRoundRect(ctx, -140, -30, 280, 60, 14);
      ctx.fill();
      ctx.strokeStyle = '#8CF2B5';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 19px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔥 送往五灶热厨 →', 0, 7);
      ctx.restore();
    }

    if (this.state.hideout.sous_chef >= 4 && this.prepWip.prepProgress < 1) {
      ctx.fillStyle = 'rgba(85, 58, 138, 0.92)';
      drawRoundRect(ctx, 885, 570, 232, 54, 12);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👨‍🍳 副厨一键切配', 1001, 602);
    }
  }

  // ---- Station 3: Studio-Painted 3-Cuisine Commercial Hot Cooking Line! ----
  private renderHeatStation(ctx: CanvasRenderingContext2D, t: number): void {
    // Full-bleed studio-painted Wok Range + Griddle + Fryer + Brick Oven + Pasta Boiler!
    this.drawBackdrop(ctx, 'heat');

    const wokMods = getCookwareBonuses(this.state, 'wok');
    const spatMods = getCookwareBonuses(this.state, 'spatula');
    const peelMods = getCookwareBonuses(this.state, 'peel');

    // 1. LEFT: Hammered Iron Wok directly on the glowing blue gas burner!
    const wok = this.heatSlots.wok;
    drawHammeredWokWithFood(
      ctx,
      205,
      418,
      wok.flameLevel,
      wok.tossAnim,
      wok.wip ? wok.wip.heatProgress : 0,
      Boolean(wok.wip?.seasoningAdded),
      wok.wokChunks,
      wokMods.bodyColor,
      wokMods.accentColor,
      t
    );
    if (wok.wip) {
      const rec = RECIPE_MAP[wok.wip.recipeId];
      // Papa's Brass Analog Cooking Dial!
      drawBrassCookDial(ctx, 72, 240, 36, wok.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax, t);
      // Upward Wok-Toss visual arrow cue
      const arrowY = 278 + Math.sin(t * 7) * 6;
      ctx.fillStyle = 'rgba(255, 224, 102, 0.85)';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`↑ 点击/空格颠勺 (${wok.wip.wokTossCount})`, 212, arrowY);

      // Sleek Compact Brass Control Strip at bottom of Wok Range
      const flames = ['🔥', '🔥🔥', '🔥🔥🔥'];
      flames.forEach((f, idx) => {
        const bx = 24 + idx * 53;
        ctx.fillStyle = wok.flameLevel === idx + 1 ? '#D64531' : 'rgba(22,18,15,0.88)';
        drawRoundRect(ctx, bx, 580, 49, 44, 8);
        ctx.fill();
        ctx.strokeStyle = wok.flameLevel === idx + 1 ? '#FFE066' : '#6B553E';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '11px sans-serif';
        ctx.fillText(f, bx + 24, 607);
      });

      this.drawPillBtn(ctx, 190, 580, 88, 44, wok.wip.seasoningAdded ? '✓料汁' : '🍶料汁', wok.wip.seasoningAdded ? '#286E47' : '#B86A28');
      this.drawPillBtn(ctx, 284, 580, 94, 44, '🍽️起锅', wok.wip.heatProgress >= rec.idealHeatMin ? '#269E5A' : '#454C48', wok.wip.heatProgress >= rec.idealHeatMin);
    }

    // 2. CENTER-TOP: American Flat-Top Griddle
    const grill = this.heatSlots.grill;
    if (grill.wip) {
      const rec = RECIPE_MAP[grill.wip.recipeId];
      drawSizzlingGrillMeat(ctx, 580, 266, rec, grill.wip.heatProgress, grill.wip.flipped, grill.smashHold, grill.tossAnim, spatMods.bodyColor, t);
      drawBrassCookDial(ctx, 448, 222, 32, grill.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax, t);
      this.drawPillBtn(ctx, 424, 336, 146, 40, grill.wip.flipped ? '✓已翻面' : '🥄铁铲翻面', grill.wip.flipped ? '#286E47' : '#C77826');
      this.drawPillBtn(ctx, 586, 336, 152, 40, '🍔出板组装', grill.wip.heatProgress >= rec.idealHeatMin ? '#269E5A' : '#454C48', grill.wip.heatProgress >= rec.idealHeatMin);
    }

    // 3. CENTER-BOTTOM: Golden Deep Fryer Vat
    const fryer = this.heatSlots.fryer;
    if (fryer.wip) {
      const rec = RECIPE_MAP[fryer.wip.recipeId];
      drawWireFryBasket(ctx, 580, 504, rec, fryer.wip.heatProgress, fryer.tossAnim, t);
      drawBrassCookDial(ctx, 448, 470, 32, fryer.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax, t);
      this.drawPillBtn(ctx, 424, 582, 146, 42, fryer.wip.seasoningAdded ? '✓已抖油' : '✨抖油增脆', fryer.wip.seasoningAdded ? '#286E47' : '#B87424');
      this.drawPillBtn(ctx, 586, 582, 152, 42, '🍟提篮滤油', fryer.wip.heatProgress >= rec.idealHeatMin ? '#269E5A' : '#454C48', fryer.wip.heatProgress >= rec.idealHeatMin);
    }

    // 4. RIGHT-TOP: Italian Red-Brick Wood-Fired Pizza Oven
    const oven = this.heatSlots.oven;
    if (oven.wip) {
      const rec = RECIPE_MAP[oven.wip.recipeId];
      drawOvenFoodAndPeel(ctx, 966, 266, rec, oven.wip.heatProgress, oven.rotationAngle, oven.wip.rotatedQuadrants, peelMods.bodyColor, t);
      drawBrassCookDial(ctx, 822, 222, 32, oven.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax, t);
      const lit = oven.wip.rotatedQuadrants.filter(Boolean).length;
      this.drawPillBtn(ctx, 800, 336, 152, 40, lit >= 4 ? '✓受热完美' : `🔄旋饼(${lit}/4)`, lit >= 4 ? '#286E47' : '#9C5B2E');
      this.drawPillBtn(ctx, 966, 336, 156, 40, '🍕铲出石窑', oven.wip.heatProgress >= rec.idealHeatMin ? '#269E5A' : '#454C48', oven.wip.heatProgress >= rec.idealHeatMin);
    }

    // 5. RIGHT-BOTTOM: Boiling Pasta / Noodle Range
    const pasta = this.heatSlots.pasta_pot;
    if (pasta.wip) {
      const rec = RECIPE_MAP[pasta.wip.recipeId];
      drawBoilingPastaBasket(ctx, 968, 502, rec, pasta.tossAnim, t);
      drawBrassCookDial(ctx, 822, 470, 32, pasta.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax, t);
      this.drawPillBtn(ctx, 800, 582, 152, 42, pasta.wip.seasoningAdded ? '✓已搅拌' : '🥄搅拌防粘', pasta.wip.seasoningAdded ? '#286E47' : '#2E669E');
      this.drawPillBtn(ctx, 966, 582, 156, 42, '🍝捞出装盘', pasta.wip.heatProgress >= rec.idealHeatMin ? '#269E5A' : '#454C48', pasta.wip.heatProgress >= rec.idealHeatMin);
    }
  }

  private drawPillBtn(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    bg: string,
    glow = false
  ): void {
    ctx.save();
    ctx.fillStyle = bg;
    drawRoundRect(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.strokeStyle = glow ? '#9BF5C8' : 'rgba(255,240,210,0.35)';
    ctx.lineWidth = glow ? 2.4 : 1.4;
    ctx.stroke();
    ctx.fillStyle = '#FFF';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  // ---- Station 4: Studio-Painted Marble Plating & Burger Build Pass! ----
  private renderAssembleStation(ctx: CanvasRenderingContext2D, t: number): void {
    this.drawBackdrop(ctx, 'assemble');

    if (!this.assembleWip) {
      ctx.fillStyle = 'rgba(24, 17, 12, 0.72)';
      drawRoundRect(ctx, 430, 365, 300, 54, 27);
      ctx.fill();
      ctx.strokeStyle = '#C99645';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#FAF3E6';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ 炉灶起锅后会自动送到这里摆盘', 580, 397);
      return;
    }

    const rec = RECIPE_MAP[this.assembleWip.recipeId];

    if (rec.assembleMethod === 'burger_stack') {
      // Subtle center vertical alignment beam over marble slab
      ctx.strokeStyle = 'rgba(224, 90, 43, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(580, 325); ctx.lineTo(580, 560); ctx.stroke();
      ctx.setLineDash([]);

      // Diner Porcelain Plate centered cleanly on the white Carrara marble!
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(585, 562, 162, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FAF3E6';
      ctx.beginPath(); ctx.ellipse(580, 554, 158, 28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#C94430'; ctx.lineWidth = 4; ctx.stroke();

      const totalLayers = Math.min(6, Math.max(4, rec.layers.length));
      this.assembleWip.stackOffsets.forEach((off, idx) => {
        this.drawRealisticBurgerLayer(ctx, 580 + off, 556 - idx * 24, idx, totalLayers);
      });
      if (this.assembleLayerIdx < totalLayers) {
        const curY = this.assembleDropping ? this.assembleDropY : 335;
        this.drawRealisticBurgerLayer(ctx, 580 + this.assembleSwingX, curY, this.assembleLayerIdx, totalLayers);
      }

      // Compact layer progress badge
      ctx.fillStyle = 'rgba(22,16,12,0.84)';
      drawRoundRect(ctx, 26, 578, 230, 50, 12);
      ctx.fill();
      ctx.fillStyle = '#FFE066';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🍔 点击/空格落层 (${this.assembleLayerIdx}/${totalLayers})`, 141, 608);
    } else if (rec.assembleMethod === 'pizza_top') {
      drawPlatedDish(ctx, rec, 580, 462, 134, this.assembleWip.heatProgress / 100, false, false);
      for (const top of this.assembleWip.toppingsPlaced) {
        ctx.fillStyle = '#2E8A42';
        ctx.beginPath();
        ctx.ellipse(580 + top.x, 462 + top.y, 19, 10, top.x * 0.02, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFBF0';
        ctx.beginPath();
        ctx.arc(580 + top.x + 8, 462 + top.y - 6, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(22,16,12,0.84)';
      drawRoundRect(ctx, 26, 578, 224, 50, 12);
      ctx.fill();
      ctx.fillStyle = '#FFE066';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🍕 点缀配料 (${this.assembleWip.toppingsPlaced.length}/5)`, 138, 608);
    } else {
      drawPlatedDish(ctx, rec, 580, 462, 128, this.assembleWip.heatProgress / 100, this.assembleSwipeCount >= 2, false);
      ctx.strokeStyle = 'rgba(224, 150, 43, 0.78)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(580, 462, 140 + Math.sin(t * 7) * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Real Animated Finishing Tool at cursor (Copper Hot-Oil Ladle / Parmigiano Box Grater / Squeeze Sauce Bottle!)
      drawFinishingTool(ctx, this.mouseX, this.mouseY, rec.cuisine, this.pointerDown);

      ctx.fillStyle = 'rgba(22,16,12,0.84)';
      drawRoundRect(ctx, 26, 578, 236, 50, 12);
      ctx.fill();
      ctx.fillStyle = '#FFE066';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      const verb = rec.cuisine === 'chinese' ? '淋热油滋啦' : rec.cuisine === 'italian' ? '现刨帕玛森' : '淋秘制酱汁';
      ctx.fillText(`✨ ${verb} (${this.assembleSwipeCount}/4)`, 144, 608);
    }
  }

  private drawRealisticBurgerLayer(ctx: CanvasRenderingContext2D, x: number, y: number, idx: number, total: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Map each layer index to its real studio-painted transparent PNG sprite!
    const layerKey =
      idx === 0
        ? 'layer_bun_bottom'
        : idx === total - 1
        ? 'layer_bun_top'
        : idx === 1
        ? 'layer_lettuce'
        : idx === 2 || idx === 4
        ? 'layer_cooked_patty'
        : idx === 3
        ? 'layer_cheese_tomato'
        : 'layer_bacon';

    const sprite = getPrepSprite(layerKey);
    if (sprite) {
      const w = idx === total - 1 ? 218 : idx === 0 ? 214 : 216;
      const h = idx === total - 1 ? 114 : idx === 2 || idx === 4 ? 86 : 76;
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(sprite, -w / 2, -h * 0.62, w, h);
      ctx.restore();
      return;
    }

    if (idx === 0) {
      const g = ctx.createLinearGradient(-92, -12, 92, 16);
      g.addColorStop(0, '#E8A452'); g.addColorStop(1, '#B86A22');
      ctx.fillStyle = g;
      drawRoundRect(ctx, -92, -12, 184, 28, 11);
      ctx.fill();
    } else if (idx === total - 1) {
      ctx.fillStyle = '#D9812E';
      ctx.beginPath(); ctx.arc(0, 8, 92, Math.PI, 0); ctx.closePath(); ctx.fill();
    } else if (idx === 1) {
      ctx.fillStyle = '#42A648';
      drawRoundRect(ctx, -96, -8, 192, 18, 8);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5E2B19';
      drawRoundRect(ctx, -95, -14, 190, 28, 12);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'text' && p.text) {
        ctx.font = `bold ${p.size}px "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.88)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        const rad = p.size * (p.kind === 'smoke' || p.kind === 'steam' ? 1.8 - alpha * 0.6 : alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, rad), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
