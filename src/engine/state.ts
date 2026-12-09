import { ITEMS } from '../data/ingredients';
import {
  ACHIEVEMENTS,
  BANQUET_TEMPLATES,
  CHAPTER_TIERS,
  COOKWARE_MODS,
  CRAFT_RECIPES,
  DAILY_EVENTS,
  HIDEOUT_MAP,
  HIDEOUT_MODULES,
  MOD_MAP,
  QUESTS,
  RAID_MAPS,
  SKILLS,
  STAFF_ROSTER,
  STRATEGY_CARDS,
  TRADER_MAP,
} from '../data/progression';
import { RECIPE_MAP, RECIPES } from '../data/recipes';
import {
  CookwareType,
  CuisineType,
  DailyAuctionLot,
  DailyEventDef,
  DaySettlement,
  GameState,
  HideoutModuleId,
  ModSlot,
  QuestDef,
  RaidMapId,
  SkillId,
  StaffId,
  StrategyCardDef,
  TraderId,
} from '../types';
import { addItemToGrid, consumeItemFromState, countItemInState, genUid } from './stash';
import { saveGameToStorage } from './save';

export function xpForNextLevel(level: number): number {
  return Math.round(160 * Math.pow(level, 1.38));
}

export function xpForNextSkillLevel(level: number): number {
  return Math.round(35 + level * 14);
}

export function createInitialGameState(chefName = '阿火主厨', restaurantName = '烟火食肆'): GameState {
  const hideout = Object.fromEntries(HIDEOUT_MODULES.map((m) => [m.id, 0])) as Record<HideoutModuleId, number>;
  const skills = Object.fromEntries(SKILLS.map((s) => [s.id, { level: 0, xp: 0 }])) as GameState['skills'];

  const state: GameState = {
    version: 1,
    chefName,
    restaurantName,
    day: 1,
    phase: 'hub',
    money: 480,
    xp: 0,
    level: 1,
    reputation: 10,
    michelinStars: 0,
    raidTokensToday: 2,
    scavBoxTimer: 0,
    scavBoxTier: 'none',

    stash: { cols: 12, rows: 18, items: [] },
    secureBox: { cols: 4, rows: 4, items: [] },

    unlockedRecipes: [
      'cn_tomato_egg',
      'cn_fried_rice',
      'us_classic_burger',
      'us_golden_fries',
      'it_pomodoro',
    ],
    activeMenu: [
      'cn_tomato_egg',
      'cn_fried_rice',
      'us_classic_burger',
      'us_golden_fries',
      'it_pomodoro',
    ],
    recipeMastery: {},
    staff: { barista: 0, prep_chef: 0, wok_guard: 0, maitre_d: 0 },
    activeStrategyCardId: undefined,
    dailyAuctionLots: [],
    dailyMarketStock: {},
    activeBanquet: null,

    traders: {
      chen: { rep: 0.05, spent: 0, boughtToday: {} },
      bruce: { rep: 0.05, spent: 0, boughtToday: {} },
      marco: { rep: 0.05, spent: 0, boughtToday: {} },
      owl: { rep: 0.05, spent: 0, boughtToday: {} },
    },
    activeQuests: {
      q_chen_1: { o1: 0 },
      q_bruce_1: { o1: 0 },
      q_marco_1: { o1: 0 },
    },
    completedQuests: [],

    hideout,
    activeCrafts: [],

    ownedMods: ['wok_body_iron', 'knife_body_cleaver', 'spatula_body_steel', 'peel_body_wood'],
    equippedMods: {
      wok: { body: 'wok_body_iron' },
      knife: { body: 'knife_body_cleaver' },
      spatula: { body: 'spatula_body_steel' },
      peel: { body: 'peel_body_wood' },
    },

    skills,
    todayEventId: 'ev_sunny',
    priceModifiers: {},
    defeatedBosses: [],
    unlockedAchievements: [],
    tutorialStep: 0,

    stats: {
      totalDishes: 0,
      totalPerfect: 0,
      totalRevenue: 0,
      totalTips: 0,
      totalRaids: 0,
      successfulRaids: 0,
      totalCrafts: 0,
      highestCombo: 0,
      thievesCaught: 0,
      playMinutes: 0,
      cuisineServed: { chinese: 0, american: 0, italian: 0 },
    },

    settings: {
      sfxVolume: 0.65,
      bgmVolume: 0.25,
      bgmEnabled: true,
      showTutorialHints: true,
      forgivenessMode: true,
      autoCollectCoins: false,
    },
  };

  // Stock starter pantry across all 3 cuisines so Day 1 is immediately ready to cook!
  const starterSupplies: [string, number, boolean][] = [
    ['fresh_tomato', 8, false],
    ['farm_egg', 8, false],
    ['jasmine_rice', 6, false],
    ['onion_garlic', 6, false],
    ['brioche_bun', 6, false],
    ['angus_patty', 6, false],
    ['cheddar_cheese', 6, false],
    ['lettuce_pickle', 6, false],
    ['russet_potato', 8, false],
    ['artisan_pasta', 6, false],
    ['fresh_basil', 6, false],
    ['plum_syrup', 4, false],
    ['cola_syrup', 4, false],
    ['espresso_beans', 4, false],
    ['fire_brick', 1, true],
  ];
  for (const [id, qty, fir] of starterSupplies) {
    addItemToGrid(state.stash, id, qty, fir, 100);
  }
  addItemToGrid(state.secureBox, 'soy_vinegar', 2, true, 100);
  addItemToGrid(state.secureBox, 'olive_oil', 1, true, 100);
  refreshDailyExchangeAndAuctions(state);

  return state;
}

