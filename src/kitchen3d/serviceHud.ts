import { RECIPE_MAP } from '../data/recipes';
import { saveGameToStorage } from '../engine/save';
import { HeatDevice } from '../types';
import {
  DRINK_CATALOG,
  Kitchen3DEngine,
  SAUCE_CATALOG,
  SauceId,
} from './kitchen3DEngine';

// ============================================================================
// V6.0 Clean, Calm, Touch-Friendly HUD Overlay over the Full-Screen 3D Kitchen
// Features: Adaptive Live Beginner Coach, Generous Forgiveness Controls,
// Portrait Mobile Layout, and Zero Clutter!
// ============================================================================

export function render3DServiceHud(hudRoot: HTMLElement, eng: Kitchen3DEngine): void {
  const rem = Math.max(0, Math.ceil(eng.shiftDuration - eng.shiftElapsed));
  const clockStr = `${Math.floor(rem / 60)}:${(rem % 60).toString().padStart(2, '0')}`;
  const coach = eng.getCoachGuidance();
  const pulse = coach?.pulseKey || 'none';

  // 1. Clean Top Order Ticket Strip (horizontal swipe on mobile!)
  const ticketCards =
    eng.orders.length === 0
      ? `<div class="hud3d-empty-rail">🛎️ 等待食客光临…</div>`
      : eng.orders
          .map((ord) => {
            const rec = RECIPE_MAP[ord.recipeId];
            const isThief = ord.archetype === 'thief';
            const isReady = eng.readyDishes.some((r) => r.wip.recipeId === ord.recipeId);
            const drinkDef = ord.sideItem ? DRINK_CATALOG.find((d) => d.id === ord.sideItem) : null;
            const pColor = ord.patience > 50 ? '#3EC478' : ord.patience > 25 ? '#F0B63A' : '#E04334';
            const shouldPulse =
              (isReady && pulse === 'serve_order') ||
              (!ord.taken && pulse === 'take_order') ||
              (ord.taken && !isReady && pulse === 'cook_order');
            return `
              <div class="ticket3d ${isThief ? 'thief' : ''} ${isReady ? 'ready' : ''} ${ord.taken ? 'taken' : ''}" data-ord-click="${ord.orderId}">
                ${
                  isThief
                    ? `<div class="t3d-thief">🥊 逃单客！点我拦截！</div>`
                    : `
                  <img class="t3d-thumb" src="assets/food/dishes/${rec.id}.png" alt="${rec.name}" />
                  <div class="t3d-body">
                    <div class="t3d-top">
                      <strong>#${ord.ticketNumber} ${ord.customerName}</strong>
                      <span>${Math.ceil(ord.patience)}%</span>
                    </div>
                    <div class="t3d-dish">${rec.name}</div>
                    <div class="t3d-tags">
                      ${ord.modifier ? `<span class="t3d-mod">★${ord.modifier.label.slice(0, 6)}</span>` : ''}
                      ${drinkDef && !ord.sideServed ? `<span class="t3d-drink">${drinkDef.icon}${drinkDef.label}</span>` : ''}
                    </div>
                  </div>
                  <button class="t3d-cta ${isReady ? 'serve' : ord.taken ? 'cook' : 'take'} ${shouldPulse ? 'coach-pulse' : ''}" data-ord-cta="${ord.orderId}">
                    ${isReady ? '🛎️上菜' : ord.taken ? '🔥做菜' : '👆接单'}
                  </button>
                `
                }
                <div class="t3d-pbar"><div style="width:${Math.max(0, ord.patience)}%;background:${pColor}"></div></div>
              </div>
            `;
          })
          .join('');

  // 2. Smart Beginner Coach Banner (non-intrusive floating pill!)
  const stationNames: Record<string, string> = {
    counter: '1 前厅',
    prep: '2 切配台',
    heat: '3 热厨',
    assemble: '4 摆盘台',
  };
  const coachHtml = coach
    ? `
      <div class="coach-banner">
        <span class="coach-badge">引导 ${coach.step}/${coach.total}</span>
        <div class="coach-copy">
          <strong>${coach.title}</strong>
          <span>${coach.detail}</span>
        </div>
        ${
          coach.targetStation !== eng.currentStation
            ? `<button class="coach-jump-btn" data-jump-station="${coach.targetStation}">去${stationNames[coach.targetStation]} →</button>`
            : ''
        }
        <button class="coach-close-btn" id="btn-dismiss-coach" title="关闭实时步骤提示（随时可在顶栏重新开启）">×</button>
      </div>
    `
    : '';

  // 3. Station-Specific Focused Controls
  let stationHudHtml = '';

  if (eng.currentStation === 'counter') {
    const fillPct = Math.round(eng.drinkFill * 100);
    const inZone = eng.drinkFill >= (eng.isForgiving() ? 0.66 : 0.72) && eng.drinkFill <= (eng.isForgiving() ? 1.05 : 1.02);
    const drinkButtons = DRINK_CATALOG.slice(0, 3)
      .map((d) => {
        const wanted = eng.orders.some((o) => o.sideItem === d.id && !o.sideServed);
        const sel = eng.selectedDrinkId === d.id;
        return `
          <button class="drink-pick-btn ${sel ? 'selected' : ''} ${wanted ? 'wanted' : ''}" data-pick-drink="${d.id}">
            <img src="${d.thumb}" alt="${d.label}" />
            <span>${d.label}</span>
            ${wanted ? `<em class="want-dot">点单</em>` : ''}
          </button>
        `;
      })
      .join('');

    const readyCards =
      eng.readyDishes.length === 0
        ? `<div class="muted-sm">做好菜后点顶部绿色「🛎️上菜」即可收钱</div>`
        : eng.readyDishes
            .map((rd, idx) => {
              const rec = RECIPE_MAP[rd.wip.recipeId];
              return `<button class="ready3d-chip ${eng.selectedReadyIdx === idx ? 'active' : ''}" data-ready-idx="${idx}">
                <img src="assets/food/dishes/${rec.id}.png" />
                <span>${rec.name.slice(0, 6)} <strong>${rd.wip.finalScore}分</strong></span>
              </button>`;
            })
            .join('');

    stationHudHtml = `
      <div class="hud3d-counter-dock">
        <div class="fountain-panel">
          <div class="fp-head">
            <strong>🥤 手打饮品机</strong>
            <span class="fp-pct ${inZone ? 'ok' : ''}">${fillPct}% ${inZone ? '✨ 满杯松手!' : '按住到绿区'}</span>
          </div>
          <div class="fp-drinks">${drinkButtons}</div>
          <div class="fp-meter">
            <div class="fp-sweet"></div>
            <div class="fp-fill" style="width:${Math.min(100, fillPct)}%"></div>
          </div>
          <div class="fp-actions">
            <button class="btn-pour-lever ${eng.isPouringDrink ? 'pouring' : ''}" id="btn-hold-pour">
              ${eng.isPouringDrink ? '💧 接水中… 到绿区松手！' : '👇 按住打饮品'}
            </button>
            <button class="btn-secondary btn-xs" data-snack="fries_cup">🍟脆薯</button>
            <button class="btn-secondary btn-xs" data-snack="spring_roll">🥟春卷</button>
          </div>
        </div>

        <div class="ready3d-panel ${eng.readyDishes.length === 0 ? 'is-empty' : ''}">
          <div class="fp-head"><strong>🛎️ 出餐保温台</strong></div>
          <div class="ready3d-list">${readyCards}</div>
        </div>
      </div>
    `;
  } else if (eng.currentStation === 'prep') {
    if (!eng.prepWip) {
      stationHudHtml = `<div class="hud3d-center-pill">🔪 点击顶部订单的「🔥做菜」，开始 3D 切配/擀面</div>`;
    } else {
      const rec = RECIPE_MAP[eng.prepWip.recipeId];
      const pct = Math.round(eng.prepWip.prepProgress * 100);
      const verb =
        rec.prepMethod === 'chop'
          ? '🔪 落刀切配'
          : rec.prepMethod === 'dough'
          ? '🥟 擀开面坯'
          : '🖌️ 刷匀秘酱';
      stationHudHtml = `
        <div class="hud3d-prep-bar">
          <div class="prep-info">
            <img src="assets/food/dishes/${rec.id}.png" class="prep-thumb" />
            <div>
              <strong>${rec.name}</strong>
              <div class="muted-sm">进度 ${pct}% · 刀工 ${eng.prepWip.prepScore || '--'}</div>
            </div>
          </div>
          <div class="prep-progress-track"><div style="width:${pct}%"></div></div>
          ${
            pct < 100
              ? `<button class="btn-primary ${pulse === 'prep_act' ? 'coach-pulse' : ''}" id="btn-prep-act">${verb}</button>`
              : `<button class="btn-launch-inline ${pulse === 'prep_send' ? 'coach-pulse' : ''}" id="btn-prep-send">🔥 送往灶台 →</button>`
          }
        </div>
      `;
    }
  } else if (eng.currentStation === 'heat') {
    const activeCards: string[] = [];

    const wok = eng.heatSlots.wok;
    if (wok.wip) {
      const rec = RECIPE_MAP[wok.wip.recipeId];
      const inSweet = wok.wip.heatProgress >= rec.idealHeatMin && wok.wip.heatProgress <= rec.idealHeatMax;
      const burnt = wok.wip.heatProgress > rec.idealHeatMax + 6;
      activeCards.push(`
        <div class="heat3d-card wok">
          <div class="h3-top"><strong>🔥 猛火铁锅 · ${rec.name}</strong><span>${wok.wip.heatScore}分</span></div>
          ${renderHeatBarHtml(wok.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax)}
          <div class="h3-btns">
            <button class="btn-xs ${wok.flameLevel === 1 ? 'btn-primary' : 'btn-secondary'}" data-wok-flame="1">文火</button>
            <button class="btn-xs ${wok.flameLevel === 2 ? 'btn-primary' : 'btn-secondary'}" data-wok-flame="2">中火</button>
            <button class="btn-xs ${wok.flameLevel === 3 ? 'btn-primary' : 'btn-secondary'}" data-wok-flame="3">猛火</button>
            <button class="btn-xs ${wok.oilAdded ? 'btn-ok' : 'btn-secondary'}" id="btn-wok-oil">${wok.oilAdded ? '✓已倒油' : '🍶倒油'}</button>
            <button class="btn-xs btn-primary ${pulse === 'heat_act' ? 'coach-pulse' : ''}" id="btn-wok-toss">🍳颠勺(${wok.wip.wokTossCount})</button>
            <button class="btn-xs ${wok.wip.seasoningAdded ? 'btn-ok' : 'btn-secondary'}" id="btn-wok-season">${wok.wip.seasoningAdded ? '✓已调味' : '🧂调味'}</button>
            <button class="btn-xs ${inSweet ? 'btn-launch-inline coach-pulse' : 'btn-secondary'}" data-dish-out="wok">🍽️ 起锅→</button>
            ${burnt ? `<button class="btn-xs btn-danger" data-discard-heat="wok">🗑️重做</button>` : ''}
          </div>
        </div>
      `);
    }

    const grill = eng.heatSlots.grill;
    if (grill.wip) {
      const rec = RECIPE_MAP[grill.wip.recipeId];
      const inSweet = grill.wip.heatProgress >= rec.idealHeatMin && grill.wip.heatProgress <= rec.idealHeatMax;
      const burnt = grill.wip.heatProgress > rec.idealHeatMax + 6;
      activeCards.push(`
        <div class="heat3d-card grill">
          <div class="h3-top"><strong>🥩 压烤铁板 · ${rec.name}</strong><span>正${Math.round(grill.sideAHeat)}% · 背${Math.round(grill.sideBHeat)}%</span></div>
          ${renderHeatBarHtml(grill.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax)}
          <div class="h3-btns">
            <button class="btn-xs ${grill.saltAdded ? 'btn-ok' : 'btn-secondary'}" id="btn-grill-salt">${grill.saltAdded ? '✓已撒盐' : '🧂撒盐椒'}</button>
            <button class="btn-xs btn-primary ${pulse === 'heat_act' ? 'coach-pulse' : ''}" id="btn-grill-flip">🔄翻面(${grill.wip.flipped ? '背' : '正'})</button>
            <button class="btn-xs ${grill.cheeseMelted ? 'btn-ok' : 'btn-secondary'}" id="btn-grill-cheese">${grill.cheeseMelted ? '✓已盖芝士' : '🧀盖芝士'}</button>
            <button class="btn-xs ${inSweet ? 'btn-launch-inline coach-pulse' : 'btn-secondary'}" data-dish-out="grill">🍔 出板→</button>
            ${burnt ? `<button class="btn-xs btn-danger" data-discard-heat="grill">🗑️重做</button>` : ''}
          </div>
        </div>
      `);
    }

    const fryer = eng.heatSlots.fryer;
    if (fryer.wip) {
      const rec = RECIPE_MAP[fryer.wip.recipeId];
      const inSweet = fryer.wip.heatProgress >= rec.idealHeatMin && fryer.wip.heatProgress <= rec.idealHeatMax;
      const burnt = fryer.wip.heatProgress > rec.idealHeatMax + 6;
      activeCards.push(`
        <div class="heat3d-card fryer">
          <div class="h3-top"><strong>🍟 黄金炸炉 · ${rec.name}</strong><span>${fryer.wip.heatScore}分</span></div>
          ${renderHeatBarHtml(fryer.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax)}
          <div class="h3-btns">
            <button class="btn-xs btn-secondary ${pulse === 'heat_act' ? 'coach-pulse' : ''}" id="btn-fryer-shake">✨ 摇篮抖油</button>
            <button class="btn-xs ${inSweet ? 'btn-launch-inline coach-pulse' : 'btn-secondary'}" data-dish-out="fryer">🍟 提篮→</button>
            ${burnt ? `<button class="btn-xs btn-danger" data-discard-heat="fryer">🗑️重做</button>` : ''}
          </div>
        </div>
      `);
    }

    const oven = eng.heatSlots.oven;
    if (oven.wip) {
      const rec = RECIPE_MAP[oven.wip.recipeId];
      const inSweet = oven.wip.heatProgress >= rec.idealHeatMin && oven.wip.heatProgress <= rec.idealHeatMax;
      const burnt = oven.wip.heatProgress > rec.idealHeatMax + 6;
      const lit = oven.wip.rotatedQuadrants.filter(Boolean).length;
      activeCards.push(`
        <div class="heat3d-card oven">
          <div class="h3-top"><strong>🍕 红砖石窑 · ${rec.name}</strong><span>受热 ${lit}/4 面</span></div>
          ${renderHeatBarHtml(oven.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax)}
          <div class="h3-btns">
            <button class="btn-xs btn-primary ${pulse === 'heat_act' ? 'coach-pulse' : ''}" id="btn-oven-rot">🔄 旋转 90°</button>
            <button class="btn-xs ${inSweet ? 'btn-launch-inline coach-pulse' : 'btn-secondary'}" data-dish-out="oven">🍕 出窑→</button>
            ${burnt ? `<button class="btn-xs btn-danger" data-discard-heat="oven">🗑️重做</button>` : ''}
          </div>
        </div>
      `);
    }

    const pasta = eng.heatSlots.pasta_pot;
    if (pasta.wip) {
      const rec = RECIPE_MAP[pasta.wip.recipeId];
      const inSweet = pasta.wip.heatProgress >= rec.idealHeatMin && pasta.wip.heatProgress <= rec.idealHeatMax;
      const burnt = pasta.wip.heatProgress > rec.idealHeatMax + 6;
      activeCards.push(`
        <div class="heat3d-card pasta">
          <div class="h3-top"><strong>🍝 煮面汤锅 · ${rec.name}</strong><span>${pasta.wip.heatScore}分</span></div>
          ${renderHeatBarHtml(pasta.wip.heatProgress, rec.idealHeatMin, rec.idealHeatMax)}
          <div class="h3-btns">
            <button class="btn-xs btn-secondary ${pulse === 'heat_act' ? 'coach-pulse' : ''}" id="btn-pasta-stir">🥄 搅拌防粘</button>
            <button class="btn-xs ${inSweet ? 'btn-launch-inline coach-pulse' : 'btn-secondary'}" data-dish-out="pasta_pot">🍝 捞出→</button>
            ${burnt ? `<button class="btn-xs btn-danger" data-discard-heat="pasta_pot">🗑️重做</button>` : ''}
          </div>
        </div>
      `);
    }

    stationHudHtml =
      activeCards.length === 0
        ? `<div class="hud3d-center-pill">🔥 炉灶空闲中，点击顶部订单「🔥做菜」下锅</div>`
        : `<div class="hud3d-heat-tray">${activeCards.join('')}</div>`;
  } else if (eng.currentStation === 'assemble') {
    if (!eng.assembleWip) {
      stationHudHtml = `<div class="hud3d-center-pill">✨ 炉灶起锅的菜品会送到这里，按清单加料并手挤酱汁</div>`;
    } else {
      const rec = RECIPE_MAP[eng.assembleWip.recipeId];
      const nextStep = eng.buildSteps.find((s) => !s.done);
      const doneCnt = eng.buildSteps.filter((s) => s.done).length;
      const allDone = !nextStep;
      const options = eng.getAssembleIngredientOptions();
      const holdingRightSauce = nextStep?.kind === 'sauce' && eng.activeSauceBottle === nextStep.key;

      stationHudHtml = `
        <!-- Desktop sleek right-side checklist -->
        <div class="blueprint-panel">
          <div class="bp-title">📋 ${rec.name} (${doneCnt}/${eng.buildSteps.length})</div>
          <div class="bp-steps">
            ${eng.buildSteps
              .map(
                (st, i) => `
              <div class="bp-step ${st.done ? 'done' : nextStep?.id === st.id ? 'current' : ''}">
                <span>${st.done ? '✓' : `${i + 1}.`} ${st.icon} ${st.label}</span>
                ${nextStep?.id === st.id && st.kind === 'sauce' ? `<small>${eng.sauceProgress}%</small>` : ''}
              </div>
            `
              )
              .join('')}
          </div>
          ${
            allDone
              ? `<button class="btn-launch-inline coach-pulse" id="btn-ring-bell" style="width:100%;margin-top:8px;">🛎️ 摇铃出餐 →</button>`
              : holdingRightSauce
              ? `<div class="bp-hint">👉 按住菜品画线挤酱 (${eng.sauceProgress}%)</div>
                 <button class="btn-secondary btn-xs" id="btn-assist-sauce" style="width:100%;margin-top:6px;">✨ 一键均匀淋酱</button>`
              : nextStep?.kind === 'sauce'
              ? `<div class="bp-hint">👉 点击亮黄边框的酱瓶，再按住菜品涂抹！</div>`
              : `<div class="bp-hint">👉 点击下方亮黄高亮的食材逐层添加！</div>`
          }
        </div>

        <!-- Compact mobile single-line step dock (never blocks 3D food on phones!) -->
        <div class="assemble-bottom-wrap">
          <div class="bp-mobile-bar">
            ${
              allDone
                ? `<button class="btn-launch-inline coach-pulse" id="btn-ring-bell-mobile" style="width:100%;">🛎️ 全部完成！摇铃出餐 →</button>`
                : `
                  <div class="bpm-text">
                    <span class="bpm-step">步骤 ${doneCnt + 1}/${eng.buildSteps.length}</span>
                    <strong>${nextStep.icon} ${nextStep.label}</strong>
                    ${nextStep.kind === 'sauce' ? `<small>(${eng.sauceProgress}%)</small>` : ''}
                  </div>
                  ${
                    nextStep.kind === 'sauce'
                      ? `<button class="btn-secondary btn-xs" id="btn-assist-sauce-mobile">✨ 自动淋酱</button>`
                      : ''
                  }
                `
            }
          </div>

          <div class="assemble-bottom-tray">
            <div class="ing-pan-strip">
              ${options
                .map(
                  (opt) => `
                <button class="ing-pan-btn ${nextStep?.kind === 'ingredient' && nextStep.key === opt.key ? 'highlight coach-pulse' : ''}" data-add-ing="${opt.key}">
                  ${opt.thumb ? `<img src="${opt.thumb}" alt="${opt.label}" />` : `<span class="ing-emoji">${opt.icon}</span>`}
                  <span>${opt.label}</span>
                </button>
              `
                )
                .join('')}
            </div>

            <div class="sauce-bottle-strip">
              ${SAUCE_CATALOG.map(
                (s) => `
                <button class="sauce-btn ${eng.activeSauceBottle === s.id ? 'active' : ''} ${nextStep?.kind === 'sauce' && nextStep.key === s.id ? 'highlight coach-pulse' : ''}"
                        data-pick-sauce="${s.id}" style="--sc:${s.color}">
                  <span class="sb-dot"></span>
                  <span>${s.icon} ${s.label}</span>
                </button>
              `
              ).join('')}
            </div>
          </div>
        </div>
      `;
    }
  }

  hudRoot.innerHTML = `
    <div class="hud3d-top-wrap">
      <div class="hud3d-top-rail">
        <div class="hud3d-tickets">${ticketCards}</div>
        <div class="hud3d-clock-box">
          <div class="h3-clock ${rem <= 20 ? 'low' : ''}">${clockStr}</div>
          <div class="h3-rev">${eng.combo >= 2 ? `🔥${eng.combo} · ` : ''}¥${eng.grossRevenue + eng.tipsEarned}</div>
        </div>
      </div>
      ${coachHtml}
    </div>
    ${stationHudHtml}
  `;

  // ---- Wire Interactive Event Listeners ----
  hudRoot.querySelector('#btn-dismiss-coach')?.addEventListener('click', () => {
    const st = eng.getState();
    st.settings.showTutorialHints = false;
    saveGameToStorage(st);
    render3DServiceHud(hudRoot, eng);
  });
  hudRoot.querySelector<HTMLButtonElement>('[data-jump-station]')?.addEventListener('click', (e) => {
    const st = (e.currentTarget as HTMLButtonElement).dataset.jumpStation as 'counter' | 'prep' | 'heat' | 'assemble';
    eng.setStation(st);
  });

  hudRoot.querySelectorAll<HTMLElement>('[data-ord-click]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-ord-cta]')) return;
      eng.handleCustomerInteract(el.dataset.ordClick!);
    });
  });
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-ord-cta]').forEach((btn) => {
    btn.addEventListener('click', () => eng.handleCustomerInteract(btn.dataset.ordCta!));
  });
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-ready-idx]').forEach((btn) => {
    btn.addEventListener('click', () => eng.selectReadyDish(Number(btn.dataset.readyIdx)));
  });

  // Hand-Pour Drink Controls (touch & mouse safe!)
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-pick-drink]').forEach((btn) => {
    btn.addEventListener('click', () => eng.selectDrinkType(btn.dataset.pickDrink as 'cola' | 'plum_juice' | 'espresso'));
  });
  const pourBtn = hudRoot.querySelector<HTMLButtonElement>('#btn-hold-pour');
  if (pourBtn) {
    pourBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      eng.startPouringDrink();
    });
    pourBtn.addEventListener('pointerup', () => eng.stopPouringDrink());
    pourBtn.addEventListener('pointercancel', () => eng.stopPouringDrink());
    pourBtn.addEventListener('pointerleave', () => {
      if (eng.isPouringDrink) eng.stopPouringDrink();
    });
  }
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-snack]').forEach((btn) => {
    btn.addEventListener('click', () => eng.quickServeSnack(btn.dataset.snack as 'fries_cup' | 'spring_roll'));
  });

  // Prep Controls
  hudRoot.querySelector('#btn-prep-act')?.addEventListener('click', () => eng.performPrepInteraction());
  hudRoot.querySelector('#btn-prep-send')?.addEventListener('click', () => eng.sendPrepToHeat());

  // Heat Controls + Forgiveness Redo
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-wok-flame]').forEach((b) => {
    b.addEventListener('click', () => eng.actionWokFlame(Number(b.dataset.wokFlame)));
  });
  hudRoot.querySelector('#btn-wok-oil')?.addEventListener('click', () => eng.actionWokOil());
  hudRoot.querySelector('#btn-wok-toss')?.addEventListener('click', () => eng.actionWokToss());
  hudRoot.querySelector('#btn-wok-season')?.addEventListener('click', () => eng.actionWokSeason());
  hudRoot.querySelector('#btn-grill-salt')?.addEventListener('click', () => eng.actionGrillSalt());
  hudRoot.querySelector('#btn-grill-flip')?.addEventListener('click', () => eng.actionFlipGrill());
  hudRoot.querySelector('#btn-grill-cheese')?.addEventListener('click', () => eng.actionGrillMeltCheese());
  hudRoot.querySelector('#btn-fryer-shake')?.addEventListener('click', () => eng.actionShakeFryer());
  hudRoot.querySelector('#btn-oven-rot')?.addEventListener('click', () => eng.actionRotateOven());
  hudRoot.querySelector('#btn-pasta-stir')?.addEventListener('click', () => eng.actionStirPasta());
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-dish-out]').forEach((b) => {
    b.addEventListener('click', () => eng.actionDishOut(b.dataset.dishOut as HeatDevice));
  });
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-discard-heat]').forEach((b) => {
    b.addEventListener('click', () => eng.discardHeatDish(b.dataset.discardHeat as HeatDevice));
  });

  // Assembly Ingredient Pans + Freehand 3D Squeeze Sauce + Assist!
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-add-ing]').forEach((b) => {
    b.addEventListener('click', () => eng.addBuildIngredient(b.dataset.addIng!));
  });
  hudRoot.querySelectorAll<HTMLButtonElement>('[data-pick-sauce]').forEach((b) => {
    b.addEventListener('click', () => eng.selectSauceBottle(b.dataset.pickSauce as SauceId));
  });
  hudRoot.querySelector('#btn-ring-bell')?.addEventListener('click', () => eng.finishAndRingBell());
  hudRoot.querySelector('#btn-ring-bell-mobile')?.addEventListener('click', () => eng.finishAndRingBell());
  hudRoot.querySelector('#btn-assist-sauce')?.addEventListener('click', () => eng.assistSauceStep());
  hudRoot.querySelector('#btn-assist-sauce-mobile')?.addEventListener('click', () => eng.assistSauceStep());
}

function renderHeatBarHtml(prog: number, minSweet: number, maxSweet: number): string {
  const pct = Math.min(100, Math.round((prog / 115) * 100));
  const sLeft = Math.round((minSweet / 115) * 100);
  const sWidth = Math.round(((maxSweet - minSweet) / 115) * 100);
  const cls = prog > maxSweet ? 'burn' : prog >= minSweet ? 'sweet' : 'cool';
  return `
    <div class="h3-bar">
      <div class="h3-sweet-zone" style="left:${sLeft}%;width:${sWidth}%"></div>
      <div class="h3-fill ${cls}" style="width:${pct}%"></div>
    </div>
  `;
}
