import { getItemSvgIcon } from './canvas/foodRenderer';
import { RaidCanvasEngine, RaidCrate, RaidResult } from './canvas/raidEngine';
import { preloadAllFoodSprites } from './canvas/spriteBank';
import { ITEMS, RARITY_COLORS, RARITY_LABELS } from './data/ingredients';
import { SKILLS } from './data/progression';
import { RECIPES } from './data/recipes';
import { audio } from './engine/audio';
import { clearSavedGame, hasSavedGame, loadGameFromStorage, saveGameToStorage } from './engine/save';
import { createInitialGameState, finishDayAndAdvance, xpForNextLevel } from './engine/state';
import { Kitchen3DEngine } from './kitchen3d/kitchen3DEngine';
import { render3DServiceHud } from './kitchen3d/serviceHud';
import { BossDuelDef, DaySettlement, GameState, RaidMapDef, SkillId, StationId } from './types';
import { HubUIController } from './ui/hubUI';

// ============================================================================
// 烟火食肆：大厨传奇 (Wok, Grill & Hearth) — Main Application Bootstrap
// ============================================================================

class GameApp {
  private root: HTMLElement;
  private state: GameState | null = null;
  private hubUI: HubUIController | null = null;
  private kitchenEngine: Kitchen3DEngine | null = null;
  private raidEngine: RaidCanvasEngine | null = null;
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
            真正动手切配、颠勺起锅气、压烤叠汉堡、石窑转披萨的 60fps 烹饪模拟经营 ——
            融合《逃离塔科夫》级格子冷库、早市撤离远征、四大商人任务线、12 大藏身处建设与厨具枪匠改装！
          </p>

          <div class="title-highlights">
            <span>🔥 48 道中/美/意真实手作菜谱</span>
            <span>🎒 6 大凌晨早市撤离搜刮地图</span>
            <span>📦 2D 格子仓库与安全冷鲜箱</span>
            <span>🛠️ 28 件厨具改装件与 10 大实战技能</span>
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
      this.toast('欢迎入主「烟火食肆」！点右侧「立即开门营业」体验真实烹饪，或先去早市搜刮珍稀原料！', 'good');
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

