import { ITEMS } from '../data/ingredients';
import { GameState, GridContainer, GridItemInstance } from '../types';

let uidSeq = 1;
export function genUid(prefix = 'it'): string {
  uidSeq++;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq.toString(36)}_${Math.floor(Math.random() * 999)}`;
}

export function getItemDims(itemId: string, rotated: boolean): { w: number; h: number } {
  const def = ITEMS[itemId];
  if (!def) return { w: 1, h: 1 };
  return rotated ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}

export function buildOccupancy(container: GridContainer, ignoreUid?: string): boolean[][] {
  const grid: boolean[][] = Array.from({ length: container.rows }, () =>
    Array.from({ length: container.cols }, () => false)
  );
  for (const inst of container.items) {
    if (inst.uid === ignoreUid) continue;
    const { w, h } = getItemDims(inst.itemId, inst.rotated);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cx = inst.x + dx;
        const cy = inst.y + dy;
        if (cy >= 0 && cy < container.rows && cx >= 0 && cx < container.cols) {
          grid[cy][cx] = true;
        }
      }
    }
  }
  return grid;
}

export function canPlaceAt(
  container: GridContainer,
  x: number,
  y: number,
  w: number,
  h: number,
  ignoreUid?: string
): boolean {
  if (x < 0 || y < 0 || x + w > container.cols || y + h > container.rows) return false;
  const occ = buildOccupancy(container, ignoreUid);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (occ[y + dy][x + dx]) return false;
    }
  }
  return true;
}

export function findFreeSlot(
  container: GridContainer,
  itemId: string
): { x: number; y: number; rotated: boolean } | null {
  const def = ITEMS[itemId];
  if (!def) return null;
  const occ = buildOccupancy(container);
  const orientations = def.w === def.h ? [false] : [false, true];
  for (const rotated of orientations) {
    const w = rotated ? def.h : def.w;
    const h = rotated ? def.w : def.h;
    for (let y = 0; y <= container.rows - h; y++) {
      for (let x = 0; x <= container.cols - w; x++) {
        let ok = true;
        for (let dy = 0; dy < h && ok; dy++) {
          for (let dx = 0; dx < w; dx++) {
            if (occ[y + dy][x + dx]) {
              ok = false;
              break;
            }
          }
        }
        if (ok) return { x, y, rotated };
      }
    }
  }
  return null;
}

/**
 * Adds qty of itemId into a GridContainer. Returns the number actually added.
 */
export function addItemToGrid(
  container: GridContainer,
  itemId: string,
  qty: number,
  fir = false,
  freshness = 100
): number {
  const def = ITEMS[itemId];
  if (!def || qty <= 0) return 0;
  let remaining = qty;

  // 1. Try stacking onto existing stacks of same itemId & fir
  for (const inst of container.items) {
    if (remaining <= 0) break;
    if (inst.itemId === itemId && inst.fir === fir && inst.qty < def.maxStack) {
      const space = def.maxStack - inst.qty;
      const add = Math.min(space, remaining);
      inst.freshness = Math.round((inst.freshness * inst.qty + freshness * add) / (inst.qty + add));
      inst.qty += add;
      remaining -= add;
    }
  }

  // 2. Place new stacks in empty slots
  while (remaining > 0) {
    const slot = findFreeSlot(container, itemId);
    if (!slot) break;
    const add = Math.min(def.maxStack, remaining);
    container.items.push({
      uid: genUid(),
      itemId,
      x: slot.x,
      y: slot.y,
      rotated: slot.rotated,
      qty: add,
      fir,
      freshness,
    });
    remaining -= add;
  }

  return qty - remaining;
}

/**
 * Try moving or stacking an item from srcContainer to dstContainer at (x, y).
 */
export function moveItemBetweenGrids(
  src: GridContainer,
  dst: GridContainer,
  uid: string,
  targetX: number,
  targetY: number,
  rotated: boolean
): boolean {
  const idx = src.items.findIndex((i) => i.uid === uid);
  if (idx < 0) return false;
  const item = src.items[idx];
  const def = ITEMS[item.itemId];
  if (!def) return false;

  // Check if dropping onto another stack of same item
  const targetOverlap = dst.items.find((other) => {
    if (other.uid === uid) return false;
    const d = getItemDims(other.itemId, other.rotated);
    return (
      targetX >= other.x &&
      targetX < other.x + d.w &&
      targetY >= other.y &&
      targetY < other.y + d.h
    );
  });

  if (
    targetOverlap &&
    targetOverlap.itemId === item.itemId &&
    targetOverlap.qty < def.maxStack
  ) {
    const space = def.maxStack - targetOverlap.qty;
    const moveAmt = Math.min(space, item.qty);
    // Merging a non-FIR into FIR removes FIR on the combined stack (Tarkov rule)
    if (!item.fir) targetOverlap.fir = false;
    targetOverlap.freshness = Math.round(
      (targetOverlap.freshness * targetOverlap.qty + item.freshness * moveAmt) /
        (targetOverlap.qty + moveAmt)
    );
    targetOverlap.qty += moveAmt;
    item.qty -= moveAmt;
    if (item.qty <= 0) {
      src.items.splice(idx, 1);
    }
    return true;
  }

  const dims = getItemDims(item.itemId, rotated);
  const ignore = src === dst ? uid : undefined;
  if (!canPlaceAt(dst, targetX, targetY, dims.w, dims.h, ignore)) {
    return false;
  }

  if (src === dst) {
    item.x = targetX;
    item.y = targetY;
    item.rotated = rotated;
  } else {
    src.items.splice(idx, 1);
    dst.items.push({
      ...item,
      x: targetX,
      y: targetY,
      rotated,
    });
  }
  return true;
}

export function autoSortGrid(container: GridContainer): void {
  const rarityOrder: Record<string, number> = {
    legendary: 5,
    epic: 4,
    rare: 3,
    uncommon: 2,
    common: 1,
  };
  // Merge compatible stacks first
  const merged: GridItemInstance[] = [];
  for (const inst of container.items) {
    const def = ITEMS[inst.itemId];
    if (!def) continue;
    let rem = inst.qty;
    for (const m of merged) {
      if (m.itemId === inst.itemId && m.fir === inst.fir && m.qty < def.maxStack) {
        const add = Math.min(def.maxStack - m.qty, rem);
        m.qty += add;
        rem -= add;
      }
    }
    if (rem > 0) {
      merged.push({ ...inst, qty: rem, rotated: false });
    }
  }

  // Sort by area desc, rarity desc, category, itemId
  merged.sort((a, b) => {
    const da = ITEMS[a.itemId];
    const db = ITEMS[b.itemId];
    if (!da || !db) return 0;
    const areaDiff = db.w * db.h - da.w * da.h;
    if (areaDiff !== 0) return areaDiff;
    const rDiff = (rarityOrder[db.rarity] || 0) - (rarityOrder[da.rarity] || 0);
    if (rDiff !== 0) return rDiff;
    return da.category.localeCompare(db.category) || da.id.localeCompare(db.id);
  });

  const backup = [...container.items];
  container.items = [];
  for (const item of merged) {
    const slot = findFreeSlot(container, item.itemId);
    if (!slot) {
      // Fallback if packing fails
      container.items = backup;
      return;
    }
    container.items.push({ ...item, x: slot.x, y: slot.y, rotated: slot.rotated });
  }
}

export function countItemInState(state: GameState, itemId: string, firOnly = false): number {
  let total = 0;
  for (const c of [state.stash, state.secureBox]) {
    for (const inst of c.items) {
      if (inst.itemId === itemId && (!firOnly || inst.fir)) {
        total += inst.qty;
      }
    }
  }
  return total;
}

/**
 * Consume items from stash (preferring non-FIR first unless firOnly=true), then secureBox.
 * Returns { ok, usedFir, avgFreshness }.
 */
export function consumeItemFromState(
  state: GameState,
  itemId: string,
  qty: number,
  firOnly = false
): { ok: boolean; usedFir: boolean; avgFreshness: number } {
  if (countItemInState(state, itemId, firOnly) < qty) {
    return { ok: false, usedFir: false, avgFreshness: 100 };
  }
  let remaining = qty;
  let usedFir = false;
  let freshSum = 0;

  const containers = [state.stash, state.secureBox];
  const passes = firOnly ? [true] : [false, true]; // non-FIR first!

  for (const targetFir of passes) {
    for (const cont of containers) {
      for (let i = cont.items.length - 1; i >= 0 && remaining > 0; i--) {
        const inst = cont.items[i];
        if (inst.itemId !== itemId) continue;
        if (inst.fir !== targetFir) continue;
        const take = Math.min(inst.qty, remaining);
        inst.qty -= take;
        remaining -= take;
        if (inst.fir) usedFir = true;
        freshSum += inst.freshness * take;
        if (inst.qty <= 0) {
          cont.items.splice(i, 1);
        }
      }
    }
  }
  return { ok: true, usedFir, avgFreshness: Math.round(freshSum / Math.max(1, qty)) };
}
