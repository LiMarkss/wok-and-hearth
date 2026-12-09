import { getItemSvgIcon } from '../canvas/foodRenderer';
import { ITEMS, RARITY_COLORS, RARITY_LABELS } from '../data/ingredients';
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
import { renderStashWorkspace } from './stashUI';

export type HubTab =
  | 'dashboard'
  | 'exchange'
  | 'staff'
  | 'stash'
  | 'hideout'
  | 'traders'
  | 'modding'
  | 'cookbook'
  | 'skills';

export interface HubActions {
  onStartService: (boss?: BossDuelDef) => void;
  onOpenGuide: () => void;
  onStateUpdated: () => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void;
  onImportState: (newState: GameState) => void;
  onResetGame: () => void;
}

export class HubUIController {
  private container: HTMLElement;
  private state: GameState;
  private actions: HubActions;

  public currentTab: HubTab = 'dashboard';
  private selectedTrader: TraderId = 'chen';
  private traderSubTab: 'buy' | 'barter' | 'quests' = 'buy';
  private selectedCookware: CookwareType = 'wok';
  private cookbookFilter: 'all' | CuisineType = 'all';
  private hideoutSubTab: 'build' | 'craft' = 'build';
  private cleanupStash: (() => void) | null = null;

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
  }

  public destroy(): void {
    if (this.cleanupStash) {
      this.cleanupStash();
      this.cleanupStash = null;
    }
  }

  public render(): void {
    if (this.cleanupStash) {
      this.cleanupStash();
      this.cleanupStash = null;
    }

    const readyQuestCount = Object.keys(this.state.activeQuests).filter((id) =>
      isQuestReadyToComplete(this.state, id)
    ).length;

    ensureDailyExchangeInitialized(this.state);
    const staffState = ensureStaffState(this.state);
    const hiredCount = Object.values(staffState).filter((lv) => lv > 0).length;
    const availLots = (this.state.dailyAuctionLots || []).filter((l) => !l.bought && this.state.level >= l.unlockLevel).length;
    const banquetReady =
      this.state.activeBanquet &&
      !this.state.activeBanquet.claimed &&
      this.state.activeBanquet.progress >= this.state.activeBanquet.requiredDishes;

    const tabs: { id: HubTab; icon: string; label: string; badge?: string }[] = [
      { id: 'dashboard', icon: '🏮', label: '营业筹备' },
      { id: 'exchange', icon: '🏛️', label: '产地交易所', badge: banquetReady ? '领奖!' : availLots > 0 ? `${availLots}` : undefined },
      { id: 'staff', icon: '👨‍🍳', label: '员工帮手', badge: hiredCount > 0 ? `${hiredCount}/4` : '新' },
      { id: 'stash', icon: '📦', label: '格子冷库' },
      { id: 'hideout', icon: '🏗️', label: '藏身处工坊', badge: this.state.activeCrafts.length > 0 ? `${this.state.activeCrafts.length}` : undefined },
      { id: 'traders', icon: '🤝', label: '商人任务', badge: readyQuestCount > 0 ? `✔${readyQuestCount}` : undefined },
      { id: 'modding', icon: '🛠️', label: '厨具改装' },
      { id: 'cookbook', icon: '📖', label: '三系菜谱' },
      { id: 'skills', icon: '⭐', label: '技能成就' },
    ];

    this.container.innerHTML = `
      <div class="hub-shell">
        <aside class="hub-sidebar">
          <div class="chapter-pill">
            <div class="chapter-title">${getChapterInfo(this.state).name}</div>
            <div class="chapter-sub">声望 ${this.state.reputation} · ${'★'.repeat(this.state.michelinStars)}${'☆'.repeat(3 - this.state.michelinStars)}</div>
          </div>
          <nav class="hub-nav">
            ${tabs
              .map(
                (t) => `
              <button class="hub-nav-btn ${this.currentTab === t.id ? 'active' : ''}" data-tab="${t.id}">
                <span class="nav-ico">${t.icon}</span>
                <span class="nav-lbl">${t.label}</span>
                ${t.badge ? `<span class="nav-badge">${t.badge}</span>` : ''}
              </button>
            `
              )
              .join('')}
          </nav>
          <div class="sidebar-launch">
            <button class="btn-launch-service" id="sidebar-start-shift">
              <span>🔥 开启第 ${this.state.day} 天营业</span>
              <small>进入 60fps 四工位厨房</small>
            </button>
          </div>
        </aside>
        <main class="hub-content" id="hub-content-area"></main>
      </div>
    `;

    this.container.querySelectorAll<HTMLButtonElement>('.hub-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTab(btn.dataset.tab as HubTab);
      });
    });

    this.container.querySelector('#sidebar-start-shift')?.addEventListener('click', () => {
      audio.unlock();
      this.actions.onStartService();
    });

    const content = this.container.querySelector<HTMLElement>('#hub-content-area')!;
    if (this.currentTab === 'dashboard') this.renderDashboard(content);
    else if (this.currentTab === 'exchange') this.renderExchange(content);
    else if (this.currentTab === 'staff') this.renderStaff(content);
    else if (this.currentTab === 'stash') {
      this.cleanupStash = renderStashWorkspace(
        content,
        this.state,
        () => this.actions.onStateUpdated(),
        this.actions.onToast
      );
    } else if (this.currentTab === 'hideout') this.renderHideout(content);
    else if (this.currentTab === 'traders') this.renderTraders(content);
    else if (this.currentTab === 'modding') this.renderModding(content);
    else if (this.currentTab === 'cookbook') this.renderCookbook(content);
    else if (this.currentTab === 'skills') this.renderSkills(content);
  }

  // ==========================================================================
  // TAB 1: 营业筹备 (Dashboard + Menu Picker + Boss Duels + Scav Delivery Van)
  // ==========================================================================
  private renderDashboard(root: HTMLElement): void {
    const ev = getTodayEvent(this.state);
    const missingItems = this.calcMissingMenuIngredients();
    const restockCost = missingItems.reduce(
      (sum, m) => sum + getItemBuyPrice(this.state, m.itemId) * m.qty,
      0
    );

    const activeMenuCards = this.state.unlockedRecipes
      .map((id) => RECIPE_MAP[id])
      .filter(Boolean)
      .map((rec) => {
        const inMenu = this.state.activeMenu.includes(rec.id);
        const ready = canCookRecipe(this.state, rec.id);
        const cMeta = CUISINE_META[rec.cuisine];
        const star = getDishStarLevel(this.state, rec.id);
        const effPrice = getDishEffectivePrice(this.state, rec.id);
        return `
          <div class="menu-pick-card ${inMenu ? 'active' : ''}" data-recipe-toggle="${rec.id}">
            <div class="mpc-top">
              <span class="cuisine-dot" style="background:${cMeta.color}">${cMeta.short} · ${'★'.repeat(star)}</span>
              <span class="mpc-price">¥${effPrice}</span>
            </div>
            <div class="mpc-body-row">
              <img class="mpc-dish-thumb" src="assets/food/dishes/${rec.id}.png" alt="${rec.name}" />
              <div>
                <div class="mpc-name">${rec.name}</div>
                <div class="mpc-status ${ready ? 'ok' : 'low'}">
                  ${ready ? '✔ 原料充足' : '⚠️ 缺部分原料'} · ${inMenu ? '已上架' : '点击上架'}
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const secLv = this.state.hideout.security_counter;
    const scavHtml =
      secLv === 0
        ? `<div class="muted-sm">升级藏身处「前厅安防与冷链配送车」Lv.1 后解锁外派采买车（类似塔科夫 Scav 宝箱，次日自动带回稀有 FIR 食材与建站零件！）</div>`
        : this.state.scavBoxTimer > 0
        ? `<div class="scav-active">🚚 采买车正在全城寻宝中！还剩 <strong>${this.state.scavBoxTimer}</strong> 个营业日返程送货！</div>`
        : `<div class="scav-tiers">
            <button class="btn-secondary btn-sm" data-scav="local">本地早市车 (¥160 · 1天)</button>
            ${secLv >= 2 ? `<button class="btn-secondary btn-sm" data-scav="express">跨省冷链车 (¥480 · 1天)</button>` : ''}
            ${secLv >= 3 ? `<button class="btn-primary btn-sm" data-scav="vip">黑卡珍馐专车 (¥1200 · 2天)</button>` : ''}
           </div>`;

    const bossCards = BOSS_DUELS.map((b) => {
      const unlocked = this.state.day >= b.unlockDay;
      const defeated = this.state.defeatedBosses.includes(b.id);
      return `
        <div class="boss-card ${defeated ? 'defeated' : ''} ${!unlocked ? 'locked' : ''}">
          <div class="boss-head">
            <span class="boss-dot" style="background:${b.avatarColor}"></span>
            <div>
              <div class="boss-name">${b.name} ${defeated ? '👑 已击败' : ''}</div>
              <div class="muted-sm">${b.title} · 目标分 ${b.targetScore}</div>
            </div>
          </div>
          <p class="muted-sm">${b.taunt}</p>
          <div class="boss-foot">
            <span>奖 ¥${b.rewardMoney} + ${ITEMS[b.rewardItemId]?.name}</span>
            ${
              unlocked
                ? `<button class="btn-danger btn-sm" data-boss-id="${b.id}">${defeated ? '再次挑战' : '⚔️ 应战踢馆'}</button>`
                : `<span class="muted-sm">第 ${b.unlockDay} 天解锁</span>`
            }
          </div>
        </div>
      `;
    }).join('');

    const forgiving = this.state.settings.forgivenessMode !== false;
    const coachOn = this.state.settings.showTutorialHints;
    const activeStrat = getActiveStrategyCard(this.state);
    const stratBanner = activeStrat
      ? `<div class="strat-active-pill" style="border-color:${activeStrat.color}">
           <span>${activeStrat.icon} <strong>今日生效策略卡：${activeStrat.title}</strong> — ${activeStrat.desc}</span>
         </div>`
      : '';
    const beginnerCard =
      this.state.day <= 3 || coachOn
        ? `
          <div class="rookie-welcome-bar">
            <div class="rw-body">
              <div class="rw-title">🎓 新手轻松起步 · 第 ${this.state.day} 天建议</div>
              <p class="muted-sm">
                ${
                  this.state.day === 1
                    ? '原料已帮你备齐！建议直接点下方【🔥 立即开门营业】跟着亮黄引导做出第一道 3D 料理；赚到钱后即可招募员工帮手、在产地交易所低买高卖、升星招牌菜与扩建后厨！'
                    : '赚到营业利润后，去「👨‍🍳 员工帮手」雇佣自动打饮品/切配帮手，去「🏛️ 产地交易所」拍下原产地金标珍品与私宴合约，或在「📖 三系菜谱」给招牌菜升星涨价！'
                }
              </p>
            </div>
            <div class="rw-actions">
              <button class="btn-xs ${forgiving ? 'btn-ok' : 'btn-secondary'}" id="dash-toggle-forgive">${forgiving ? '🛡️ 容错模式: 开' : '🛡️ 容错模式: 关'}</button>
              <button class="btn-secondary btn-xs" id="dash-open-guide">📖 玩法速查</button>
            </div>
          </div>
        `
        : '';

    root.innerHTML = `
      <div class="dash-grid">
        ${beginnerCard}
        ${stratBanner}
        <div class="event-hero-card">
          <div class="event-icon">${ev.icon}</div>
          <div class="event-body">
            <div class="event-kicker">第 ${this.state.day} 天 · ${ev.tag}</div>
            <h2>${ev.title}</h2>
            <p>${ev.desc}</p>
          </div>
          <div class="event-cta">
            <button class="btn-primary btn-lg" id="dash-start-btn">🔥 立即开门营业</button>
            <button class="btn-secondary btn-sm" id="dash-goto-exchange">🏛️ 产地交易所 & 拍卖行</button>
            <button class="btn-secondary btn-sm" id="dash-goto-staff">👨‍🍳 雇佣/升级员工帮手</button>
          </div>
        </div>

        <section class="panel-box">
          <div class="panel-head">
            <div>
              <h3>📋 今日供应菜单（已选 ${this.state.activeMenu.length} / 10 道）</h3>
              <p class="muted-sm">点击卡片上下架菜品，顾客只会点已上架菜品！随时可一键补齐缺货基础原料。</p>
            </div>
            <div class="head-actions">
              ${
                missingItems.length > 0
                  ? `<button class="btn-primary btn-sm" id="btn-quick-restock">🛒 一键补货缺口 (¥${restockCost})</button>`
                  : `<span class="pill-ok">✔ 菜单原料齐备</span>`
              }
              <button class="btn-secondary btn-sm" id="btn-goto-cookbook">📖 研习更多菜谱 (${this.state.unlockedRecipes.length}/48)</button>
            </div>
          </div>
          <div class="menu-pick-grid">${activeMenuCards}</div>
        </section>

        <div class="dash-two-col">
          <section class="panel-box">
            <div class="panel-head"><h3>🚚 外派冷链采买车 (Scav Box)</h3></div>
            ${scavHtml}
          </section>
          <section class="panel-box">
            <div class="panel-head">
              <h3>📌 当前追踪商人任务 (${Object.keys(this.state.activeQuests).length})</h3>
              <button class="btn-ghost btn-sm" id="btn-goto-traders">前往交付 →</button>
            </div>
            <div class="mini-quest-list">
              ${
                Object.keys(this.state.activeQuests).length === 0
                  ? `<p class="muted-sm">暂无追踪中的任务，快去「商人任务」页面接取新委托！</p>`
                  : Object.keys(this.state.activeQuests)
                      .slice(0, 4)
                      .map((qid) => {
                        const q = QUESTS.find((x) => x.id === qid)!;
                        const ready = isQuestReadyToComplete(this.state, qid);
                        return `<div class="mini-q-row ${ready ? 'ready' : ''}">
                          <span><strong>[${TRADER_MAP[q.traderId].name}]</strong> ${q.title}</span>
                          <span>${ready ? '✨ 可交任务！' : '进行中'}</span>
                        </div>`;
                      })
                      .join('')
              }
            </div>
          </section>
        </div>

        <section class="panel-box">
          <div class="panel-head">
            <div>
              <h3>🏆 食神巅峰踢馆赛 (Boss Duels)</h3>
              <p class="muted-sm">与六位跨菜系传奇厨王限时同台飙分！获胜赢取巨额奖金、顶级原产地食材与终极任务进度。</p>
            </div>
          </div>
          <div class="boss-grid">${bossCards}</div>
        </section>
      </div>
    `;

    root.querySelector('#dash-start-btn')?.addEventListener('click', () => this.actions.onStartService());
    root.querySelector('#dash-goto-exchange')?.addEventListener('click', () => this.setTab('exchange'));
    root.querySelector('#dash-goto-staff')?.addEventListener('click', () => this.setTab('staff'));
    root.querySelector('#dash-open-guide')?.addEventListener('click', () => this.actions.onOpenGuide());
    root.querySelector('#dash-toggle-forgive')?.addEventListener('click', () => {
      this.state.settings.forgivenessMode = this.state.settings.forgivenessMode === false ? true : false;
      saveGameToStorage(this.state);
      this.actions.onToast(
        this.state.settings.forgivenessMode
          ? '🛡️ 已开启「轻松容错模式」：慢耐心、慢焦糊、低失误扣分！'
          : '🔥 已切换至标准主厨难度！',
        'info'
      );
      this.actions.onStateUpdated();
      this.render();
    });
    root.querySelector('#btn-goto-cookbook')?.addEventListener('click', () => this.setTab('cookbook'));
    root.querySelector('#btn-goto-traders')?.addEventListener('click', () => {
      this.traderSubTab = 'quests';
      this.setTab('traders');
    });

    root.querySelector('#btn-quick-restock')?.addEventListener('click', () => {
      if (this.state.money < restockCost) {
        audio.playError();
        this.actions.onToast(`资金不足，需要 ¥${restockCost}`, 'warn');
        return;
      }
      this.state.money -= restockCost;
      for (const m of missingItems) {
        addItemToGrid(this.state.stash, m.itemId, m.qty, false, 100);
      }
      saveGameToStorage(this.state);
      audio.playCoin(3);
      this.actions.onToast(`已一键采购补齐 ${missingItems.length} 种菜单紧缺原料！`, 'good');
      this.actions.onStateUpdated();
      this.render();
    });

    root.querySelectorAll<HTMLElement>('[data-recipe-toggle]').forEach((el) => {
      el.addEventListener('click', () => {
        const rid = el.dataset.recipeToggle!;
        const idx = this.state.activeMenu.indexOf(rid);
        if (idx >= 0) {
          if (this.state.activeMenu.length <= 1) {
            this.actions.onToast('今日菜单至少保留 1 道菜品！', 'warn');
            return;
          }
          this.state.activeMenu.splice(idx, 1);
        } else {
          if (this.state.activeMenu.length >= 10) {
            this.actions.onToast('今日菜单最多同时上架 10 道菜！', 'warn');
            return;
          }
          this.state.activeMenu.push(rid);
        }
        audio.playUiClick();
        saveGameToStorage(this.state);
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-scav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.dataset.scav as 'local' | 'express' | 'vip';
        const cost = tier === 'local' ? 160 : tier === 'express' ? 480 : 1200;
        const days = tier === 'vip' ? 2 : 1;
        if (this.state.money < cost) {
          audio.playError();
          this.actions.onToast(`资金不足（需要 ¥${cost}）`, 'warn');
          return;
        }
        this.state.money -= cost;
        this.state.scavBoxTier = tier;
        this.state.scavBoxTimer = days;
        saveGameToStorage(this.state);
        audio.playDing();
        this.actions.onToast(`🚚 冷链采买车已发车！${days} 个营业日后满载归来！`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-boss-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const boss = BOSS_DUELS.find((b) => b.id === btn.dataset.bossId);
        if (boss) this.actions.onStartService(boss);
      });
    });
  }

  private calcMissingMenuIngredients(): { itemId: string; qty: number }[] {
    const needed: Record<string, number> = {};
    for (const rid of this.state.activeMenu) {
      const rec = RECIPE_MAP[rid];
      if (!rec) continue;
      for (const req of rec.ingredients) {
        if (req.optional) continue;
        needed[req.itemId] = Math.max(needed[req.itemId] || 0, req.qty * 3);
      }
    }
    const list: { itemId: string; qty: number }[] = [];
    for (const [id, want] of Object.entries(needed)) {
      const have = countItemInState(this.state, id);
      if (have < want) list.push({ itemId: id, qty: want - have });
    }
    return list;
  }

  // ==========================================================================
  // TAB 2: 产地食材交易所 & 珍品拍卖行 & VIP 私宴合约 (Tarkov Flea Market!)
  // ==========================================================================
  private renderExchange(root: HTMLElement): void {
    ensureDailyExchangeInitialized(this.state);
    const lots = this.state.dailyAuctionLots || [];
    const strat = getActiveStrategyCard(this.state);
    const disc = strat?.marketDiscount || 1;
    const bq = this.state.activeBanquet;

    // 1. VIP Banquet Contract Panel
    const banquetHtml = bq
      ? `
        <div class="banquet-active-card ${bq.progress >= bq.requiredDishes ? 'ready' : ''}">
          <div>
            <div class="event-kicker">📜 进行中的 VIP 外烩私宴 · ${bq.client}</div>
            <h3>${bq.title}</h3>
            <p class="muted-sm">营业期间累计出餐 <strong>${CUISINE_META[bq.cuisine].name}</strong>：<strong>${bq.progress} / ${bq.requiredDishes} 道</strong></p>
            <div class="stat-track" style="margin-top:6px;max-width:340px;"><div class="stat-fill" style="width:${Math.min(100, Math.round((bq.progress / bq.requiredDishes) * 100))}%;background:#F2C14E"></div></div>
          </div>
          <div class="bq-right">
            <div class="muted-sm">酬金 ¥${bq.rewardMoney} · 声望 +${bq.rewardRep} · ${ITEMS[bq.rewardItemId]?.name}×${bq.rewardItemQty} (金标)</div>
            ${
              bq.progress >= bq.requiredDishes
                ? `<button class="btn-launch-inline" id="btn-claim-banquet">🎉 交付私宴领大奖</button>`
                : `<button class="btn-primary btn-sm" id="btn-go-cook-banquet">🔥 立即去营业做菜</button>`
            }
          </div>
        </div>
      `
      : `
        <div class="banquet-grid">
          ${BANQUET_TEMPLATES.map((t) => {
            const locked = this.state.day < t.minDay;
            return `
              <div class="banquet-offer ${locked ? 'locked' : ''}">
                <div class="bo-top">
                  <span class="cuisine-dot" style="background:${CUISINE_META[t.cuisine].color}">${CUISINE_META[t.cuisine].short}</span>
                  <strong>${t.title}</strong>
                </div>
                <div class="muted-sm">委托方：${t.client} · 需出餐 ${t.requiredDishes} 道${CUISINE_META[t.cuisine].short}</div>
                <div class="bo-rew">奖 ¥${t.rewardMoney} + 声望 ${t.rewardRep} + ${ITEMS[t.rewardItemId]?.name}×${t.rewardItemQty}</div>
                ${
                  locked
                    ? `<span class="pill-lock">第 ${t.minDay} 天开放</span>`
                    : `<button class="btn-secondary btn-xs" data-accept-bq="${t.id}">📜 接下私宴合约</button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;

    // 2. Live Commodity Price Ticker (Buy Low / Sell High Flea Market!)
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
          <div class="ticker-row ${isDip ? 'dip' : 'spike'}">
            <img src="${getItemSvgIcon(def)}" class="tk-ico" />
            <div class="tk-info">
              <div class="tk-name">${def.name} <span class="tk-trend ${isDip ? 'down' : 'up'}">${isDip ? `📉 抄底 ${pct}%` : `📈 紧缺 +${pct}%`}</span></div>
              <div class="muted-sm">进价 ¥${buyP} · 回收 ¥${sellP} · 现货 ${stock} · 仓库有 ${owned}</div>
            </div>
            <div class="tk-acts">
              <button class="btn-primary btn-xs" data-mkt-buy="${itemId}" ${stock <= 0 || this.state.money < buyP ? 'disabled' : ''}>买1 (¥${buyP})</button>
              <button class="btn-secondary btn-xs" data-mkt-sell="${itemId}" ${owned <= 0 ? 'disabled' : ''}>卖1 (+¥${sellP})</button>
            </div>
          </div>
        `;
      })
      .join('');

    // 3. 6 Global Origin-Certified Gold-Badge (FIR) Auction Channels
    const lotsHtml = lots
      .map((lot) => {
        const locked = this.state.level < lot.unlockLevel;
        const finalPrice = Math.max(50, Math.round(lot.price * disc));
        return `
          <div class="raid-map-card ${locked || lot.bought ? 'locked' : ''}" style="border-top:4px solid ${lot.accent}">
            <div class="rm-head">
              <div>
                <h3>${lot.channelName}</h3>
                <div class="muted-sm">${lot.title}</div>
              </div>
              <span class="pill-ok" style="font-size:11px;">⭐ 全金标 FIR</span>
            </div>
            <div class="rm-loot-row">
              <div class="muted-sm" style="margin-bottom:4px;">本批直采货箱清单（含藏身处零件与珍品）：</div>
              <div class="loot-chips">
                ${lot.items
                  .map((it) => {
                    const def = ITEMS[it.itemId];
                    return `<span class="loot-chip" style="border-color:${RARITY_COLORS[def?.rarity || 'common']}">${def?.name} ×${it.qty}</span>`;
                  })
                  .join('')}
              </div>
            </div>
            <div class="rm-foot">
              <strong>直采价 ¥${finalPrice}</strong>
              ${
                lot.bought
                  ? `<span class="pill-ok">✔ 今日已拍得</span>`
                  : locked
                  ? `<span class="pill-lock">🔒 需主厨 Lv.${lot.unlockLevel}</span>`
                  : `<button class="btn-primary btn-sm" data-buy-lot="${lot.id}" ${this.state.money < finalPrice ? 'disabled' : ''}>🏛️ 立即直采入库</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>🏛️ 食材期货交易所 & 产地直采拍卖行</h2>
          <p class="muted-sm">像塔科夫跳蚤市场一样低买高卖赚差价、拍下带「原产地金标(FIR)」的稀缺珍品与藏身处建造零件，并承接高额 VIP 私宴合约！</p>
        </div>
      </div>

      <section class="panel-box" style="margin-bottom:16px;">
        <div class="panel-head"><h3>📜 VIP 外烩私宴合约（营业顺手完成，狂赚声望与金标珍品）</h3></div>
        ${banquetHtml}
      </section>

      <section class="panel-box" style="margin-bottom:16px;">
        <div class="panel-head">
          <div>
            <h3>🏛️ 六大全球产地直采通道（每日刷新全金标 FIR 珍品箱）</h3>
            <p class="muted-sm">直采成交可推进商人任务、提升「食材鉴赏」技能，顶级珍品自动优先存入恒温保险柜防腐！</p>
          </div>
        </div>
        <div class="raid-map-grid">${lotsHtml}</div>
      </section>

      <section class="panel-box">
        <div class="panel-head">
          <div>
            <h3>📈 今日实时食材期货行情（逢低囤冷库 · 逢高抛售赚差价）</h3>
            <p class="muted-sm">每日开盘价格剧烈波动；冷库等级越高，囤货保鲜时间越长！</p>
          </div>
        </div>
        <div class="ticker-grid">${tickerRows}</div>
      </section>
    `;

    root.querySelector('#btn-claim-banquet')?.addEventListener('click', () => {
      const res = claimBanquetReward(this.state);
      if (res.ok) {
        audio.playQuestComplete();
        this.actions.onToast(res.msg, 'good');
        this.actions.onStateUpdated();
        this.render();
      }
    });
    root.querySelector('#btn-go-cook-banquet')?.addEventListener('click', () => this.actions.onStartService());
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
        const added = addItemToGrid(this.state.stash, id, 1, false, 100);
        if (added <= 0) {
          audio.playError();
          this.actions.onToast('冷库已满，请先整理或升级冷库！', 'warn');
          return;
        }
        this.state.money -= price;
        if (this.state.dailyMarketStock) this.state.dailyMarketStock[id] = stock - 1;
        saveGameToStorage(this.state);
        audio.playCoin(1);
        this.actions.onToast(`📉 抄底买入 ${def.name} ×1 (-¥${price})`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-mkt-sell]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.mktSell!;
        const def = ITEMS[id];
        const mult = this.state.priceModifiers[id] ?? 1;
        const sellP = Math.max(2, Math.round(def.sellPrice * mult));
        const ok = consumeItemFromState(this.state, id, 1);
        if (!ok.ok) return;
        this.state.money += sellP;
        saveGameToStorage(this.state);
        audio.playCoin(2);
        this.actions.onToast(`📈 行情抛售 ${def.name} ×1 (+¥${sellP})`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });
  }

  // ==========================================================================
  // TAB 3: 餐厅团队招募与自动化帮手 (Dave the Diver × PlateUp! 式养成!)
  // ==========================================================================
  private renderStaff(root: HTMLElement): void {
    const staff = ensureStaffState(this.state);
    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>👨‍🍳 餐厅核心团队与后厨自动化帮手</h2>
          <p class="muted-sm">雇佣并培养四位各怀绝技的餐厅伙伴，他们将在 3D 营业中实时为你自动打饮品、切配、看火颠勺与拦截逃单！</p>
        </div>
      </div>
      <div class="staff-grid">
        ${STAFF_ROSTER.map((s) => {
          const lv = staff[s.id] || 0;
          const isMax = lv >= s.maxLevel;
          const locked = this.state.day < s.unlockDay;
          const cost = getStaffNextCost(s.id, lv);
          const pct = Math.round((lv / s.maxLevel) * 100);
          return `
            <div class="staff-card ${lv > 0 ? 'hired' : ''}" style="border-top:4px solid ${s.color}">
              <div class="sc-head">
                <span class="sc-ico" style="background:${s.color}22;border-color:${s.color}">${s.icon}</span>
                <div style="flex:1">
                  <h3>${s.name}</h3>
                  <div class="muted-sm">${s.role}</div>
                </div>
                <span class="pill-ok">${lv > 0 ? `Lv.${lv}/${s.maxLevel}` : '待招募'}</span>
              </div>
              <p class="muted-sm" style="margin:8px 0;">${s.bio}</p>
              <div class="stat-track" style="margin:8px 0;"><div class="stat-fill" style="width:${pct}%;background:${s.color}"></div></div>
              <div class="sc-perk">${s.perkSummary(lv)}</div>
              <div class="sc-foot">
                ${
                  isMax
                    ? `<span class="pill-ok">👑 已达满级大师</span>`
                    : locked
                    ? `<span class="pill-lock">🔒 第 ${s.unlockDay} 天开放</span>`
                    : `<button class="btn-primary btn-sm" data-hire-staff="${s.id}" ${this.state.money < cost ? 'disabled' : ''}>
                         ${lv === 0 ? `🤝 聘请入职 (¥${cost})` : `⬆️ 培训升至 Lv.${lv + 1} (¥${cost})`}
                       </button>`
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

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
  }

  // ==========================================================================
  // TAB 4: 藏身处建设与工坊熟成合成 (12 Modules + 11 Crafts)
  // ==========================================================================
  private renderHideout(root: HTMLElement): void {
    const buildHtml = HIDEOUT_MODULES.map((m) => {
      const curLv = this.state.hideout[m.id] || 0;
      const isMax = curLv >= m.maxLevel;
      const next = !isMax ? m.levels[curLv] : null;
      const canAfford =
        next &&
        this.state.level >= next.reqPlayerLevel &&
        this.state.money >= next.costMoney &&
        next.reqItems.every((r) => countItemInState(this.state, r.itemId) >= r.qty);

      return `
        <div class="hideout-card ${isMax ? 'maxed' : ''}">
          <div class="hc-top">
            <span class="hc-ico">${m.icon}</span>
            <div style="flex:1">
              <div class="hc-title">${m.name}</div>
              <div class="hc-lv">当前等级：Lv.${curLv} / ${m.maxLevel} ${curLv > 0 ? `(${m.levels[curLv - 1].name})` : '(未建设)'}</div>
            </div>
          </div>
          <p class="muted-sm">${m.desc}</p>
          ${
            next
              ? `
            <div class="hc-next">
              <div class="hc-next-name">下一级：${next.name}</div>
              <div class="hc-effect">✨ ${next.effectSummary}</div>
              <div class="hc-reqs">
                <span class="req-chip ${this.state.level >= next.reqPlayerLevel ? 'ok' : 'bad'}">主厨 Lv.${next.reqPlayerLevel}</span>
                <span class="req-chip ${this.state.money >= next.costMoney ? 'ok' : 'bad'}">¥${next.costMoney}</span>
                ${next.reqItems
                  .map((r) => {
                    const have = countItemInState(this.state, r.itemId);
                    return `<span class="req-chip ${have >= r.qty ? 'ok' : 'bad'}">${ITEMS[r.itemId]?.name} ${have}/${r.qty}</span>`;
                  })
                  .join('')}
              </div>
              <button class="btn-primary btn-sm" data-upgrade-mod="${m.id}" ${canAfford ? '' : 'disabled'}>🏗️ 升级建造</button>
            </div>
          `
              : `<div class="pill-ok" style="margin-top:8px;">👑 已建设至最高传世形态！</div>`
          }
        </div>
      `;
    }).join('');

    const craftQueueHtml =
      this.state.activeCrafts.length === 0
        ? `<div class="muted-sm">当前加工队列空闲。选择下方熟成或香料配方投入生产，营业结算后自动产出带原产地金标(FIR)的珍贵成品！</div>`
        : this.state.activeCrafts
            .map((job) => {
              const def = CRAFT_RECIPES.find((c) => c.id === job.craftId);
              return `<div class="craft-job-row">
                <span>🧪 <strong>${def?.name}</strong></span>
                <span class="pill-amber">剩余 ${job.remainingShifts} 个营业日完成</span>
              </div>`;
            })
            .join('');

    const craftCards = CRAFT_RECIPES.map((c) => {
      const modLv = this.state.hideout[c.moduleId] || 0;
      const unlocked = modLv >= c.reqModuleLevel;
      const hasInputs = c.inputs.every((inp) => countItemInState(this.state, inp.itemId) >= inp.qty);
      return `
        <div class="craft-card ${!unlocked ? 'locked' : ''}">
          <div class="cc-head">
            <img src="${getItemSvgIcon(ITEMS[c.outputItemId])}" class="cc-icon" />
            <div>
              <div class="cc-title">${c.name}</div>
              <div class="muted-sm">⏱ 耗时 ${c.durationShifts} 天 · ${c.outputFir ? '⭐ 产出带FIR金标' : ''}</div>
            </div>
          </div>
          <p class="muted-sm">${c.desc}</p>
          <div class="hc-reqs">
            ${c.inputs
              .map((inp) => {
                const have = countItemInState(this.state, inp.itemId);
                return `<span class="req-chip ${have >= inp.qty ? 'ok' : 'bad'}">${ITEMS[inp.itemId]?.name} ${have}/${inp.qty}</span>`;
              })
              .join('')}
          </div>
          ${
            unlocked
              ? `<button class="btn-primary btn-sm" data-start-craft="${c.id}" ${hasInputs ? '' : 'disabled'}>⚗️ 投入工坊生产</button>`
              : `<span class="pill-lock">🔒 需要对应工坊 Lv.${c.reqModuleLevel}</span>`
          }
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>🏗️ 后厨藏身处与熟成工坊</h2>
          <p class="muted-sm">类似逃离塔科夫藏身处！升级 12 大硬件设施与自动化帮厨，并利用熟成窖/香料台自产顶级白松露黄油、老卤与干式熟成牛排！</p>
        </div>
        <div class="subtab-pills">
          <button class="subtab-btn ${this.hideoutSubTab === 'build' ? 'active' : ''}" data-hsub="build">🏗️ 设施建设 (12)</button>
          <button class="subtab-btn ${this.hideoutSubTab === 'craft' ? 'active' : ''}" data-hsub="craft">⚗️ 熟成与合成 (${this.state.activeCrafts.length}/4)</button>
        </div>
      </div>
      ${
        this.hideoutSubTab === 'build'
          ? `<div class="hideout-grid">${buildHtml}</div>`
          : `<div class="panel-box" style="margin-bottom:16px;"><h3>⏱ 当前工坊运行队列</h3>${craftQueueHtml}</div>
             <div class="craft-grid">${craftCards}</div>`
      }
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-hsub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.hideoutSubTab = b.dataset.hsub as 'build' | 'craft';
        audio.playUiClick();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-upgrade-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = upgradeHideoutModule(this.state, b.dataset.upgradeMod as HideoutModuleId);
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
  // TAB 5: 四大商人（采购进货 / 以物易物 / 委托任务链）
  // ==========================================================================
  private renderTraders(root: HTMLElement): void {
    const trader = TRADER_MAP[this.selectedTrader];
    const tState = this.state.traders[this.selectedTrader];
    const curLL = getTraderLL(this.state, this.selectedTrader);
    const nextLLReq = trader.llReqs.find((r) => r.ll === curLL + 1);

    const traderStrip = TRADERS.map((t) => {
      const ll = getTraderLL(this.state, t.id);
      const readyQ = Object.keys(this.state.activeQuests).some(
        (qid) => QUESTS.find((q) => q.id === qid)?.traderId === t.id && isQuestReadyToComplete(this.state, qid)
      );
      const availQ = getAvailableQuestsForTrader(this.state, t.id).length;
      return `
        <button class="trader-avatar-card ${this.selectedTrader === t.id ? 'active' : ''}" data-trader="${t.id}" style="--accent:${t.accent}">
          <img src="${t.portrait}" alt="${t.name}" class="trader-portrait-sm" />
          <div class="ta-info">
            <div class="ta-name">${t.name}</div>
            <div class="ta-ll">LL${ll} · 好感 ${this.state.traders[t.id].rep.toFixed(2)}</div>
            ${readyQ ? `<span class="ta-alert good">✨ 可交付任务</span>` : availQ > 0 ? `<span class="ta-alert">❗ 新任务</span>` : ''}
          </div>
        </button>
      `;
    }).join('');

    let bodyHtml = '';
    if (this.traderSubTab === 'buy') {
      bodyHtml = `
        <div class="trader-stock-grid">
          ${trader.stock
            .map((st) => {
              const def = ITEMS[st.itemId];
              if (!def) return '';
              const unlocked = curLL >= st.llReq;
              const bought = tState.boughtToday[st.itemId] || 0;
              const rem = Math.max(0, st.dailyLimit - bought);
              const price = getItemBuyPrice(this.state, st.itemId, trader.id);
              const have = countItemInState(this.state, st.itemId);
              return `
                <div class="stock-card ${!unlocked ? 'locked' : ''}" style="border-left:3px solid ${RARITY_COLORS[def.rarity]}">
                  <div class="sc-top">
                    <img src="${getItemSvgIcon(def)}" class="sc-icon" />
                    <div style="flex:1">
                      <div class="sc-name">${def.name}</div>
                      <div class="muted-sm">单价 <strong>¥${price}</strong> · 今日余 ${rem}/${st.dailyLimit} · 持有 ${have}</div>
                    </div>
                    <span class="ll-pill">LL${st.llReq}</span>
                  </div>
                  <div class="sc-actions">
                    ${
                      unlocked
                        ? `<button class="btn-secondary btn-xs" data-buy="${st.itemId}" data-qty="1" ${rem < 1 ? 'disabled' : ''}>买 ×1</button>
                           <button class="btn-primary btn-xs" data-buy="${st.itemId}" data-qty="5" ${rem < 5 ? 'disabled' : ''}>买 ×5 (¥${price * 5})</button>`
                        : `<span class="muted-sm">🔒 提升至 LL${st.llReq} 解锁</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (this.traderSubTab === 'barter') {
      bodyHtml = `
        <div class="barter-grid">
          ${trader.barters
            .map((b) => {
              const rew = ITEMS[b.rewardItemId];
              const unlocked = curLL >= b.llReq;
              const canDo =
                unlocked &&
                b.costItems.every((c) => countItemInState(this.state, c.itemId, c.firOnly) >= c.qty);
              return `
                <div class="barter-card ${!unlocked ? 'locked' : ''}">
                  <div class="bc-reward">
                    <img src="${getItemSvgIcon(rew)}" class="cc-icon" />
                    <div>
                      <div class="cc-title" style="color:${RARITY_COLORS[rew.rarity]}">${rew.name} ×${b.rewardQty}</div>
                      <div class="muted-sm">需要 LL${b.llReq} · 以物易物直接兑换稀缺硬货！</div>
                    </div>
                  </div>
                  <div class="hc-reqs">
                    ${b.costItems
                      .map((c) => {
                        const have = countItemInState(this.state, c.itemId, c.firOnly);
                        return `<span class="req-chip ${have >= c.qty ? 'ok' : 'bad'}">${ITEMS[c.itemId]?.name} ${have}/${c.qty}</span>`;
                      })
                      .join('')}
                  </div>
                  <button class="btn-primary btn-sm" data-barter="${b.id}" ${canDo ? '' : 'disabled'}>🔄 立即兑换</button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else {
      const avail = getAvailableQuestsForTrader(this.state, trader.id);
      const active = QUESTS.filter((q) => q.traderId === trader.id && this.state.activeQuests[q.id]);
      const done = QUESTS.filter((q) => q.traderId === trader.id && this.state.completedQuests.includes(q.id));

      const renderQuestCard = (q: typeof QUESTS[number], mode: 'avail' | 'active' | 'done') => {
        const prog = this.state.activeQuests[q.id] || {};
        const ready = mode === 'active' && isQuestReadyToComplete(this.state, q.id);
        return `
          <div class="quest-card ${ready ? 'ready' : ''} ${mode === 'done' ? 'done' : ''}">
            <div class="qc-head">
              <h4>${q.title}</h4>
              <span class="qc-status">${mode === 'done' ? '✔ 已完成' : ready ? '✨ 可交付领取奖励！' : mode === 'active' ? '进行中' : `可接取 (Lv.${q.minLevel})`}</span>
            </div>
            <p class="qc-lore">${q.lore}</p>
            <div class="qc-objs">
              ${q.objectives
                .map((obj) => {
                  let cur = prog[obj.id] || 0;
                  if (obj.type === 'handover_item' && obj.itemId) cur = countItemInState(this.state, obj.itemId, obj.firOnly);
                  else if (obj.type === 'upgrade_hideout' && obj.moduleId) cur = this.state.hideout[obj.moduleId] || 0;
                  else if (obj.type === 'mod_cookware') cur = Math.max(0, this.state.ownedMods.length - 4);
                  else if (obj.type === 'earn_revenue') cur = this.state.stats.totalRevenue;
                  else if (obj.type === 'defeat_boss' && obj.bossId) cur = this.state.defeatedBosses.includes(obj.bossId) ? 1 : 0;
                  const met = mode === 'done' || cur >= obj.target;
                  return `<div class="qc-obj ${met ? 'met' : ''}"><span>${met ? '☑' : '☐'} ${obj.label}</span><span>${Math.min(cur, obj.target)} / ${obj.target}</span></div>`;
                })
                .join('')}
            </div>
            <div class="qc-rewards">
              <span>奖励：¥${q.rewards.money} · XP +${q.rewards.xp} · 好感 +${q.rewards.rep}</span>
              ${(q.rewards.items || []).map((ri) => `<span class="loot-chip">${ITEMS[ri.itemId]?.name} ×${ri.qty}</span>`).join('')}
            </div>
            ${
              mode === 'avail'
                ? `<button class="btn-primary btn-sm" data-accept-quest="${q.id}">📜 接受委托</button>`
                : ready
                ? `<button class="btn-primary btn-sm" data-complete-quest="${q.id}">🎁 交付任务并领奖！</button>`
                : ''
            }
          </div>
        `;
      };

      bodyHtml = `
        <div class="quest-list">
          ${active.map((q) => renderQuestCard(q, 'active')).join('')}
          ${avail.map((q) => renderQuestCard(q, 'avail')).join('')}
          ${done.map((q) => renderQuestCard(q, 'done')).join('')}
          ${active.length + avail.length + done.length === 0 ? `<p class="muted-sm">提升主厨等级即可解锁更多商人专属任务线！</p>` : ''}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="trader-strip">${traderStrip}</div>
      <div class="trader-hero" style="border-left:4px solid ${trader.accent}">
        <img src="${trader.portrait}" alt="${trader.name}" class="trader-portrait-lg" />
        <div class="th-info">
          <div class="th-name-row">
            <h2>${trader.name}</h2>
            <span class="ll-badge">忠诚度 LL${curLL}</span>
          </div>
          <div class="muted-sm">${trader.title}</div>
          <p class="th-greeting">${trader.greeting}</p>
          <div class="th-metrics">
            <span>好感度：<strong>${tState.rep.toFixed(2)}</strong></span>
            <span>累计交易额：<strong>¥${tState.spent}</strong></span>
            ${
              nextLLReq
                ? `<span class="muted-sm">升至 LL${nextLLReq.ll} 需：主厨 Lv.${nextLLReq.playerLevel} · 好感 ${nextLLReq.rep} · 交易 ¥${nextLLReq.spend}</span>`
                : `<span style="color:#F0B63A">👑 已达成最高王冠忠诚度！</span>`
            }
          </div>
        </div>
      </div>

      <div class="subtab-pills" style="margin:14px 0;">
        <button class="subtab-btn ${this.traderSubTab === 'buy' ? 'active' : ''}" data-tsub="buy">🛒 食材与配件采购</button>
        <button class="subtab-btn ${this.traderSubTab === 'barter' ? 'active' : ''}" data-tsub="barter">🔄 以物易物 (Barter)</button>
        <button class="subtab-btn ${this.traderSubTab === 'quests' ? 'active' : ''}" data-tsub="quests">📜 商人委托任务链</button>
      </div>
      ${bodyHtml}
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-trader]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedTrader = b.dataset.trader as TraderId;
        audio.playUiClick();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-tsub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.traderSubTab = b.dataset.tsub as 'buy' | 'barter' | 'quests';
        audio.playUiClick();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const itemId = b.dataset.buy!;
        const qty = Number(b.dataset.qty);
        const stockEntry = trader.stock.find((s) => s.itemId === itemId);
        if (!stockEntry) return;
        const bought = tState.boughtToday[itemId] || 0;
        if (bought + qty > stockEntry.dailyLimit) {
          audio.playError();
          this.actions.onToast('已达今日限购数量！', 'warn');
          return;
        }
        const total = getItemBuyPrice(this.state, itemId, trader.id) * qty;
        if (this.state.money < total) {
          audio.playError();
          this.actions.onToast(`资金不足（需要 ¥${total}）`, 'warn');
          return;
        }
        const added = addItemToGrid(this.state.stash, itemId, qty, false, 100);
        if (added < qty) {
          // Roll back partial if stash completely full
          if (added > 0) consumeItemFromState(this.state, itemId, added, false);
          audio.playError();
          this.actions.onToast('冷库格子仓库空间不足！请先整理或升级冷库。', 'warn');
          return;
        }
        this.state.money -= total;
        tState.spent += total;
        tState.boughtToday[itemId] = bought + qty;
        saveGameToStorage(this.state);
        audio.playCoin(2);
        this.actions.onToast(`购入 ${ITEMS[itemId]?.name} ×${qty} (-¥${total})`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-barter]').forEach((b) => {
      b.addEventListener('click', () => {
        const offer = trader.barters.find((x) => x.id === b.dataset.barter);
        if (!offer) return;
        for (const c of offer.costItems) {
          if (countItemInState(this.state, c.itemId, c.firOnly) < c.qty) {
            audio.playError();
            this.actions.onToast('缺少兑换所需物资！', 'warn');
            return;
          }
        }
        for (const c of offer.costItems) consumeItemFromState(this.state, c.itemId, c.qty, c.firOnly);
        addItemToGrid(this.state.stash, offer.rewardItemId, offer.rewardQty, false, 100);
        tState.spent += (ITEMS[offer.rewardItemId]?.basePrice || 60) * offer.rewardQty;
        saveGameToStorage(this.state);
        audio.playRareLoot();
        this.actions.onToast(`以物易物成功！获得 ${ITEMS[offer.rewardItemId]?.name} ×${offer.rewardQty}`, 'good');
        this.actions.onStateUpdated();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-accept-quest]').forEach((b) => {
      b.addEventListener('click', () => {
        if (acceptQuest(this.state, b.dataset.acceptQuest!)) {
          audio.playDing();
          this.actions.onToast('已接取新商人委托任务！', 'good');
          this.render();
        }
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-complete-quest]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = completeQuest(this.state, b.dataset.completeQuest!);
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
  // TAB 6: 塔科夫枪匠式「厨具改装台」(Cookware Modding Workbench!)
  // ==========================================================================
  private renderModding(root: HTMLElement): void {
    const tools: { id: CookwareType; name: string; icon: string; desc: string }[] = [
      { id: 'wok', name: '主厨铁锅', icon: '🍳', desc: '影响中餐爆炒速度、颠勺锅气与防焦糊' },
      { id: 'knife', name: '主厨菜刀', icon: '🔪', desc: '影响所有备料切配刀工评分与精准容错' },
      { id: 'spatula', name: '炙烤铁铲', icon: '🍔', desc: '影响美式铁板压烤、牛排翻面与炸炉脆度' },
      { id: 'peel', name: '石窑披萨铲', icon: '🍕', desc: '影响意式披萨旋饼、窑烤均匀度与拉面揉制' },
    ];
    const slotNames: Record<ModSlot, string> = {
      body: '核心本体',
      handle: '人体工学手柄',
      attachment: '精密增压/平衡附件',
      coating: '开锅包浆/特制涂层',
    };

    const stats = getCookwareBonuses(this.state, this.selectedCookware);
    const wbLv = this.state.hideout.mod_workbench;
    const eq = this.state.equippedMods[this.selectedCookware] || {};

    const renderStatBar = (label: string, val: number, max: number, color: string) => `
      <div class="stat-bar-row">
        <span>${label}</span>
        <div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, (val / max) * 100)}%;background:${color}"></div></div>
        <strong>+${Math.round(val)}</strong>
      </div>
    `;

    const slotsHtml = (['body', 'handle', 'attachment', 'coating'] as ModSlot[])
      .map((slot) => {
        const mods = COOKWARE_MODS.filter((m) => m.cookware === this.selectedCookware && m.slot === slot);
        const curModId = eq[slot];
        return `
          <div class="mod-slot-box">
            <div class="ms-head">
              <h4>${slotNames[slot]}</h4>
              <span class="muted-sm">${curModId ? `已装：${MOD_MAP[curModId]?.name}` : '未安装配件'}</span>
            </div>
            <div class="mod-options">
              ${mods
                .map((m) => {
                  const owned = this.state.ownedMods.includes(m.id);
                  const equipped = curModId === m.id;
                  const unlocked = getTraderLL(this.state, m.traderId) >= m.llReq;
                  const statText = Object.entries(m.stats)
                    .map(([k, v]) => {
                      const lbl: Record<string, string> = {
                        speed: '速度',
                        sweetSpot: '黄金区',
                        burnResist: '防焦',
                        quality: '品质分',
                        tipMult: '小费',
                        tossPower: '手感',
                      };
                      return `${lbl[k] || k}+${v}`;
                    })
                    .join(' · ');
                  return `
                    <div class="mod-card ${equipped ? 'equipped' : ''}" style="border-left:3px solid ${RARITY_COLORS[m.rarity]}">
                      <div class="mc-top">
                        <strong>${m.name}</strong>
                        <span class="muted-sm">${RARITY_LABELS[m.rarity]}</span>
                      </div>
                      <div class="mc-stats">${statText}</div>
                      <p class="muted-sm">${m.desc}</p>
                      <div class="mc-foot">
                        <span>${TRADER_MAP[m.traderId].name} LL${m.llReq}</span>
                        ${
                          equipped
                            ? `<span class="pill-ok">✔ 已装配</span>`
                            : owned
                            ? `<button class="btn-secondary btn-xs" data-equip-mod="${m.id}">装配</button>`
                            : unlocked
                            ? `<button class="btn-primary btn-xs" data-equip-mod="${m.id}">购入装配 (¥${m.price})</button>`
                            : `<span class="pill-lock">🔒 需 LL${m.llReq}</span>`
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>🛠️ 匠人厨具改装工坊（塔科夫枪匠式自定义！）</h2>
          <p class="muted-sm">工坊等级 Lv.${wbLv}（全改装件属性增益 ×${wbLv === 0 ? '1.0' : wbLv === 1 ? '1.1' : wbLv === 2 ? '1.25' : '1.45'}）· 改装件的外观与手感会实时同步到 60fps 烹饪画面中！</p>
        </div>
      </div>

      <div class="tool-tabs">
        ${tools
          .map(
            (t) => `<button class="tool-tab-btn ${this.selectedCookware === t.id ? 'active' : ''}" data-tool="${t.id}">
              <span>${t.icon} ${t.name}</span>
              <small>${t.desc}</small>
            </button>`
          )
          .join('')}
      </div>

      <div class="mod-overview-box">
        <div class="mod-visual-badge" style="background:radial-gradient(circle, ${stats.bodyColor}, #191C19); border-color:${stats.accentColor}">
          <div style="font-size:46px;">${tools.find((t) => t.id === this.selectedCookware)?.icon}</div>
          <div class="muted-sm" style="margin-top:6px;">当前涂装实时生效</div>
        </div>
        <div class="mod-stat-bars">
          ${renderStatBar('烹调/切配速度', stats.speed, 90, '#4B96E8')}
          ${renderStatBar('黄金火候/刀工容错', stats.sweetSpot, 80, '#4DB87A')}
          ${renderStatBar('防焦糊抗性', stats.burnResist, 80, '#F0B63A')}
          ${renderStatBar('颠勺/旋饼手感', stats.tossPower, 80, '#E86A2B')}
          ${renderStatBar('额外美味品质分', stats.quality, 35, '#C678DD')}
        </div>
      </div>

      <div class="mod-slots-grid">${slotsHtml}</div>
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedCookware = b.dataset.tool as CookwareType;
        audio.playUiClick();
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-equip-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = buyAndEquipMod(this.state, b.dataset.equipMod!);
        if (res.ok) {
          audio.playRareLoot();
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
  // TAB 7: 48 道三系菜谱图鉴与研习
  // ==========================================================================
  private renderCookbook(root: HTMLElement): void {
    const filtered = RECIPES.filter((r) => this.cookbookFilter === 'all' || r.cuisine === this.cookbookFilter);

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>📖 中华 · 美式 · 意式 48 道传世菜谱图鉴</h2>
          <p class="muted-sm">已研习 ${this.state.unlockedRecipes.length} / ${RECIPES.length} 道 · 严选中华料理、美式快餐与意大利餐三大经典饮食文明。</p>
        </div>
        <div class="subtab-pills">
          <button class="subtab-btn ${this.cookbookFilter === 'all' ? 'active' : ''}" data-cfilt="all">全部 (48)</button>
          <button class="subtab-btn ${this.cookbookFilter === 'chinese' ? 'active' : ''}" data-cfilt="chinese">🏮 中华料理 (16)</button>
          <button class="subtab-btn ${this.cookbookFilter === 'american' ? 'active' : ''}" data-cfilt="american">🍔 美式快餐 (16)</button>
          <button class="subtab-btn ${this.cookbookFilter === 'italian' ? 'active' : ''}" data-cfilt="italian">🍕 意大利餐 (16)</button>
        </div>
      </div>

      <div class="cookbook-grid">
        ${filtered
          .map((r) => {
            const unlocked = this.state.unlockedRecipes.includes(r.id);
            const mast = this.state.recipeMastery[r.id];
            const star = getDishStarLevel(this.state, r.id);
            const effPrice = getDishEffectivePrice(this.state, r.id);
            const upCost = getDishUpgradeCost(this.state, r.id);
            const cMeta = CUISINE_META[r.cuisine];
            const reqTraderOk = !r.unlockTrader || getTraderLL(this.state, r.unlockTrader.traderId) >= r.unlockTrader.ll;
            const canUnlock = !unlocked && this.state.level >= r.unlockReqLevel && reqTraderOk && this.state.money >= r.unlockCost;
            return `
              <div class="recipe-card ${unlocked ? 'unlocked' : 'locked'}" style="border-top:3px solid ${cMeta.color}">
                <div class="rc-top">
                  <span class="cuisine-dot" style="background:${cMeta.color}">${cMeta.short} · T${r.tier} ${unlocked ? `· ${'★'.repeat(star)}` : ''}</span>
                  <strong class="rc-price">售价 ¥${unlocked ? effPrice : r.basePrice}</strong>
                </div>
                <div class="rc-header-row">
                  <img class="rc-dish-img" src="assets/food/dishes/${r.id}.png" alt="${r.name}" />
                  <div>
                    <h4>${r.name}</h4>
                    <div class="muted-sm">${r.enName}</div>
                  </div>
                </div>
                <p class="rc-desc">${r.desc}</p>
                <div class="hc-reqs">
                  ${r.ingredients
                    .map((ing) => `<span class="req-chip">${ITEMS[ing.itemId]?.name}${ing.optional ? '(选)' : `×${ing.qty}`}</span>`)
                    .join('')}
                </div>
                <div class="rc-foot">
                  ${
                    unlocked
                      ? `<div class="rc-mastery-row">
                           <span class="pill-ok">烹制 ${mast?.cooked || 0}次 · 最高 ${mast?.bestScore || '--'}分</span>
                           ${
                             star < 5
                               ? `<button class="btn-secondary btn-xs" data-upgrade-dish="${r.id}" ${this.state.money < upCost ? 'disabled' : ''}>⭐ 升至 ${star + 1}★ (¥${upCost})</button>`
                               : `<span class="pill-ok" style="color:#FFE066">👑 五星招牌</span>`
                           }
                         </div>`
                      : `<button class="btn-primary btn-xs" data-unlock-recipe="${r.id}" ${canUnlock ? '' : 'disabled'}>
                           📚 研习菜谱 (¥${r.unlockCost} · Lv.${r.unlockReqLevel}${r.unlockTrader ? ` · ${TRADER_MAP[r.unlockTrader.traderId].name}LL${r.unlockTrader.ll}` : ''})
                         </button>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-cfilt]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cookbookFilter = b.dataset.cfilt as 'all' | CuisineType;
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
  // TAB 8: 十大有机技能、成就殿堂与存档管理
  // ==========================================================================
  private renderSkills(root: HTMLElement): void {
    const skillsHtml = SKILLS.map((sk) => {
      const prog = this.state.skills[sk.id];
      const nextXp = xpForNextSkillLevel(prog.level);
      const pct = prog.level >= 51 ? 100 : Math.min(100, Math.round((prog.xp / nextXp) * 100));
      const elite = prog.level >= 51;
      return `
        <div class="skill-card ${elite ? 'elite' : ''}">
          <div class="sk-head">
            <span class="sk-ico">${sk.icon}</span>
            <div style="flex:1">
              <div class="sk-name">${sk.name} <small>${sk.subtitle}</small></div>
              <div class="sk-lv" style="color:${sk.color}">${elite ? '👑 ELITE Lv.51 精英满级' : `Lv.${prog.level} / 51`}</div>
            </div>
          </div>
          <div class="stat-track" style="margin:8px 0;"><div class="stat-fill" style="width:${pct}%;background:${sk.color}"></div></div>
          <p class="muted-sm">${sk.perLevelBonus}</p>
          <div class="sk-elite-box ${elite ? 'active' : ''}">
            <strong>${elite ? '✨ 已激活精英天赋' : '🔒 满级精英天赋'} · ${sk.elitePerkName}</strong>
            <div>${sk.elitePerkDesc}</div>
          </div>
        </div>
      `;
    }).join('');

    const achHtml = ACHIEVEMENTS.map((a) => {
      const done = this.state.unlockedAchievements.includes(a.id);
      return `
        <div class="ach-card ${done ? 'done' : ''}">
          <span class="ach-ico">${a.icon}</span>
          <div>
            <div class="ach-title">${a.title} ${done ? '✔' : ''}</div>
            <div class="muted-sm">${a.desc}</div>
            <div class="muted-sm" style="color:#E8B239">奖励 ¥${a.rewardMoney} + XP ${a.rewardXp}</div>
          </div>
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>⭐ 塔科夫式实战熟练度技能（10大技能 Lv.0–51）</h2>
          <p class="muted-sm">无需加点，每次切菜、颠勺、翻面、产地直采与建设藏身处都会真实锻炼对应技艺，满级解锁质变精英印章！</p>
        </div>
      </div>
      <div class="skills-grid">${skillsHtml}</div>

      <div class="section-head" style="margin-top:24px;">
        <div>
          <h2>🏆 米其林成就殿堂 (${this.state.unlockedAchievements.length} / ${ACHIEVEMENTS.length})</h2>
          <p class="muted-sm">累计出餐 ${this.state.stats.totalDishes} 道 · 完美料理 ${this.state.stats.totalPerfect} 道 · 最高连击 ${this.state.stats.highestCombo} · 产地直采 ${this.state.stats.successfulRaids} 次</p>
        </div>
      </div>
      <div class="ach-grid">${achHtml}</div>

      <div class="panel-box" style="margin-top:24px;">
        <h3>⚙️ 音效与本地存档管理</h3>
        <div class="settings-row">
          <label>音效音量 <input type="range" id="set-sfx" min="0" max="100" value="${Math.round(this.state.settings.sfxVolume * 100)}" /></label>
          <label>背景音乐 <input type="range" id="set-bgm" min="0" max="100" value="${Math.round(this.state.settings.bgmVolume * 100)}" /></label>
          <label><input type="checkbox" id="set-bgm-on" ${this.state.settings.bgmEnabled ? 'checked' : ''} /> 开启舒缓厨房配乐</label>
          <label><input type="checkbox" id="set-auto-coins" ${this.state.settings.autoCollectCoins ? 'checked' : ''} /> 自动拾取桌面小费金币</label>
        </div>
        <div class="save-actions" style="margin-top:12px;">
          <button class="btn-secondary btn-sm" id="btn-export-save">📋 导出存档码 (备份)</button>
          <button class="btn-secondary btn-sm" id="btn-import-save">📥 导入存档码</button>
          <button class="btn-danger btn-sm" id="btn-reset-save">🗑️ 重置开新档</button>
        </div>
      </div>
    `;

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
    root.querySelector<HTMLInputElement>('#set-auto-coins')?.addEventListener('change', (e) => {
      this.state.settings.autoCollectCoins = (e.target as HTMLInputElement).checked;
      saveGameToStorage(this.state);
    });

    root.querySelector('#btn-export-save')?.addEventListener('click', () => {
      const code = exportSaveCode(this.state);
      navigator.clipboard?.writeText(code).catch(() => {});
      window.prompt('以下是你的完整存档代码（已尝试复制到剪贴板），请妥善保存：', code);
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
      if (window.confirm('确定要清除当前进度、重新开始第 1 天吗？')) {
        this.actions.onResetGame();
      }
    });
  }
}
