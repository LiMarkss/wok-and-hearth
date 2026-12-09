// ============================================================================
// 烟火食肆：大厨传奇 (Wok, Grill & Hearth) — Core Type Definitions
// Strictly Chinese, American Diner/BBQ, and Italian Trattoria Cuisines
// ============================================================================

export type CuisineType = 'chinese' | 'american' | 'italian';

export type ItemCategory =
  | 'protein'
  | 'vegetable'
  | 'staple'
  | 'dairy'
  | 'sauce_spice'
  | 'rare_gourmet'
  | 'hideout_part'
  | 'cookware_mod'
  | 'drink_base';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type StationId = 'counter' | 'prep' | 'heat' | 'assemble';

export type HeatDevice = 'wok' | 'grill' | 'fryer' | 'oven' | 'pasta_pot';

export type PrepMethod = 'chop' | 'dough' | 'sauce_brush' | 'marinate' | 'none';

export type AssembleMethod = 'burger_stack' | 'pizza_top' | 'wok_plate' | 'pasta_plate' | 'carve_plate';

export interface ItemDef {
  id: string;
  name: string;
  enName: string;
  cuisine: CuisineType | 'universal';
  category: ItemCategory;
  rarity: Rarity;
  w: number; // Tarkov grid width (1..3)
  h: number; // Tarkov grid height (1..3)
  maxStack: number;
  basePrice: number;
  sellPrice: number;
  spoilDays: number; // 0 = never spoils (spices/tools/mods)
  color: string;
  accentColor: string;
  iconShape:
    | 'meat'
    | 'poultry'
    | 'seafood'
    | 'veggie'
    | 'chili'
    | 'dough'
    | 'bun'
    | 'noodle'
    | 'rice'
    | 'cheese'
    | 'bottle'
    | 'jar'
    | 'truffle'
    | 'tool'
    | 'part'
    | 'mod'
    | 'drink'
    | 'herb'
    | 'tomato'
    | 'potato'
    | 'egg'
    | 'mushroom';
  desc: string;
  flavorTag?: string;
  qualityBonus?: number; // extra dish score when used
}

export interface GridItemInstance {
  uid: string;
  itemId: string;
  x: number;
  y: number;
  rotated: boolean; // swaps w and h
  qty: number;
  fir: boolean; // Found-in-Raid / 原产地直采金标
  freshness: number; // 0..100 (100 = brand new)
  agedDays?: number; // for dry-aged / fermented items
}

export interface GridContainer {
  cols: number;
  rows: number;
  items: GridItemInstance[];
}

export interface RecipeIngredientReq {
  itemId: string;
  qty: number;
  optional?: boolean;
}

export interface RecipeModifier {
  id: string;
  label: string;
  prompt: string;
  extraItemId?: string;
  heatShift?: number; // e.g., +0.12 for well-done / charred
  spiceBoost?: boolean;
  priceMult: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  enName: string;
  cuisine: CuisineType;
  tier: 1 | 2 | 3 | 4 | 5;
  basePrice: number;
  prepMethod: PrepMethod;
  prepCutsRequired: number; // slices / dough stretches / brush strokes
  heatDevice: HeatDevice;
  cookTimeSec: number; // target cook duration in seconds
  idealHeatMin: number; // 0..100 progress sweet spot start
  idealHeatMax: number; // 0..100 progress sweet spot end
  needsWokToss?: boolean;
  needsFlip?: boolean;
  needsRotate?: boolean;
  assembleMethod: AssembleMethod;
  layers: string[]; // visual layer tokens for plating/stacking
  ingredients: RecipeIngredientReq[];
  modifiers: RecipeModifier[];
  unlockCost: number;
  unlockReqLevel: number;
  unlockTrader?: { traderId: TraderId; ll: number };
  desc: string;
  visualStyle: string; // key for FoodRenderer
  flavorProfile: string[];
}

export type SkillId =
  | 'knife'
  | 'heat'
  | 'toss'
  | 'palate'
  | 'stamina'
  | 'charisma'
  | 'attention'
  | 'hideout'
  | 'stress'
  | 'plating';