// ============================================================================
// Computed Helpers
// ============================================================================

export function getTodayEvent(state: GameState): DailyEventDef {
  return DAILY_EVENTS.find((e) => e.id === state.todayEventId) || DAILY_EVENTS[0];
}

export function getChapterInfo(state: GameState) {
  let current = CHAPTER_TIERS[0];
  for (const ch of CHAPTER_TIERS) {
    if (state.reputation >= ch.minRep) current = ch;
  }
  return current;
}

export function getTraderLL(state: GameState, traderId: TraderId): number {
  const def = TRADER_MAP[traderId];
  const st = state.traders[traderId];
  if (!def || !st) return 1;
  let ll = 1;
  for (const req of def.llReqs) {
    if (state.level >= req.playerLevel && st.rep >= req.rep && st.spent >= req.spend) {
      ll = req.ll;
    }
  }
  return ll;
}

export function getItemBuyPrice(state: GameState, itemId: string, traderId?: TraderId): number {
  const def = ITEMS[itemId];
  if (!def) return 999;
  const ev = getTodayEvent(state);
  let mult = state.priceModifiers[itemId] ?? 1.0;
  if (ev.ingredientDiscount && def.cuisine === ev.ingredientDiscount) {
    mult *= 0.75;
  }
  const charismaLv = state.skills.charisma.level;
  const charismaDiscount = charismaLv >= 51 ? 0.85 : Math.max(0.86, 1 - charismaLv * 0.005);
  mult *= charismaDiscount;
  const strat = getActiveStrategyCard(state);
  if (strat?.marketDiscount) mult *= strat.marketDiscount;
  if (traderId === 'owl') mult *= 1.08;
  return Math.max(2, Math.round(def.basePrice * mult));
}

export function getCookwareBonuses(state: GameState, cookware: CookwareType) {
  const equipped = state.equippedMods[cookware] || {};
  const wbLv = state.hideout.mod_workbench || 0;
  const wbMult = wbLv === 0 ? 1 : wbLv === 1 ? 1.1 : wbLv === 2 ? 1.25 : 1.45;

  const totals = {
    speed: 0,
    sweetSpot: 0,
    burnResist: 0,
    quality: 0,
    tipMult: 0,
    tossPower: 0,
    bodyColor: '#4A4E54',
    accentColor: '#D49E48',
  };

  for (const slot of ['body', 'handle', 'attachment', 'coating'] as ModSlot[]) {
    const modId = equipped[slot];
    if (!modId) continue;
    const mod = MOD_MAP[modId];
    if (!mod) continue;
    if (slot === 'body') {
      totals.bodyColor = mod.visualColor;
      totals.accentColor = mod.visualAccent;
    }
    totals.speed += (mod.stats.speed || 0) * wbMult;
    totals.sweetSpot += (mod.stats.sweetSpot || 0) * wbMult;
    totals.burnResist += (mod.stats.burnResist || 0) * wbMult;
    totals.quality += (mod.stats.quality || 0) * wbMult;
    totals.tipMult += (mod.stats.tipMult || 0) * wbMult;
    totals.tossPower += (mod.stats.tossPower || 0) * wbMult;
  }
  return totals;
}

export function canCookRecipe(state: GameState, recipeId: string): boolean {
  const recipe = RECIPE_MAP[recipeId];
  if (!recipe) return false;
  for (const req of recipe.ingredients) {
    if (req.optional) continue;
    if (countItemInState(state, req.itemId) < req.qty) return false;
  }
  return true;
}

export function consumeRecipeIngredients(
  state: GameState,
  recipeId: string,
  extraItemId?: string
): { ok: boolean; qualityBonus: number; usedFir: boolean; cost: number } {
  const recipe = RECIPE_MAP[recipeId];
  if (!recipe) return { ok: false, qualityBonus: 0, usedFir: false, cost: 0 };

  const needed: Record<string, number> = {};
  for (const req of recipe.ingredients) {
    if (req.optional) {
      if (countItemInState(state, req.itemId) >= req.qty) {
        needed[req.itemId] = (needed[req.itemId] || 0) + req.qty;
      }
      continue;
    }
    needed[req.itemId] = (needed[req.itemId] || 0) + req.qty;
  }
  if (extraItemId && countItemInState(state, extraItemId) >= 1) {
    needed[extraItemId] = (needed[extraItemId] || 0) + 1;
  }

  for (const [id, qty] of Object.entries(needed)) {
    if (countItemInState(state, id) < qty) {
      return { ok: false, qualityBonus: 0, usedFir: false, cost: 0 };
    }
  }

  let qualityBonus = 0;
  let usedFir = false;
  let cost = 0;
  for (const [id, qty] of Object.entries(needed)) {
    const res = consumeItemFromState(state, id, qty, false);
    const def = ITEMS[id];
    if (def) {
      cost += def.basePrice * qty;
      qualityBonus += (def.qualityBonus || 0) * qty;
    }
    if (res.usedFir) {
      usedFir = true;
      qualityBonus += 3;
    }
    if (res.avgFreshness >= 85) qualityBonus += 1.5;
    else if (res.avgFreshness < 40) qualityBonus -= 4;
  }
  return { ok: true, qualityBonus: Math.round(qualityBonus), usedFir, cost };
}

