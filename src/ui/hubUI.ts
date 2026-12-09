import { getItemSvgIcon } from '../canvas/foodRenderer';
import { ITEMS, RARITY_COLORS } from '../data/ingredients';
import {
  ACHIEVEMENTS,
  BANQUET_TEMPLATES,
  BOSS_DUELS,
  COOKWARE_MODS,
  CRAFT_RECIPES,
  HIDEOUT_MODULES,
  MOD_MAP,
  QUESTS,
  SKILLS,
  STAFF_ROSTER,
  TRADERS,
  TRADER_MAP,
} from '../data/progression';
import { CUISINE_META, RECIPE_MAP, RECIPES } from '../data/recipes';
import { audio } from '../engine/audio';
import { exportSaveCode, importSaveCode, saveGameToStorage } from '../engine/save';
import {
  acceptBanquetContract,
  acceptQuest,
  buyAndEquipMod,
  buyRecipeUnlock,
  canCookRecipe,
  claimBanquetReward,
  completeQuest,
  ensureDailyExchangeInitialized,
  ensureStaffState,
  getActiveStrategyCard,
  getAvailableQuestsForTrader,
  getChapterInfo,
  getCookwareBonuses,
  getDishEffectivePrice,
  getDishStarLevel,
  getDishUpgradeCost,
  getItemBuyPrice,
  getStaffNextCost,
  getTodayEvent,
  getTraderLL,
  hangoutWithMentor,
  hireOrUpgradeStaff,
  isQuestReadyToComplete,
  purchaseAuctionLot,
  startHideoutCraft,
  upgradeDishMasteryStar,
  upgradeHideoutModule,
  xpForNextSkillLevel,
} from '../engine/state';
import { addItemToGrid, consumeItemFromState, countItemInState } from '../engine/stash';
import {
  BossDuelDef,
  CookwareType,
  CuisineType,
  GameState,
  HideoutModuleId,
  ModSlot,
  StaffId,
  TraderId,
} from '../types';

export type HubTab =
  | 'plaza'
  | 'market'
  | 'workshop'
  | 'friends'
  | 'cookbook'
  | 'duels'
  | 'trophies';

export interface HubActions {
  onStartService: (boss?: BossDuelDef) => void;
  onOpenGuide: () => void;
  onStateUpdated: () => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void;
  onImportState: (newState: GameState) => void;
  onResetGame: () => void;
}

const STAFF_PORTRAITS: Record<StaffId, string> = {
  barista: 'assets/art/staff_barista.jpg',
  prep_chef: 'assets/art/staff_prep_chef.jpg',
  wok_guard: 'assets/art/staff_wok_guard.jpg',
  maitre_d: 'assets/art/staff_maitre_d.jpg',
};

const MENTOR_PORTRAITS: Record<TraderId, string> = {
  chen: 'assets/art/trader_chen.jpg',
  bruce: 'assets/art/trader_bruce.jpg',
  marco: 'assets/art/trader_marco.jpg',
  owl: 'assets/art/trader_owl.jpg',
};

export class HubUIController {
  private container: HTMLElement;
  private state: GameState;
  private actions: HubActions;

  public currentTab: HubTab = 'plaza';
  private marketSubTab: 'deals' | 'banquet' | 'pantry' = 'deals';
  private workshopSubTab: 'decor' | 'cookware' | 'craft' = 'decor';
  private friendsSubTab: 'staff' | 'mentors' = 'staff';
  private selectedMentor: TraderId = 'chen';
  private selectedCookware: CookwareType = 'wok';
  private cookbookFilter: 'all' | CuisineType = 'all';

  constructor(container: HTMLElement, state: GameState, actions: HubActions) {
    this.container = container;
    this.state = state;
    this.actions = actions;
  }

  public setState(state: GameState): void {
    this.state = state;
  }