export interface SkillDef {
  id: SkillId;
  name: string;
  subtitle: string;
  desc: string;
  perLevelBonus: string;
  elitePerkName: string;
  elitePerkDesc: string;
  icon: string;
  color: string;
}

export interface SkillProgress {
  level: number; // 0..51
  xp: number;
}

export type TraderId = 'chen' | 'bruce' | 'marco' | 'owl';

export interface BarterOffer {
  id: string;
  rewardItemId: string;
  rewardQty: number;
  llReq: number;
  costItems: { itemId: string; qty: number; firOnly?: boolean }[];
}

export interface TraderStockItem {
  itemId: string;
  llReq: number;
  priceMult?: number;
  dailyLimit: number;
}

export interface TraderDef {
  id: TraderId;
  name: string;
  title: string;
  cuisine: CuisineType | 'universal';
  portrait: string;
  accent: string;
  bio: string;
  greeting: string;
  llReqs: { ll: number; playerLevel: number; rep: number; spend: number }[];
  stock: TraderStockItem[];
  barters: BarterOffer[];
}

export type QuestObjectiveType =
  | 'serve_dishes'
  | 'serve_cuisine'
  | 'serve_recipe'
  | 'perfect_dishes'
  | 'handover_item'
  | 'raid_extract'
  | 'upgrade_hideout'
  | 'mod_cookware'
  | 'reach_combo'
  | 'defeat_boss'
  | 'earn_revenue';

export interface QuestObjective {
  id: string;
  type: QuestObjectiveType;
  label: string;
  target: number;
  cuisine?: CuisineType;
  recipeId?: string;
  itemId?: string;
  firOnly?: boolean;
  moduleId?: HideoutModuleId;
  mapId?: RaidMapId;
  bossId?: string;
}

export interface QuestDef {
  id: string;
  traderId: TraderId;
  title: string;
  minLevel: number;
  prereqQuestId?: string;
  lore: string;
  objectives: QuestObjective[];
  rewards: {
    money: number;
    xp: number;
    rep: number;
    items?: { itemId: string; qty: number; fir?: boolean }[];
    unlockRecipeId?: string;
    unlockModId?: string;
  };
}

export type HideoutModuleId =
  | 'wok_station'
  | 'grill_smokehouse'
  | 'brick_oven'
  | 'cold_storage'
  | 'aging_vault'
  | 'spice_lab'
  | 'greenhouse'
  | 'beverage_bar'
  | 'dining_hall'
  | 'sous_chef'
  | 'security_counter'
  | 'mod_workbench';

export interface HideoutLevelDef {
  level: number;
  name: string;
  costMoney: number;
  reqItems: { itemId: string; qty: number }[];
  reqPlayerLevel: number;
  reqModules?: { moduleId: HideoutModuleId; level: number }[];
  effectSummary: string;
}

export interface HideoutModuleDef {
  id: HideoutModuleId;
  name: string;
  zone: 'kitchen' | 'storage' | 'craft' | 'front';
  icon: string;
  desc: string;
  maxLevel: number;
  levels: HideoutLevelDef[];
}

export interface CraftRecipeDef {
  id: string;
  moduleId: HideoutModuleId;
  reqModuleLevel: number;
  name: string;
  desc: string;
  inputs: { itemId: string; qty: number }[];
  outputItemId: string;
  outputQty: number;
  outputFir: boolean;
  durationShifts: number; // completes after N shifts (or instant rush option)
}

export interface ActiveCraftJob {
  id: string;
  craftId: string;
  remainingShifts: number;
  totalShifts: number;
}

export type CookwareType = 'wok' | 'knife' | 'spatula' | 'peel';
export type ModSlot = 'body' | 'handle' | 'attachment' | 'coating';

export interface CookwareModDef {
  id: string;
  name: string;
  cookware: CookwareType;
  slot: ModSlot;
  rarity: Rarity;
  price: number;
  traderId: TraderId;
  llReq: number;
  visualColor: string;
  visualAccent: string;
  stats: {
    speed?: number; // + % speed
    sweetSpot?: number; // + % sweet spot width
    burnResist?: number; // + % slower burn
    quality?: number; // + flat quality score
    tipMult?: number; // + % tip bonus
    tossPower?: number; // + % wok toss / pizza spin power
  };
  desc: string;
}