// ============================================================================
// Progression & Quests & Hideout Actions
// ============================================================================

export function grantPlayerXp(state: GameState, amount: number): boolean {
  state.xp += Math.max(0, Math.round(amount));
  let leveled = false;
  while (state.xp >= xpForNextLevel(state.level)) {
    state.xp -= xpForNextLevel(state.level);
    state.level++;
    leveled = true;
  }
  return leveled;
}

export function grantSkillXp(state: GameState, skillId: SkillId, amount: number): boolean {
  const sk = state.skills[skillId];
  if (!sk || sk.level >= 51) return false;
  sk.xp += Math.max(0, amount);
  let leveled = false;
  while (sk.level < 51 && sk.xp >= xpForNextSkillLevel(sk.level)) {
    sk.xp -= xpForNextSkillLevel(sk.level);
    sk.level++;
    leveled = true;
  }
  return leveled;
}

export function syncMichelinStars(state: GameState): void {
  if (state.reputation >= 1100) state.michelinStars = 3;
  else if (state.reputation >= 600) state.michelinStars = 2;
  else if (state.reputation >= 250) state.michelinStars = 1;
  else state.michelinStars = 0;
}

export function getAvailableQuestsForTrader(state: GameState, traderId: TraderId): QuestDef[] {
  return QUESTS.filter((q) => {
    if (q.traderId !== traderId) return false;
    if (state.completedQuests.includes(q.id)) return false;
    if (state.activeQuests[q.id]) return false;
    if (state.level < q.minLevel) return false;
    if (q.prereqQuestId && !state.completedQuests.includes(q.prereqQuestId)) return false;
    return true;
  });
}

export function acceptQuest(state: GameState, questId: string): boolean {
  const q = QUESTS.find((x) => x.id === questId);
  if (!q || state.activeQuests[questId] || state.completedQuests.includes(questId)) return false;
  const prog: Record<string, number> = {};
  for (const obj of q.objectives) {
    if (obj.type === 'upgrade_hideout' && obj.moduleId) {
      prog[obj.id] = state.hideout[obj.moduleId] || 0;
    } else if (obj.type === 'mod_cookware') {
      prog[obj.id] = Math.max(0, state.ownedMods.length - 4);
    } else if (obj.type === 'earn_revenue') {
      prog[obj.id] = state.stats.totalRevenue;
    } else if (obj.type === 'defeat_boss' && obj.bossId) {
      prog[obj.id] = state.defeatedBosses.includes(obj.bossId) ? 1 : 0;
    } else {
      prog[obj.id] = 0;
    }
  }
  state.activeQuests[questId] = prog;
  saveGameToStorage(state);
  return true;
}

export function isQuestReadyToComplete(state: GameState, questId: string): boolean {
  const q = QUESTS.find((x) => x.id === questId);
  const prog = state.activeQuests[questId];
  if (!q || !prog) return false;
  for (const obj of q.objectives) {
    if (obj.type === 'handover_item' && obj.itemId) {
      if (countItemInState(state, obj.itemId, obj.firOnly) < obj.target) return false;
    } else if (obj.type === 'upgrade_hideout' && obj.moduleId) {
      if ((state.hideout[obj.moduleId] || 0) < obj.target) return false;
    } else if (obj.type === 'mod_cookware') {
      if (Math.max(0, state.ownedMods.length - 4) < obj.target) return false;
    } else if (obj.type === 'earn_revenue') {
      if (state.stats.totalRevenue < obj.target) return false;
    } else if (obj.type === 'defeat_boss' && obj.bossId) {
      if (!state.defeatedBosses.includes(obj.bossId)) return false;
    } else {
      if ((prog[obj.id] || 0) < obj.target) return false;
    }
  }
  return true;
}

export function completeQuest(state: GameState, questId: string): { ok: boolean; msg: string } {
  const q = QUESTS.find((x) => x.id === questId);
  if (!q || !isQuestReadyToComplete(state, questId)) {
    return { ok: false, msg: '尚未满足任务全部条件。' };
  }
  // Consume handover items
  for (const obj of q.objectives) {
    if (obj.type === 'handover_item' && obj.itemId) {
      const res = consumeItemFromState(state, obj.itemId, obj.target, obj.firOnly);
      if (!res.ok) return { ok: false, msg: '仓库中缺少需要交付的指定物品！' };
    }
  }
  delete state.activeQuests[questId];
  state.completedQuests.push(questId);
  state.money += q.rewards.money;
  grantPlayerXp(state, q.rewards.xp);
  state.traders[q.traderId].rep = Number((state.traders[q.traderId].rep + q.rewards.rep).toFixed(2));
  state.reputation += 12;
  syncMichelinStars(state);

  if (q.rewards.items) {
    for (const rew of q.rewards.items) {
      const added = addItemToGrid(state.stash, rew.itemId, rew.qty, rew.fir ?? true, 100);
      if (added < rew.qty) {
        addItemToGrid(state.secureBox, rew.itemId, rew.qty - added, rew.fir ?? true, 100);
      }
    }
  }
  if (q.rewards.unlockRecipeId && !state.unlockedRecipes.includes(q.rewards.unlockRecipeId)) {
    state.unlockedRecipes.push(q.rewards.unlockRecipeId);
  }
  checkAchievements(state);
  saveGameToStorage(state);
  return { ok: true, msg: `任务「${q.title}」完成！获得 ¥${q.rewards.money} 与商人好感 +${q.rewards.rep}` };
}