          <div class="guide-section-title">🎒 塔科夫式成长循环（全内容保留）</div>
          <p class="guide-loop-note">
            每天<strong>打烊结算</strong>后可进入<strong>凌晨早市远征</strong>（触屏拖动或点击地面移动，靠近木箱自动搜刮，把顶级珍品塞进<strong>安全冷鲜箱</strong>永不丢失，走入右侧绿区撤离！）→ 回店在<strong>冷库整理</strong>、交付<strong>四大商人任务</strong>、建设<strong>12 大藏身处工坊</strong>与<strong>28 件厨具改装件</strong>，解锁全部 48 道中/美/意大菜！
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
      onStartRaid: (map) => this.enterRaid(map),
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
  // 4. Live 60fps Dawn Market Extraction Raid Screen!
  // ==========================================================================
  private enterRaid(map: RaidMapDef): void {
    this.cleanupActiveEngines();
    const s = this.state!;
    s.phase = 'raid';

    this.root.innerHTML = `
      <div class="app-frame raid-mode">
        ${this.renderTopHud()}
        <div class="raid-workspace">
          <div class="raid-canvas-col">
            <canvas id="raid-canvas" width="820" height="560"></canvas>
            <div class="raid-bottom-bar">
              <span>👆 <strong>触屏拖动/点按地面</strong>（或 WASD）移动 · 靠近摊位箱自动扫描 · 站入右侧绿色撤离点满载带回！</span>
              <button class="btn-danger btn-xs" id="btn-abort-raid">放弃本局（保安全箱）</button>
            </div>
          </div>

          <div class="raid-loot-col">
            <div class="tarkov-panel">
              <div class="tarkov-panel-head">
                <h3>🔍 当前货箱扫描</h3>
                <span class="muted-sm" id="crate-title-lbl">靠近任意货箱开始搜刮</span>
              </div>
              <div id="crate-loot-list" class="crate-loot-list">
                <div class="muted-sm" style="padding:18px;text-align:center;">移动到地图上的任意摊位木箱旁，自动开启塔科夫式逐件搜寻扫描！</div>
              </div>
            </div>

            <div class="tarkov-panel" style="margin-top:12px;">
              <div class="tarkov-panel-head">
                <h3>🎒 随身保温背包</h3>
                <span class="muted-sm" id="raid-bp-summary">撤离成功全部入库</span>
              </div>
              <div id="raid-bp-list" class="raid-bp-list"></div>
            </div>

            <div class="tarkov-panel" style="margin-top:12px;">
              <div class="tarkov-panel-head">
                <h3>🔒 安全冷鲜箱 (${s.secureBox.cols}×${s.secureBox.rows})</h3>
                <span class="muted-sm">永不丢失！</span>
              </div>
              <div id="raid-sec-list" class="raid-bp-list"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindTopHudEvents();

    const canvas = this.root.querySelector<HTMLCanvasElement>('#raid-canvas')!;
    const crateListEl = this.root.querySelector<HTMLElement>('#crate-loot-list')!;
    const crateTitleEl = this.root.querySelector<HTMLElement>('#crate-title-lbl')!;
    const bpListEl = this.root.querySelector<HTMLElement>('#raid-bp-list')!;
    const secListEl = this.root.querySelector<HTMLElement>('#raid-sec-list')!;

    const renderCratePanel = (crate: RaidCrate | null) => {
      if (!crate) {
        crateTitleEl.textContent = '靠近任意货箱开始搜刮';
        crateListEl.innerHTML = `<div class="muted-sm" style="padding:16px;text-align:center;">移动靠近摊位木箱开始逐件识别货品</div>`;
        return;
      }
      crateTitleEl.textContent = crate.label;
      crateListEl.innerHTML = crate.items
        .map((slot) => {
          if (slot.taken) return '';
          if (!slot.revealed) {
            return `<div class="loot-row scanning"><span>🔎 正在鉴别食材品质与产地…</span></div>`;
          }
          const def = ITEMS[slot.itemId];
          const rColor = RARITY_COLORS[def.rarity];
          return `
            <div class="loot-row" style="border-left:3px solid ${rColor}">
              <img src="${getItemSvgIcon(def)}" class="lr-icon" />
              <div class="lr-info">
                <div style="color:${rColor};font-weight:700;">${def.name} ×${slot.qty}</div>
                <div class="muted-sm">${RARITY_LABELS[def.rarity]} · 估价 ¥${def.basePrice * slot.qty} · ${def.w}×${def.h}格</div>
              </div>
              <div class="lr-btns">
                <button class="btn-primary btn-xs" data-take-bp="${slot.uid}">装背包</button>
                <button class="btn-secondary btn-xs" data-take-sec="${slot.uid}" title="存入安全箱永不丢失">🔒安全箱</button>
              </div>
            </div>
          `;
        })
        .join('') || `<div class="muted-sm" style="padding:16px;text-align:center;">📦 此货箱已搜刮一空！</div>`;

      crateListEl.querySelectorAll<HTMLButtonElement>('[data-take-bp]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ok = this.raidEngine?.takeLootItem(crate, btn.dataset.takeBp!, false);
          if (!ok) this.toast('保温背包空间已满！可丢弃低价物品腾出格子。', 'warn');
        });
      });
      crateListEl.querySelectorAll<HTMLButtonElement>('[data-take-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ok = this.raidEngine?.takeLootItem(crate, btn.dataset.takeSec!, true);
          if (!ok) this.toast('安全冷鲜箱空间已满！', 'warn');
        });
      });
    };

    const renderBackpackPanels = () => {
      if (!this.raidEngine) return;
      const bp = this.raidEngine.backpack;
      bpListEl.innerHTML =
        bp.items.length === 0
          ? `<div class="muted-sm">背包空空如也</div>`
          : bp.items
              .map((inst) => {
                const def = ITEMS[inst.itemId];
                return `<div class="bp-chip" style="border-color:${RARITY_COLORS[def.rarity]}">
                  <span>${def.name} ×${inst.qty}</span>
                  <button class="chip-drop" data-drop-bp="${inst.uid}" title="丢弃腾格子">×</button>
                </div>`;
              })
              .join('');

      bpListEl.querySelectorAll<HTMLButtonElement>('[data-drop-bp]').forEach((b) => {
        b.addEventListener('click', () => this.raidEngine?.dropBackpackItem(b.dataset.dropBp!));
      });

      secListEl.innerHTML =
        s.secureBox.items.length === 0
          ? `<div class="muted-sm">安全箱有空位，快把松露/工具箱塞进来！</div>`
          : s.secureBox.items
              .map((inst) => {
                const def = ITEMS[inst.itemId];
                return `<div class="bp-chip secure" style="border-color:${RARITY_COLORS[def.rarity]}">🔒 ${def.name} ×${inst.qty}</div>`;
              })
              .join('');
    };

    this.raidEngine = new RaidCanvasEngine(canvas, s, map, {
      onCrateSelected: renderCratePanel,
      onBackpackUpdated: renderBackpackPanels,
      onRaidEnded: (result) => this.renderRaidResultModal(result),
    });
    renderBackpackPanels();
    this.raidEngine.start();

    this.root.querySelector('#btn-abort-raid')?.addEventListener('click', () => {
      this.raidEngine?.abortRaidNow();
    });
  }

  private renderRaidResultModal(res: RaidResult): void {
    this.cleanupActiveEngines();
    saveGameToStorage(this.state!);

    this.root.innerHTML = `
      <div class="settlement-backdrop">
        <div class="settlement-card ${res.extracted ? 'win' : 'mia'}">
          <div class="settle-kicker">${res.extracted ? '🚚 SUCCESSFUL EXTRACTION' : '⏱ MISSING IN ACTION'}</div>
          <h1>${res.extracted ? `✨ 满载撤离 · ${res.mapName}` : `⚠️ 错失撤离货车 · ${res.mapName}`}</h1>
          <p class="muted-sm">
            ${
              res.extracted
                ? '所有带出物资已自动打上「原产地金标(FIR)」并存入冷库仓库！'
                : '早市收摊错过装车时间，普通背包物资遗憾遗落，但安全冷鲜箱内的珍品完好无损！'
            }
          </p>

          <div class="settle-stats-grid">
            <div class="ss-box"><span>带回物资总估值</span><strong>¥${res.totalValue}</strong></div>
            <div class="ss-box"><span>获得主厨经验</span><strong>+${res.xpGained} XP</strong></div>
            <div class="ss-box"><span>入库货品件数</span><strong>${res.lootedItems.length} 项</strong></div>
          </div>

          <div class="settle-loot-list">
            ${
              res.lootedItems.length === 0
                ? `<div class="muted-sm">本次空手而归。</div>`
                : res.lootedItems
                    .map((l) => {
                      const def = ITEMS[l.itemId];
                      return `<span class="loot-chip" style="border-color:${RARITY_COLORS[def?.rarity || 'common']}">
                        ${l.inSecure ? '🔒' : '⭐'} ${def?.name} ×${l.qty}
                      </span>`;
                    })
                    .join('')
            }
          </div>

          <button class="btn-primary btn-lg" id="btn-raid-return" style="margin-top:20px;width:100%;">返回后厨基地 →</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-raid-return')?.addEventListener('click', () => this.enterHub());
  }

