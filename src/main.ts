import { preloadAllFoodSprites } from './canvas/spriteBank';
import { ITEMS } from './data/ingredients';
import { SKILLS, STRATEGY_CARDS } from './data/progression';
import { RECIPES } from './data/recipes';
import { audio } from './engine/audio';
import { clearSavedGame, hasSavedGame, loadGameFromStorage, saveGameToStorage } from './engine/save';
import { applyStrategyCard, createInitialGameState, finishDayAndAdvance, xpForNextLevel } from './engine/state';
import { Kitchen3DEngine } from './kitchen3d/kitchen3DEngine';
import { render3DServiceHud } from './kitchen3d/serviceHud';
import { BossDuelDef, DaySettlement, GameState, SkillId, StationId } from './types';
import { HubUIController } from './ui/hubUI';

// ============================================================================
// 烟火食肆：大厨传奇 (Wok, Grill & Hearth) — Main Application Bootstrap
// ============================================================================

class GameApp {
  private root: HTMLElement;
  private state: GameState | null = null;
  private hubUI: HubUIController | null = null;
  private kitchenEngine: Kitchen3DEngine | null = null;
  private stationBadgeTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    preloadAllFoodSprites(RECIPES.map((r) => r.id));
    this.renderTitleScreen();
  }

  private toast(msg: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    let stack = document.getElementById('toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'toast-stack';
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = `toast-item toast-${tone}`;
    el.textContent = msg;
    stack.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('fade-out');
      window.setTimeout(() => el.remove(), 350);
    }, 3100);
  }

  // ==========================================================================
  // 1. Title Screen (Bespoke Illustrated Hero Banner)
  // ==========================================================================
  private renderTitleScreen(): void {
    this.cleanupActiveEngines();
    const hasSave = hasSavedGame();
    const previewSave = hasSave ? loadGameFromStorage() : null;

    this.root.innerHTML = `
      <div class="title-screen">
        <div class="title-bg" style="background-image:url('assets/art/hero_banner.jpg')"></div>
        <div class="title-scrim"></div>
        <div class="title-content">
          <div class="title-emblem">中餐烟火 · 美式炙烤 · 意式石窑</div>
          <h1 class="title-logo">烟火食肆：大厨传奇</h1>
          <p class="title-tagline">
            真正动手 3D 切配、颠勺起锅气、双面炙烤、按单添料与自由手挤酱汁的烹饪经营模拟 ——
            融合《逃离塔科夫》级深度成长（产地期货交易所、12大藏身处工坊、四大商人任务、28件厨具改装、10大熟练技能）与员工自动化养成！
          </p>

          <div class="title-highlights">
            <span>🔥 48 道中/美/意菜谱 + 五星招牌研发</span>
            <span>🏛️ 食材期货行情与六大产地拍卖</span>
            <span>👨‍🍳 4 位实干员工自动化帮手</span>
            <span>🛠️ 藏身处工坊 · 厨具改装 · 每日策略卡</span>
          </div>

          <div class="title-actions">
            ${
              previewSave
                ? `<button class="btn-hero-primary" id="btn-continue-game">
                     ▶️ 继续营业 · ${previewSave.restaurantName}
                     <small>第 ${previewSave.day} 天 · Lv.${previewSave.level} · ¥${previewSave.money} · ${'★'.repeat(previewSave.michelinStars)}${'☆'.repeat(3 - previewSave.michelinStars)}</small>
                   </button>`
                : ''
            }
            <button class="${previewSave ? 'btn-hero-secondary' : 'btn-hero-primary'}" id="btn-new-game">
              🍳 开启全新食神之旅
              <small>自带新手手把手教学 · 手机与电脑全适配</small>
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-continue-game')?.addEventListener('click', () => {
      audio.unlock();
      const loaded = loadGameFromStorage();
      if (loaded) {
        this.state = loaded;
        audio.setSettings(loaded.settings.sfxVolume, loaded.settings.bgmVolume, loaded.settings.bgmEnabled);
        this.enterHub();
      }
    });

    this.root.querySelector('#btn-new-game')?.addEventListener('click', () => {
      audio.unlock();
      if (hasSave && !window.confirm('已有本地进度，确认开启全新存档并覆盖旧进度吗？')) {
        return;
      }
      this.state = createInitialGameState('阿火主厨', '烟火食肆');
      saveGameToStorage(this.state);
      audio.setSettings(this.state.settings.sfxVolume, this.state.settings.bgmVolume, this.state.settings.bgmEnabled);
      this.enterHub();
      this.toast('欢迎入主「烟火食肆」！点「立即开门营业」跟着亮黄引导做菜，赚到利润后即可雇佣帮手、升星菜谱与扩建藏身处！', 'good');
    });
  }

  // ==========================================================================
  // 2. Clean Persistent Top HUD + Interactive Beginner Guide Modal
  // ==========================================================================
  private renderTopHud(inService = false): string {
    const s = this.state!;
    const nextXp = xpForNextLevel(s.level);
    const xpPct = Math.min(100, Math.round((s.xp / nextXp) * 100));
    const forgiving = s.settings.forgivenessMode !== false;
    return `
      <header class="top-hud ${inService ? 'in-service' : ''}">
        <div class="hud-brand">
          <span class="hud-title">🔥 ${s.restaurantName}</span>
          <span class="hud-day">第${s.day}天</span>
          <span class="hud-stars" title="米其林荣誉星级">${'★'.repeat(s.michelinStars)}${'☆'.repeat(3 - s.michelinStars)}</span>
        </div>
        <div class="hud-metrics">
          <div class="hud-pill level-pill hide-xs">
            <span>Lv.${s.level}</span>
            <div class="mini-xp"><div style="width:${xpPct}%"></div></div>
          </div>
          <div class="hud-pill money-pill">¥${s.money.toLocaleString()}</div>
          <div class="hud-pill rep-pill hide-sm">⭐${s.reputation}</div>
          <button class="btn-ghost btn-xs" id="hud-guide-btn" title="玩法教学与容错设置">❓ 引导</button>
          ${
            inService
              ? `
                <button class="btn-secondary btn-xs" id="btn-pause-shift">${this.kitchenEngine?.paused ? '▶️继续' : '⏸暂停'}</button>
                <button class="btn-danger btn-xs" id="btn-finish-shift">🔔打烊</button>
              `
              : `
                <button class="btn-ghost btn-xs" id="hud-mute-btn" title="开关音乐">${s.settings.bgmEnabled ? '🔊' : '🔇'}</button>
                <button class="btn-ghost btn-xs" id="hud-save-btn" title="保存进度">💾</button>
                <button class="btn-ghost btn-xs" id="hud-title-btn" title="返回封面">🏠</button>
              `
          }
          ${forgiving && !inService ? `<span class="forgive-dot hide-sm" title="轻松容错模式已开启">🛡️</span>` : ''}
        </div>
      </header>
    `;
  }

  private bindTopHudEvents(inService = false): void {
    const s = this.state!;
    this.root.querySelector('#hud-guide-btn')?.addEventListener('click', () => {
      this.openGuideModal();
    });
    if (inService) {
      this.root.querySelector('#btn-pause-shift')?.addEventListener('click', () => {
        this.kitchenEngine?.togglePause();
        this.updateTopHudOnly(true);
      });
      this.root.querySelector('#btn-finish-shift')?.addEventListener('click', () => {
        this.kitchenEngine?.endShiftEarly();
      });
    } else {
      this.root.querySelector('#hud-mute-btn')?.addEventListener('click', () => {
        s.settings.bgmEnabled = !s.settings.bgmEnabled;
        audio.setSettings(s.settings.sfxVolume, s.settings.bgmVolume, s.settings.bgmEnabled);
        saveGameToStorage(s);
        this.updateTopHudOnly(false);
      });
      this.root.querySelector('#hud-save-btn')?.addEventListener('click', () => {
        saveGameToStorage(s);
        audio.playDing();
        this.toast('已保存至本地浏览器存档！', 'good');
      });
      this.root.querySelector('#hud-title-btn')?.addEventListener('click', () => {
        saveGameToStorage(s);
        this.renderTitleScreen();
      });
    }
  }

  private updateTopHudOnly(inService = false): void {
    const curHud = this.root.querySelector('.top-hud');
    if (!curHud || !this.state) return;
    const temp = document.createElement('div');
    temp.innerHTML = this.renderTopHud(inService);
    curHud.replaceWith(temp.firstElementChild!);
    this.bindTopHudEvents(inService);
  }

  private openGuideModal(): void {
    const s = this.state;
    if (!s) return;
    const wasPaused = this.kitchenEngine?.paused ?? false;
    if (this.kitchenEngine && !wasPaused) {
      this.kitchenEngine.setPaused(true);
      this.updateTopHudOnly(true);
    }

    document.getElementById('guide-modal-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'guide-modal-overlay';
    overlay.className = 'guide-overlay';

    const renderModal = () => {
      const forgiving = s.settings.forgivenessMode !== false;
      const coachOn = s.settings.showTutorialHints;
      overlay.innerHTML = `
        <div class="guide-card">
          <div class="guide-head">
            <div>
              <h2>📖 新手速查与舒适设置</h2>
              <p class="muted-sm">电脑鼠标 / 手机触屏均已完整适配，随时可切换辅助模式</p>
            </div>
            <button class="guide-close-x" id="btn-close-guide">×</button>
          </div>

          <div class="guide-toggles">
            <label class="guide-toggle-row">
              <div>
                <strong>🎓 实时步骤引导</strong>
                <div class="muted-sm">做菜时顶部提示当前下一步并高亮对应按钮</div>
              </div>
              <button class="btn-xs ${coachOn ? 'btn-ok' : 'btn-secondary'}" id="toggle-coach-btn">${coachOn ? '✓ 已开启' : '已关闭'}</button>
            </label>
            <label class="guide-toggle-row">
              <div>
                <strong>🛡️ 轻松容错模式（推荐）</strong>
                <div class="muted-sm">顾客耐心更充足 · 灶台不易焦糊 · 加错料低扣分 · 支持一键补救/自动淋酱</div>
              </div>
              <button class="btn-xs ${forgiving ? 'btn-ok' : 'btn-secondary'}" id="toggle-forgive-btn">${forgiving ? '✓ 已开启' : '标准难度'}</button>
            </label>
          </div>

          <div class="guide-section-title">🍳 3D 后厨四步轻松出餐</div>
          <div class="guide-steps-grid">
            <div class="gs-box"><strong>1. 前厅接单 & 打饮品</strong><span>点小票「接单→做菜」；长按饮品拉杆到绿区松手，满杯即送给顾客赚小费。</span></div>
            <div class="gs-box"><strong>2. 3D 切配台</strong><span>轻点砧板或橙色按钮切配食材 / 擀面；切完点绿色「送往灶台」。</span></div>
            <div class="gs-box"><strong>3. 五灶烹调</strong><span>倒油/撒盐后点颠勺/翻面；火候条进<strong>绿色区</strong>立刻起锅；焦了可点「重做」。</span></div>
            <div class="gs-box"><strong>4. 按单添料 & 手挤酱</strong><span>按亮黄高亮依次加料；拿起酱瓶按住菜品滑动画线（手机也可点「自动淋酱」），最后摇铃出餐！</span></div>
          </div>

          <div class="guide-section-title">🏛️ 深度美食帝国成长循环</div>
          <p class="guide-loop-note">
            每天<strong>3D 营业赚钱</strong> → 打烊查看<strong>食客口碑热评</strong>并三选一抽取明日<strong>经营策略卡</strong> → 在<strong>👨‍🍳 员工帮手</strong>雇佣自动打饮品/切配/看火/拦逃单的得力伙计 → 在<strong>🏛️ 产地交易所</strong>低买高卖、竞拍金标珍品与承接私宴合约 → 在<strong>📖 三系菜谱</strong>给招牌菜升星涨价，持续建设<strong>12 大藏身处工坊</strong>、完成<strong>四大商人任务</strong>与<strong>28 件厨具改装</strong>，登顶米其林三星！
          </p>

          <button class="btn-primary" id="btn-close-guide-main" style="width:100%;margin-top:12px;">明白了，继续经营！</button>
        </div>
      `;

      const close = () => {
        overlay.remove();
        if (this.kitchenEngine && !wasPaused) {
          this.kitchenEngine.setPaused(false);
          this.updateTopHudOnly(true);
        }
        if (this.kitchenEngine) {
          const hud3d = this.root.querySelector<HTMLElement>('#kitchen-3d-hud');
          if (hud3d) render3DServiceHud(hud3d, this.kitchenEngine);
        }
      };

      overlay.querySelector('#btn-close-guide')?.addEventListener('click', close);
      overlay.querySelector('#btn-close-guide-main')?.addEventListener('click', close);
      overlay.querySelector('#toggle-coach-btn')?.addEventListener('click', () => {
        s.settings.showTutorialHints = !s.settings.showTutorialHints;
        saveGameToStorage(s);
        renderModal();
      });
      overlay.querySelector('#toggle-forgive-btn')?.addEventListener('click', () => {
        s.settings.forgivenessMode = s.settings.forgivenessMode === false ? true : false;
        saveGameToStorage(s);
        renderModal();
      });
    };

    renderModal();
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.querySelector<HTMLButtonElement>('#btn-close-guide')?.click();
      }
    });
    document.body.appendChild(overlay);
  }

  private enterHub(): void {
    this.cleanupActiveEngines();
    const s = this.state!;
    s.phase = 'hub';
    audio.setBgmMode('hub');

    this.root.innerHTML = `
      <div class="app-frame">
        ${this.renderTopHud()}
        <div id="hub-mount" class="hub-mount"></div>
      </div>
    `;
    this.bindTopHudEvents();

    const mount = this.root.querySelector<HTMLElement>('#hub-mount')!;
    this.hubUI = new HubUIController(mount, s, {
      onStartService: (boss) => this.enterService(boss),
      onOpenGuide: () => this.openGuideModal(),
      onStateUpdated: () => this.updateTopHudOnly(false),
      onToast: (m, t) => this.toast(m, t),
      onImportState: (newState) => {
        this.state = newState;
        saveGameToStorage(newState);
        this.enterHub();
        this.toast('存档导入成功！', 'good');
      },
      onResetGame: () => {
        clearSavedGame();
        this.state = createInitialGameState();
        saveGameToStorage(this.state);
        this.enterHub();
        this.toast('已重置开启全新存档！', 'info');
      },
    });
    this.hubUI.render();
  }

  // ==========================================================================
  // 3. Live 60fps True 3D Three.js Kitchen Service Screen (4 Gliding Stations!)
  // ==========================================================================
  private enterService(bossDuel?: BossDuelDef): void {
    this.cleanupActiveEngines();
    const s = this.state!;
    s.phase = 'service';

    this.root.innerHTML = `
      <div class="app-frame service-mode">
        ${this.renderTopHud(true)}
        <div class="service-stage">
          <div class="stage3d-viewport">
            <div id="kitchen-3d-mount" class="kitchen-3d-mount"></div>
            <div id="kitchen-3d-hud" class="kitchen-3d-hud"></div>
          </div>

          <div class="station-dock">
            <button class="station-btn active" data-station="counter">
              <span class="st-key">1</span>
              <span class="st-ico">🥤</span>
              <div class="st-text"><strong>前厅饮品</strong><small>接单 · 手打可乐 · 上菜</small></div>
              <span class="st-alert" id="alert-counter"></span>
            </button>
            <button class="station-btn" data-station="prep">
              <span class="st-key">2</span>
              <span class="st-ico">🔪</span>
              <div class="st-text"><strong>3D 切配</strong><small>切块 · 擀面 · 刷酱</small></div>
              <span class="st-alert" id="alert-prep"></span>
            </button>
            <button class="station-btn" data-station="heat">
              <span class="st-key">3</span>
              <span class="st-ico">🔥</span>
              <div class="st-text"><strong>五灶热厨</strong><small>炒锅 · 铁板 · 炸炉 · 石窑</small></div>
              <span class="st-alert" id="alert-heat"></span>
            </button>
            <button class="station-btn" data-station="assemble">
              <span class="st-key">4</span>
              <span class="st-ico">🧴</span>
              <div class="st-text"><strong>添料挤酱</strong><small>按单加料 · 3D手挤酱</small></div>
              <span class="st-alert" id="alert-assemble"></span>
            </button>
          </div>
        </div>
      </div>
    `;
    this.bindTopHudEvents(true);

    const mount3d = this.root.querySelector<HTMLElement>('#kitchen-3d-mount')!;
    const hud3d = this.root.querySelector<HTMLElement>('#kitchen-3d-hud')!;

    const syncStationButtons = () => {
      if (!this.kitchenEngine) return;
      const cur = this.kitchenEngine.currentStation;
      const alerts = this.kitchenEngine.getStationAlerts();
      this.root.querySelectorAll<HTMLButtonElement>('.station-btn').forEach((btn) => {
        const st = btn.dataset.station as StationId;
        btn.classList.toggle('active', st === cur);
        const badge = btn.querySelector('.st-alert');
        if (badge) {
          badge.textContent = alerts[st] || '';
          badge.classList.toggle('hot', alerts[st].includes('焦') || alerts[st].includes('逃'));
        }
      });
    };

    this.kitchenEngine = new Kitchen3DEngine(
      mount3d,
      s,
      {
        onHudSync: () => {
          if (!this.kitchenEngine) return;
          render3DServiceHud(hud3d, this.kitchenEngine);
          this.updateTopHudOnly(true);
          syncStationButtons();
        },
        onShiftComplete: (partial) => {
          const full = finishDayAndAdvance(s, partial);
          this.renderSettlementScreen(full);
        },
        onToast: (m, t) => this.toast(m, t),
      },
      bossDuel || null
    );
    this.kitchenEngine.start();
    render3DServiceHud(hud3d, this.kitchenEngine);
    syncStationButtons();

    this.root.querySelectorAll<HTMLButtonElement>('.station-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.kitchenEngine?.setStation(btn.dataset.station as StationId);
        syncStationButtons();
      });
    });
  }

  // ==========================================================================
  // 4. End-of-Day Settlement Ledger + Cooksta Reviews + PlateUp! Strategy Card Draft
  // ==========================================================================
  private renderSettlementScreen(s: DaySettlement): void {
    this.cleanupActiveEngines();
    const state = this.state!;

    const skillRows = Object.entries(s.skillGains)
      .map(([k, xp]) => {
        const def = SKILLS.find((x) => x.id === k);
        const cur = state.skills[k as SkillId];
        return `<span class="loot-chip" style="border-color:${def?.color}">${def?.icon} ${def?.name} Lv.${cur.level} (+${xp} XP)</span>`;
      })
      .join('');

    // Dynamic Dave-the-Diver / Cooksta style customer reviews based on real shift results!
    const perfRatio = s.dishesServed > 0 ? s.perfectDishes / s.dishesServed : 0;
    const avgStars = s.dishesServed === 0 ? 4.2 : Math.min(5.0, Number((4.0 + perfRatio * 0.8 + Math.min(0.2, s.maxCombo * 0.04) - s.failedOrders * 0.15).toFixed(1)));
    const reviews = [
      perfRatio >= 0.5
        ? `★★★★★ “主厨火候掌握太绝了！端上来还冒着热气，明天必须带朋友二刷！”`
        : s.dishesServed > 0
        ? `★★★★☆ “手打饮品配现做热菜很有烟火气，已经收藏进我的宝藏小店清单啦！”`
        : `★★★★☆ “刚开张环境很舒服，期待老板明天端出更多招牌硬菜！”`,
      s.maxCombo >= 3
        ? `★★★★★ “高峰期出餐像行云流水一样快，${s.maxCombo} 连击不停顿太稳了！”`
        : `★★★★☆ “能亲眼看到现切现炒和手挤酱汁，食材确实实在！”`,
    ];

    // Roll 3 unique PlateUp!-style Strategy Cards for tomorrow!
    const pool = [...STRATEGY_CARDS].sort(() => Math.random() - 0.5).slice(0, 3);
    const nextStarTarget = state.michelinStars === 0 ? 250 : state.michelinStars === 1 ? 600 : 1100;
    const starPct = Math.min(100, Math.round((state.reputation / nextStarTarget) * 100));

    this.root.innerHTML = `
      <div class="settlement-backdrop">
        <div class="settlement-card win">
          <div class="settle-kicker">第 ${s.day} 天打烊账本 · ${s.eventTitle}</div>
          <h1>🏮 今日营业圆满收官！</h1>

          ${
            s.bossResult
              ? `<div class="boss-result-banner ${s.bossResult.won ? 'won' : 'lost'}">
                  ${
                    s.bossResult.won
                      ? `🏆 踢馆胜利！你以 ${s.bossResult.playerScore} 分击败了「${s.bossResult.bossName}」(目标 ${s.bossResult.bossScore})，丰厚战利品已入库！`
                      : `⚔️ 惜败给「${s.bossResult.bossName}」(${s.bossResult.playerScore} / ${s.bossResult.bossScore})，强化厨具与雇佣帮手后再战！`
                  }
                </div>`
              : ''
          }

          <div class="settle-stats-grid">
            <div class="ss-box"><span>出餐总数 / 完美</span><strong>${s.dishesServed} 道 (${s.perfectDishes} 完美)</strong></div>
            <div class="ss-box"><span>最高连击</span><strong>🔥 ${s.maxCombo} 连击</strong></div>
            <div class="ss-box"><span>菜品与饮品营收</span><strong>+¥${s.grossRevenue + s.sideSales}</strong></div>
            <div class="ss-box"><span>顾客小费与赏金</span><strong>+¥${s.tipsEarned}</strong></div>
            <div class="ss-box"><span>食材与水电成本</span><strong style="color:#E06C5A">-¥${s.ingredientCost + s.upkeepCost}</strong></div>
            <div class="ss-box highlight"><span>今日净盈利</span><strong style="color:${s.netProfit >= 0 ? '#52E0A1' : '#FF6B57'}">${s.netProfit >= 0 ? '+' : ''}¥${s.netProfit}</strong></div>
          </div>

          <div class="review-feed-box">
            <div class="rf-head">
              <strong>💬 食客口碑热评（综合 ${avgStars} ★）</strong>
              <span class="muted-sm">米其林下一星进度：${state.reputation} / ${nextStarTarget} (${starPct}%)</span>
            </div>
            <div class="stat-track" style="margin:6px 0 8px;"><div class="stat-fill" style="width:${starPct}%;background:linear-gradient(90deg,#E88C30,#FFE066)"></div></div>
            ${reviews.map((r) => `<div class="rf-item">${r}</div>`).join('')}
          </div>

          <div class="settle-extra">
            <div>⭐ 店铺声望变化：<strong>${s.reputationDelta >= 0 ? '+' : ''}${s.reputationDelta}</strong> · 主厨经验 <strong>+${s.xpGained} XP</strong></div>
            ${s.criticScore !== undefined ? `<div style="color:#F0B63A">🎖️ 美食评论家暗访评分：<strong>${s.criticScore} 分！</strong></div>` : ''}
            ${skillRows ? `<div class="loot-chips" style="margin-top:6px;">${skillRows}</div>` : ''}
            ${
              s.craftsCompleted.length > 0
                ? `<div class="settle-box-note">⚗️ 藏身处工坊/采买车产出：${s.craftsCompleted.join('、')}</div>`
                : ''
            }
            ${
              s.greenhouseHarvest.length > 0
                ? `<div class="settle-box-note">🌿 温室自动丰收：${s.greenhouseHarvest.map((g) => `${ITEMS[g.itemId]?.name}×${g.qty}`).join('、')}</div>`
                : ''
            }
            ${
              s.questsReady.length > 0
                ? `<div class="settle-box-note good">📜 可交付商人任务：${s.questsReady.join('、')}</div>`
                : ''
            }
          </div>

          <div class="strat-draft-section">
            <div class="sd-head">🃏 选择一张明日经营策略卡（立即生效，开启第 ${state.day} 天！）</div>
            <div class="strat-draft-grid">
              ${pool
                .map(
                  (c) => `
                <button class="strat-card-btn" data-pick-strat="${c.id}" style="border-top:3px solid ${c.color}">
                  <div class="scb-top"><span>${c.icon} ${c.title}</span><small style="color:${c.color}">${c.tag}</small></div>
                  <p>${c.desc}</p>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-pick-strat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = applyStrategyCard(state, btn.dataset.pickStrat!);
        audio.playQuestComplete();
        this.enterHub();
        if (card) this.toast(`🃏 已启用明日策略卡「${card.title}」！`, 'good');
      });
    });
  }

  private cleanupActiveEngines(): void {
    if (this.hubUI) {
      this.hubUI.destroy();
      this.hubUI = null;
    }
    if (this.kitchenEngine) {
      this.kitchenEngine.destroy();
      this.kitchenEngine = null;
    }
    if (this.stationBadgeTimer !== null) {
      window.clearInterval(this.stationBadgeTimer);
      this.stationBadgeTimer = null;
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const mount = document.getElementById('app');
  if (mount) {
    new GameApp(mount);
  }
});