export type RaidMapId =
  | 'dawn_alley'
  | 'sichuan_fair'
  | 'texas_ranch'
  | 'naples_farm'
  | 'cold_port'
  | 'night_blackmarket';

export interface RaidMapDef {
  id: RaidMapId;
  name: string;
  subtitle: string;
  cuisineFocus: CuisineType | 'universal';
  difficulty: 1 | 2 | 3 | 4 | 5;
  unlockLevel: number;
  entryFee: number;
  durationSec: number;
  palette: { floor: string; accent: string; stall: string; ambient: string };
  hazardLevel: number;
  lootPool: { itemId: string; weight: number; minQty: number; maxQty: number }[];
  desc: string;
}

export interface DailyEventDef {
  id: string;
  title: string;
  tag: string;
  desc: string;
  icon: string;
  cuisineBoost?: CuisineType;
  priceMult?: number;
  trafficMult?: number;
  patienceMult?: number;
  deliverySurge?: boolean;
  criticGuaranteed?: boolean;
  thiefChanceBoost?: number;
  ingredientDiscount?: CuisineType;
}

export interface BossDuelDef {
  id: string;
  name: string;
  title: string;
  cuisine: CuisineType | 'fusion';
  unlockDay: number;
  targetScore: number;
  dishQuota: number;
  rewardMoney: number;
  rewardXp: number;
  rewardItemId: string;
  taunt: string;
  defeatQuote: string;
  avatarColor: string;
}

export type StaffId = 'barista' | 'prep_chef' | 'wok_guard' | 'maitre_d';

export interface StaffDef {
  id: StaffId;
  name: string;
  role: string;
  icon: string;
  color: string;
  bio: string;
  maxLevel: number;
  hireCost: number;
  upgradeBaseCost: number;
  unlockDay: number;
  perkSummary: (lv: number) => string;
}

export interface StrategyCardDef {
  id: string;
  title: string;
  tag: string;
  icon: string;
  desc: string;
  color: string;
  tipMult?: number;
  priceMult?: number;
  sweetSpotBonus?: number;
  skillXpMult?: number;
  marketDiscount?: number;
  trafficMult?: number;
  criticBonus?: boolean;
  instantFreshness?: boolean;
}

export interface DailyAuctionLot {
  id: string;
  channelId: RaidMapId;
  channelName: string;
  title: string;
  accent: string;
  unlockLevel: number;
  price: number;
  bought: boolean;
  items: { itemId: string; qty: number; fir: boolean }[];
}

export interface BanquetContract {
  id: string;
  title: string;
  client: string;
  cuisine: CuisineType;
  requiredDishes: number;
  progress: number;
  rewardMoney: number;
  rewardRep: number;
  rewardItemId: string;
  rewardItemQty: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  rewardMoney: number;
  rewardXp: number;
  check: (s: GameState) => boolean;
}

export interface DaySettlement {
  day: number;
  eventTitle: string;
  dishesServed: number;
  perfectDishes: number;
  failedOrders: number;
  maxCombo: number;
  grossRevenue: number;
  tipsEarned: number;
  sideSales: number;
  ingredientCost: number;
  upkeepCost: number;
  netProfit: number;
  reputationDelta: number;
  criticScore?: number;
  bossResult?: { bossName: string; won: boolean; playerScore: number; bossScore: number };
  xpGained: number;
  skillGains: Partial<Record<SkillId, number>>;
  craftsCompleted: string[];
  greenhouseHarvest: { itemId: string; qty: number }[];
  questsReady: string[];
}

export interface GameState {
  version: number;
  chefName: string;
  restaurantName: string;
  day: number;
  phase: 'hub' | 'service' | 'raid' | 'settlement';
  money: number;
  xp: number;
  level: number;
  reputation: number; // 0..1000+ (controls Michelin stars 0..3 & chapter tier 1..5)
  michelinStars: number; // 0..3
  raidTokensToday: number; // free raids remaining today (max 2)
  scavBoxTimer: number; // shifts remaining for passive delivery van
  scavBoxTier: 'none' | 'local' | 'express' | 'vip';