export function notifyQuestEvent(
  state: GameState,
  ev:
    | { type: 'serve_dish'; cuisine: CuisineType; recipeId: string; score: number }
    | { type: 'combo'; combo: number }
    | { type: 'raid_extract'; mapId: RaidMapId }
    | { type: 'boss_win'; bossId: string }
): void {
  if (ev.type === 'serve_dish' && state.activeBanquet && !state.activeBanquet.claimed) {
    if (state.activeBanquet.cuisine === ev.cuisine) {
      state.activeBanquet.progress = Math.min(
        state.activeBanquet.requiredDishes,
        state.activeBanquet.progress + 1
      );
    }
  }
  for (const [qId, prog] of Object.entries(state.activeQuests)) {
    const q = QUESTS.find((x) => x.id === qId);
    if (!q) continue;
    for (const obj of q.objectives) {
      if (ev.type === 'serve_dish') {
        if (obj.type === 'serve_dishes') prog[obj.id] = (prog[obj.id] || 0) + 1;
        if (obj.type === 'serve_cuisine' && obj.cuisine === ev.cuisine) prog[obj.id] = (prog[obj.id] || 0) + 1;
        if (obj.type === 'serve_recipe' && obj.recipeId === ev.recipeId) prog[obj.id] = (prog[obj.id] || 0) + 1;
        if (obj.type === 'perfect_dishes' && ev.score >= 90) prog[obj.id] = (prog[obj.id] || 0) + 1;
      } else if (ev.type === 'combo') {
        if (obj.type === 'reach_combo') prog[obj.id] = Math.max(prog[obj.id] || 0, ev.combo);
      } else if (ev.type === 'raid_extract') {
        if (obj.type === 'raid_extract' && (!obj.mapId || obj.mapId === ev.mapId)) {
          prog[obj.id] = (prog[obj.id] || 0) + 1;
        }
      } else if (ev.type === 'boss_win') {
        if (obj.type === 'defeat_boss' && obj.bossId === ev.bossId) {
          prog[obj.id] = 1;
        }
      }
    }
  }
}

export function upgradeHideoutModule(state: GameState, moduleId: HideoutModuleId): { ok: boolean; msg: string } {
  const def = HIDEOUT_MAP[moduleId];
  if (!def) return { ok: false, msg: '未知设施' };
  const cur = state.hideout[moduleId] || 0;
  if (cur >= def.maxLevel) return { ok: false, msg: '已达最高等级' };
  const next = def.levels[cur];
  if (state.level < next.reqPlayerLevel) {
    return { ok: false, msg: `需要主厨等级 Lv.${next.reqPlayerLevel}` };
  }
  if (state.money < next.costMoney) {
    return { ok: false, msg: `资金不足（需要 ¥${next.costMoney}）` };
  }

  state.money -= next.costMoney;
  state.hideout[moduleId] = cur + 1;
  // Auto-keep pantry spacious so players never fight Tetris grids!
  if (state.stash.rows < 18) state.stash.rows = 18;
  if (state.stash.cols < 12) state.stash.cols = 12;

  grantSkillXp(state, 'hideout', 45 + cur * 25);
  grantPlayerXp(state, 90 + cur * 60);
  state.reputation += 15;
  syncMichelinStars(state);
  checkAchievements(state);
  saveGameToStorage(state);
  return { ok: true, msg: `🎉 装潢升级完成：「${next.name}」(Lv.${cur + 1})！` };
}

export function startHideoutCraft(state: GameState, craftId: string): { ok: boolean; msg: string } {
  const craft = CRAFT_RECIPES.find((c) => c.id === craftId);
  if (!craft) return { ok: false, msg: '配方不存在' };
  if ((state.hideout[craft.moduleId] || 0) < craft.reqModuleLevel) {
    return { ok: false, msg: '餐厅工坊设施等级不足' };
  }
  if (state.activeCrafts.length >= 4) {
    return { ok: false, msg: '最多同时进行 4 个加工队列' };
  }
  for (const inp of craft.inputs) {
    if (countItemInState(state, inp.itemId) < inp.qty) {
      return { ok: false, msg: `缺少原料：${ITEMS[inp.itemId]?.name || inp.itemId} ×${inp.qty}` };
    }
  }
  for (const inp of craft.inputs) {
    consumeItemFromState(state, inp.itemId, inp.qty);
  }
  const dur =
    craft.moduleId === 'aging_vault' && state.hideout.aging_vault >= 3
      ? Math.max(1, craft.durationShifts - 1)
      : craft.durationShifts;
  state.activeCrafts.push({
    id: genUid('craft'),
    craftId,
    remainingShifts: dur,
    totalShifts: dur,
  });
  grantSkillXp(state, 'hideout', 22);
  saveGameToStorage(state);
  return { ok: true, msg: `已开始加工「${craft.name}」（需 ${dur} 个营业日完成）` };
}

export function checkAchievements(state: GameState): string[] {
  const newlyUnlocked: string[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (state.unlockedAchievements.includes(ach.id)) continue;
    if (ach.check(state)) {
      state.unlockedAchievements.push(ach.id);
      state.money += ach.rewardMoney;
      grantPlayerXp(state, ach.rewardXp);
      newlyUnlocked.push(ach.title);
    }
  }
  return newlyUnlocked;
}

