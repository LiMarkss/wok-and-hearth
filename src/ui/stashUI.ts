import { ITEMS, RARITY_COLORS, RARITY_LABELS } from '../data/ingredients';
import { getItemSvgIcon } from '../canvas/foodRenderer';
import { audio } from '../engine/audio';
import {
  autoSortGrid,
  canPlaceAt,
  getItemDims,
  moveItemBetweenGrids,
} from '../engine/stash';
import { saveGameToStorage } from '../engine/save';
import { GameState, GridContainer, GridItemInstance } from '../types';

// ============================================================================
// Interactive Tarkov 2D Grid Stash & Secure Cold-Box UI
// Supports Click-to-Move, R-Key 90° Rotation, Stash <-> Secure Box Transfer,
// Quick Sell, Auto-Sort, FIR Gold Badge & Freshness Inspection!
// ============================================================================

interface HeldItemState {
  sourceKey: 'stash' | 'secure';
  item: GridItemInstance;
  rotated: boolean;
}

export function renderStashWorkspace(
  root: HTMLElement,
  state: GameState,
  onRefresh: () => void,
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void
): () => void {
  let held: HeldItemState | null = null;
  let inspected: { item: GridItemInstance; sourceKey: 'stash' | 'secure' } | null = null;

  const getContainer = (key: 'stash' | 'secure'): GridContainer =>
    key === 'stash' ? state.stash : state.secureBox;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'r' && held) {
      e.preventDefault();
      held.rotated = !held.rotated;
      audio.playRotate();
      draw();
    } else if (e.key === 'Escape' && held) {
      held = null;
      draw();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const calcTotalValue = () => {
    let total = 0;
    for (const c of [state.stash, state.secureBox]) {
      for (const inst of c.items) {
        total += (ITEMS[inst.itemId]?.sellPrice || 0) * inst.qty;
      }
    }
    return total;
  };

  const renderGridHTML = (key: 'stash' | 'secure', title: string, subtitle: string) => {
    const container = getContainer(key);
    const isNarrow = window.innerWidth <= 640;
    const cellPx = key === 'stash' ? (isNarrow ? 34 : 54) : (isNarrow ? 50 : 62);
    const widthPx = container.cols * cellPx;
    const heightPx = container.rows * cellPx;

    let cells = '';
    for (let y = 0; y < container.rows; y++) {
      for (let x = 0; x < container.cols; x++) {
        let cls = 'tarkov-cell';
        if (held) {
          const dims = getItemDims(held.item.itemId, held.rotated);
          const ignore = held.sourceKey === key ? held.item.uid : undefined;
          if (canPlaceAt(container, x, y, dims.w, dims.h, ignore)) {
            cls += ' can-drop';
          }
        }
        cells += `<div class="${cls}" data-grid="${key}" data-x="${x}" data-y="${y}" style="left:${x * cellPx}px;top:${y * cellPx}px;width:${cellPx}px;height:${cellPx}px;"></div>`;
      }
    }

    let itemsHtml = '';
    for (const inst of container.items) {
      const def = ITEMS[inst.itemId];
      if (!def) continue;
      const dims = getItemDims(inst.itemId, inst.rotated);
      const isHeld = held?.item.uid === inst.uid;
      const isSel = inspected?.item.uid === inst.uid;
      const rColor = RARITY_COLORS[def.rarity] || '#999';
      const svg = getItemSvgIcon(def);
      const freshColor = inst.freshness > 70 ? '#4DB87A' : inst.freshness > 35 ? '#F0B63A' : '#E04838';

      itemsHtml += `
        <div class="tarkov-item ${isHeld ? 'is-held' : ''} ${isSel ? 'is-selected' : ''}"
             data-uid="${inst.uid}" data-grid="${key}"
             style="left:${inst.x * cellPx + 2}px;top:${inst.y * cellPx + 2}px;width:${dims.w * cellPx - 4}px;height:${dims.h * cellPx - 4}px;border-color:${rColor};">
          <img class="tarkov-item-img" src="${svg}" alt="${def.name}" draggable="false" />
          <span class="tarkov-item-name">${def.name.slice(0, dims.w >= 2 ? 8 : 4)}</span>
          ${inst.qty > 1 ? `<span class="tarkov-item-qty">×${inst.qty}</span>` : ''}
          ${inst.fir ? `<span class="tarkov-fir-badge" title="原产地直采金标 (FIR)">✔</span>` : ''}
          ${def.spoilDays > 0 ? `<div class="tarkov-fresh-bar"><div style="width:${inst.freshness}%;background:${freshColor}"></div></div>` : ''}
        </div>
      `;
    }

    return `
      <div class="tarkov-panel">
        <div class="tarkov-panel-head">
          <div>
            <h3>${title}</h3>
            <p class="muted-sm">${subtitle} (${container.cols}×${container.rows})</p>
          </div>
          ${key === 'stash' ? `<button class="btn-secondary btn-sm" id="btn-autosort">✨ 一键整理</button>` : ''}
        </div>
        <div class="tarkov-grid-wrap">
          <div class="tarkov-grid" style="width:${widthPx}px;height:${heightPx}px;">
            ${cells}
            ${itemsHtml}
          </div>
        </div>
      </div>
    `;
  };

  const draw = () => {
    const heldBanner = held
      ? `<div class="held-banner">
           <span>✋ 正在搬运：<strong>${ITEMS[held.item.itemId]?.name}</strong> (${held.rotated ? '已旋转 90°' : '默认方向'}) — 点击绿色空格放下，按 <kbd>R</kbd> 旋转</span>
           <div class="held-actions">
             <button class="btn-secondary btn-sm" id="btn-rotate-held">🔄 旋转 (R)</button>
             <button class="btn-ghost btn-sm" id="btn-cancel-held">取消</button>
           </div>
         </div>`
      : `<div class="held-banner idle"><span>💡 提示：点击物品选中查看详情，再次点击拿起搬运（支持在仓库与安全冷鲜箱间自由转移，按 <kbd>R</kbd> 键 90° 旋转！）</span></div>`;

    let inspectHtml = `<div class="inspect-empty">点击任意格子物品查看属性、产地金标、新鲜度或快捷出售</div>`;
    if (inspected) {
      const def = ITEMS[inspected.item.itemId];
      if (def) {
        const rColor = RARITY_COLORS[def.rarity];
        const totalSell = def.sellPrice * inspected.item.qty;
        inspectHtml = `
          <div class="inspect-card" style="border-top:3px solid ${rColor}">
            <div class="inspect-top">
              <img src="${getItemSvgIcon(def)}" class="inspect-icon" />
              <div>
                <div class="inspect-title" style="color:${rColor}">${def.name}</div>
                <div class="muted-sm">${def.enName} · ${RARITY_LABELS[def.rarity]} · 占格 ${def.w}×${def.h}</div>
              </div>
            </div>
            <p class="inspect-desc">${def.desc}</p>
            <div class="inspect-tags">
              <span>数量：×${inspected.item.qty} / ${def.maxStack}</span>
              <span>${inspected.item.fir ? '⭐ 原产地金标 (FIR)' : '常规进货'}</span>
              <span>${def.spoilDays > 0 ? `新鲜度 ${inspected.item.freshness}%` : '长期耐储不腐'}</span>
              ${def.qualityBonus ? `<span style="color:#F0B63A">品质加成 +${def.qualityBonus}</span>` : ''}
            </div>
            <div class="inspect-actions">
              <button class="btn-primary btn-sm" id="btn-pick-inspected">✋ 拿起移动 / 转移</button>
              <button class="btn-danger btn-sm" id="btn-sell-one">卖 1 个 (+¥${def.sellPrice})</button>
              ${inspected.item.qty > 1 ? `<button class="btn-danger btn-sm" id="btn-sell-all">全部卖出 (+¥${totalSell})</button>` : ''}
            </div>
          </div>
        `;
      }
    }

    root.innerHTML = `
      <div class="stash-layout">
        <div class="stash-header">
          <div>
            <h2>📦 冷库格子仓库与恒温珍品保险柜</h2>
            <p class="muted-sm">冷库等级 Lv.${state.hideout.cold_storage} · 库存总估值 <strong>¥${calcTotalValue()}</strong> · 带金标(✔)为产地拍卖直采或工坊自产珍品</p>
          </div>
        </div>
        ${heldBanner}
        <div class="stash-columns">
          <div class="stash-main">
            ${renderGridHTML('stash', '主冷库货架', '升级「步入式冷库」可扩容至 10×14 格并减缓腐坏')}
          </div>
          <div class="stash-side">
            ${renderGridHTML('secure', '🔒 恒温珍品保险柜 (Zero-Spoilage Vault)', '存入顶级白松露、熟成牛排与金标任务珍品，永久锁定 100% 新鲜度不腐坏！')}
            <div class="tarkov-panel" style="margin-top:14px;">
              <div class="tarkov-panel-head"><h3>🔍 物品检视台</h3></div>
              ${inspectHtml}
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind controls
    root.querySelector('#btn-autosort')?.addEventListener('click', () => {
      held = null;
      autoSortGrid(state.stash);
      saveGameToStorage(state);
      audio.playGridDrop();
      onToast('已按大小与稀有度整齐打包冷库货架！', 'good');
      draw();
    });

    root.querySelector('#btn-rotate-held')?.addEventListener('click', () => {
      if (!held) return;
      held.rotated = !held.rotated;
      audio.playRotate();
      draw();
    });

    root.querySelector('#btn-cancel-held')?.addEventListener('click', () => {
      held = null;
      draw();
    });

    root.querySelector('#btn-pick-inspected')?.addEventListener('click', () => {
      if (!inspected) return;
      held = { sourceKey: inspected.sourceKey, item: inspected.item, rotated: inspected.item.rotated };
      audio.playGridPickup();
      draw();
    });

    const sellQty = (qty: number) => {
      if (!inspected) return;
      const cont = getContainer(inspected.sourceKey);
      const idx = cont.items.findIndex((i) => i.uid === inspected!.item.uid);
      if (idx < 0) return;
      const inst = cont.items[idx];
      const def = ITEMS[inst.itemId];
      const actual = Math.min(qty, inst.qty);
      const earn = (def?.sellPrice || 5) * actual;
      inst.qty -= actual;
      state.money += earn;
      if (inst.qty <= 0) {
        cont.items.splice(idx, 1);
        inspected = null;
      }
      held = null;
      saveGameToStorage(state);
      audio.playCoin(2);
      onToast(`售出 ${def?.name} ×${actual}，回笼资金 +¥${earn}`, 'good');
      onRefresh();
      draw();
    };

    root.querySelector('#btn-sell-one')?.addEventListener('click', () => sellQty(1));
    root.querySelector('#btn-sell-all')?.addEventListener('click', () => sellQty(999));

    // Item clicks
    root.querySelectorAll<HTMLElement>('.tarkov-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = el.dataset.uid!;
        const gridKey = el.dataset.grid as 'stash' | 'secure';
        const cont = getContainer(gridKey);
        const found = cont.items.find((i) => i.uid === uid);
        if (!found) return;

        if (held) {
          if (held.item.uid === uid) {
            // Put back down
            held = null;
            audio.playGridDrop();
            draw();
            return;
          }
          // Try stacking onto clicked item!
          const ok = moveItemBetweenGrids(
            getContainer(held.sourceKey),
            cont,
            held.item.uid,
            found.x,
            found.y,
            held.rotated
          );
          if (ok) {
            held = null;
            saveGameToStorage(state);
            audio.playGridDrop();
            onToast('已合并堆叠！', 'good');
          } else {
            audio.playError();
            onToast('无法叠放或该位置空间不足', 'warn');
          }
          draw();
          return;
        }

        // First click inspects, clicking already-inspected picks up!
        if (inspected?.item.uid === uid) {
          held = { sourceKey: gridKey, item: found, rotated: found.rotated };
          audio.playGridPickup();
        } else {
          inspected = { item: found, sourceKey: gridKey };
          audio.playUiClick();
        }
        draw();
      });
    });

    // Empty cell clicks (drop held item!)
    root.querySelectorAll<HTMLElement>('.tarkov-cell').forEach((el) => {
      el.addEventListener('click', () => {
        if (!held) return;
        const gridKey = el.dataset.grid as 'stash' | 'secure';
        const x = Number(el.dataset.x);
        const y = Number(el.dataset.y);
        const ok = moveItemBetweenGrids(
          getContainer(held.sourceKey),
          getContainer(gridKey),
          held.item.uid,
          x,
          y,
          held.rotated
        );
        if (ok) {
          held = null;
          saveGameToStorage(state);
          audio.playGridDrop();
          draw();
        } else {
          audio.playError();
          onToast('此处放不下！可按 R 键旋转方向试试', 'warn');
        }
      });
    });
  };

  draw();
  return () => {
    window.removeEventListener('keydown', onKeyDown);
  };
}