  // ==========================================================================
  // 5. End-of-Day Settlement Ledger Screen
  // ==========================================================================
  private renderSettlementScreen(s: DaySettlement): void {
    this.cleanupActiveEngines();

    const skillRows = Object.entries(s.skillGains)
      .map(([k, xp]) => {
        const def = SKILLS.find((x) => x.id === k);
        const cur = this.state!.skills[k as SkillId];
        return `<span class="loot-chip" style="border-color:${def?.color}">${def?.icon} ${def?.name} Lv.${cur.level} (+${xp} XP)</span>`;
      })
      .join('');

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
                      : `⚔️ 惜败给「${s.bossResult.bossName}」(${s.bossResult.playerScore} / ${s.bossResult.bossScore})，强化厨具与技能后再战！`
                  }
                </div>`
              : ''
          }

          <div class="settle-stats-grid">
            <div class="ss-box"><span>出餐总数 / 完美</span><strong>${s.dishesServed} 道 (${s.perfectDishes} 完美)</strong></div>
            <div class="ss-box"><span>最高连击</span><strong>🔥 ${s.maxCombo} 连击</strong></div>
            <div class="ss-box"><span>菜品与附餐营收</span><strong>+¥${s.grossRevenue + s.sideSales}</strong></div>
            <div class="ss-box"><span>顾客小费与赏金</span><strong>+¥${s.tipsEarned}</strong></div>
            <div class="ss-box"><span>食材与水电成本</span><strong style="color:#E06C5A">-¥${s.ingredientCost + s.upkeepCost}</strong></div>
            <div class="ss-box highlight"><span>今日净盈利</span><strong style="color:${s.netProfit >= 0 ? '#52E0A1' : '#FF6B57'}">${s.netProfit >= 0 ? '+' : ''}¥${s.netProfit}</strong></div>
          </div>

          <div class="settle-extra">
            <div>⭐ 店铺声望变化：<strong>${s.reputationDelta >= 0 ? '+' : ''}${s.reputationDelta}</strong> · 主厨经验 <strong>+${s.xpGained} XP</strong></div>
            ${s.criticScore !== undefined ? `<div style="color:#F0B63A">🎖️ 美食评论家暗访评分：<strong>${s.criticScore} 分！</strong></div>` : ''}
            ${skillRows ? `<div class="loot-chips" style="margin-top:8px;">${skillRows}</div>` : ''}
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

          <button class="btn-primary btn-lg" id="btn-next-morning" style="width:100%;margin-top:18px;">🌅 迎接第 ${this.state!.day} 天清晨 →</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-next-morning')?.addEventListener('click', () => {
      this.enterHub();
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
    if (this.raidEngine) {
      this.raidEngine.destroy();
      this.raidEngine = null;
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