  // Grid Stash & Secure Container
  stash: GridContainer;
  secureBox: GridContainer;

  // Unlocked & Equipped
  unlockedRecipes: string[];
  activeMenu: string[]; // recipes actively served today (up to 12)
  recipeMastery: Record<string, { cooked: number; bestScore: number; starLevel?: number }>;

  // Staff Automation Specialists (Lv.0 = not hired, Lv.1..10 = active!)
  staff?: Record<StaffId, number>;
  // Daily PlateUp-style Strategy Card & Culinary Commodity Exchange
  activeStrategyCardId?: string;
  dailyAuctionLots?: DailyAuctionLot[];
  dailyMarketStock?: Record<string, number>;
  activeBanquet?: BanquetContract | null;

  // Traders & Quests
  traders: Record<TraderId, { rep: number; spent: number; boughtToday: Record<string, number> }>;
  activeQuests: Record<string, Record<string, number>>; // questId -> { objectiveId: progress }
  completedQuests: string[];

  // Hideout & Crafting
  hideout: Record<HideoutModuleId, number>;
  activeCrafts: ActiveCraftJob[];

  // Cookware Modding
  ownedMods: string[];
  equippedMods: Record<CookwareType, Partial<Record<ModSlot, string>>>;

  // Tarkov Organic Skills
  skills: Record<SkillId, SkillProgress>;

  // Daily State
  todayEventId: string;
  priceModifiers: Record<string, number>; // itemId -> daily market price mult
  defeatedBosses: string[];
  unlockedAchievements: string[];
  tutorialStep: number; // 0..5, >=6 done

  // Lifetime Stats
  stats: {
    totalDishes: number;
    totalPerfect: number;
    totalRevenue: number;
    totalTips: number;
    totalRaids: number;
    successfulRaids: number;
    totalCrafts: number;
    highestCombo: number;
    thievesCaught: number;
    playMinutes: number;
    cuisineServed: Record<CuisineType, number>;
  };

  // Settings
  settings: {
    sfxVolume: number;
    bgmVolume: number;
    bgmEnabled: boolean;
    showTutorialHints: boolean;
    forgivenessMode?: boolean;
    autoCollectCoins: boolean;
  };

  lastSettlement?: DaySettlement;
}

// ============================================================================
// Live Cooking Runtime Types (Used inside 60fps KitchenCanvasEngine)
// ============================================================================

export type CustomerArchetype =
  | 'regular'
  | 'office_rush'
  | 'foodie_blogger'
  | 'critic'
  | 'delivery_rider'
  | 'big_eater'
  | 'vip_gourmet'
  | 'thief';

export interface ActiveOrder {
  orderId: string;
  ticketNumber: number;
  customerSlot: number;
  customerName: string;
  archetype: CustomerArchetype;
  recipeId: string;
  modifier?: RecipeModifier;
  sideItem?: 'plum_juice' | 'cola' | 'espresso' | 'fries_cup' | 'spring_roll';
  sideServed: boolean;
  patience: number; // 0..100
  maxPatienceSec: number;
  createdAt: number;
  taken: boolean;
  priceMultiplier: number;
  avatarSeed: number;
  skinTone: string;
  outfitColor: string;
  hairColor: string;
  mood: 'waiting' | 'happy' | 'impatient' | 'ecstatic' | 'angry';
  speechText: string;
}

export interface DishWorkInProgress {
  wipId: string;
  recipeId: string;
  modifierId?: string;
  stage: 'prep' | 'heat' | 'assemble' | 'ready';
  prepProgress: number; // 0..1
  prepScore: number; // 0..100
  heatProgress: number; // 0..120 (>100 = burning!)
  heatScore: number; // 0..100
  wokTossCount: number;
  flipped: boolean;
  rotatedQuadrants: [boolean, boolean, boolean, boolean];
  seasoningAdded: boolean;
  assembleProgress: number; // 0..1
  assembleScore: number; // 0..100
  stackOffsets: number[];
  toppingsPlaced: { x: number; y: number; type: string }[];
  ingredientQualityBonus: number;
  usedFirBonus: boolean;
  finalScore: number;
}