/**
 * Called after each Restaurant Service Shift concludes.
 * Processes daily spoilage, hideout crafts, greenhouse harvest, delivery van, market fluctuations & next day event!
 */
export function finishDayAndAdvance(state: GameState, partial: Omit<DaySettlement, 'craftsCompleted' | 'greenhouseHarvest' | 'questsReady'>): DaySettlement {
  const craftsCompleted: string[] = [];
  const greenhouseHarvest: { itemId: string; qty: number }[] = [];

  // 1. Advance active Hideout crafts
  for (let i = state.activeCrafts.length - 1; i >= 0; i--) {
    const job = state.activeCrafts[i];
    job.remainingShifts--;
    if (job.remainingShifts <= 0) {
      const def = CRAFT_RECIPES.find((c) => c.id === job.craftId);
      if (def) {
        const eliteDouble = state.skills.hideout.level >= 51 && Math.random() < 0.35;
        const qty = eliteDouble ? def.outputQty * 2 : def.outputQty;
        addItemToGrid(state.stash, def.outputItemId, qty, def.outputFir, 100);
        craftsCompleted.push(`${def.name}${eliteDouble ? ' (庄园总管双倍!)' : ''}`);
        state.stats.totalCrafts++;
      }
      state.activeCrafts.splice(i, 1);
    }
  }

  // 2. Harvest Hydroponic Greenhouse
  const ghLv = state.hideout.greenhouse || 0;
  if (ghLv >= 1) {
    const baseDrops: [string, number][] = [
      ['fresh_basil', 2],
      ['fresh_tomato', 2],
      ['onion_garlic', 2],
    ];
    if (ghLv >= 2) {
      baseDrops.push(['sichuan_chili', 2], ['lettuce_pickle', 2], ['wild_mushroom', 1]);
    }
    if (ghLv >= 3) {
      baseDrops.push([Math.random() < 0.5 ? 'yunnan_matsutake' : 'black_truffle', 1]);
    }
    for (const [id, qty] of baseDrops) {
      const added = addItemToGrid(state.stash, id, qty, true, 100);
      if (added > 0) greenhouseHarvest.push({ itemId: id, qty: added });
    }
    grantSkillXp(state, 'hideout', 18);
  }

  // 3. Advance Passive Delivery Van (Scav Box)
  if (state.scavBoxTimer > 0) {
    state.scavBoxTimer--;
    if (state.scavBoxTimer <= 0 && state.scavBoxTier !== 'none') {
      const tierPools: Record<string, string[]> = {
        local: ['fire_brick', 'oak_stave', 'pork_belly', 'angus_patty', 'san_marzano', 'herb_seed_pack', 'copper_valve'],
        express: ['steel_plate', 'thermostat_chip', 'vacuum_pump', 'parmigiano_wheel', 'prosciutto', 'dry_aged_ribeye', 'master_broth', 'roast_duck_raw'],
        vip: ['white_truffle', 'black_truffle', 'abalone_deluxe', 'tomahawk_steak', 'florentine_tbone', 'chef_toolset', 'edible_gold_leaf', 'yunnan_matsutake'],
      };
      const pool = tierPools[state.scavBoxTier] || tierPools.local;
      const count = state.scavBoxTier === 'vip' ? 3 : 4;
      for (let i = 0; i < count; i++) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        addItemToGrid(state.stash, pick, 1, true, 100);
        craftsCompleted.push(`鲜货采买车送达：${ITEMS[pick]?.name || pick} ⭐`);
      }
      state.scavBoxTier = 'none';
    }
  }

  // 4. Freshness decay (mitigated by Cold Storage!)
  const coldLv = state.hideout.cold_storage || 0;
  const decayMult = [1, 0.8, 0.65, 0.45, 0.15][coldLv] ?? 0.15;
  for (let i = state.stash.items.length - 1; i >= 0; i--) {
    const inst = state.stash.items[i];
    const def = ITEMS[inst.itemId];
    if (!def || def.spoilDays <= 0) continue;
    const dailyDrop = Math.round((100 / def.spoilDays) * decayMult);
    inst.freshness = Math.max(15, inst.freshness - dailyDrop);
  }

  // 5. Update day counter, refresh trader stock, roll tomorrow's event & prices
  state.day++;
  state.raidTokensToday = 2;
  for (const tid of ['chen', 'bruce', 'marco', 'owl'] as TraderId[]) {
    state.traders[tid].boughtToday = {};
  }

  // Next day event
  if (state.day === 2) state.todayEventId = 'ev_spicy_night';
  else if (state.day === 3) state.todayEventId = 'ev_burger_fest';
  else if (state.day === 4) state.todayEventId = 'ev_tuscan_eve';
  else {
    const nextEv = DAILY_EVENTS[Math.floor(Math.random() * DAILY_EVENTS.length)];
    state.todayEventId = nextEv.id;
  }

  // Reset daily strategy card (player drafts a fresh PlateUp!-style card on settlement!)
  state.activeStrategyCardId = undefined;

  // Refresh dynamic Commodity Exchange prices (-32% dip bargains to +48% scarcity spikes!) & 6 Origin Auctions!
  refreshDailyExchangeAndAuctions(state);

  // Check quests ready
  const questsReady: string[] = [];
  for (const qId of Object.keys(state.activeQuests)) {
    if (isQuestReadyToComplete(state, qId)) {
      const q = QUESTS.find((x) => x.id === qId);
      if (q) questsReady.push(q.title);
    }
  }

  syncMichelinStars(state);
  checkAchievements(state);

  const fullSettlement: DaySettlement = {
    ...partial,
    craftsCompleted,
    greenhouseHarvest,
    questsReady,
  };
  state.lastSettlement = fullSettlement;
  state.phase = 'settlement';
  saveGameToStorage(state);
  return fullSettlement;
}

