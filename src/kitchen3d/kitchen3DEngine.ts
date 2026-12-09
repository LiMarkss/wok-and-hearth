import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RECIPE_MAP } from '../data/recipes';
import { audio } from '../engine/audio';
import {
  canCookRecipe,
  consumeRecipeIngredients,
  ensureStaffState,
  getActiveStrategyCard,
  getCookwareBonuses,
  getDishEffectivePrice,
  getDishStarLevel,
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
import { createKitchenTexturePack, KitchenTexturePack, loadSafeTexture } from './materials';
import { buildKitchen3DScene, Kitchen3DRefs } from './sceneBuilder';
import {
  buildAssemblyLayer3D,
  buildFryerFood3D,
  buildPrep3DAssembly,
  buildWokFood3D,
  WokChunk3D,
} from './foodModels3D';

// ============================================================================
// V4.0 True Three.js 3D Interactive Culinary Engine
// - Smooth 3D Camera Glides across 4 continuous stations
// - Hand-Poured 3D Beverage Fountain (Hold lever -> liquid rises -> hit Fill Ring!)
// - Real 3D Knife Slicing (slices 3D raw meat/veggies into separating 3D pieces!)
// - Detailed Multi-Step 3D Cooking (Wok oil+toss+season; Dual-Side Grill+salt+3D flip+cheese)
// - Order-Accurate Ingredient Assembly + FREEHAND 3D SAUCE SQUEEZING (Zero 叠叠乐!)
// ============================================================================

export type SauceId = 'ketchup' | 'mustard' | 'bbq' | 'chili_oil';

export interface BuildStep {
  id: string;
  kind: 'ingredient' | 'sauce';
  key: string; // ingredient key or SauceId
  label: string;
  icon: string;
  done: boolean;
}

export interface IngredientOption {
  key: string;
  label: string;
  icon: string;
  thumb?: string;
  color: string;
}

export const SAUCE_CATALOG: { id: SauceId; label: string; color: string; icon: string }[] = [
  { id: 'ketchup', label: '番茄红酱', color: '#D62B1E', icon: '🍅' },
  { id: 'mustard', label: '黄芥末/芝士酱', color: '#F2B824', icon: '💛' },
  { id: 'bbq', label: '烟熏BBQ/浓酱', color: '#5E2414', icon: '🟤' },
  { id: 'chili_oil', label: '滚烫红油/橄榄油', color: '#E05A1E', icon: '🌶️' },
];

export const DRINK_CATALOG = [
  { id: 'cola' as const, label: '冰爽可乐', icon: '🥤', color: '#381B10', price: 20, thumb: 'assets/food/sides/cola.png' },
  { id: 'plum_juice' as const, label: '冰镇酸梅汤', icon: '🧊', color: '#7D2034', price: 20, thumb: 'assets/food/sides/plum_juice.png' },
  { id: 'espresso' as const, label: '现萃浓缩', icon: '☕', color: '#4A2B18', price: 26, thumb: 'assets/food/sides/espresso.png' },
  { id: 'fries_cup' as const, label: '脆薯杯', icon: '🍟', color: '#E8A825', price: 24, thumb: 'assets/food/sides/fries_cup.png' },
  { id: 'spring_roll' as const, label: '小春卷', icon: '🥟', color: '#D48A34', price: 24, thumb: 'assets/food/sides/spring_roll.png' },
];

export const BURGER_ING_OPTIONS: IngredientOption[] = [
  { key: 'bun_bottom', label: '烘焙底包', icon: '🍞', thumb: 'assets/food/prep/layer_bun_bottom.png', color: '#D98E41' },
  { key: 'lettuce', label: '脆生菜', icon: '🥬', thumb: 'assets/food/prep/layer_lettuce.png', color: '#45A84C' },
  { key: 'patty', label: '焦烤肉饼', icon: '🥩', thumb: 'assets/food/prep/layer_cooked_patty.png', color: '#5E2916' },
  { key: 'cheese', label: '切达芝士', icon: '🧀', thumb: 'assets/food/prep/layer_cheese_tomato.png', color: '#F5B027' },
  { key: 'tomato', label: '鲜切番茄', icon: '🍅', thumb: 'assets/food/prep/raw_tomato.png', color: '#D92E1E' },
  { key: 'bacon', label: '焦脆培根', icon: '🥓', thumb: 'assets/food/prep/layer_bacon.png', color: '#A63324' },
  { key: 'bun_top', label: '芝麻顶包', icon: '🍔', thumb: 'assets/food/prep/layer_bun_top.png', color: '#C97A2B' },
];

export const PIZZA_ING_OPTIONS: IngredientOption[] = [
  { key: 'mozzarella', label: '水牛奶酪', icon: '🧀', thumb: 'assets/food/prep/layer_cheese_tomato.png', color: '#FFF7E4' },
  { key: 'pepperoni', label: '辣香肠/火腿', icon: '🍕', thumb: 'assets/food/dishes/it_diavola_pizza.png', color: '#B5241C' },
  { key: 'basil', label: '新鲜甜罗勒', icon: '🌿', thumb: 'assets/food/prep/layer_lettuce.png', color: '#2B8A3E' },
  { key: 'truffle', label: '松露菌菇', icon: '🍄', thumb: 'assets/food/prep/raw_mushroom_truffle.png', color: '#4A3A32' },
];

export const PLATE_ING_OPTIONS: IngredientOption[] = [
  { key: 'main_dish', label: '盛盘热菜', icon: '🍽️', color: '#C95B26' },
  { key: 'scallion', label: '翠绿葱花/香菜', icon: '🌿', thumb: 'assets/food/prep/layer_lettuce.png', color: '#38A84E' },
  { key: 'peanut_cheese', label: '酥脆花生松仁', icon: '🥜', thumb: 'assets/food/prep/raw_potato.png', color: '#E8BC68' },
  { key: 'chili_garlic', label: '刀口辣椒/蒜酥', icon: '🌶️', thumb: 'assets/food/prep/raw_tomato.png', color: '#C9241B' },
];

export const ITALIAN_PLATE_ING_OPTIONS: IngredientOption[] = [
  { key: 'main_dish', label: '盛盘意面/烩饭', icon: '🍝', color: '#E8A838' },
  { key: 'peanut_cheese', label: '现刨帕玛森碎', icon: '🧀', thumb: 'assets/food/prep/layer_cheese_tomato.png', color: '#FAF0C8' },
  { key: 'basil', label: '新鲜甜罗勒叶', icon: '🌿', thumb: 'assets/food/prep/layer_lettuce.png', color: '#2B8A3E' },
  { key: 'truffle', label: '现刨松露菌菇', icon: '🍄', thumb: 'assets/food/prep/raw_mushroom_truffle.png', color: '#4A3A32' },
];

export const US_PLATE_ING_OPTIONS: IngredientOption[] = [
  { key: 'main_dish', label: '盛盘主菜/脆薯', icon: '🥩', color: '#8C3820' },
  { key: 'chili_garlic', label: '迷迭香与烤蒜', icon: '🌿', thumb: 'assets/food/prep/layer_lettuce.png', color: '#38A84E' },
  { key: 'peanut_cheese', label: '海盐/车打碎', icon: '🧀', thumb: 'assets/food/prep/layer_cheese_tomato.png', color: '#F5B027' },
];

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface HeatSlot3D {
  device: HeatDevice;
  wip: DishWorkInProgress | null;
  flameLevel: number;
  oilAdded: boolean;
  saltAdded: boolean;
  cheeseMelted: boolean;
  sideAHeat: number; // 0..100 for dual-side grilling
  sideBHeat: number; // 0..100
  tossAnim: number;
  flipAnim: number;
  smashHold: boolean;
  rotationAngle: number;
  sizzleTick: number;
  chunks: WokChunk3D[];
}

export interface CoachGuidance {
  step: number;
  total: number;
  title: string;
  detail: string;
  targetStation: StationId;
  pulseKey:
    | 'take_order'
    | 'cook_order'
    | 'prep_act'
    | 'prep_send'
    | 'heat_act'
    | 'heat_out'
    | 'asm_ing'
    | 'asm_sauce'
    | 'asm_bell'
    | 'serve_order'
    | 'none';
}

export interface Kitchen3DCallbacks {
  onHudSync: () => void;
  onShiftComplete: (settlement: Omit<DaySettlement, 'craftsCompleted' | 'greenhouseHarvest' | 'questsReady'>) => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void;
}

const CUSTOMER_NAMES = [
  '老王', '林小姐', '大伟', '陈阿姨', '阿强', '苏晴', '周明', '张先生',
  '小雅', '马老板', '方老师', '陆宇', '韩姐', '程浩', '白露', '梁大叔',
];

const CAMERA_VIEWS: Record<StationId, { pos: [number, number, number]; look: [number, number, number] }> = {
  counter: { pos: [-9.0, 2.55, 3.65], look: [-9.0, 1.38, -0.3] },
  prep: { pos: [-3.0, 3.15, 2.35], look: [-3.0, 1.06, 0.16] },
  heat: { pos: [3.2, 3.45, 3.85], look: [3.2, 1.12, 0.05] },
  assemble: { pos: [9.6, 2.9, 2.58], look: [9.6, 1.14, 0.1] },
};

export class Kitchen3DEngine {
  private container: HTMLElement;
  private state: GameState;
  private cb: Kitchen3DCallbacks;
  private bossDuel: BossDuelDef | null;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: KitchenTexturePack;
  private refs: Kitchen3DRefs;
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2(0, 0);

  private rafId = 0;
  private lastTs = 0;
  private running = false;
  public paused = false;

  // Smooth 3D camera lerp state
  public currentStation: StationId = 'counter';
  private camPosCurrent = new THREE.Vector3(-9.0, 2.55, 3.65);
  private camLookCurrent = new THREE.Vector3(-9.0, 1.38, -0.3);
  private parallaxX = 0;
  private parallaxY = 0;

  // Shift clock & economy
  public shiftDuration = 135;
  public shiftElapsed = 0;
  private orderSeq = 1;
  private spawnCooldown = 1.6;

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

  // Active orders & ready dishes
  public orders: ActiveOrder[] = [];
  public selectedOrderId: string | null = null;
  public readyDishes: { wip: DishWorkInProgress; orderHint?: string }[] = [];
  public selectedReadyIdx: number | null = null;

  // Hand-Poured 3D Beverage Fountain State!
  public selectedDrinkId: 'cola' | 'plum_juice' | 'espresso' = 'cola';
  public isPouringDrink = false;
  public drinkFill = 0; // 0..1.12 (>1.03 = overflow!)
  public readyDrinkId: 'cola' | 'plum_juice' | 'espresso' | null = null;

  // Prep Station State
  public prepWip: DishWorkInProgress | null = null;
  public prepCutFlags: boolean[] = [];
  public prepDoughScale = 0.48;
  public prepBrushCount = 0;
  private prepSliceMeshes: THREE.Object3D[] = [];
  private prepSegmentSpan = 1.54;
  private prepBurstColor = '#F5B06B';
  private knifeChopAnim = 0;

  // Live Staff Specialist Automation Timers
  private staffBaristaTimer = 0;
  private staffPrepTimer = 0;
  private staffWokTimer = 0;

  // 5-Device Heat State
  public heatSlots: Record<HeatDevice, HeatSlot3D>;

  // Assembly & Freehand 3D Sauce Squeezing State (NO MORE 叠叠乐!)
  public assembleWip: DishWorkInProgress | null = null;
  public buildSteps: BuildStep[] = [];
  public buildMistakes = 0;
  public activeSauceBottle: SauceId | null = null;
  public sauceProgress = 0; // 0..100 for current sauce step
  private isSqueezing = false;
  private lastSaucePoint: THREE.Vector3 | null = null;
  private stackHeightY = 0.02;

  // 3D Particles & Visual Sync
  private particles: Particle3D[] = [];
  private lastHudPush = 0;
  private pointerDown = false;
  private dragStartY = 0;

  constructor(
    container: HTMLElement,
    state: GameState,
    cb: Kitchen3DCallbacks,
    bossDuel: BossDuelDef | null = null
  ) {
    this.container = container;
    this.state = state;
    this.cb = cb;
    this.bossDuel = bossDuel;
    this.shiftDuration = bossDuel ? 120 : Math.min(165, 118 + Math.min(35, state.day * 2));

    this.scene = new THREE.Scene();
    const w = Math.max(260, container.clientWidth || window.innerWidth || 960);
    const h = Math.max(260, container.clientHeight || 520);
    const aspect = w / h;
    this.camera = new THREE.PerspectiveCamera(aspect < 1.05 ? 58 : 42, aspect, 0.1, 60);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.className = 'kitchen-3d-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Real PBR Environment Map for gleaming stainless steel, hammered iron wok, brass & glass!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.tex = createKitchenTexturePack();
    this.refs = buildKitchen3DScene(this.scene, this.tex);

    // Apply equipped Cookware Mod visual tints right to the 3D tools!
    const wokMod = getCookwareBonuses(state, 'wok');
    const knifeMod = getCookwareBonuses(state, 'knife');
    this.refs.wokMetalMat.color.set(wokMod.bodyColor);
    this.refs.prepKnifeBladeMat.color.set(knifeMod.bodyColor);

    this.heatSlots = {
      wok: this.makeHeatSlot('wok'),
      grill: this.makeHeatSlot('grill'),
      fryer: this.makeHeatSlot('fryer'),
      oven: this.makeHeatSlot('oven'),
      pasta_pot: this.makeHeatSlot('pasta_pot'),
    };

    this.bindEvents();
  }

  private makeHeatSlot(device: HeatDevice): HeatSlot3D {
    return {
      device,
      wip: null,
      flameLevel: 2,
      oilAdded: false,
      saltAdded: false,
      cheeseMelted: false,
      sideAHeat: 0,
      sideBHeat: 0,
      tossAnim: 0,
      flipAnim: 0,
      smashHold: false,
      rotationAngle: 0,
      sizzleTick: 0,
      chunks: [],
    };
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
    this.renderer.dispose();
  }

  public togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public isForgiving(): boolean {
    return this.state.settings.forgivenessMode !== false;
  }

  public getState(): GameState {
    return this.state;
  }

  public getCoachGuidance(): CoachGuidance | null {
    if (!this.state.settings.showTutorialHints) return null;

    if (this.readyDishes.length > 0) {
      return {
        step: 6,
        total: 6,
        title: '出餐收钱！',
        detail:
          this.currentStation === 'counter'
            ? '点击顶部带绿色【🛎️上菜】的食客小票端给TA！（也可长按饮品拉杆打杯饮品赚小费）'
            : '热菜已放到保温台！切回「1 前厅」点击绿色【🛎️上菜】收钱！',
        targetStation: 'counter',
        pulseKey: 'serve_order',
      };
    }

    if (this.assembleWip) {
      const next = this.buildSteps.find((s) => !s.done);
      if (!next) {
        return {
          step: 5,
          total: 6,
          title: '完美装盘，摇铃出餐！',
          detail: '所有配料与酱汁均已完成，点击绿色【🛎️ 摇铃出餐】！',
          targetStation: 'assemble',
          pulseKey: 'asm_bell',
        };
      }
      if (next.kind === 'sauce') {
        const picked = this.activeSauceBottle === next.key;
        return {
          step: 4,
          total: 6,
          title: picked ? '按住菜品滑动挤酱！' : `拿起「${next.label}」酱瓶`,
          detail: picked
            ? '手指/鼠标按住 3D 菜品自由涂抹挤酱（也可点「✨ 自动淋酱」轻松完成）'
            : `先点下方亮黄边框的「${next.label}」酱瓶！`,
          targetStation: 'assemble',
          pulseKey: 'asm_sauce',
        };
      }
      return {
        step: 4,
        total: 6,
        title: `按清单加料：${next.label}`,
        detail: `点击下方亮黄高亮的「${next.label}」放到 3D 餐盘上！`,
        targetStation: 'assemble',
        pulseKey: 'asm_ing',
      };
    }

    const heatDevices = Object.keys(this.heatSlots) as HeatDevice[];
    for (const dev of heatDevices) {
      const sl = this.heatSlots[dev];
      if (!sl.wip) continue;
      const rec = RECIPE_MAP[sl.wip.recipeId];
      const inSweet = sl.wip.heatProgress >= rec.idealHeatMin;
      return {
        step: 3,
        total: 6,
        title: inSweet ? '火候刚好，立刻起锅！' : `正在烹调「${rec.name}」`,
        detail: inSweet
          ? '火候条已进入【绿色完美区】，立刻点击绿色起锅按钮进入装盘台！'
          : '点倒油/撒盐与颠勺/翻面；进度条进入【绿色区域】马上起锅！',
        targetStation: 'heat',
        pulseKey: inSweet ? 'heat_out' : 'heat_act',
      };
    }

    if (this.prepWip) {
      const done = this.prepWip.prepProgress >= 1;
      return {
        step: 2,
        total: 6,
        title: done ? '切配完成，送往灶台！' : '动手切配 3D 食材',
        detail: done
          ? '点击绿色【送往灶台】下锅开火！'
          : '轻点 3D 砧板（或下方大按钮）把原料切好/擀开！',
        targetStation: 'prep',
        pulseKey: done ? 'prep_send' : 'prep_act',
      };
    }

    const takenOrd = this.orders.find((o) => o.taken && o.archetype !== 'thief');
    if (takenOrd) {
      return {
        step: 1,
        total: 6,
        title: '开始做菜！',
        detail: `点击顶部 #${takenOrd.ticketNumber} 小票的红色【🔥做菜】按钮开始备料/下锅！`,
        targetStation: this.currentStation,
        pulseKey: 'cook_order',
      };
    }

    const waitingOrd = this.orders.find((o) => !o.taken && o.archetype !== 'thief');
    if (waitingOrd) {
      return {
        step: 1,
        total: 6,
        title: '第一步：接待食客',
        detail: `点击顶部 #${waitingOrd.ticketNumber} 食客小票的【👆接单】按钮！`,
        targetStation: 'counter',
        pulseKey: 'take_order',
      };
    }

    return {
      step: 1,
      total: 6,
      title: '开门迎客中…',
      detail: '食客马上到来！按「接单 → 切配 → 烹调 → 添料挤酱 → 上菜」轻松出餐。',
      targetStation: 'counter',
      pulseKey: 'none',
    };
  }

  public setStation(st: StationId): void {
    if (this.currentStation === st) return;
    this.currentStation = st;
    this.isPouringDrink = false;
    this.isSqueezing = false;
    this.refs.heldBottleGroup.visible = st === 'assemble' && this.activeSauceBottle !== null;
    audio.playUiClick();
    this.cb.onHudSync();
  }

  public endShiftEarly(): void {
    if (this.running) this.concludeShift();
  }

  // ---- Input & 3D Raycasting ----
  private updateMouseNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.parallaxX = this.mouseNdc.x * 0.22;
    this.parallaxY = this.mouseNdc.y * 0.1;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.running || this.paused) return;
    audio.unlock();
    this.updateMouseNdc(e);
    this.pointerDown = true;
    this.dragStartY = e.clientY;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);

    if (this.currentStation === 'counter') {
      // Clicking directly on 3D Drink Fountain starts pouring!
      const fHit = this.raycaster.intersectObjects([this.refs.fountainLever, this.refs.fountainGlassGroup], true);
      if (fHit.length > 0) {
        this.startPouringDrink();
        return;
      }
      // Clicking a 3D Diner Standee!
      const dHit = this.raycaster.intersectObjects(this.refs.counterDinersGroup.children, true);
      if (dHit.length > 0) {
        let obj: THREE.Object3D | null = dHit[0].object;
        while (obj && !obj.userData.orderId) obj = obj.parent;
        if (obj?.userData.orderId) {
          this.handleCustomerInteract(obj.userData.orderId);
          return;
        }
      }
      // Clicking a 3D Ready Dish on Brass Pass!
      const rHit = this.raycaster.intersectObjects(this.refs.readyPassGroup.children, true);
      if (rHit.length > 0) {
        let obj: THREE.Object3D | null = rHit[0].object;
        while (obj && obj.userData.readyIdx === undefined) obj = obj.parent;
        if (obj?.userData.readyIdx !== undefined) {
          this.selectReadyDish(obj.userData.readyIdx);
          return;
        }
      }
    } else if (this.currentStation === 'prep' && this.prepWip) {
      this.performPrepInteraction();
    } else if (this.currentStation === 'heat') {
      const wokHit = this.raycaster.intersectObjects([this.refs.wokGroup], true);
      if (wokHit.length > 0 && this.heatSlots.wok.wip) {
        this.actionWokToss();
        return;
      }
      const grillHit = this.raycaster.intersectObjects([this.refs.grillMeatGroup], true);
      if (grillHit.length > 0 && this.heatSlots.grill.wip) {
        this.heatSlots.grill.smashHold = true;
        audio.playSizzle();
        return;
      }
      const ovenHit = this.raycaster.intersectObjects([this.refs.ovenPizzaGroup], true);
      if (ovenHit.length > 0 && this.heatSlots.oven.wip) {
        this.actionRotateOven();
        return;
      }
    } else if (this.currentStation === 'assemble' && this.assembleWip) {
      // Check if clicking one of the 3D Stainless Hotel Pans directly!
      const panHits = this.raycaster.intersectObjects(this.refs.hotelPanMeshes.map((p) => p.mesh));
      if (panHits.length > 0 && !this.activeSauceBottle) {
        const panId = panHits[0].object.userData.panId as string;
        const nextStep = this.buildSteps.find((s) => !s.done && s.kind === 'ingredient');
        if (nextStep) this.addBuildIngredient(nextStep.key);
        else if (panId) this.cb.onToast('现在请从右侧拿起挤酱瓶，按住鼠标手挤酱汁！', 'info');
        return;
      }

      // Freehand 3D Sauce Squeezing directly on the 3D dish!
      if (this.activeSauceBottle) {
        const hit = this.raycaster.intersectObject(this.refs.assembleHitPlane);
        if (hit.length > 0) {
          this.isSqueezing = true;
          this.lastSaucePoint = null;
          this.squirt3DSauceAt(hit[0].point);
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.running || this.paused) return;
    this.updateMouseNdc(e);
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);

    // Move gleaming 3D Chef's Cleaver across the walnut cutting board!
    if (this.currentStation === 'prep') {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.18);
      const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, pt)) {
        const clampedX = Math.max(-4.35, Math.min(-1.65, pt.x));
        const clampedZ = Math.max(-0.55, Math.min(0.95, pt.z));
        this.refs.prepKnifeGroup.position.x = clampedX;
        this.refs.prepKnifeGroup.position.z = clampedZ;
      }
      if (this.pointerDown && this.prepWip) {
        const rec = RECIPE_MAP[this.prepWip.recipeId];
        if (rec && rec.prepMethod !== 'chop' && Math.random() < 0.25) {
          this.performPrepInteraction();
        }
      }
    }

    // Swipe upward on 3D Wok to physically toss!
    if (this.currentStation === 'heat' && this.pointerDown && this.heatSlots.wok.wip) {
      if (this.dragStartY - e.clientY > 42 && this.heatSlots.wok.tossAnim <= 0.1) {
        this.actionWokToss();
        this.dragStartY = e.clientY;
      }
    }

    // Freehand 3D Squeeze Bottle tracking & continuous glossy sauce extrusion!
    if (this.currentStation === 'assemble' && this.activeSauceBottle) {
      const hit = this.raycaster.intersectObject(this.refs.assembleHitPlane);
      if (hit.length > 0) {
        const p = hit[0].point;
        this.refs.heldBottleGroup.visible = true;
        this.refs.heldBottleGroup.position.set(p.x, this.stackHeightY + 1.15, p.z);
        this.refs.heldBottleGroup.rotation.z = this.isSqueezing ? 0.18 : 0.04;
        if (this.isSqueezing) {
          this.squirt3DSauceAt(p);
        }
      }
    }
  };

  private onPointerUp = () => {
    this.pointerDown = false;
    this.heatSlots.grill.smashHold = false;
    if (this.isPouringDrink) this.stopPouringDrink();
    if (this.isSqueezing) {
      this.isSqueezing = false;
      this.lastSaucePoint = null;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.running || this.paused) return;
    if (e.key === '1') this.setStation('counter');
    else if (e.key === '2') this.setStation('prep');
    else if (e.key === '3') this.setStation('heat');
    else if (e.key === '4') this.setStation('assemble');
    else if (e.code === 'Space') {
      e.preventDefault();
      if (this.currentStation === 'heat') {
        if (this.heatSlots.wok.wip) this.actionWokToss();
        else if (this.heatSlots.grill.wip) this.actionFlipGrill();
        else if (this.heatSlots.oven.wip) this.actionRotateOven();
      } else if (this.currentStation === 'prep' && this.prepWip) {
        this.performPrepInteraction();
      }
    }
  };

  private onResize = () => {
    const w = Math.max(260, this.container.clientWidth || window.innerWidth || 960);
    const h = Math.max(260, this.container.clientHeight || 520);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 62 : aspect < 1.1 ? 54 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize);
  }

  private unbindEvents(): void {
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
  }

  // ==========================================================================
  // Public Tactile Actions (Called by HUD Buttons & 3D Raycast Interactions!)
  // ==========================================================================

  // ---- Hand-Poured 3D Beverage Fountain (手打可乐 / 酸梅汤 / 现萃浓缩!) ----
  public selectDrinkType(drinkId: 'cola' | 'plum_juice' | 'espresso'): void {
    this.selectedDrinkId = drinkId;
    this.drinkFill = 0;
    this.readyDrinkId = null;
    const d = DRINK_CATALOG.find((x) => x.id === drinkId)!;
    (this.refs.fountainStream.material as THREE.MeshPhysicalMaterial).color.set(d.color);
    (this.refs.fountainLiquid.material as THREE.MeshStandardMaterial).color.set(d.color);
    this.refs.fountainLiquid.visible = false;
    this.refs.fountainLiquid.scale.y = 0.01;
    audio.playUiClick();
    this.cb.onHudSync();
  }

  public startPouringDrink(): void {
    if (this.currentStation !== 'counter') return;
    if (this.drinkFill >= 1.03) this.drinkFill = 0;
    this.isPouringDrink = true;
    this.readyDrinkId = null;
    audio.playPour();
    this.cb.onHudSync();
  }

  public stopPouringDrink(): void {
    if (!this.isPouringDrink) return;
    this.isPouringDrink = false;
    this.refs.fountainStream.visible = false;
    this.refs.fountainLever.rotation.x = 0.2;

    // Evaluate Fill Accuracy against the glowing emerald Fill Ring (generous in Forgiveness Mode!)
    const minFill = this.isForgiving() ? 0.66 : 0.72;
    const maxFill = this.isForgiving() ? 1.05 : 1.02;
    if (this.drinkFill >= minFill && this.drinkFill <= maxFill) {
      const perfect = this.drinkFill >= 0.76 && this.drinkFill <= 0.98;
      const drinkId = this.selectedDrinkId;
      const d = DRINK_CATALOG.find((x) => x.id === drinkId)!;
      const match = this.orders.find((o) => o.sideItem === drinkId && !o.sideServed);
      if (match) {
        this.deliverSideToOrder(match, d, perfect);
        this.drinkFill = 0;
        this.refs.fountainLiquid.visible = false;
      } else {
        this.readyDrinkId = drinkId;
        this.cb.onToast(perfect ? `✨ 完美满杯 ${d.label}！等待点单饮品的顾客` : `已打好 ${d.label}`, 'good');
      }
    } else if (this.drinkFill > maxFill) {
      audio.playError();
      this.cb.onToast('💦 满溢啦！已自动换新空杯，到绿线松手就行', 'warn');
      this.drinkFill = 0;
      this.refs.fountainLiquid.visible = false;
    } else {
      this.cb.onToast('还没到绿色满杯线，继续按住拉杆接满！', 'info');
    }
    this.cb.onHudSync();
  }

  /** Forgiveness Rescue: Clear an overcooked/burnt dish from a stove so the player never gets stuck! */
  public discardHeatDish(dev: HeatDevice): void {
    const slot = this.heatSlots[dev];
    if (!slot.wip) return;
    slot.wip = null;
    slot.chunks = [];
    if (dev === 'wok') this.clearGroup(this.refs.wokFoodGroup);
    if (dev === 'grill') {
      this.refs.grillMeatGroup.visible = false;
      this.refs.grillSpatulaGroup.visible = false;
    }
    if (dev === 'fryer') this.refs.fryerBasketGroup.visible = false;
    if (dev === 'oven') {
      this.refs.ovenPizzaGroup.visible = false;
      this.refs.ovenPeelGroup.visible = false;
    }
    if (dev === 'pasta_pot') this.refs.pastaStrainerGroup.visible = false;
    audio.playUiClick();
    this.cb.onToast('🧯 已清空灶位！可重新点顶部小票「🔥做菜」重做这份菜！', 'info');
    this.cb.onHudSync();
  }

  public quickServeSnack(snackId: 'fries_cup' | 'spring_roll'): void {
    const s = DRINK_CATALOG.find((x) => x.id === snackId)!;
    const match = this.orders.find((o) => o.sideItem === snackId && !o.sideServed);
    if (match) {
      this.deliverSideToOrder(match, s, true);
    } else {
      audio.playUiClick();
      this.cb.onToast(`目前没有顾客点 ${s.label}`, 'info');
    }
  }

  private deliverSideToOrder(ord: ActiveOrder, d: typeof DRINK_CATALOG[number], perfect: boolean): void {
    ord.sideServed = true;
    const bevLv = this.state.hideout.beverage_bar;
    const price = Math.round(d.price * (1 + bevLv * 0.33) * (perfect ? 1.25 : 1));
    this.sideSales += price;
    this.state.money += price;
    ord.patience = Math.min(100, ord.patience + (perfect ? 20 : 14) + bevLv * 4);
    audio.playCoin(this.combo + 1);
    this.addSkill('charisma', 5);
    this.cb.onToast(`${d.icon} ${perfect ? '完美满杯！' : ''}${ord.customerName} 畅饮 ${d.label} (+¥${price})`, 'good');
    this.cb.onHudSync();
  }

  // ---- Counter Order / Serve / Thief ----
  public handleCustomerInteract(orderId: string): void {
    const idx = this.orders.findIndex((o) => o.orderId === orderId);
    if (idx < 0) return;
    const ord = this.orders[idx];

    if (ord.archetype === 'thief') {
      this.catchThief(idx, false);
      return;
    }

    // Serve ready poured drink if matching!
    if (this.readyDrinkId && ord.sideItem === this.readyDrinkId && !ord.sideServed) {
      const d = DRINK_CATALOG.find((x) => x.id === this.readyDrinkId)!;
      this.deliverSideToOrder(ord, d, true);
      this.readyDrinkId = null;
      this.drinkFill = 0;
      this.refs.fountainLiquid.visible = false;
      return;
    }

    // Serve selected Ready Dish (or auto-match any ready dish!)
    const readyIdx =
      this.selectedReadyIdx !== null && this.readyDishes[this.selectedReadyIdx]
        ? this.selectedReadyIdx
        : this.readyDishes.findIndex((r) => r.wip.recipeId === ord.recipeId);
    if (ord.taken && readyIdx >= 0 && this.readyDishes[readyIdx]?.wip.recipeId === ord.recipeId) {
      this.serveDishToCustomer(idx, readyIdx);
      return;
    }

    if (!ord.taken) {
      ord.taken = true;
      this.selectedOrderId = ord.orderId;
      audio.playDing();
      this.cb.onToast(`📝 已接单 #${ord.ticketNumber}：${RECIPE_MAP[ord.recipeId]?.name}`, 'info');
      this.cb.onHudSync();
    } else {
      this.selectedOrderId = ord.orderId;
      this.startCookingOrder(ord);
    }
  }

  public selectReadyDish(idx: number): void {
    this.selectedReadyIdx = this.selectedReadyIdx === idx ? null : idx;
    audio.playUiClick();
    this.cb.onHudSync();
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
        this.cb.onToast(`🚚 闪送补齐「${rec.name}」原料 (-¥${emergencyCost})`, 'info');
      } else {
        audio.playError();
        this.cb.onToast(`⚠️ 原料与资金均不足！`, 'warn');
        return;
      }
    }

    const consumed = consumeRecipeIngredients(this.state, rec.id, order.modifier?.extraItemId);
    if (!consumed.ok) return;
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
      this.placeWipOnHeat(wip);
    } else {
      if (this.prepWip) {
        audio.playError();
        this.cb.onToast('🔪 砧板正忙，请先切完送往灶台！', 'warn');
        return;
      }
      this.setup3DPrepBoard(wip, rec);
      this.setStation('prep');
    }
    this.cb.onHudSync();
  }

  // ---- Station 2: Real 3D Knife Slicing / Dough Stretching / Brushing ----
  private setup3DPrepBoard(wip: DishWorkInProgress, rec: RecipeDef): void {
    this.prepWip = wip;
    this.clearGroup(this.refs.prepIngredientGroup);
    this.clearGroup(this.refs.prepCutGuidesGroup);
    this.prepSliceMeshes = [];

    const knifeLv = this.state.skills.knife.level;
    const sousMul = this.state.hideout.sous_chef >= 2 ? 0.65 : 1;
    const eliteMul = knifeLv >= 51 ? 0.5 : 1;
    const cuts = Math.max(2, Math.round(rec.prepCutsRequired * sousMul * eliteMul));
    this.prepCutFlags = Array.from({ length: cuts }, () => false);
    this.prepDoughScale = 0.48;
    this.prepBrushCount = 0;

    const built = buildPrep3DAssembly(rec, cuts, this.tex);
    this.prepSegmentSpan = built.segmentSpan;
    this.prepBurstColor = built.burstColor;

    for (const prop of built.props) {
      this.refs.prepIngredientGroup.add(prop);
    }
    for (const seg of built.sliceMeshes) {
      this.refs.prepIngredientGroup.add(seg);
      this.prepSliceMeshes.push(seg);
    }

    if (rec.prepMethod === 'chop' && built.cutPositionsX.length > 0) {
      const lineMat = new THREE.MeshBasicMaterial({ color: '#FFE066', transparent: true, opacity: 0.88 });
      for (const lx of built.cutPositionsX) {
        const guide = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.82), lineMat.clone());
        guide.position.set(lx, built.cutGuideY, 0.04);
        this.refs.prepCutGuidesGroup.add(guide);
      }
    }
  }

  public performPrepInteraction(): void {
    if (!this.prepWip || this.prepWip.prepProgress >= 1) return;
    const rec = RECIPE_MAP[this.prepWip.recipeId];
    if (!rec) return;

    if (rec.prepMethod === 'chop') {
      const nextIdx = this.prepCutFlags.findIndex((f) => !f);
      if (nextIdx < 0) return;
      this.prepCutFlags[nextIdx] = true;
      this.knifeChopAnim = 1;
      audio.playChop();
      this.addSkill('knife', 8);

      // Hide that golden cut guide & physically separate sculpted 3D ingredient pieces outward!
      const guide = this.refs.prepCutGuidesGroup.children[nextIdx];
      if (guide) guide.visible = false;

      const segCount = this.prepSliceMeshes.length;
      const totalLen = this.prepSegmentSpan;
      const segW = totalLen / Math.max(1, segCount);
      for (let i = 0; i < segCount; i++) {
        let shift = 0;
        for (let c = 0; c < this.prepCutFlags.length; c++) {
          if (this.prepCutFlags[c]) shift += i <= c ? -0.068 : 0.068;
        }
        this.prepSliceMeshes[i].position.x = -totalLen / 2 + segW * (i + 0.5) + shift;
      }

      // 3D ingredient-matched juice/flour particles spray from exact cut line!
      const cutWorldX = -3.0 + (-totalLen / 2 + segW * (nextIdx + 1));
      this.spawn3DBurst(cutWorldX, 1.32, 0.22, this.prepBurstColor, 9);

      const done = this.prepCutFlags.filter(Boolean).length;
      this.prepWip.prepProgress = done / this.prepCutFlags.length;
      const mods = getCookwareBonuses(this.state, 'knife');
      this.prepWip.prepScore = Math.min(100, Math.round(90 + mods.quality * 0.6 + this.state.skills.knife.level * 0.35));
    } else if (rec.prepMethod === 'dough') {
      this.prepDoughScale = Math.min(1.0, this.prepDoughScale + 0.14);
      const mesh = this.prepSliceMeshes[0];
      if (mesh) {
        const s = 0.7 + this.prepDoughScale * 1.1;
        mesh.scale.set(s, Math.max(0.14, 0.55 - this.prepDoughScale * 0.38), s);
      }
      audio.playDoughStretch();
      this.addSkill('toss', 6);
      this.spawn3DBurst(-3.0, 1.32, 0.22, '#FAF5EA', 6);
      this.prepWip.prepProgress = Math.min(1, (this.prepDoughScale - 0.48) / 0.52);
      this.prepWip.prepScore = Math.min(100, Math.round(91 + this.state.skills.toss.level * 0.35));
    } else {
      this.prepBrushCount++;
      audio.playPour();
      this.addSkill('palate', 6);
      // Paint a visible glossy 3D sauce patch on the meat/crust!
      const patch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.2, 0.025, 14),
        new THREE.MeshStandardMaterial({ color: rec.cuisine === 'italian' ? '#C9281C' : '#7A2512', roughness: 0.2 })
      );
      patch.position.set((Math.random() - 0.5) * 1.1, 0.255, (Math.random() - 0.5) * 0.4);
      this.refs.prepIngredientGroup.add(patch);
      this.prepWip.prepProgress = Math.min(1, this.prepBrushCount / 5);
      this.prepWip.prepScore = Math.min(100, Math.round(92 + this.state.skills.palate.level * 0.35));
    }

    if (this.prepWip.prepProgress >= 1) audio.playDing();
    this.cb.onHudSync();
  }

  public sendPrepToHeat(): void {
    if (!this.prepWip) return;
    if (this.placeWipOnHeat(this.prepWip)) {
      this.prepWip = null;
      this.clearGroup(this.refs.prepIngredientGroup);
      this.clearGroup(this.refs.prepCutGuidesGroup);
      this.cb.onHudSync();
    }
  }

  // ---- Station 3: Detailed Multi-Step 3D Heat Actions ----
  private placeWipOnHeat(wip: DishWorkInProgress): boolean {
    const rec = RECIPE_MAP[wip.recipeId];
    if (!rec) return false;
    const slot = this.heatSlots[rec.heatDevice];
    if (slot.wip) {
      audio.playError();
      this.cb.onToast('🔥 该灶位已有菜品，请先起锅！', 'warn');
      return false;
    }

    wip.stage = 'heat';
    slot.wip = wip;
    slot.flameLevel = 2;
    slot.oilAdded = false;
    slot.saltAdded = false;
    slot.cheeseMelted = false;
    slot.sideAHeat = 0;
    slot.sideBHeat = 0;
    slot.rotationAngle = 0;

    // Populate authentic sculpted 3D food meshes in that exact 3D fixture!
    if (rec.heatDevice === 'wok') {
      this.clearGroup(this.refs.wokFoodGroup);
      slot.chunks = buildWokFood3D(rec, this.tex);
      for (const ch of slot.chunks) {
        this.refs.wokFoodGroup.add(ch.mesh);
      }
    } else if (rec.heatDevice === 'grill') {
      this.refs.grillMeatGroup.visible = true;
      this.refs.grillSpatulaGroup.visible = true;
      this.refs.grillCheeseMesh.visible = false;
      this.refs.grillMeatGroup.rotation.set(0, 0, 0);
      this.refs.grillMeatMat.map = rec.visualStyle.includes('steak') || rec.visualStyle.includes('ribeye') ? this.tex.rawBeef : this.tex.rawPatty;
      this.refs.grillMeatMat.color.set('#FFFFFF');
      this.refs.grillMeatMat.needsUpdate = true;
    } else if (rec.heatDevice === 'fryer') {
      this.refs.fryerBasketGroup.visible = true;
      this.clearGroup(this.refs.fryerFoodGroup);
      this.refs.fryerFoodGroup.add(buildFryerFood3D(rec, this.tex));
    } else if (rec.heatDevice === 'oven') {
      this.refs.ovenPizzaGroup.visible = true;
      this.refs.ovenPeelGroup.visible = true;
      this.refs.ovenPizzaGroup.rotation.y = 0;
    } else if (rec.heatDevice === 'pasta_pot') {
      this.refs.pastaStrainerGroup.visible = true;
    }

    audio.playSizzle();
    this.setStation('heat');
    return true;
  }

  public actionWokOil(): void {
    const slot = this.heatSlots.wok;
    if (!slot.wip || slot.oilAdded) return;
    slot.oilAdded = true;
    audio.playPour();
    this.spawn3DBurst(1.35, 1.38, 0.25, '#F5C443', 10);
    this.addSkill('heat', 6);
    this.cb.onHudSync();
  }

  public actionWokFlame(lv: number): void {
    this.heatSlots.wok.flameLevel = lv;
    audio.playUiClick();
    this.cb.onHudSync();
  }

  public actionWokToss(): void {
    const slot = this.heatSlots.wok;
    if (!slot.wip) return;
    slot.tossAnim = 1;
    slot.wip.wokTossCount++;
    audio.playWokToss();
    this.addSkill('toss', 9);
    this.addSkill('heat', 6);
    this.spawn3DBurst(1.35, 1.48, 0.25, '#FF8828', 14);
    this.cb.onHudSync();
  }

  public actionWokSeason(): void {
    const slot = this.heatSlots.wok;
    if (!slot.wip || slot.wip.seasoningAdded) return;
    slot.wip.seasoningAdded = true;
    audio.playPour();
    this.addSkill('palate', 10);
    this.spawn3DBurst(1.35, 1.45, 0.25, '#D93B24', 12);
    this.cb.onHudSync();
  }

  public actionGrillSalt(): void {
    const slot = this.heatSlots.grill;
    if (!slot.wip || slot.saltAdded) return;
    slot.saltAdded = true;
    audio.playChop();
    this.addSkill('palate', 8);
    this.spawn3DBurst(3.2, 1.45, -0.35, '#FFF8E8', 12);
    this.cb.onHudSync();
  }

  public actionFlipGrill(): void {
    const slot = this.heatSlots.grill;
    if (!slot.wip) return;
    slot.wip.flipped = !slot.wip.flipped;
    slot.flipAnim = 1;
    audio.playFlip();
    this.addSkill('toss', 10);
    this.spawn3DBurst(3.2, 1.35, -0.35, '#FFD86B', 10);
    this.cb.onHudSync();
  }

  public actionGrillMeltCheese(): void {
    const slot = this.heatSlots.grill;
    if (!slot.wip || slot.cheeseMelted) return;
    slot.cheeseMelted = true;
    slot.wip.seasoningAdded = true;
    this.refs.grillCheeseMesh.visible = true;
    audio.playStackDrop(2);
    this.addSkill('palate', 8);
    this.cb.onHudSync();
  }

  public actionShakeFryer(): void {
    const slot = this.heatSlots.fryer;
    if (!slot.wip) return;
    slot.wip.seasoningAdded = true;
    slot.tossAnim = 1;
    audio.playSizzle();
    this.addSkill('heat', 8);
    this.spawn3DBurst(3.2, 1.3, 0.8, '#FFE066', 10);
    this.cb.onHudSync();
  }

  public actionRotateOven(): void {
    const slot = this.heatSlots.oven;
    if (!slot.wip) return;
    slot.rotationAngle += Math.PI / 2;
    const next = slot.wip.rotatedQuadrants.findIndex((q) => !q);
    if (next >= 0) slot.wip.rotatedQuadrants[next] = true;
    audio.playOvenRotate();
    this.addSkill('toss', 8);
    this.cb.onHudSync();
  }

  public actionStirPasta(): void {
    const slot = this.heatSlots.pasta_pot;
    if (!slot.wip) return;
    slot.wip.seasoningAdded = true;
    slot.tossAnim = 1;
    audio.playPour();
    this.addSkill('heat', 8);
    this.cb.onHudSync();
  }

  public actionDishOut(dev: HeatDevice): void {
    const slot = this.heatSlots[dev];
    if (!slot.wip) return;
    if (this.assembleWip) {
      audio.playError();
      this.cb.onToast('✨ 摆盘台还有菜品未装盘，请先完成它！', 'warn');
      return;
    }
    const wip = slot.wip;
    slot.wip = null;
    slot.chunks = [];
    if (dev === 'wok') this.clearGroup(this.refs.wokFoodGroup);
    if (dev === 'grill') {
      this.refs.grillMeatGroup.visible = false;
      this.refs.grillSpatulaGroup.visible = false;
    }
    if (dev === 'fryer') this.refs.fryerBasketGroup.visible = false;
    if (dev === 'oven') {
      this.refs.ovenPizzaGroup.visible = false;
      this.refs.ovenPeelGroup.visible = false;
    }
    if (dev === 'pasta_pot') this.refs.pastaStrainerGroup.visible = false;

    this.addSkill('heat', 14);
    this.setup3DAssembly(wip);
    this.setStation('assemble');
  }

  // ---- Station 4: REAL Order-Driven Ingredient Adding + Freehand 3D Sauce Squeezing! ----
  private setup3DAssembly(wip: DishWorkInProgress): void {
    wip.stage = 'assemble';
    this.assembleWip = wip;
    this.buildMistakes = 0;
    this.activeSauceBottle = null;
    this.sauceProgress = 0;
    this.isSqueezing = false;
    this.stackHeightY = 0.02;
    this.refs.heldBottleGroup.visible = false;
    this.clearGroup(this.refs.assembleStackGroup);
    this.clearGroup(this.refs.assembleSauceGroup);

    const rec = RECIPE_MAP[wip.recipeId];
    const mod = rec.modifiers.find((m) => m.id === wip.modifierId);
    const steps: BuildStep[] = [];

    // Theme the 3D Serving Plate authentically to match the dish's culinary culture!
    if (rec.cuisine === 'chinese') {
      this.refs.plateMeshMat.map = this.tex.chineseBowlRim;
      this.refs.plateMeshMat.color.set('#FFFFFF');
      this.refs.plateRingMat.color.set('#1E4C8A'); // Qinghua cobalt blue rim
    } else if (rec.assembleMethod === 'pizza_top') {
      this.refs.plateMeshMat.map = this.tex.oakCounter;
      this.refs.plateMeshMat.color.set('#E2B57B');
      this.refs.plateRingMat.color.set('#8C5422'); // Warm oak pizza board rim
    } else if (rec.cuisine === 'italian') {
      this.refs.plateMeshMat.map = null;
      this.refs.plateMeshMat.color.set('#FCF8F0');
      this.refs.plateRingMat.color.set('#C99C46'); // Tuscan porcelain gold rim
    } else {
      this.refs.plateMeshMat.map = null;
      this.refs.plateMeshMat.color.set('#FAF5EC');
      this.refs.plateRingMat.color.set('#C94430'); // Retro American diner crimson rim
    }
    this.refs.plateMeshMat.needsUpdate = true;

    if (rec.assembleMethod === 'burger_stack') {
      steps.push({ id: 'b1', kind: 'ingredient', key: 'bun_bottom', label: '放烘焙底包', icon: '🍞', done: false });
      steps.push({ id: 'b2', kind: 'ingredient', key: 'lettuce', label: '铺脆生菜', icon: '🥬', done: false });
      steps.push({ id: 'b3', kind: 'ingredient', key: 'patty', label: '放炙烤肉饼', icon: '🥩', done: false });
      steps.push({ id: 'b4', kind: 'ingredient', key: 'cheese', label: '盖切达芝士', icon: '🧀', done: false });
      if (mod?.id === 'double_cheese' || rec.visualStyle.includes('double') || rec.visualStyle.includes('truffle')) {
        steps.push({ id: 'b4b', kind: 'ingredient', key: 'cheese', label: '加双倍芝士', icon: '🧀', done: false });
      }
      if (mod?.id === 'add_bacon' || rec.visualStyle.includes('smoky') || rec.visualStyle.includes('truffle')) {
        steps.push({ id: 'b5', kind: 'ingredient', key: 'bacon', label: '加焦脆培根', icon: '🥓', done: false });
      } else {
        steps.push({ id: 'b5', kind: 'ingredient', key: 'tomato', label: '铺鲜切番茄', icon: '🍅', done: false });
      }
      const reqSauce: SauceId =
        rec.visualStyle.includes('bbq') || rec.visualStyle.includes('pulled')
          ? 'bbq'
          : rec.visualStyle === 'nyc_hotdog'
          ? 'mustard'
          : 'ketchup';
      const sInfo = SAUCE_CATALOG.find((x) => x.id === reqSauce)!;
      steps.push({ id: 'b6', kind: 'sauce', key: reqSauce, label: `手挤${sInfo.label}`, icon: sInfo.icon, done: false });
      steps.push({ id: 'b7', kind: 'ingredient', key: 'bun_top', label: '盖芝麻顶包', icon: '🍔', done: false });
    } else if (rec.assembleMethod === 'pizza_top') {
      // Baked pizza crust rests on the marble plate ready for toppings + sauce!
      const crust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 0.05, 32),
        new THREE.MeshStandardMaterial({ map: this.tex.pizzaTop, roughness: 0.55 })
      );
      crust.position.y = 0.04;
      crust.castShadow = true;
      this.refs.assembleStackGroup.add(crust);
      this.stackHeightY = 0.08;

      steps.push({ id: 'p1', kind: 'sauce', key: 'ketchup', label: '手挤圣马扎诺红酱', icon: '🍅', done: false });
      steps.push({ id: 'p2', kind: 'ingredient', key: 'mozzarella', label: '撒水牛马苏里拉', icon: '🧀', done: false });
      if (rec.visualStyle.includes('diavola') || rec.visualStyle.includes('prosciutto')) {
        steps.push({ id: 'p3', kind: 'ingredient', key: 'pepperoni', label: '铺辣香肠/火腿', icon: '🍕', done: false });
      } else if (rec.visualStyle.includes('burrata') || rec.visualStyle.includes('truffle')) {
        steps.push({ id: 'p3', kind: 'ingredient', key: 'truffle', label: '撒黑松露菌菇', icon: '🍄', done: false });
      }
      steps.push({ id: 'p4', kind: 'ingredient', key: 'basil', label: '点缀新鲜罗勒', icon: '🌿', done: false });
      steps.push({ id: 'p5', kind: 'sauce', key: 'chili_oil', label: '手淋特级橄榄油', icon: '🍶', done: false });
    } else {
      // Authentic Chinese Stir-Fry / Italian Pasta / American Steak Plating!
      steps.push({ id: 'c1', kind: 'ingredient', key: 'main_dish', label: `盛入「${rec.name.slice(0, 6)}」`, icon: '🍽️', done: false });
      if (rec.cuisine === 'chinese') {
        steps.push({ id: 'c2', kind: 'ingredient', key: 'scallion', label: '撒翠绿葱花', icon: '🌿', done: false });
        if (rec.visualStyle.includes('kungpao') || rec.visualStyle.includes('squirrel')) {
          steps.push({ id: 'c3', kind: 'ingredient', key: 'peanut_cheese', label: '撒酥脆花生松仁', icon: '🥜', done: false });
        }
        steps.push({ id: 'c4', kind: 'sauce', key: 'chili_oil', label: '手淋滚烫葱香红油', icon: '🌶️', done: false });
      } else if (rec.cuisine === 'italian') {
        steps.push({ id: 'c2', kind: 'ingredient', key: 'peanut_cheese', label: '撒现刨帕玛森酪', icon: '🧀', done: false });
        steps.push({ id: 'c3', kind: 'ingredient', key: 'basil', label: '点缀鲜绿罗勒', icon: '🌿', done: false });
        steps.push({ id: 'c4', kind: 'sauce', key: 'chili_oil', label: '手淋冷压橄榄油', icon: '🍶', done: false });
      } else {
        steps.push({ id: 'c2', kind: 'ingredient', key: 'chili_garlic', label: '放烤蒜与迷迭香', icon: '🌿', done: false });
        steps.push({ id: 'c3', kind: 'sauce', key: 'bbq', label: '手挤烟熏BBQ/黄油汁', icon: '🟤', done: false });
      }
    }

    this.buildSteps = steps;
    audio.playDing();
    this.cb.onHudSync();
  }

  public getAssembleIngredientOptions(): IngredientOption[] {
    if (!this.assembleWip) return BURGER_ING_OPTIONS;
    const rec = RECIPE_MAP[this.assembleWip.recipeId];
    if (rec.assembleMethod === 'burger_stack') return BURGER_ING_OPTIONS;
    if (rec.assembleMethod === 'pizza_top') return PIZZA_ING_OPTIONS;
    if (rec.cuisine === 'italian') return ITALIAN_PLATE_ING_OPTIONS;
    if (rec.cuisine === 'american') return US_PLATE_ING_OPTIONS;
    return PLATE_ING_OPTIONS;
  }

  public addBuildIngredient(key: string): void {
    if (!this.assembleWip) return;
    const next = this.buildSteps.find((s) => !s.done);
    if (!next) {
      this.cb.onToast('所有步骤都已完成，点击「摇铃出餐」端给顾客吧！', 'good');
      return;
    }
    if (next.kind === 'sauce') {
      audio.playError();
      this.cb.onToast(`下一步请先拿起「${next.label}」挤酱瓶，按住鼠标在菜品上手挤！`, 'warn');
      return;
    }
    if (next.key !== key) {
      if (!(this.state.day === 1 && this.buildMistakes < 3)) {
        this.buildMistakes++;
      }
      audio.playError();
      this.cb.onToast(`💡 容错提示：这一步请点发光高亮的「${next.label}」哦！`, 'warn');
      this.cb.onHudSync();
      return;
    }

    next.done = true;
    this.activeSauceBottle = null;
    this.refs.heldBottleGroup.visible = false;
    this.spawn3DIngredientLayer(key);
    audio.playStackDrop(this.buildSteps.filter((s) => s.done).length);
    this.addSkill('plating', 9);
    this.updateAssembleScore();
    this.cb.onHudSync();
  }

  public selectSauceBottle(sauceId: SauceId): void {
    if (!this.assembleWip) return;
    const info = SAUCE_CATALOG.find((s) => s.id === sauceId)!;
    this.activeSauceBottle = this.activeSauceBottle === sauceId ? null : sauceId;
    if (this.activeSauceBottle) {
      this.refs.heldBottleBodyMat.color.set(info.color);
      this.refs.heldBottleGroup.visible = true;
      this.refs.heldBottleGroup.position.set(9.6, this.stackHeightY + 1.45, 0.42);
      this.cb.onToast(`🧴 已拿起「${info.label}」！按住鼠标在 3D 菜品上自由画线挤酱！`, 'info');
    } else {
      this.refs.heldBottleGroup.visible = false;
    }
    audio.playUiClick();
    this.cb.onHudSync();
  }

  /** Mobile & Accessibility Assist: Draws a neat 3D spiral of sauce when player taps assist! */
  public assistSauceStep(): void {
    if (!this.assembleWip) return;
    const nextSauceStep = this.buildSteps.find((s) => !s.done && s.kind === 'sauce');
    if (!nextSauceStep) return;
    const sauceId = nextSauceStep.key as SauceId;
    this.activeSauceBottle = sauceId;
    const info = SAUCE_CATALOG.find((s) => s.id === sauceId)!;
    const mat = new THREE.MeshPhysicalMaterial({ color: info.color, roughness: 0.14, clearcoat: 0.9 });
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const a = t * Math.PI * 3.2;
      const r = 0.05 + t * 0.34;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), mat);
      bead.scale.set(1.15, 0.48, 1.15);
      bead.position.set(Math.cos(a) * r, this.stackHeightY + 0.026, Math.sin(a) * r);
      this.refs.assembleSauceGroup.add(bead);
    }
    nextSauceStep.done = true;
    this.sauceProgress = 0;
    this.activeSauceBottle = null;
    this.isSqueezing = false;
    this.refs.heldBottleGroup.visible = false;
    audio.playPour();
    audio.playDing();
    this.addSkill('plating', 10);
    this.updateAssembleScore();
    this.cb.onToast(`✨ 已均匀淋上「${info.label}」！`, 'good');
    this.cb.onHudSync();
  }

  private squirt3DSauceAt(worldPt: THREE.Vector3): void {
    if (!this.activeSauceBottle || !this.assembleWip) return;
    const localX = worldPt.x - 9.6;
    const localZ = worldPt.z - 0.42;
    if (Math.hypot(localX, localZ) > 0.88) return;

    const pt = new THREE.Vector3(localX, this.stackHeightY + 0.025, localZ);
    if (this.lastSaucePoint && this.lastSaucePoint.distanceTo(pt) < 0.05) return;
    this.lastSaucePoint = pt.clone();

    const info = SAUCE_CATALOG.find((s) => s.id === this.activeSauceBottle)!;
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 10, 8),
      new THREE.MeshPhysicalMaterial({ color: info.color, roughness: 0.14, clearcoat: 0.9 })
    );
    bead.scale.set(1.18, 0.5, 1.18);
    bead.position.copy(pt);
    this.refs.assembleSauceGroup.add(bead);

    const nextSauceStep = this.buildSteps.find((s) => !s.done && s.kind === 'sauce');
    if (nextSauceStep) {
      if (nextSauceStep.key === this.activeSauceBottle) {
        this.sauceProgress = Math.min(100, this.sauceProgress + (this.isForgiving() ? 12 : 9));
        if (Math.random() < 0.35) audio.playPour();
        if (this.sauceProgress >= 100) {
          nextSauceStep.done = true;
          this.sauceProgress = 0;
          this.activeSauceBottle = null;
          this.isSqueezing = false;
          this.refs.heldBottleGroup.visible = false;
          audio.playDing();
          this.addSkill('plating', 14);
          this.updateAssembleScore();
          this.cb.onToast(`✨ 手挤「${info.label}」均匀漂亮！`, 'good');
        }
        this.cb.onHudSync();
      } else if (this.sauceProgress === 0) {
        if (!this.isForgiving()) this.buildMistakes++;
        audio.playError();
        this.cb.onToast(`💡 这一步需要「${nextSauceStep.label}」，请点亮黄边框的酱瓶！`, 'warn');
        this.isSqueezing = false;
      }
    }
  }

  private spawn3DIngredientLayer(key: string): void {
    if (!this.assembleWip) return;
    const rec = RECIPE_MAP[this.assembleWip.recipeId];
    if (!rec) return;
    const built = buildAssemblyLayer3D(key, rec, this.tex, this.stackHeightY);
    this.refs.assembleStackGroup.add(built.object);
    this.stackHeightY += built.heightDelta;
    this.spawn3DBurst(9.6, 1.1 + this.stackHeightY, 0.42, '#FFE066', 7);
  }

  private updateAssembleScore(): void {
    if (!this.assembleWip) return;
    const doneCount = this.buildSteps.filter((s) => s.done).length;
    this.assembleWip.assembleProgress = doneCount / Math.max(1, this.buildSteps.length);
    const mistakePen = this.isForgiving() ? 3 : 6;
    this.assembleWip.assembleScore = Math.max(
      65,
      Math.min(100, Math.round(98 - this.buildMistakes * mistakePen + this.state.skills.plating.level * 0.35))
    );
  }

  public finishAndRingBell(): void {
    if (!this.assembleWip) return;
    const allDone = this.buildSteps.every((s) => s.done);
    if (!allDone) {
      audio.playError();
      const left = this.buildSteps.find((s) => !s.done);
      this.cb.onToast(`还差一步「${left?.label}」未完成！`, 'warn');
      return;
    }

    const wip = this.assembleWip;
    this.assembleWip = null;
    this.buildSteps = [];
    this.activeSauceBottle = null;
    this.refs.heldBottleGroup.visible = false;
    this.clearGroup(this.refs.assembleStackGroup);
    this.clearGroup(this.refs.assembleSauceGroup);

    const sousBonus = this.state.hideout.sous_chef >= 4 ? 8 : 0;
    const palateBonus = this.state.skills.palate.level >= 51 ? 10 : this.state.skills.palate.level * 0.2;
    const starBonus = (getDishStarLevel(this.state, wip.recipeId) - 1) * 3;
    const prepStaffBonus = (ensureStaffState(this.state).prep_chef || 0) * 1.2;
    wip.finalScore = Math.max(
      35,
      Math.min(
        100,
        Math.round(
          wip.prepScore * 0.25 +
            wip.heatScore * 0.4 +
            wip.assembleScore * 0.35 +
            wip.ingredientQualityBonus * 0.45 +
            sousBonus +
            palateBonus +
            starBonus +
            prepStaffBonus
        )
      )
    );
    wip.stage = 'ready';

    this.readyDishes.push({ wip });
    this.selectedReadyIdx = this.readyDishes.length - 1;
    this.rebuildReadyPass3D();
    audio.playPerfectFanfare();
    this.cb.onToast(`🔔 出品 ${wip.finalScore} 分！快回到前厅端给食客`, 'good');
    this.setStation('counter');
  }

  // ---- Customer Spawning & 3D Scene Builders ----
  private spawnCustomer(first: boolean): void {
    const occupied = new Set(this.orders.map((o) => o.customerSlot));
    const free = [0, 1, 2, 3].filter((s) => !occupied.has(s));
    if (free.length === 0) return;
    const slot = free[Math.floor(Math.random() * free.length)];

    const ev = getTodayEvent(this.state);
    let pool = this.state.activeMenu.map((id) => RECIPE_MAP[id]).filter((r): r is RecipeDef => Boolean(r));
    if (pool.length === 0) pool = [RECIPE_MAP.cn_tomato_egg, RECIPE_MAP.us_classic_burger, RECIPE_MAP.it_pomodoro];
    if (this.bossDuel && this.bossDuel.cuisine !== 'fusion') {
      const themed = pool.filter((r) => r.cuisine === this.bossDuel!.cuisine);
      if (themed.length > 0) pool = themed;
    } else if (ev.cuisineBoost && Math.random() < 0.6) {
      const b = pool.filter((r) => r.cuisine === ev.cuisineBoost);
      if (b.length > 0) pool = b;
    }

    const recipe = pool[Math.floor(Math.random() * pool.length)];
    let archetype: CustomerArchetype = 'regular';
    const strat = getActiveStrategyCard(this.state);
    const staff = ensureStaffState(this.state);
    const r = Math.random();
    if (!first && this.state.day >= 2 && r < 0.08 + (ev.thiefChanceBoost || 0) * 0.25) archetype = 'thief';
    else if (!first && (ev.criticGuaranteed || strat?.criticBonus) && !this.criticScore && this.shiftElapsed > 22) archetype = 'critic';
    else if (!first && (ev.deliverySurge ? r < 0.42 : r < 0.14)) archetype = 'delivery_rider';
    else if (!first && this.state.day >= 2 && r < 0.25) archetype = 'foodie_blogger';
    else if (!first && (this.state.reputation >= 80 || staff.maitre_d >= 2) && r < 0.34 + staff.maitre_d * 0.025) archetype = 'vip_gourmet';

    const modifier =
      recipe.modifiers.length > 0 && (this.state.day >= 2 || Math.random() < 0.5)
        ? recipe.modifiers[Math.floor(Math.random() * recipe.modifiers.length)]
        : undefined;
    const wantsSide = archetype !== 'thief' && (first || Math.random() < 0.65);
    const sidePick = DRINK_CATALOG[Math.floor(Math.random() * 3)]; // Cola / Plum / Espresso heavily featured for hand-pouring!
    const sideItem = wantsSide ? sidePick.id : undefined;

    const earlyGrace = this.state.day <= 3 ? 28 : 0;
    const basePatience = (archetype === 'thief' ? 16 : archetype === 'delivery_rider' ? 58 : 78) + earlyGrace;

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
      priceMultiplier: (ev.priceMult || 1) * (modifier ? modifier.priceMult : 1),
      avatarSeed: Math.random() * 100,
      skinTone: '#F3CEB0',
      outfitColor: '#3A5A78',
      hairColor: '#2A1E18',
      mood: 'waiting',
      speechText: recipe.name,
    };

    this.orders.push(order);
    this.rebuildCounterDiners3D();
    audio.playDing();
    this.cb.onHudSync();
  }

  private rebuildCounterDiners3D(): void {
    this.clearGroup(this.refs.counterDinersGroup);
    for (const ord of this.orders) {
      const slotX = -10.05 + ord.customerSlot * 1.15;
      const g = new THREE.Group();
      g.position.set(slotX, 1.52, -0.78);
      g.userData = { orderId: ord.orderId };

      const dinerKey =
        ord.archetype === 'thief'
          ? 'diner_thief'
          : ord.archetype === 'critic'
          ? 'diner_critic'
          : ord.archetype === 'delivery_rider'
          ? 'diner_rider'
          : ord.archetype === 'foodie_blogger'
          ? 'diner_blogger'
          : ord.archetype === 'vip_gourmet'
          ? 'diner_vip'
          : Math.floor(ord.avatarSeed) % 2 === 0
          ? 'diner_woman'
          : 'diner_uncle';

      const dTex = loadSafeTexture(`assets/diners/${dinerKey}.png`);
      if (dTex) {
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(1.1, 1.22),
          new THREE.MeshBasicMaterial({ map: dTex, transparent: true, alphaTest: 0.12 })
        );
        g.add(card);
      } else {
        // Clean 3D sculpted diner fallback on file://
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.24, 0.42, 8, 16),
          new THREE.MeshStandardMaterial({ color: ord.archetype === 'thief' ? '#C92B24' : '#3C6E71', roughness: 0.6 })
        );
        body.position.y = -0.22;
        g.add(body);
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 18, 16),
          new THREE.MeshStandardMaterial({ color: '#F2C9A8', roughness: 0.5 })
        );
        head.position.y = 0.25;
        g.add(head);
      }
      this.refs.counterDinersGroup.add(g);
    }
  }

  private rebuildReadyPass3D(): void {
    this.clearGroup(this.refs.readyPassGroup);
    this.readyDishes.forEach((rd, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const g = new THREE.Group();
      g.position.set(-7.52 + col * 0.74, 1.04, 0.08 + row * 0.58);
      g.userData = { readyIdx: idx };

      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.25, 0.04, 24),
        new THREE.MeshStandardMaterial({ color: '#FAF4E8', roughness: 0.2 })
      );
      plate.castShadow = true;
      g.add(plate);

      const dTex = loadSafeTexture(`assets/food/dishes/${rd.wip.recipeId}.png`);
      if (dTex) {
        const top = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24),
          new THREE.MeshStandardMaterial({ map: dTex, transparent: true, roughness: 0.3 })
        );
        top.position.y = 0.03;
        g.add(top);
      } else {
        const food = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 16, 12),
          new THREE.MeshStandardMaterial({ color: '#D9742B', roughness: 0.45 })
        );
        food.scale.set(1, 0.5, 1);
        food.position.y = 0.05;
        g.add(food);
      }
      this.refs.readyPassGroup.add(g);
    });
  }

  private serveDishToCustomer(orderIdx: number, readyIdx: number): void {
    const ord = this.orders[orderIdx];
    const rd = this.readyDishes[readyIdx];
    if (!ord || !rd) return;

    const rec = RECIPE_MAP[rd.wip.recipeId];
    const score = rd.wip.finalScore;
    this.readyDishes.splice(readyIdx, 1);
    this.selectedReadyIdx = null;
    this.orders.splice(orderIdx, 1);
    if (this.selectedOrderId === ord.orderId) this.selectedOrderId = null;

    this.rebuildCounterDiners3D();
    this.rebuildReadyPass3D();

    const diningLv = this.state.hideout.dining_hall;
    const strat = getActiveStrategyCard(this.state);
    const staff = ensureStaffState(this.state);
    const qualityMult = score >= 95 ? 1.38 : score >= 90 ? 1.24 : score >= 80 ? 1.08 : 0.92;
    const effectivePrice = getDishEffectivePrice(this.state, rec.id);
    const baseSale = Math.round(
      effectivePrice *
        ord.priceMultiplier *
        (strat?.priceMult || 1) *
        qualityMult *
        (diningLv >= 4 ? 1.2 : 1)
    );
    if (score >= 78) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.state.stats.highestCombo = Math.max(this.state.stats.highestCombo, this.combo);
      notifyQuestEvent(this.state, { type: 'combo', combo: this.combo });
    } else {
      this.combo = 0;
    }

    const maitreTipMult = 1 + (staff.maitre_d || 0) * 0.08;
    const tip = Math.round(
      baseSale *
        (0.12 + Math.min(0.45, this.combo * 0.05)) *
        (1 + this.state.skills.charisma.level * 0.012) *
        maitreTipMult *
        (strat?.tipMult || 1)
    );
    this.dishesServed++;
    if (score >= 90) {
      this.perfectDishes++;
      this.state.stats.totalPerfect++;
    }
    this.grossRevenue += baseSale;
    this.tipsEarned += tip;
    this.state.money += baseSale + tip;
    this.state.stats.totalDishes++;
    this.state.stats.totalRevenue += baseSale + tip;
    this.state.stats.totalTips += tip;
    this.state.stats.cuisineServed[rec.cuisine]++;

    const mast = this.state.recipeMastery[rec.id] || { cooked: 0, bestScore: 0 };
    mast.cooked++;
    mast.bestScore = Math.max(mast.bestScore, score);
    this.state.recipeMastery[rec.id] = mast;

    const dishXp = Math.round(22 + rec.tier * 12 + (score >= 90 ? 16 : 0));
    this.xpGained += dishXp;
    grantPlayerXp(this.state, dishXp);
    this.addSkill('charisma', 9);
    this.addSkill('stamina', 7);

    const repGain = score >= 92 ? 6 : score >= 82 ? 3 : 1;
    const maitreRepMult = 1 + (staff.maitre_d || 0) * 0.05;
    const totalRep = Math.round(
      repGain * maitreRepMult * (ord.archetype === 'critic' ? 4 : ord.archetype === 'foodie_blogger' ? 2.5 : 1)
    );
    this.repDelta += totalRep;
    this.state.reputation += totalRep;
    if (ord.archetype === 'critic') {
      this.criticScore = score;
      if (strat?.criticBonus && score >= 85) {
        this.state.money += 420;
        this.tipsEarned += 420;
        this.state.reputation += 30;
        this.repDelta += 30;
        this.cb.onToast('💎 名流评论家大赞！额外赏金 +¥420、声望 +30！', 'good');
      }
    }
    if (this.bossDuel) this.bossPlayerScore += Math.round(score * (1 + this.combo * 0.06));

    notifyQuestEvent(this.state, { type: 'serve_dish', cuisine: rec.cuisine, recipeId: rec.id, score });
    audio.playCoin(this.combo);
    this.spawn3DBurst(-9.0, 1.65, 0.1, '#FFE066', 14);
    this.cb.onToast(`⭐ ${ord.customerName} 给出 ${score}分！+¥${baseSale + tip}${this.combo >= 2 ? ` (🔥${this.combo}连击)` : ''}`, 'good');
    this.cb.onHudSync();
  }

  private catchThief(idx: number, auto: boolean): void {
    this.orders.splice(idx, 1);
    this.rebuildCounterDiners3D();
    const bounty = Math.round(45 * (1 + this.state.hideout.security_counter * 0.5));
    this.state.money += bounty;
    this.tipsEarned += bounty;
    this.state.stats.thievesCaught++;
    this.addSkill('stress', 18);
    audio.playThiefSlap();
    this.cb.onToast(auto ? `🚨 安防截获逃单客 +¥${bounty}` : `🥊 痛快拦截逃单客！赏金 +¥${bounty}`, 'good');
    this.cb.onHudSync();
  }

  // ---- Main 60FPS 3D Animation & Simulation Loop ----
  private loop = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (!this.paused) this.update(dt, ts / 1000);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number, t: number): void {
    this.shiftElapsed += dt;

    // 1. Smooth 3D Camera Glide + Responsive Portrait Mobile Pull-Back!
    const target = CAMERA_VIEWS[this.currentStation];
    const isPortrait = this.camera.aspect < 1.05;
    const zPull = isPortrait ? (this.currentStation === 'heat' ? 1.55 : 0.95) : 0;
    const yPull = isPortrait ? 0.42 : 0;
    const desiredPos = new THREE.Vector3(
      target.pos[0] + this.parallaxX,
      target.pos[1] + this.parallaxY + yPull,
      target.pos[2] + zPull
    );
    const desiredLook = new THREE.Vector3(target.look[0], target.look[1], target.look[2]);
    this.camPosCurrent.lerp(desiredPos, Math.min(1, dt * 6.5));
    this.camLookCurrent.lerp(desiredLook, Math.min(1, dt * 6.5));
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    // 2. Dynamic Firelights Flicker (Brick Oven & Gas Wok Range!)
    this.refs.ovenFireLight.intensity = 3.2 + Math.sin(t * 14) * 0.55 + Math.cos(t * 23) * 0.25;
    this.refs.wokFireLight.intensity = (this.heatSlots.wok.wip ? 2.4 + this.heatSlots.wok.flameLevel * 0.9 : 1.1) + Math.sin(t * 20) * 0.4;

    // 3. Animate 3D Beverage Fountain Hand-Pouring!
    if (this.isPouringDrink) {
      this.refs.fountainLever.rotation.x = 0.72;
      this.refs.fountainStream.visible = true;
      this.drinkFill = Math.min(1.12, this.drinkFill + dt * 0.52);
      this.refs.fountainLiquid.visible = true;
      const frac = Math.min(1, this.drinkFill);
      this.refs.fountainLiquid.scale.y = Math.max(0.02, frac);
      this.refs.fountainLiquid.position.y = 0.02 + frac * 0.21;
      // Bobbing 3D ice cubes float upward with the rising cola!
      this.refs.fountainIceGroup.position.y = frac * 0.3;
      this.refs.fountainIceGroup.rotation.y += dt * 1.4;
      if (Math.random() < 0.35) {
        this.spawn3DBurst(-11.15, 1.12 + frac * 0.36, 0.42, '#FFF2D6', 1);
      }
      if (this.drinkFill >= 1.08) {
        this.stopPouringDrink();
      }
    }

    // 4. Gentle breathing bob on 3D diners
    this.refs.counterDinersGroup.children.forEach((child, i) => {
      child.position.y = 1.52 + Math.sin(t * 3 + i * 1.7) * 0.03;
    });

    // 5. 3D Chef Knife Chop Recoil
    if (this.knifeChopAnim > 0) {
      this.knifeChopAnim = Math.max(0, this.knifeChopAnim - dt * 6);
      const dip = Math.sin(this.knifeChopAnim * Math.PI);
      this.refs.prepKnifeGroup.position.y = 1.58 - dip * 0.36;
      this.refs.prepKnifeGroup.rotation.x = dip * 0.38;
    } else {
      this.refs.prepKnifeGroup.position.y = 1.58 + Math.sin(t * 3) * 0.02;
      this.refs.prepKnifeGroup.rotation.x = 0;
    }

    // 6. Update all 5 Live 3D Heat Fixtures!
    this.updateHeat3D(dt, t);

    // 7. Customer Spawning, Patience & Live Staff Automation Helpers!
    const ev = getTodayEvent(this.state);
    const strat = getActiveStrategyCard(this.state);
    const staff = ensureStaffState(this.state);
    const maxConcurrent = Math.min(4, 2 + Math.floor(this.state.hideout.dining_hall / 2) + (this.state.day >= 3 ? 1 : 0));
    if (this.shiftElapsed < this.shiftDuration - 16) {
      this.spawnCooldown -= dt * (strat?.trafficMult || 1);
      if (this.spawnCooldown <= 0 && this.orders.length < maxConcurrent) {
        this.spawnCustomer(false);
        this.spawnCooldown = Math.max(5.2, 12.5 - Math.min(4.2, this.state.day * 0.2));
      }
    }

    // Live Staff 1: Auto-Barista (小霖) pours & serves drinks automatically!
    if (staff.barista > 0) {
      this.staffBaristaTimer += dt;
      const interval = Math.max(3.5, 13 - staff.barista * 0.95);
      if (this.staffBaristaTimer >= interval) {
        const needy = this.orders.find((o) => o.sideItem && !o.sideServed && o.archetype !== 'thief');
        if (needy) {
          this.staffBaristaTimer = 0;
          const dDef = DRINK_CATALOG.find((x) => x.id === needy.sideItem);
          if (dDef) this.deliverSideToOrder(needy, dDef, true);
        }
      }
    }

    // Live Staff 2: Prep Apprentice (阿诚) automatically slices/rolls on the 3D cutting board!
    if (staff.prep_chef > 0 && this.prepWip && this.prepWip.prepProgress < 1) {
      this.staffPrepTimer += dt;
      const interval = Math.max(0.9, 3.2 - staff.prep_chef * 0.23);
      if (this.staffPrepTimer >= interval) {
        this.staffPrepTimer = 0;
        this.performPrepInteraction();
      }
    }

    // Live Staff 3: Wok & Grill Guardian (王师傅 Lv.3+) automatically tosses wok / flips grill!
    if (staff.wok_guard >= 3) {
      this.staffWokTimer += dt;
      const interval = Math.max(2.2, 6.2 - staff.wok_guard * 0.38);
      if (this.staffWokTimer >= interval) {
        if (this.heatSlots.wok.wip && this.heatSlots.wok.wip.wokTossCount < 4) {
          this.staffWokTimer = 0;
          if (!this.heatSlots.wok.oilAdded) this.actionWokOil();
          else this.actionWokToss();
        } else if (this.heatSlots.grill.wip && !this.heatSlots.grill.wip.flipped && this.heatSlots.grill.sideAHeat >= 48) {
          this.staffWokTimer = 0;
          this.actionFlipGrill();
        }
      }
    }

    const stressLv = this.state.skills.stress.level;
    const diningLv = this.state.hideout.dining_hall;
    const secLv = this.state.hideout.security_counter;
    const rookieMult = this.state.day === 1 ? 0.52 : this.isForgiving() ? 0.68 : 1.0;
    const baristaPatienceMult = Math.max(0.65, 1 - (staff.barista || 0) * 0.03);
    const decayFactor =
      (Math.max(0.55, 1 - stressLv * 0.007 - diningLv * 0.05) / (ev.patienceMult || 1)) *
      rookieMult *
      baristaPatienceMult;

    let ordersChanged = false;
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const ord = this.orders[i];
      ord.patience -= (100 / ord.maxPatienceSec) * decayFactor * dt;
      if (ord.archetype === 'thief' && (secLv >= 2 || staff.maitre_d >= 1) && ord.patience < 82) {
        this.catchThief(i, true);
        ordersChanged = true;
        continue;
      }
      if (ord.patience <= 0) {
        if (ord.archetype === 'thief') {
          const stolen = Math.min(this.state.money, 25);
          this.state.money -= stolen;
          this.cb.onToast(`🏃 逃单怪客溜走 -¥${stolen}`, 'warn');
        } else {
          this.failedOrders++;
          this.combo = 0;
          this.repDelta -= 3;
          this.cb.onToast(`😠 ${ord.customerName} 等太久走了`, 'warn');
        }
        audio.playError();
        this.orders.splice(i, 1);
        ordersChanged = true;
      }
    }
    if (ordersChanged) this.rebuildCounterDiners3D();

    // 8. Boss Rival Score
    if (this.bossDuel) {
      this.bossRivalScore = Math.min(
        this.bossDuel.targetScore,
        this.bossRivalScore + (this.bossDuel.targetScore / this.shiftDuration) * dt
      );
    }

    // 9. Update 3D Physics Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.refs.particlesGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const s = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }

    // Throttled HUD sync (5x/sec) for silky timers & gauges
    this.lastHudPush += dt;
    if (this.lastHudPush >= 0.2) {
      this.lastHudPush = 0;
      this.cb.onHudSync();
    }

    if (this.shiftElapsed >= this.shiftDuration && (this.orders.length === 0 || this.shiftElapsed >= this.shiftDuration + 18)) {
      this.concludeShift();
    }
  }

  private updateHeat3D(dt: number, t: number): void {
    const heatLv = this.state.skills.heat.level;
    const sousLv = this.state.hideout.sous_chef;

    // Animate 3D Gas Wok Flame Cones
    const wokFlameScale = this.heatSlots.wok.wip ? 0.65 + this.heatSlots.wok.flameLevel * 0.45 + this.heatSlots.wok.tossAnim * 1.1 : 0.45;
    this.refs.wokFlamesGroup.children.forEach((cone, i) => {
      cone.scale.set(1, wokFlameScale + Math.sin(t * 22 + i) * 0.25, 1);
    });

    for (const dev of Object.keys(this.heatSlots) as HeatDevice[]) {
      const slot = this.heatSlots[dev];
      if (!slot.wip) continue;
      const rec = RECIPE_MAP[slot.wip.recipeId];
      if (!rec) continue;

      if (slot.tossAnim > 0) slot.tossAnim = Math.max(0, slot.tossAnim - dt * 2.2);
      if (slot.flipAnim > 0) slot.flipAnim = Math.max(0, slot.flipAnim - dt * 2.4);

      const modType = dev === 'wok' ? 'wok' : dev === 'grill' || dev === 'fryer' ? 'spatula' : 'peel';
      const mods = getCookwareBonuses(this.state, modType);
      const flameMult = dev === 'wok' ? (slot.flameLevel === 1 ? 0.65 : slot.flameLevel === 3 ? 1.4 : 1.0) : 1.0;
      const oilBonus = dev === 'wok' && slot.oilAdded ? 1.15 : 1.0;
      const smashBoost = dev === 'grill' && slot.smashHold ? 1.45 : 1.0;
      let rate = (78 / rec.cookTimeSec) * (1 + mods.speed / 100) * flameMult * oilBonus * smashBoost;

      if (slot.wip.heatProgress >= rec.idealHeatMax) {
        const resist = Math.min(0.75, mods.burnResist / 100 + heatLv * 0.008);
        const forgiveSlow = this.isForgiving() ? 0.45 : 1.0;
        const guardSlow = Math.max(0.4, 1 - (ensureStaffState(this.state).wok_guard || 0) * 0.06);
        rate *= (1 - resist) * (sousLv >= 3 ? 0.45 : 0.85) * forgiveSlow * guardSlow;
      }

      if (dev === 'grill') {
        // Dual-Side Searing! Side A heats before flip, Side B heats after flip!
        if (!slot.wip.flipped) slot.sideAHeat = Math.min(115, slot.sideAHeat + rate * 1.45 * dt);
        else slot.sideBHeat = Math.min(115, slot.sideBHeat + rate * 1.45 * dt);
        slot.wip.heatProgress = (slot.sideAHeat + slot.sideBHeat) / 2;

        // Visual 3D Flip + Browning Transition!
        const flipArc = Math.sin(slot.flipAnim * Math.PI);
        this.refs.grillMeatGroup.position.y = 1.12 + flipArc * 0.55;
        this.refs.grillMeatGroup.rotation.x = slot.flipAnim * Math.PI;
        this.refs.grillMeatGroup.scale.set(slot.smashHold ? 1.12 : 1, slot.smashHold ? 0.72 : 1, slot.smashHold ? 1.12 : 1);
        this.refs.grillSpatulaGroup.position.set(slot.smashHold ? 3.2 : 3.85, slot.smashHold ? 1.24 : 1.18, slot.smashHold ? -0.35 : -0.1);

        if (slot.wip.heatProgress > 35 && this.refs.grillMeatMat.map !== this.tex.searedPatty) {
          this.refs.grillMeatMat.map = this.tex.searedPatty;
          this.refs.grillMeatMat.needsUpdate = true;
        }
        if (slot.wip.heatProgress > 96) {
          this.refs.grillMeatMat.color.set('#382820');
        }
      } else {
        slot.wip.heatProgress = Math.min(118, slot.wip.heatProgress + rate * dt);
      }

      // Animate 3D Wok Toss & 24 Arcing 3D Food Chunks!
      if (dev === 'wok') {
        const tossArc = Math.sin(slot.tossAnim * Math.PI);
        this.refs.wokGroup.position.y = 1.24 + tossArc * 0.22;
        this.refs.wokGroup.rotation.z = tossArc * 0.24;
        for (const ch of slot.chunks) {
          const a = ch.angle + t * (1.2 + slot.flameLevel * 0.5) + slot.tossAnim * 3.0;
          const jump = tossArc * (0.65 + Math.sin(ch.phase) * 0.25);
          ch.mesh.position.set(Math.cos(a) * ch.dist, 0.08 + jump, Math.sin(a) * ch.dist);
          ch.mesh.rotation.x += dt * ch.spin;
          ch.mesh.rotation.y += dt * ch.spin;
        }
      } else if (dev === 'fryer') {
        this.refs.fryerBasketGroup.position.y = 1.09 + Math.sin(slot.tossAnim * Math.PI * 3) * 0.14;
      } else if (dev === 'oven') {
        this.refs.ovenPizzaGroup.rotation.y += (slot.rotationAngle - this.refs.ovenPizzaGroup.rotation.y) * Math.min(1, dt * 10);
      } else if (dev === 'pasta_pot') {
        this.refs.pastaNoodlesGroup.rotation.y += dt * (1.4 + slot.tossAnim * 6);
      }

      // Compute live Heat Score (boosted by Cookware Mods, Wok Guardian & Strategy Card!)
      const stratCard = getActiveStrategyCard(this.state);
      const wokGuardLv = ensureStaffState(this.state).wok_guard || 0;
      const mid = (rec.idealHeatMin + rec.idealHeatMax) / 2;
      const half =
        ((rec.idealHeatMax - rec.idealHeatMin) / 2) *
        (1 + (mods.sweetSpot + (stratCard?.sweetSpotBonus || 0) + wokGuardLv * 4) / 100 + heatLv * 0.01);
      const dist = Math.abs(slot.wip.heatProgress - mid);
      let sc = dist <= half ? 96 - (dist / Math.max(1, half)) * 8 : Math.max(25, 86 - (dist - half) * 2.2);
      if (dev === 'wok') {
        if (slot.oilAdded) sc += 4;
        sc += Math.min(8, slot.wip.wokTossCount * 3) - 5;
      }
      if (dev === 'grill') {
        if (slot.saltAdded) sc += 5;
        if (Math.abs(slot.sideAHeat - slot.sideBHeat) > 40) sc -= 8;
      }
      if (slot.wip.seasoningAdded) sc += 5;
      slot.wip.heatScore = Math.max(20, Math.min(100, Math.round(sc + mods.quality * 0.5)));

      // Rising 3D sizzling steam/smoke puffs
      slot.sizzleTick += dt;
      if (slot.sizzleTick > 0.45 && this.currentStation === 'heat') {
        slot.sizzleTick = 0;
        const pos =
          dev === 'wok' ? [1.35, 1.45, 0.25] : dev === 'grill' ? [3.2, 1.25, -0.35] : dev === 'fryer' ? [3.2, 1.22, 0.8] : dev === 'oven' ? [5.05, 1.35, 0.05] : [5.05, 1.42, 0.85];
        this.spawn3DBurst(pos[0], pos[1], pos[2], slot.wip.heatProgress > 96 ? '#2B2420' : '#FFF7EA', 2, -0.4);
      }
    }
  }

  private spawn3DBurst(x: number, y: number, z: number, color: string, count: number, gravity = 3.2): void {
    const geo = new THREE.SphereGeometry(0.036, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25);
      this.refs.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 0.6 + Math.random() * 1.0,
        vz: (Math.random() - 0.5) * 1.1,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        gravity,
      });
    }
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) g.remove(g.children[0]);
  }

  private addSkill(id: SkillId, xp: number): void {
    const mult = getActiveStrategyCard(this.state)?.skillXpMult || 1;
    const finalXp = Math.round(xp * mult);
    grantSkillXp(this.state, id, finalXp);
    this.skillGains[id] = (this.skillGains[id] || 0) + finalXp;
  }

  public getStationAlerts(): Record<StationId, string> {
    const waiting = this.orders.length;
    const thief = this.orders.some((o) => o.archetype === 'thief');
    let heatAlert = '';
    for (const dev of Object.keys(this.heatSlots) as HeatDevice[]) {
      const w = this.heatSlots[dev].wip;
      if (!w) continue;
      const rec = RECIPE_MAP[w.recipeId];
      if (w.heatProgress >= rec.idealHeatMax) heatAlert = '🔥焦糊!';
      else if (w.heatProgress >= rec.idealHeatMin && !heatAlert) heatAlert = '✓起锅!';
    }
    return {
      counter: thief ? '🥊逃单!' : waiting > 0 ? `${waiting}位` : '',
      prep: this.prepWip ? (this.prepWip.prepProgress >= 1 ? '→灶台' : '切配中') : '',
      heat: heatAlert,
      assemble: this.assembleWip ? '添料/挤酱!' : '',
    };
  }

  private concludeShift(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);

    const hideoutCount = Object.values(this.state.hideout).reduce((a, b) => a + b, 0);
    const upkeepCost = Math.round((25 + hideoutCount * 8) * Math.max(0.65, 1 - this.state.skills.hideout.level * 0.006));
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
}