  public setTab(tab: HubTab): void {
    this.currentTab = tab;
    audio.playUiClick();
    this.render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  public destroy(): void {}

  public render(): void {
    ensureDailyExchangeInitialized(this.state);
    ensureStaffState(this.state);

    if (this.currentTab === 'plaza') this.renderPlaza(this.container);
    else if (this.currentTab === 'market') this.renderMarket(this.container);
    else if (this.currentTab === 'workshop') this.renderWorkshop(this.container);
    else if (this.currentTab === 'friends') this.renderFriends(this.container);
    else if (this.currentTab === 'cookbook') this.renderCookbook(this.container);
    else if (this.currentTab === 'duels') this.renderDuels(this.container);
    else if (this.currentTab === 'trophies') this.renderTrophies(this.container);
  }

  private renderSceneHeader(bannerImg: string, title: string, subtitle: string): string {
    return `
      <div class="scene-banner" style="background-image:url('${bannerImg}')">
        <div class="scene-banner-scrim"></div>
        <div class="scene-banner-inner">
          <button class="btn-back-plaza" id="btn-back-plaza">← 返回美食街</button>
          <div class="scene-banner-copy">
            <h1>${title}</h1>
            <p>${subtitle}</p>
          </div>
        </div>
      </div>
    `;
  }

  private bindBackButton(root: HTMLElement): void {
    root.querySelector('#btn-back-plaza')?.addEventListener('click', () => this.setTab('plaza'));
  }

  private calcMissingMenuIngredients(): { itemId: string; qty: number }[] {
    const need: Record<string, number> = {};
    for (const rid of this.state.activeMenu) {
      const rec = RECIPE_MAP[rid];
      if (!rec) continue;
      for (const ing of rec.ingredients) {
        if (ing.optional) continue;
        need[ing.itemId] = Math.max(need[ing.itemId] || 0, ing.qty * 3);
      }
    }
    const list: { itemId: string; qty: number }[] = [];
    for (const [itemId, target] of Object.entries(need)) {
      const cur = countItemInState(this.state, itemId);
      if (cur < target) list.push({ itemId, qty: target - cur });
    }
    return list;
  }

  // ==========================================================================
  // HOME: 烟火美食街广场 (Sunny Illustrated Town Plaza Hub — ZERO Admin Sidebar!)
  // ==========================================================================
  private renderPlaza(root: HTMLElement): void {
    const ev = getTodayEvent(this.state);
    const chap = getChapterInfo(this.state);
    const strat = getActiveStrategyCard(this.state);
    const staff = ensureStaffState(this.state);
    const hiredCnt = Object.values(staff).filter((v) => v > 0).length;
    const readyQuestCnt = Object.keys(this.state.activeQuests).filter((id) =>
      isQuestReadyToComplete(this.state, id)
    ).length;
    const availLots = (this.state.dailyAuctionLots || []).filter(
      (l) => !l.bought && this.state.level >= l.unlockLevel
    ).length;
    const banquetReady =
      this.state.activeBanquet &&
      !this.state.activeBanquet.claimed &&
      this.state.activeBanquet.progress >= this.state.activeBanquet.requiredDishes;

    const missing = this.calcMissingMenuIngredients();
    const restockCost = missing.reduce((sum, m) => sum + getItemBuyPrice(this.state, m.itemId) * m.qty, 0);
    const forgiving = this.state.settings.forgivenessMode !== false;

    const menuStrip = this.state.activeMenu
      .map((id) => RECIPE_MAP[id])
      .filter(Boolean)
      .map((rec) => {
        const star = getDishStarLevel(this.state, rec.id);
        const effP = getDishEffectivePrice(this.state, rec.id);
        const ready = canCookRecipe(this.state, rec.id);
        return `
          <div class="plaza-menu-chip ${ready ? 'ok' : 'low'}">
            <img src="assets/food/dishes/${rec.id}.png" alt="${rec.name}" />
            <div>
              <div class="pmc-name">${rec.name}</div>
              <div class="pmc-meta">${'★'.repeat(star)} · ¥${effP} ${ready ? '' : '· 缺料'}</div>
            </div>
          </div>
        `;
      })
      .join('');

    root.innerHTML = `
      <div class="plaza-page">
        <!-- 1. Sunny Illustrated Hero Panorama Card -->
        <section class="plaza-hero" style="background-image:url('assets/art/hero_banner.jpg')">
          <div class="plaza-hero-scrim"></div>
          <div class="plaza-hero-content">
            <div class="plaza-hero-left">
              <div class="plaza-tag-row">
                <span class="sticker-pill gold">第 ${this.state.day} 天 · ${chap.name}</span>
                <span class="sticker-pill sky">${ev.icon} ${ev.title}</span>
                ${strat ? `<span class="sticker-pill mint">${strat.icon} ${strat.title}</span>` : ''}
              </div>
              <h1 class="plaza-title">${this.state.restaurantName}</h1>
              <p class="plaza-sub">${ev.desc}</p>
            </div>
            <div class="plaza-hero-cta">
              <button class="btn-juicy-coral btn-hero-open" id="plaza-start-service">
                <span class="bho-main">🔥 开启第 ${this.state.day} 天营业！</span>
                <span class="bho-sub">进入 3D 立体后厨 · 切配 · 颠勺 · 挤酱</span>
              </button>
              <div class="plaza-mini-tools">
                <button class="btn-juicy-cream btn-xs" id="plaza-toggle-forgive">${forgiving ? '🛡️ 轻松容错: 开' : '🔥 标准模式'}</button>
                <button class="btn-juicy-cream btn-xs" id="plaza-open-guide">📖 新手速查</button>
              </div>
            </div>
          </div>
        </section>

        <!-- 2. Today's Menu Quick Strip (1-tap restock!) -->
        <section class="cream-card plaza-menu-card">
          <div class="card-head-row">
            <div>
              <h2>🍽️ 今日供应招牌菜单（${this.state.activeMenu.length} 道在售）</h2>
              <p class="sub-copy">食客只会点菜单上的菜品，可前往「菜谱研发室」自由换菜或给招牌菜升星涨价！</p>
            </div>
            <div class="card-head-acts">
              ${
                missing.length > 0
                  ? `<button class="btn-juicy-gold btn-sm" id="plaza-restock-btn">🛒 一键补齐缺料 (¥${restockCost})</button>`
                  : `<span class="badge-mint">✔ 全部食材新鲜充足</span>`
              }
              <button class="btn-juicy-cream btn-sm" data-goto="cookbook">调整菜单 →</button>
            </div>
          </div>
          <div class="plaza-menu-strip">${menuStrip}</div>
        </section>

        <!-- 3. Six Gorgeous Illustrated Town Plaza Destination Cards! -->
        <div class="plaza-section-label">🗺️ 探索烟火美食街 · 全场景插画入口</div>
        <section class="plaza-dest-grid">
          <button class="dest-card" data-goto="market">
            <div class="dest-art" style="background-image:url('assets/art/banner_market.jpg')">
              ${banquetReady ? `<span class="dest-badge mint">🎉 私宴可领奖!</span>` : availLots > 0 ? `<span class="dest-badge coral">${availLots} 批产地特惠</span>` : ''}
            </div>
            <div class="dest-body">
              <h3>🧺 美食老街市集</h3>
              <p>抢购每日抄底食材、产地精选礼盒与高额 VIP 私宴合约</p>
            </div>
          </button>

          <button class="dest-card" data-goto="workshop">
            <div class="dest-art" style="background-image:url('assets/art/banner_upgrade.jpg')">
              <span class="dest-badge gold">12 装潢 · 28 厨具</span>
            </div>
            <div class="dest-body">
              <h3>🔨 装潢与厨具工坊</h3>
              <p>升级石窑/猛火灶/餐厅环境，打造闪亮传奇厨具与秘制工坊</p>
            </div>
          </button>

          <button class="dest-card" data-goto="friends">
            <div class="dest-art dest-art-portraits">
              <img src="assets/art/staff_barista.jpg" alt="小霖" />
              <img src="assets/art/staff_prep_chef.jpg" alt="阿诚" />
              <img src="assets/art/staff_wok_guard.jpg" alt="王师傅" />
              <img src="assets/art/staff_maitre_d.jpg" alt="苏菲" />
              ${readyQuestCnt > 0 ? `<span class="dest-badge mint">💛 ${readyQuestCnt} 份心愿达成!</span>` : `<span class="dest-badge sky">伙伴 ${hiredCnt}/4</span>`}
            </div>
            <div class="dest-body">
              <h3>👨‍🍳 伙伴招募与名厨羁绊</h3>
              <p>雇佣 4 位实干帮手自动打饮品/切菜/看火，与 4 位名厨喝茶涨好感</p>
            </div>
          </button>

          <button class="dest-card" data-goto="cookbook">
            <div class="dest-art" style="background-image:url('assets/art/banner_cookbook.jpg')">
              <span class="dest-badge coral">${this.state.unlockedRecipes.length} / 48 道菜谱</span>
            </div>
            <div class="dest-body">
              <h3>📖 美味菜谱研发室</h3>
              <p>解锁中华/美式/意式 48 道传世佳肴，1★~5★ 升星永久涨价</p>
            </div>
          </button>

          <button class="dest-card" data-goto="duels">
            <div class="dest-art" style="background-image:url('assets/art/banner_duel.jpg')">
              <span class="dest-badge gold">已击败 ${this.state.defeatedBosses.length}/6</span>
            </div>
            <div class="dest-body">
              <h3>🏆 厨王巅峰对决</h3>
              <p>登上聚光灯料理擂台，与六位传奇名厨正面飙分赢奖杯与重赏</p>
            </div>
          </button>

          <button class="dest-card" data-goto="trophies">
            <div class="dest-art" style="background-image:url('assets/art/scene_counter.jpg')">
              <span class="dest-badge mint">成就 ${this.state.unlockedAchievements.length}/${ACHIEVEMENTS.length}</span>
            </div>
            <div class="dest-body">
              <h3>🏅 厨艺成长与荣誉墙</h3>
              <p>查看 10 大厨艺熟练度、18 枚亮丽荣誉勋章与音效/存档设置</p>
            </div>
          </button>
        </section>
      </div>
    `;

    root.querySelector('#plaza-start-service')?.addEventListener('click', () => {
      audio.unlock();
      this.actions.onStartService();
    });
    root.querySelector('#plaza-open-guide')?.addEventListener('click', () => this.actions.onOpenGuide());
    root.querySelector('#plaza-toggle-forgive')?.addEventListener('click', () => {
      this.state.settings.forgivenessMode = this.state.settings.forgivenessMode === false ? true : false;
      saveGameToStorage(this.state);
      this.actions.onToast(
        this.state.settings.forgivenessMode
          ? '🛡️ 已开启轻松容错模式：顾客更耐心、不易焦糊！'
          : '🔥 已切换至标准主厨难度！',
        'info'
      );
      this.actions.onStateUpdated();
      this.render();
    });
    root.querySelector('#plaza-restock-btn')?.addEventListener('click', () => {
      if (this.state.money < restockCost) {
        audio.playError();
        this.actions.onToast(`金币不足，需要 ¥${restockCost}`, 'warn');
        return;
      }
      this.state.money -= restockCost;
      for (const m of missing) addItemToGrid(this.state.stash, m.itemId, m.qty, false, 100);
      saveGameToStorage(this.state);
      audio.playCoin(3);
      this.actions.onToast(`🛒 已一键补齐 ${missing.length} 种新鲜食材！`, 'good');
      this.actions.onStateUpdated();
      this.render();
    });
    root.querySelectorAll<HTMLElement>('[data-goto]').forEach((el) => {
      el.addEventListener('click', () => this.setTab(el.dataset.goto as HubTab));
    });
  }

  // ==========================================================================
  // PAGE 1: 🧺 美食老街市集 (Market Bargains + Origin Gift Boxes + Banquets + Pantry)
  // ==========================================================================
  private renderMarket(root: HTMLElement): void {
    const lots = this.state.dailyAuctionLots || [];
    const strat = getActiveStrategyCard(this.state);
    const disc = strat?.marketDiscount || 1;
    const bq = this.state.activeBanquet;

    let bodyHtml = '';
    if (this.marketSubTab === 'deals') {
      const lotsHtml = lots
        .map((lot) => {
          const locked = this.state.level < lot.unlockLevel;
          const finalPrice = Math.max(50, Math.round(lot.price * disc));
          return `
            <div class="cream-card lot-card ${locked || lot.bought ? 'is-dim' : ''}">
              <div class="lot-head">
                <div>
                  <h3>🎁 ${lot.channelName}</h3>
                  <div class="sub-copy">${lot.title}</div>
                </div>
                <span class="sticker-pill gold">⭐ 产地直供</span>
              </div>
              <div class="chip-wrap" style="margin:10px 0;">
                ${lot.items
                  .map((it) => {
                    const def = ITEMS[it.itemId];
                    return `<span class="item-pill"><img src="${getItemSvgIcon(def)}" /> ${def?.name} ×${it.qty}</span>`;
                  })
                  .join('')}
              </div>
              <div class="lot-foot">
                <strong class="price-tag">¥${finalPrice}</strong>
                ${
                  lot.bought
                    ? `<span class="badge-mint">✔ 今日已买</span>`
                    : locked
                    ? `<span class="badge-lock">🔒 需 Lv.${lot.unlockLevel}</span>`
                    : `<button class="btn-juicy-coral btn-sm" data-buy-lot="${lot.id}" ${this.state.money < finalPrice ? 'disabled' : ''}>🛍️ 买下礼盒</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      const tickerRows = Object.entries(this.state.priceModifiers)
        .map(([itemId, mult]) => {
          const def = ITEMS[itemId];
          if (!def) return '';
          const buyP = Math.max(2, Math.round(def.basePrice * mult * disc));
          const sellP = Math.max(2, Math.round(def.sellPrice * mult));
          const owned = countItemInState(this.state, itemId);
          const stock = this.state.dailyMarketStock?.[itemId] ?? 5;
          const pct = Math.round((mult - 1) * 100);
          const isDip = pct < 0;
          return `
            <div class="cream-card market-row">
              <img src="${getItemSvgIcon(def)}" class="mr-ico" />
              <div class="mr-info">
                <div class="mr-name">${def.name} <span class="trend-badge ${isDip ? 'dip' : 'up'}">${isDip ? `特惠 ${pct}%` : `热销 +${pct}%`}</span></div>
                <div class="sub-copy">市集价 ¥${buyP} · 回收 ¥${sellP} · 现有 ${owned} 份</div>
              </div>
              <div class="mr-acts">
                <button class="btn-juicy-mint btn-xs" data-mkt-buy="${itemId}" ${stock <= 0 || this.state.money < buyP ? 'disabled' : ''}>买1 (¥${buyP})</button>
                <button class="btn-juicy-cream btn-xs" data-mkt-sell="${itemId}" ${owned <= 0 ? 'disabled' : ''}>卖1 (+¥${sellP})</button>
              </div>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <h2 class="block-title">🎁 每日产地精选鲜货礼盒（买下即可完成名厨委托！）</h2>
        <div class="cards-grid-3">${lotsHtml}</div>
        <h2 class="block-title" style="margin-top:22px;">🥦 今日新鲜食材行情（低买囤货 · 高价卖出）</h2>
        <div class="cards-grid-2">${tickerRows}</div>
      `;
    } else if (this.marketSubTab === 'banquet') {
      bodyHtml = bq
        ? `
          <div class="cream-card banquet-hero ${bq.progress >= bq.requiredDishes ? 'is-ready' : ''}">
            <div>
              <span class="sticker-pill gold">📜 正在进行 · ${bq.client}</span>
              <h2 style="margin:6px 0;">${bq.title}</h2>
              <p class="sub-copy">营业中累计端出 <strong>${CUISINE_META[bq.cuisine].name}</strong>：<strong>${bq.progress} / ${bq.requiredDishes} 道</strong></p>
              <div class="joy-bar" style="max-width:360px;margin-top:8px;"><div style="width:${Math.min(100, Math.round((bq.progress / bq.requiredDishes) * 100))}%"></div></div>
            </div>
            <div class="bq-acts">
              <div class="price-tag">奖 ¥${bq.rewardMoney} + 声望 ${bq.rewardRep} + ${ITEMS[bq.rewardItemId]?.name}×${bq.rewardItemQty}</div>
              ${
                bq.progress >= bq.requiredDishes
                  ? `<button class="btn-juicy-mint btn-sm" id="btn-claim-banquet">🎉 交付私宴领赏！</button>`
                  : `<button class="btn-juicy-coral btn-sm" id="btn-go-cook-bq">🔥 去营业出餐</button>`
              }
            </div>
          </div>
        `
        : `
          <div class="cards-grid-3">
            ${BANQUET_TEMPLATES.map((t) => {
              const locked = this.state.day < t.minDay;
              const cMeta = CUISINE_META[t.cuisine];
              return `
                <div class="cream-card ${locked ? 'is-dim' : ''}">
                  <div class="lot-head">
                    <span class="cuisine-pill" style="background:${cMeta.color}">${cMeta.short}</span>
                    <span class="sub-copy">${t.client}</span>
                  </div>
                  <h3 style="margin:8px 0 4px;">${t.title}</h3>
                  <p class="sub-copy">目标：营业中端出 <strong>${t.requiredDishes} 道${cMeta.short}</strong></p>
                  <div class="reward-line">🎁 ¥${t.rewardMoney} · 声望 +${t.rewardRep} · ${ITEMS[t.rewardItemId]?.name}×${t.rewardItemQty}</div>
                  <div style="margin-top:10px;">
                    ${
                      locked
                        ? `<span class="badge-lock">第 ${t.minDay} 天开放</span>`
                        : `<button class="btn-juicy-gold btn-sm" style="width:100%" data-accept-bq="${t.id}">📜 接下私宴委托</button>`
                    }
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
    } else {
      // Clean Visual Pantry Inventory (ZERO Tarkov Tetris Grid Friction!)
      const counts: Record<string, number> = {};
      for (const c of [this.state.stash, this.state.secureBox]) {
        for (const inst of c.items) {
          counts[inst.itemId] = (counts[inst.itemId] || 0) + inst.qty;
        }
      }
      const entries = Object.entries(counts)
        .filter(([, q]) => q > 0)
        .sort((a, b) => (ITEMS[b[0]]?.basePrice || 0) - (ITEMS[a[0]]?.basePrice || 0));

      bodyHtml = `
        <div class="cream-card" style="margin-bottom:14px;">
          <div class="card-head-row">
            <div>
              <h3>🧺 我的自动保鲜食材库（共 ${entries.length} 种新鲜库存）</h3>
              <p class="sub-copy">所有买来的食材都会自动整齐收纳并保鲜，无需手动摆格子！多余食材也可随时一键变现。</p>
            </div>
          </div>
        </div>
        <div class="pantry-grid">
          ${entries
            .map(([id, qty]) => {
              const def = ITEMS[id];
              if (!def) return '';
              return `
                <div class="cream-card pantry-item">
                  <img src="${getItemSvgIcon(def)}" class="pi-ico" />
                  <div class="pi-name">${def.name}</div>
                  <div class="pi-qty">×${qty}</div>
                  <button class="btn-juicy-cream btn-xs" data-pantry-sell="${id}">卖1 (+¥${def.sellPrice})</button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/banner_market.jpg', '🧺 美食老街市集', '挑选每日特惠鲜果肉禽、产地精选礼盒与高额 VIP 私宴合约！')}
        <div class="joy-subtabs">
          <button class="joy-tab ${this.marketSubTab === 'deals' ? 'active' : ''}" data-mtab="deals">🎁 产地礼盒与特惠行情</button>
          <button class="joy-tab ${this.marketSubTab === 'banquet' ? 'active' : ''}" data-mtab="banquet">📜 VIP 私宴委托</button>
          <button class="joy-tab ${this.marketSubTab === 'pantry' ? 'active' : ''}" data-mtab="pantry">🧺 我的食材库</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    this.bindBackButton(root);
    root.querySelectorAll<HTMLButtonElement>('[data-mtab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.marketSubTab = b.dataset.mtab as 'deals' | 'banquet' | 'pantry';
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-buy-lot]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = purchaseAuctionLot(this.state, b.dataset.buyLot!);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-mkt-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.mktBuy!;
        const def = ITEMS[id];
        const mult = this.state.priceModifiers[id] ?? 1;
        const price = Math.max(2, Math.round(def.basePrice * mult * disc));
        const stock = this.state.dailyMarketStock?.[id] ?? 0;
        if (stock <= 0 || this.state.money < price) return;
        addItemToGrid(this.state.stash, id, 1, false, 100);
        this.state.money -= price;
        if (this.state.dailyMarketStock) this.state.dailyMarketStock[id] = stock - 1;
        saveGameToStorage(this.state);
        audio.playCoin(1);
        this.actions.onToast(`🧺 买入新鲜 ${def.name} ×1 (-¥${price})`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-mkt-sell],[data-pantry-sell]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.mktSell || b.dataset.pantrySell!;
        const def = ITEMS[id];
        const mult = this.state.priceModifiers[id] ?? 1;
        const sellP = Math.max(2, Math.round(def.sellPrice * mult));
        const ok = consumeItemFromState(this.state, id, 1);
        if (!ok.ok) return;
        this.state.money += sellP;
        saveGameToStorage(this.state);
        audio.playCoin(2);
        this.actions.onToast(`💰 售出 ${def.name} ×1 (+¥${sellP})`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-accept-bq]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = acceptBanquetContract(this.state, b.dataset.acceptBq!);
        if (res.ok) {
          audio.playDing();
          this.actions.onToast(res.msg, 'good');
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelector('#btn-claim-banquet')?.addEventListener('click', () => {
      const res = claimBanquetReward(this.state);
      if (res.ok) {
        audio.playQuestComplete();
        this.actions.onToast(res.msg, 'good');
        this.actions.onStateUpdated();
        this.render();
      }
    });
    root.querySelector('#btn-go-cook-bq')?.addEventListener('click', () => this.actions.onStartService());
  }

  // ==========================================================================
  // PAGE 2: 🔨 餐厅装潢与厨具工坊 (12 Restaurant Upgrades + 28 Cookware Mods + Crafts)
  // ==========================================================================
  private renderWorkshop(root: HTMLElement): void {
    let bodyHtml = '';

    if (this.workshopSubTab === 'decor') {
      bodyHtml = `
        <div class="cards-grid-3">
          ${HIDEOUT_MODULES.map((m) => {
            const curLv = this.state.hideout[m.id] || 0;
            const isMax = curLv >= m.maxLevel;
            const next = !isMax ? m.levels[curLv] : null;
            const canBuy = next && this.state.level >= next.reqPlayerLevel && this.state.money >= next.costMoney;
            return `
              <div class="cream-card ${isMax ? 'is-maxed' : ''}">
                <div class="lot-head">
                  <span class="big-ico">${m.icon}</span>
                  <div style="flex:1">
                    <h3>${m.name}</h3>
                    <div class="sub-copy">当前 Lv.${curLv} / ${m.maxLevel}</div>
                  </div>
                </div>
                <p class="sub-copy" style="margin:8px 0;">${m.desc}</p>
                ${
                  curLv > 0
                    ? `<div class="effect-pill">✨ 当前效果：${m.levels[curLv - 1].effectSummary}</div>`
                    : ''
                }
                ${
                  next
                    ? `
                      <div class="next-box">
                        <div><strong>下一级：${next.name}</strong></div>
                        <div class="sub-copy">${next.effectSummary}</div>
                        <div class="lot-foot" style="margin-top:8px;">
                          <strong class="price-tag">¥${next.costMoney}</strong>
                          <button class="btn-juicy-coral btn-xs" data-upg-mod="${m.id}" ${canBuy ? '' : 'disabled'}>
                            ${this.state.level < next.reqPlayerLevel ? `需 Lv.${next.reqPlayerLevel}` : '🔨 立即升级'}
                          </button>
                        </div>
                      </div>
                    `
                    : `<div class="badge-mint" style="margin-top:10px;text-align:center;">👑 已升级至满级！</div>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (this.workshopSubTab === 'cookware') {
      const types: { id: CookwareType; label: string; icon: string }[] = [
        { id: 'wok', label: '中式铁锅', icon: '🍳' },
        { id: 'knife', label: '主厨菜刀', icon: '🔪' },
        { id: 'spatula', label: '压烤铁铲', icon: '🍔' },
        { id: 'peel', label: '披萨石窑铲', icon: '🍕' },
      ];
      const bonus = getCookwareBonuses(this.state, this.selectedCookware);
      const mods = COOKWARE_MODS.filter((m) => m.cookware === this.selectedCookware);
      const slotNames: Record<ModSlot, string> = {
        body: '主体材质',
        handle: '手柄握持',
        attachment: '专属配件',
        coating: '表面涂层',
      };

      bodyHtml = `
        <div class="joy-subtabs" style="margin-bottom:14px;">
          ${types
            .map(
              (t) =>
                `<button class="joy-tab ${this.selectedCookware === t.id ? 'active' : ''}" data-cw-type="${t.id}">${t.icon} ${t.label}</button>`
            )
            .join('')}
        </div>

        <div class="cream-card" style="margin-bottom:14px;">
          <div class="card-head-row">
            <strong>✨ 当前厨具综合加成（实时改变 3D 厨房外观与手感！）</strong>
            <div class="chip-wrap">
              <span class="sticker-pill sky">速度 +${Math.round(bonus.speed)}%</span>
              <span class="sticker-pill mint">绿区 +${Math.round(bonus.sweetSpot)}%</span>
              <span class="sticker-pill gold">品质 +${Math.round(bonus.quality)}</span>
              <span class="sticker-pill coral">防焦 +${Math.round(bonus.burnResist)}%</span>
            </div>
          </div>
        </div>

        <div class="cards-grid-3">
          ${mods
            .map((mod) => {
              const owned = this.state.ownedMods.includes(mod.id);
              const eq = this.state.equippedMods[mod.cookware]?.[mod.slot] === mod.id;
              const statTags = Object.entries(mod.stats)
                .map(([k, v]) => `<span class="mini-tag">${k} +${v}</span>`)
                .join('');
              return `
                <div class="cream-card ${eq ? 'is-maxed' : ''}">
                  <div class="lot-head">
                    <span class="color-dot" style="background:${mod.visualColor}"></span>
                    <div style="flex:1">
                      <h3>${mod.name}</h3>
                      <div class="sub-copy">${slotNames[mod.slot]}</div>
                    </div>
                    ${eq ? `<span class="badge-mint">已装配</span>` : ''}
                  </div>
                  <p class="sub-copy" style="margin:6px 0;">${mod.desc}</p>
                  <div class="chip-wrap" style="margin-bottom:10px;">${statTags}</div>
                  <div class="lot-foot">
                    <strong class="price-tag">${owned ? '已拥有' : `¥${mod.price}`}</strong>
                    <button class="${eq ? 'btn-juicy-cream' : owned ? 'btn-juicy-mint' : 'btn-juicy-coral'} btn-xs"
                            data-buy-mod="${mod.id}" ${eq ? 'disabled' : ''}>
                      ${eq ? '✓ 使用中' : owned ? '装配使用' : '🛠️ 购入并装配'}
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="cards-grid-3">
          ${CRAFT_RECIPES.map((cr) => {
            const outDef = ITEMS[cr.outputItemId];
            const modLv = this.state.hideout[cr.moduleId] || 0;
            const unlocked = modLv >= cr.reqModuleLevel;
            const hasInputs = cr.inputs.every((i) => countItemInState(this.state, i.itemId) >= i.qty);
            return `
              <div class="cream-card ${unlocked ? '' : 'is-dim'}">
                <div class="lot-head">
                  <img src="${getItemSvgIcon(outDef)}" class="mr-ico" />
                  <div style="flex:1">
                    <h3>${cr.name}</h3>
                    <div class="sub-copy">产出：${outDef?.name} ×${cr.outputQty} · ${cr.durationShifts}天</div>
                  </div>
                </div>
                <p class="sub-copy" style="margin:8px 0;">${cr.desc}</p>
                <div class="chip-wrap" style="margin-bottom:10px;">
                  ${cr.inputs
                    .map((i) => {
                      const cur = countItemInState(this.state, i.itemId);
                      return `<span class="item-pill ${cur >= i.qty ? '' : 'miss'}">${ITEMS[i.itemId]?.name} ${cur}/${i.qty}</span>`;
                    })
                    .join('')}
                </div>
                <button class="btn-juicy-gold btn-sm" style="width:100%" data-start-craft="${cr.id}" ${unlocked && hasInputs ? '' : 'disabled'}>
                  ${!unlocked ? `🔒 需升级对应厨房设施至 Lv.${cr.reqModuleLevel}` : hasInputs ? '⚗️ 开始秘制熟成' : '食材不足（去市集买）'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/banner_upgrade.jpg', '🔨 餐厅装潢与厨具工坊', '把街边小店一步步升级为三星级梦幻厨房，打造顺手又炫酷的传奇厨具！')}
        <div class="joy-subtabs">
          <button class="joy-tab ${this.workshopSubTab === 'decor' ? 'active' : ''}" data-wtab="decor">🏠 餐厅装潢与设施 (12)</button>
          <button class="joy-tab ${this.workshopSubTab === 'cookware' ? 'active' : ''}" data-wtab="cookware">🛠️ 传奇厨具升级 (28)</button>
          <button class="joy-tab ${this.workshopSubTab === 'craft' ? 'active' : ''}" data-wtab="craft">⚗️ 秘制熟成工坊 (11)</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    this.bindBackButton(root);
    root.querySelectorAll<HTMLButtonElement>('[data-wtab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.workshopSubTab = b.dataset.wtab as 'decor' | 'cookware' | 'craft';
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-cw-type]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedCookware = b.dataset.cwType as CookwareType;
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-upg-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = upgradeHideoutModule(this.state, b.dataset.upgMod as HideoutModuleId);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-buy-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = buyAndEquipMod(this.state, b.dataset.buyMod!);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-start-craft]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = startHideoutCraft(this.state, b.dataset.startCraft!);
        if (res.ok) {
          audio.playDing();
          this.actions.onToast(res.msg, 'good');
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
  }

  // ==========================================================================
  // PAGE 3: 👨‍🍳 伙伴招募与名厨羁绊 (4 Illustrated Companions + 4 Mentors & Quests!)
  // ==========================================================================
  private renderFriends(root: HTMLElement): void {
    const staff = ensureStaffState(this.state);
    let bodyHtml = '';

    if (this.friendsSubTab === 'staff') {
      bodyHtml = `
        <div class="cards-grid-2">
          ${STAFF_ROSTER.map((s) => {
            const lv = staff[s.id] || 0;
            const isMax = lv >= s.maxLevel;
            const locked = this.state.day < s.unlockDay;
            const cost = getStaffNextCost(s.id, lv);
            const pct = Math.round((lv / s.maxLevel) * 100);
            return `
              <div class="cream-card companion-card ${lv > 0 ? 'is-maxed' : ''}">
                <img class="comp-portrait" src="${STAFF_PORTRAITS[s.id]}" alt="${s.name}" />
                <div class="comp-body">
                  <div class="lot-head">
                    <div>
                      <h3>${s.name}</h3>
                      <div class="sub-copy">${s.role}</div>
                    </div>
                    <span class="sticker-pill ${lv > 0 ? 'mint' : 'gold'}">${lv > 0 ? `Lv.${lv}/${s.maxLevel}` : '待招募'}</span>
                  </div>
                  <p class="sub-copy" style="margin:6px 0;">${s.bio}</p>
                  <div class="joy-bar" style="margin:6px 0;"><div style="width:${pct}%"></div></div>
                  <div class="effect-pill">${s.perkSummary(lv)}</div>
                  <div style="margin-top:10px;">
                    ${
                      isMax
                        ? `<span class="badge-mint">👑 已达满级王牌！</span>`
                        : locked
                        ? `<span class="badge-lock">🔒 第 ${s.unlockDay} 天开放</span>`
                        : `<button class="btn-juicy-coral btn-sm" data-hire-staff="${s.id}" ${this.state.money < cost ? 'disabled' : ''}>
                             ${lv === 0 ? `🤝 邀请入伙 (¥${cost})` : `⭐ 培训升至 Lv.${lv + 1} (¥${cost})`}
                           </button>`
                    }
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const mDef = TRADER_MAP[this.selectedMentor];
      const mState = this.state.traders[this.selectedMentor];
      const hearts = getTraderLL(this.state, this.selectedMentor);
      const hungOut = Boolean(mState.boughtToday.__hangout);
      const availQuests = getAvailableQuestsForTrader(this.state, this.selectedMentor);
      const activeQuests = Object.keys(this.state.activeQuests)
        .map((id) => QUESTS.find((q) => q.id === id))
        .filter((q): q is NonNullable<typeof q> => Boolean(q && q.traderId === this.selectedMentor));

      bodyHtml = `
        <div class="mentor-picker-row">
          ${TRADERS.map((t) => {
            const h = getTraderLL(this.state, t.id);
            const active = t.id === this.selectedMentor;
            return `
              <button class="mentor-pill-card ${active ? 'active' : ''}" data-pick-mentor="${t.id}">
                <img src="${MENTOR_PORTRAITS[t.id]}" alt="${t.name}" />
                <div>
                  <strong>${t.name}</strong>
                  <div class="hearts-row">${'❤️'.repeat(h)}${'🤍'.repeat(4 - h)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="cream-card mentor-spotlight">
          <img class="mentor-big-portrait" src="${MENTOR_PORTRAITS[this.selectedMentor]}" alt="${mDef.name}" />
          <div class="mentor-info">
            <div class="lot-head">
              <div>
                <h2>${mDef.name} · ${mDef.title}</h2>
                <div class="hearts-row" style="font-size:16px;">羁绊等级：${'❤️'.repeat(hearts)}${'🤍'.repeat(4 - hearts)}</div>
              </div>
              <button class="btn-juicy-gold btn-sm" id="btn-mentor-hangout" ${hungOut ? 'disabled' : ''}>
                ${hungOut ? '✓ 今日已喝茶畅谈' : '🍵 喝茶增进羁绊 (+赠礼)'}
              </button>
            </div>
            <p class="sub-copy" style="margin:8px 0;">${mDef.bio}</p>
          </div>
        </div>

        <h2 class="block-title" style="margin-top:18px;">💌 ${mDef.name} 的厨艺心愿委托</h2>
        <div class="cards-grid-2">
          ${activeQuests
            .map((q) => {
              const ready = isQuestReadyToComplete(this.state, q.id);
              const prog = this.state.activeQuests[q.id] || {};
              return `
                <div class="cream-card ${ready ? 'is-maxed' : ''}">
                  <div class="lot-head">
                    <h3>📌 ${q.title}</h3>
                    <span class="sticker-pill ${ready ? 'mint' : 'gold'}">${ready ? '可领奖!' : '进行中'}</span>
                  </div>
                  <p class="sub-copy" style="margin:6px 0;">${q.lore}</p>
                  <div class="q-objs">
                    ${q.objectives
                      .map((o) => {
                        const cur =
                          o.type === 'handover_item'
                            ? countItemInState(this.state, o.itemId || '')
                            : o.type === 'upgrade_hideout'
                            ? this.state.hideout[o.moduleId!] || 0
                            : o.type === 'earn_revenue'
                            ? this.state.stats.totalRevenue
                            : o.type === 'mod_cookware'
                            ? Math.max(0, this.state.ownedMods.length - 4)
                            : prog[o.id] || 0;
                        return `<div class="q-obj-row ${cur >= o.target ? 'done' : ''}">• ${o.label} (${Math.min(cur, o.target)}/${o.target})</div>`;
                      })
                      .join('')}
                  </div>
                  <div class="lot-foot" style="margin-top:10px;">
                    <span class="reward-line">🎁 ¥${q.rewards.money} · XP +${q.rewards.xp}</span>
                    <button class="btn-juicy-mint btn-xs" data-complete-q="${q.id}" ${ready ? '' : 'disabled'}>🎉 完成领奖</button>
                  </div>
                </div>
              `;
            })
            .join('')}
          ${availQuests
            .map(
              (q) => `
              <div class="cream-card">
                <div class="lot-head">
                  <h3>✨ ${q.title}</h3>
                  <span class="sticker-pill sky">新委托</span>
                </div>
                <p class="sub-copy" style="margin:6px 0;">${q.lore}</p>
                <div class="lot-foot" style="margin-top:10px;">
                  <span class="reward-line">🎁 ¥${q.rewards.money} · 羁绊提升</span>
                  <button class="btn-juicy-coral btn-xs" data-accept-q="${q.id}">接下委托</button>
                </div>
              </div>
            `
            )
            .join('')}
          ${activeQuests.length === 0 && availQuests.length === 0 ? `<div class="cream-card"><p class="sub-copy">🎉 你已完成当前阶段与 ${mDef.name} 的全部委托！继续营业升级解锁更多新心愿吧！</p></div>` : ''}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/hero_banner.jpg', '👨‍🍳 伙伴招募与名厨羁绊', '雇佣可爱的后厨伙伴自动帮忙，拜访美食街四位名厨喝茶涨羁绊、解锁秘方！')}
        <div class="joy-subtabs">
          <button class="joy-tab ${this.friendsSubTab === 'staff' ? 'active' : ''}" data-ftab="staff">✨ 后厨实干伙伴 (4)</button>
          <button class="joy-tab ${this.friendsSubTab === 'mentors' ? 'active' : ''}" data-ftab="mentors">💛 老街名厨羁绊与委托 (4)</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    this.bindBackButton(root);
    root.querySelectorAll<HTMLButtonElement>('[data-ftab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.friendsSubTab = b.dataset.ftab as 'staff' | 'mentors';
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-hire-staff]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = hireOrUpgradeStaff(this.state, b.dataset.hireStaff as StaffId);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-pick-mentor]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedMentor = b.dataset.pickMentor as TraderId;
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelector('#btn-mentor-hangout')?.addEventListener('click', () => {
      const res = hangoutWithMentor(this.state, this.selectedMentor);
      if (res.ok) {
        audio.playQuestComplete();
        this.actions.onToast(res.msg, 'good');
        this.actions.onStateUpdated();
        this.render();
      } else {
        audio.playError();
        this.actions.onToast(res.msg, 'warn');
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-accept-q]').forEach((b) => {
      b.addEventListener('click', () => {
        acceptQuest(this.state, b.dataset.acceptQ!);
        audio.playDing();
        this.actions.onToast('💌 已接下名厨心愿委托！', 'good');
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-complete-q]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = completeQuest(this.state, b.dataset.completeQ!);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
  }

  // ==========================================================================
  // PAGE 4: 📖 美味菜谱研发室 (48 Illustrated Dishes + Menu Toggle + 1★~5★ Upgrade!)
  // ==========================================================================
  private renderCookbook(root: HTMLElement): void {
    const filtered = RECIPES.filter((r) => this.cookbookFilter === 'all' || r.cuisine === this.cookbookFilter);

    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/banner_cookbook.jpg', '📖 美味菜谱研发室', `已解锁 ${this.state.unlockedRecipes.length} / 48 道中华 · 美式 · 意式手作佳肴！点击即可上下架菜单或研发升星！`)}
        <div class="joy-subtabs">
          <button class="joy-tab ${this.cookbookFilter === 'all' ? 'active' : ''}" data-cfilt="all">全部 (48)</button>
          <button class="joy-tab ${this.cookbookFilter === 'chinese' ? 'active' : ''}" data-cfilt="chinese">🏮 中华料理 (16)</button>
          <button class="joy-tab ${this.cookbookFilter === 'american' ? 'active' : ''}" data-cfilt="american">🍔 美式快餐 (16)</button>
          <button class="joy-tab ${this.cookbookFilter === 'italian' ? 'active' : ''}" data-cfilt="italian">🍕 意大利餐 (16)</button>
        </div>

        <div class="cards-grid-3">
          ${filtered
            .map((r) => {
              const unlocked = this.state.unlockedRecipes.includes(r.id);
              const inMenu = this.state.activeMenu.includes(r.id);
              const star = getDishStarLevel(this.state, r.id);
              const effPrice = getDishEffectivePrice(this.state, r.id);
              const upCost = getDishUpgradeCost(this.state, r.id);
              const cMeta = CUISINE_META[r.cuisine];
              const canUnlock = !unlocked && this.state.level >= r.unlockReqLevel && this.state.money >= r.unlockCost;
              return `
                <div class="cream-card dish-book-card ${unlocked ? '' : 'is-dim'} ${inMenu ? 'on-menu' : ''}">
                  <div class="lot-head">
                    <span class="cuisine-pill" style="background:${cMeta.color}">${cMeta.short} ${unlocked ? '★'.repeat(star) : `Lv.${r.unlockReqLevel}`}</span>
                    <strong class="price-tag">¥${unlocked ? effPrice : r.basePrice}</strong>
                  </div>
                  <div class="dbc-mid">
                    <img class="dbc-img" src="assets/food/dishes/${r.id}.png" alt="${r.name}" />
                    <div>
                      <h3>${r.name}</h3>
                      <p class="sub-copy">${r.desc}</p>
                    </div>
                  </div>
                  <div class="dbc-foot">
                    ${
                      unlocked
                        ? `
                          <button class="${inMenu ? 'btn-juicy-mint' : 'btn-juicy-cream'} btn-xs" data-toggle-menu="${r.id}">
                            ${inMenu ? '✓ 今日在售' : '+ 加入菜单'}
                          </button>
                          ${
                            star < 5
                              ? `<button class="btn-juicy-gold btn-xs" data-upgrade-dish="${r.id}" ${this.state.money < upCost ? 'disabled' : ''}>⭐ 升 ${star + 1}★ (¥${upCost})</button>`
                              : `<span class="badge-mint">👑 五星招牌</span>`
                          }
                        `
                        : `<button class="btn-juicy-coral btn-xs" style="width:100%" data-unlock-recipe="${r.id}" ${canUnlock ? '' : 'disabled'}>
                             📚 研发新菜 (¥${r.unlockCost} · 需Lv.${r.unlockReqLevel})
                           </button>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    this.bindBackButton(root);
    root.querySelectorAll<HTMLButtonElement>('[data-cfilt]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cookbookFilter = b.dataset.cfilt as 'all' | CuisineType;
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-toggle-menu]').forEach((b) => {
      b.addEventListener('click', () => {
        const rid = b.dataset.toggleMenu!;
        const idx = this.state.activeMenu.indexOf(rid);
        if (idx >= 0) {
          if (this.state.activeMenu.length <= 1) {
            this.actions.onToast('今日菜单至少保留 1 道招牌菜！', 'warn');
            return;
          }
          this.state.activeMenu.splice(idx, 1);
        } else {
          if (this.state.activeMenu.length >= 10) {
            this.actions.onToast('今日菜单最多同时供应 10 道菜！', 'warn');
            return;
          }
          this.state.activeMenu.push(rid);
        }
        saveGameToStorage(this.state);
        audio.playUiClick();
        this.render();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-unlock-recipe]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = buyRecipeUnlock(this.state, b.dataset.unlockRecipe!);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-upgrade-dish]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = upgradeDishMasteryStar(this.state, b.dataset.upgradeDish!);
        if (res.ok) {
          audio.playQuestComplete();
          this.actions.onToast(res.msg, 'good');
          this.actions.onStateUpdated();
          this.render();
        } else {
          audio.playError();
          this.actions.onToast(res.msg, 'warn');
        }
      });
    });
  }

  // ==========================================================================
  // PAGE 5: 🏆 厨王巅峰对决 (KuloNiku-style Illustrated Culinary Showdown Arena!)
  // ==========================================================================
  private renderDuels(root: HTMLElement): void {
    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/banner_duel.jpg', '🏆 厨王巅峰对决擂台', '向全城六位跨菜系传奇名厨发起正面厨艺对决！获胜赢取丰厚奖金、声望与稀有食材！')}
        <div class="cards-grid-2">
          ${BOSS_DUELS.map((b) => {
            const unlocked = this.state.day >= b.unlockDay;
            const defeated = this.state.defeatedBosses.includes(b.id);
            return `
              <div class="cream-card duel-card ${defeated ? 'is-maxed' : ''} ${!unlocked ? 'is-dim' : ''}">
                <div class="lot-head">
                  <div class="duel-avatar" style="background:${b.avatarColor}">👨‍🍳</div>
                  <div style="flex:1">
                    <h3>${b.name} ${defeated ? '👑' : ''}</h3>
                    <div class="sub-copy">${b.title} · 目标分 ${b.targetScore}</div>
                  </div>
                  <span class="sticker-pill ${defeated ? 'mint' : 'coral'}">${defeated ? '已夺冠' : `第${b.unlockDay}天`}</span>
                </div>
                <div class="duel-taunt">“${b.taunt}”</div>
                <div class="lot-foot">
                  <span class="reward-line">🏆 ¥${b.rewardMoney} + ${ITEMS[b.rewardItemId]?.name}</span>
                  ${
                    unlocked
                      ? `<button class="btn-juicy-coral btn-sm" data-boss-id="${b.id}">${defeated ? '⚔️ 再次切磋' : '🔥 登台应战！'}</button>`
                      : `<span class="badge-lock">🔒 第 ${b.unlockDay} 天开放</span>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    this.bindBackButton(root);
    root.querySelectorAll<HTMLButtonElement>('[data-boss-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const boss = BOSS_DUELS.find((b) => b.id === btn.dataset.bossId);
        if (boss) this.actions.onStartService(boss);
      });
    });
  }

  // ==========================================================================
  // PAGE 6: 🏅 厨艺成长、荣誉勋章与设置
  // ==========================================================================
  private renderTrophies(root: HTMLElement): void {
    root.innerHTML = `
      <div class="subpage-wrap">
        ${this.renderSceneHeader('assets/art/scene_counter.jpg', '🏅 厨艺成长与荣誉墙', `累计出品 ${this.state.stats.totalDishes} 道美味 · 完美出品 ${this.state.stats.totalPerfect} 道 · 最高 ${this.state.stats.highestCombo} 连击！`)}

        <h2 class="block-title">⭐ 十大实战厨艺熟练度（越做越精进 · 满级解锁大师印章）</h2>
        <div class="cards-grid-3">
          ${SKILLS.map((sk) => {
            const prog = this.state.skills[sk.id];
            const nextXp = xpForNextSkillLevel(prog.level);
            const pct = prog.level >= 51 ? 100 : Math.min(100, Math.round((prog.xp / nextXp) * 100));
            return `
              <div class="cream-card">
                <div class="lot-head">
                  <span class="big-ico">${sk.icon}</span>
                  <div style="flex:1">
                    <h3>${sk.name}</h3>
                    <div class="sub-copy" style="color:${sk.color};font-weight:800;">Lv.${prog.level} / 51</div>
                  </div>
                </div>
                <div class="joy-bar" style="margin:8px 0;"><div style="width:${pct}%;background:${sk.color}"></div></div>
                <p class="sub-copy">${sk.perLevelBonus}</p>
              </div>
            `;
          }).join('')}
        </div>

        <h2 class="block-title" style="margin-top:22px;">🏆 美食街荣誉勋章 (${this.state.unlockedAchievements.length} / ${ACHIEVEMENTS.length})</h2>
        <div class="cards-grid-3">
          ${ACHIEVEMENTS.map((a) => {
            const done = this.state.unlockedAchievements.includes(a.id);
            return `
              <div class="cream-card medal-card ${done ? 'is-maxed' : 'is-dim'}">
                <span class="medal-ico">${a.icon}</span>
                <div>
                  <h3>${a.title} ${done ? '✔' : ''}</h3>
                  <p class="sub-copy">${a.desc}</p>
                  <div class="reward-line">奖 ¥${a.rewardMoney} · XP +${a.rewardXp}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="cream-card" style="margin-top:22px;">
          <h3>⚙️ 音量与存档备份</h3>
          <div class="settings-joy-row">
            <label>🔊 音效 <input type="range" id="set-sfx" min="0" max="100" value="${Math.round(this.state.settings.sfxVolume * 100)}" /></label>
            <label>🎵 音乐 <input type="range" id="set-bgm" min="0" max="100" value="${Math.round(this.state.settings.bgmVolume * 100)}" /></label>
            <label><input type="checkbox" id="set-bgm-on" ${this.state.settings.bgmEnabled ? 'checked' : ''} /> 舒缓背景配乐</label>
          </div>
          <div class="chip-wrap" style="margin-top:12px;">
            <button class="btn-juicy-cream btn-sm" id="btn-export-save">📋 导出存档码</button>
            <button class="btn-juicy-cream btn-sm" id="btn-import-save">📥 导入存档码</button>
            <button class="btn-juicy-coral btn-sm" id="btn-reset-save">🗑️ 重置开新档</button>
          </div>
        </div>
      </div>
    `;

    this.bindBackButton(root);
    const syncAudio = () => {
      audio.setSettings(this.state.settings.sfxVolume, this.state.settings.bgmVolume, this.state.settings.bgmEnabled);
      saveGameToStorage(this.state);
    };
    root.querySelector<HTMLInputElement>('#set-sfx')?.addEventListener('input', (e) => {
      this.state.settings.sfxVolume = Number((e.target as HTMLInputElement).value) / 100;
      syncAudio();
    });
    root.querySelector<HTMLInputElement>('#set-bgm')?.addEventListener('input', (e) => {
      this.state.settings.bgmVolume = Number((e.target as HTMLInputElement).value) / 100;
      syncAudio();
    });
    root.querySelector<HTMLInputElement>('#set-bgm-on')?.addEventListener('change', (e) => {
      this.state.settings.bgmEnabled = (e.target as HTMLInputElement).checked;
      syncAudio();
    });
    root.querySelector('#btn-export-save')?.addEventListener('click', () => {
      const code = exportSaveCode(this.state);
      navigator.clipboard?.writeText(code).catch(() => {});
      window.prompt('以下是你的完整存档代码（已尝试复制）：', code);
    });
    root.querySelector('#btn-import-save')?.addEventListener('click', () => {
      const code = window.prompt('请粘贴之前导出的存档代码：');
      if (!code) return;
      const loaded = importSaveCode(code);
      if (!loaded) {
        this.actions.onToast('存档码格式无效！', 'warn');
        return;
      }
      this.actions.onImportState(loaded);
    });
    root.querySelector('#btn-reset-save')?.addEventListener('click', () => {
      if (window.confirm('确定要清除当前进度、重新开始第 1 天吗？')) this.actions.onResetGame();
    });
  }
}