export function buyRecipeUnlock(state: GameState, recipeId: string): { ok: boolean; msg: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, msg: '菜谱不存在' };
  if (state.unlockedRecipes.includes(recipeId)) return { ok: false, msg: '已学会此菜谱' };
  if (state.level < recipe.unlockReqLevel) return { ok: false, msg: `需要主厨等级 Lv.${recipe.unlockReqLevel}` };
  if (recipe.unlockTrader) {
    const curLL = getTraderLL(state, recipe.unlockTrader.traderId);
    if (curLL < recipe.unlockTrader.ll) {
      const tName = TRADER_MAP[recipe.unlockTrader.traderId]?.name || recipe.unlockTrader.traderId;
      return { ok: false, msg: `需要 ${tName} 好感等级 LL${recipe.unlockTrader.ll}` };
    }
  }
  if (state.money < recipe.unlockCost) return { ok: false, msg: `学费不足（需要 ¥${recipe.unlockCost}）` };
  state.money -= recipe.unlockCost;
  state.unlockedRecipes.push(recipeId);
  if (state.activeMenu.length < 10) {
    state.activeMenu.push(recipeId);
  }
  grantPlayerXp(state, 60 + recipe.tier * 35);
  checkAchievements(state);
  saveGameToStorage(state);
  return { ok: true, msg: `成功研习「${recipe.name}」并加入菜单！` };
}

export function buyAndEquipMod(state: GameState, modId: string): { ok: boolean; msg: string } {
  const mod = MOD_MAP[modId];
  if (!mod) return { ok: false, msg: '配件不存在' };
  if (!state.ownedMods.includes(modId)) {
    const curLL = getTraderLL(state, mod.traderId);
    if (curLL < mod.llReq) {
      const tName = TRADER_MAP[mod.traderId]?.name || mod.traderId;
      return { ok: false, msg: `需要 ${tName} 达到 LL${mod.llReq}` };
    }
    if (state.money < mod.price) {
      return { ok: false, msg: `资金不足（需要 ¥${mod.price}）` };
    }
    state.money -= mod.price;
    state.traders[mod.traderId].spent += mod.price;
    state.ownedMods.push(modId);
  }
  if (!state.equippedMods[mod.cookware]) state.equippedMods[mod.cookware] = {};
  state.equippedMods[mod.cookware][mod.slot] = modId;
  grantSkillXp(state, 'hideout', 15);
  checkAchievements(state);
  saveGameToStorage(state);
  return { ok: true, msg: `已装配「${mod.name}」！` };
}

// ============================================================================
// V7.0 Culinary Empire & Tarkov-Grade Progression Systems
// (Staff Automation + Dish Star Research + Commodity Exchange & Auctions +
//  VIP Banquet Contracts + PlateUp! Daily Strategy Cards)
// ============================================================================

export function ensureStaffState(state: GameState): Record<StaffId, number> {
  if (!state.staff) {
    state.staff = { barista: 0, prep_chef: 0, wok_guard: 0, maitre_d: 0 };
  }
  return state.staff;
}

export function getStaffNextCost(staffId: StaffId, currentLv: number): number {
  const def = STAFF_ROSTER.find((s) => s.id === staffId);
  if (!def) return 9999;
  if (currentLv <= 0) return def.hireCost;
  return Math.round(def.upgradeBaseCost * Math.pow(1.42, currentLv - 1));
}

export function hireOrUpgradeStaff(state: GameState, staffId: StaffId): { ok: boolean; msg: string } {
  const def = STAFF_ROSTER.find((s) => s.id === staffId);
  if (!def) return { ok: false, msg: '员工不存在' };
  const staff = ensureStaffState(state);
  const cur = staff[staffId] || 0;
  if (state.day < def.unlockDay) return { ok: false, msg: `第 ${def.unlockDay} 天开放招募` };
  if (cur >= def.maxLevel) return { ok: false, msg: '已达最高精通等级！' };
  const cost = getStaffNextCost(staffId, cur);
  if (state.money < cost) return { ok: false, msg: `资金不足（需要 ¥${cost}）` };
  state.money -= cost;
  staff[staffId] = cur + 1;
  grantPlayerXp(state, 55 + cur * 25);
  grantSkillXp(state, 'charisma', 14);
  saveGameToStorage(state);
  return {
    ok: true,
    msg: cur === 0 ? `🎉 已正式聘请「${def.name}」入职后厨！` : `✨「${def.name}」升至 Lv.${cur + 1}！`,
  };
}

export function getDishStarLevel(state: GameState, recipeId: string): number {
  const m = state.recipeMastery[recipeId];
  return Math.max(1, Math.min(5, m?.starLevel || 1));
}

export function getDishEffectivePrice(state: GameState, recipeId: string): number {
  const rec = RECIPE_MAP[recipeId];
  if (!rec) return 30;
  const star = getDishStarLevel(state, recipeId);
  return Math.round(rec.basePrice * (1 + (star - 1) * 0.16));
}

export function getDishUpgradeCost(state: GameState, recipeId: string): number {
  const rec = RECIPE_MAP[recipeId];
  if (!rec) return 9999;
  const star = getDishStarLevel(state, recipeId);
  return Math.round(rec.basePrice * 3.6 * Math.pow(1.65, star - 1));
}

export function upgradeDishMasteryStar(state: GameState, recipeId: string): { ok: boolean; msg: string } {
  const rec = RECIPE_MAP[recipeId];
  if (!rec || !state.unlockedRecipes.includes(recipeId)) return { ok: false, msg: '请先解锁该菜谱' };
  const cur = getDishStarLevel(state, recipeId);
  if (cur >= 5) return { ok: false, msg: '已臻五星招牌巅峰！' };
  const cost = getDishUpgradeCost(state, recipeId);
  if (state.money < cost) return { ok: false, msg: `研发经费不足（需要 ¥${cost}）` };
  state.money -= cost;
  if (!state.recipeMastery[recipeId]) state.recipeMastery[recipeId] = { cooked: 0, bestScore: 0, starLevel: 1 };
  state.recipeMastery[recipeId].starLevel = cur + 1;
  grantPlayerXp(state, 45 + cur * 30);
  grantSkillXp(state, 'palate', 16);
  grantSkillXp(state, 'attention', 12);
  saveGameToStorage(state);
  return { ok: true, msg: `⭐「${rec.name}」升至 ${cur + 1}★ 招牌级！售价永久涨至 ¥${getDishEffectivePrice(state, recipeId)}！` };
}

export function getActiveStrategyCard(state: GameState): StrategyCardDef | null {
  if (!state.activeStrategyCardId) return null;
  return STRATEGY_CARDS.find((c) => c.id === state.activeStrategyCardId) || null;
}

export function applyStrategyCard(state: GameState, cardId: string): StrategyCardDef | null {
  const card = STRATEGY_CARDS.find((c) => c.id === cardId);
  if (!card) return null;
  state.activeStrategyCardId = card.id;
  if (card.instantFreshness) {
    for (const inst of state.stash.items) inst.freshness = 100;
    for (const inst of state.secureBox.items) inst.freshness = 100;
  }
  saveGameToStorage(state);
  return card;
}

export function refreshDailyExchangeAndAuctions(state: GameState): void {
  // 1. Dynamic Tarkov Flea Market style commodity fluctuations (-32% dip to +48% spike!)
  state.priceModifiers = {};
  state.dailyMarketStock = {};
  const tradable = Object.values(ITEMS).filter((it) => it.basePrice > 0 && it.category !== 'hideout_part');
  // Always seed 14 active ticker commodities (mix of bargain dips & hot scarcity spikes!)
  for (let i = 0; i < 14; i++) {
    const it = tradable[(state.day * 7 + i * 5) % tradable.length];
    const isDip = i % 2 === 0;
    const mult = isDip ? 0.68 + ((i * 7) % 16) / 100 : 1.18 + ((i * 11) % 30) / 100;
    state.priceModifiers[it.id] = Number(mult.toFixed(2));
    state.dailyMarketStock[it.id] = 4 + (i % 5);
  }

  // 2. 6 Global Origin-Certified Gold-Badge (FIR) Auction Lots (replaces clumsy walking raid!)
  const attnLv = state.skills.attention.level;
  const attnDisc = attnLv >= 51 ? 0.75 : Math.max(0.76, 1 - attnLv * 0.006);
  const lots: DailyAuctionLot[] = RAID_MAPS.map((ch, idx) => {
    const picked: { itemId: string; qty: number; fir: boolean }[] = [];
    const pool = ch.lootPool;
    const count = 3;
    let rawVal = 0;
    for (let k = 0; k < count; k++) {
      const entry = pool[(state.day * 3 + idx * 5 + k * 2) % pool.length];
      const qty = Math.max(1, entry.minQty);
      picked.push({ itemId: entry.itemId, qty, fir: true });
      rawVal += (ITEMS[entry.itemId]?.basePrice || 40) * qty;
    }
    const price = Math.max(85, Math.round(rawVal * 0.92 * attnDisc));
    return {
      id: `lot_d${state.day}_${ch.id}`,
      channelId: ch.id,
      channelName: ch.name.replace('凌晨早市', '鲜货直采行').replace('大集', '直采行').replace('拍卖场', '冷链直供行').replace('农集', '庄园直供行').replace('港口码头', '深海港口暗标').replace('黑市地宫', '顶级珍馐私拍'),
      title: `${ch.subtitle} · 精选原产地金标直采箱`,
      accent: ch.palette.accent,
      unlockLevel: ch.unlockLevel,
      price,
      bought: false,
      items: picked,
    };
  });
  state.dailyAuctionLots = lots;
}

export function ensureDailyExchangeInitialized(state: GameState): void {
  if (!state.dailyAuctionLots || state.dailyAuctionLots.length === 0) {
    refreshDailyExchangeAndAuctions(state);
  }
}

export function purchaseAuctionLot(state: GameState, lotId: string): { ok: boolean; msg: string } {
  ensureDailyExchangeInitialized(state);
  const lot = state.dailyAuctionLots?.find((l) => l.id === lotId);
  if (!lot) return { ok: false, msg: '该拍品不存在' };
  if (lot.bought) return { ok: false, msg: '今日该通道已成交，明日刷新新货！' };
  if (state.level < lot.unlockLevel) return { ok: false, msg: `需要主厨等级 Lv.${lot.unlockLevel}` };
  const strat = getActiveStrategyCard(state);
  const finalPrice = Math.max(50, Math.round(lot.price * (strat?.marketDiscount || 1)));
  if (state.money < finalPrice) return { ok: false, msg: `资金不足（需要 ¥${finalPrice}）` };

  state.money -= finalPrice;
  lot.bought = true;
  const addedNames: string[] = [];
  for (const it of lot.items) {
    // Store ultra-rare items in Secure Vault first if room, else Cold Storage!
    const def = ITEMS[it.itemId];
    let rem = it.qty;
    if (def && (def.rarity === 'epic' || def.rarity === 'legendary')) {
      rem -= addItemToGrid(state.secureBox, it.itemId, rem, true, 100);
    }
    if (rem > 0) addItemToGrid(state.stash, it.itemId, rem, true, 100);
    addedNames.push(`${def?.name || it.itemId}×${it.qty}`);
  }
  state.stats.totalRaids++;
  state.stats.successfulRaids++;
  grantPlayerXp(state, 70 + lot.unlockLevel * 12);
  grantSkillXp(state, 'attention', 24);
  grantSkillXp(state, 'charisma', 14);
  notifyQuestEvent(state, { type: 'raid_extract', mapId: lot.channelId });
  checkAchievements(state);
  saveGameToStorage(state);
  return { ok: true, msg: `🏛️ 竞拍成交！已入库金标货：${addedNames.join('、')}` };
}

export function acceptBanquetContract(state: GameState, tplId: string): { ok: boolean; msg: string } {
  const tpl = BANQUET_TEMPLATES.find((b) => b.id === tplId);
  if (!tpl) return { ok: false, msg: '合约不存在' };
  if (state.day < tpl.minDay) return { ok: false, msg: `第 ${tpl.minDay} 天开放签约` };
  if (state.activeBanquet && !state.activeBanquet.claimed) {
    return { ok: false, msg: '请先完成或领奖当前进行中的私宴合约！' };
  }
  state.activeBanquet = {
    id: tpl.id,
    title: tpl.title,
    client: tpl.client,
    cuisine: tpl.cuisine,
    requiredDishes: tpl.requiredDishes,
    progress: 0,
    rewardMoney: tpl.rewardMoney,
    rewardRep: tpl.rewardRep,
    rewardItemId: tpl.rewardItemId,
    rewardItemQty: tpl.rewardItemQty,
    claimed: false,
  };
  saveGameToStorage(state);
  return { ok: true, msg: `📜 已签约「${tpl.title}」！营业中出餐对应菜系即可累计进度！` };
}

export function claimBanquetReward(state: GameState): { ok: boolean; msg: string } {
  const bq = state.activeBanquet;
  if (!bq || bq.claimed || bq.progress < bq.requiredDishes) {
    return { ok: false, msg: '合约尚未达成目标！' };
  }
  bq.claimed = true;
  state.money += bq.rewardMoney;
  state.reputation += bq.rewardRep;
  addItemToGrid(state.stash, bq.rewardItemId, bq.rewardItemQty, true, 100);
  grantPlayerXp(state, 120);
  grantSkillXp(state, 'charisma', 22);
  syncMichelinStars(state);
  checkAchievements(state);
  state.activeBanquet = null;
  saveGameToStorage(state);
  return {
    ok: true,
    msg: `🎉 私宴完美交付！获得 ¥${bq.rewardMoney} + 声望 +${bq.rewardRep} + ${ITEMS[bq.rewardItemId]?.name}×${bq.rewardItemQty}！`,
  };
}

/** KuloNiku-style Daily Hangout & Bond with Culinary Mentors! Raises Friendship Hearts & gifts fresh ingredients! */
export function hangoutWithMentor(state: GameState, traderId: TraderId): { ok: boolean; msg: string } {
  const tr = state.traders[traderId];
  const def = TRADER_MAP[traderId];
  if (!tr || !def) return { ok: false, msg: '名厨不在店里' };
  if (tr.boughtToday.__hangout) return { ok: false, msg: `今天已经和${def.name}喝茶聊过厨艺啦，明天再来吧！` };
  tr.boughtToday.__hangout = 1;
  tr.rep = Number((tr.rep + 0.08).toFixed(2));
  tr.spent += 80;
  // Gift a signature fresh ingredient from their cuisine!
  const giftMap: Record<TraderId, string> = {
    chen: 'pixian_douban',
    bruce: 'smoked_bacon',
    marco: 'buffalo_mozzarella',
    owl: 'black_truffle',
  };
  const giftId = giftMap[traderId];
  addItemToGrid(state.stash, giftId, 1, true, 100);
  grantPlayerXp(state, 40);
  grantSkillXp(state, 'charisma', 15);
  saveGameToStorage(state);
  return {
    ok: true,
    msg: `💛 与「${def.name}」畅谈厨艺，羁绊加深！获赠【${ITEMS[giftId]?.name} ×1】！`,
  };
}
