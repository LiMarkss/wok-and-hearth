import { ITEMS, RARITY_COLORS } from '../data/ingredients';
import { audio } from '../engine/audio';
import { grantPlayerXp, grantSkillXp, notifyQuestEvent } from '../engine/state';
import { addItemToGrid } from '../engine/stash';
import { GameState, GridContainer, RaidMapDef } from '../types';
import { drawRoundRect } from './foodRenderer';

// ============================================================================
// 60FPS Dawn Market Extraction Raid Engine (Tarkov-Style Loot & Extract!)
// Move with WASD / Arrows or Click-to-Move, search stalls, pack Backpack +
// Secure Cold-Box, dodge rival buyers/inspectors, extract before market closes!
// ============================================================================

export interface RaidLootSlot {
  uid: string;
  itemId: string;
  qty: number;
  revealed: boolean;
  taken: boolean;
}

export interface RaidCrate {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  searched: boolean;
  items: RaidLootSlot[];
}

interface PatrolHazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  name: string;
  stunCooldown: number;
}

export interface RaidResult {
  mapName: string;
  extracted: boolean;
  lootedItems: { itemId: string; qty: number; inSecure: boolean }[];
  totalValue: number;
  xpGained: number;
}

export interface RaidCallbacks {
  onCrateSelected: (crate: RaidCrate | null) => void;
  onBackpackUpdated: () => void;
  onRaidEnded: (result: RaidResult) => void;
}

export class RaidCanvasEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState;
  private map: RaidMapDef;
  private cb: RaidCallbacks;

  private readonly W = 820;
  private readonly H = 560;
  private rafId = 0;
  private lastTs = 0;
  private running = false;

  // Player cart physics
  private px = 72;
  private py = 280;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private isDraggingPointer = false;
  private keys = new Set<string>();
  private stamina = 100;
  private bumpFlash = 0;

  // Raid clock & extraction
  public timeLeft: number;
  public extractZone = { x: 698, y: 220, w: 106, h: 120 };
  public extractProgress = 0; // 0..3.0s

  // Crates & Patrols
  public crates: RaidCrate[] = [];
  public activeCrate: RaidCrate | null = null;
  private scanTimer = 0;
  private hazards: PatrolHazard[] = [];

  // Raid temporary backpack (lost on MIA!)
  public backpack: GridContainer;
  public secureLootLog: { itemId: string; qty: number }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    state: GameState,
    map: RaidMapDef,
    cb: RaidCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Raid canvas unavailable');
    this.ctx = ctx;
    this.state = state;
    this.map = map;
    this.cb = cb;
    this.timeLeft = map.durationSec;

    const coldLv = state.hideout.cold_storage || 0;
    this.backpack = { cols: 5, rows: 4 + Math.min(2, Math.floor(coldLv / 2)), items: [] };

    this.generateMarketLayout();
    this.bindEvents();
  }

  private generateMarketLayout(): void {
    const stallNames = [
      '鲜肉冷链摊', '山货干货箱', '农场鲜蔬筐', '匠人器具箱',
      '秘制酱料架', '珍稀暗格箱', '进口芝士柜', '海味冰鲜桶',
      '行商货板车', '老字号木箱',
    ];
    const positions = [
      [180, 90], [340, 90], [510, 90],
      [190, 240], [385, 215], [565, 240],
      [180, 410], [360, 420], [540, 415],
      [645, 95],
    ];

    const attnLv = this.state.skills.attention.level;
    const rareBoost = 1 + attnLv * 0.015 + (attnLv >= 51 ? 0.4 : 0);

    this.crates = positions.map(([x, y], idx) => {
      const itemCount = 2 + Math.floor(Math.random() * 3);
      const items: RaidLootSlot[] = [];
      for (let i = 0; i < itemCount; i++) {
        const picked = this.rollLootItem(rareBoost);
        items.push({
          uid: `rl_${idx}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: picked.itemId,
          qty: picked.qty,
          revealed: attnLv >= 51, // Elite Attention perk reveals instantly!
          taken: false,
        });
      }
      return {
        id: `crate_${idx}`,
        label: stallNames[idx % stallNames.length],
        x,
        y,
        w: 78,
        h: 54,
        searched: false,
        items,
      };
    });

    // Spawn patrolling hazards (rival buyers / market inspectors)
    const count = 1 + this.map.hazardLevel;
    for (let i = 0; i < count; i++) {
      const horizontal = i % 2 === 0;
      const spd = 65 + this.map.difficulty * 14;
      this.hazards.push({
        x: 260 + (i * 110) % 380,
        y: 165 + (i * 95) % 240,
        vx: horizontal ? (i % 4 === 0 ? spd : -spd) : 0,
        vy: horizontal ? 0 : (i % 3 === 0 ? spd : -spd),
        r: 17,
        name: i % 2 === 0 ? '哄抢大妈' : '市场巡查',
        stunCooldown: 0,
      });
    }
  }

  private rollLootItem(rareBoost: number): { itemId: string; qty: number } {
    const weighted = this.map.lootPool.map((entry) => {
      const def = ITEMS[entry.itemId];
      const boost = def && (def.rarity === 'rare' || def.rarity === 'epic' || def.rarity === 'legendary') ? rareBoost : 1;
      return { ...entry, w: entry.weight * boost };
    });
    const total = weighted.reduce((acc, e) => acc + e.w, 0);
    let roll = Math.random() * total;
    for (const e of weighted) {
      roll -= e.w;
      if (roll <= 0) {
        const qty = e.minQty + Math.floor(Math.random() * (e.maxQty - e.minQty + 1));
        return { itemId: e.itemId, qty };
      }
    }
    const fallback = this.map.lootPool[0];
    return { itemId: fallback.itemId, qty: fallback.minQty };
  }

  public start(): void {
    this.running = true;
    this.lastTs = performance.now();
    audio.setBgmMode('raid');
    this.loop(this.lastTs);
  }

  public destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
  }

  public takeLootItem(crate: RaidCrate, slotUid: string, toSecureBox: boolean): boolean {
    const slot = crate.items.find((i) => i.uid === slotUid && i.revealed && !i.taken);
    if (!slot) return false;

    const target = toSecureBox ? this.state.secureBox : this.backpack;
    const added = addItemToGrid(target, slot.itemId, slot.qty, true, 100);
    if (added <= 0) {
      audio.playError();
      return false;
    }
    if (toSecureBox) {
      this.secureLootLog.push({ itemId: slot.itemId, qty: added });
    }
    if (added >= slot.qty) {
      slot.taken = true;
    } else {
      slot.qty -= added;
    }
    const def = ITEMS[slot.itemId];
    if (def && (def.rarity === 'epic' || def.rarity === 'legendary')) {
      audio.playRareLoot();
    } else {
      audio.playGridDrop();
    }
    grantSkillXp(this.state, 'attention', 6);
    this.cb.onBackpackUpdated();
    this.cb.onCrateSelected(crate);
    return true;
  }

  public dropBackpackItem(uid: string): void {
    const idx = this.backpack.items.findIndex((i) => i.uid === uid);
    if (idx >= 0) {
      this.backpack.items.splice(idx, 1);
      audio.playGridPickup();
      this.cb.onBackpackUpdated();
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.key.toLowerCase());
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private updateTargetFromPointer(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.W;
    const y = ((e.clientY - rect.top) / rect.height) * this.H;
    this.targetX = Math.max(20, Math.min(this.W - 20, x));
    this.targetY = Math.max(40, Math.min(this.H - 20, y));
    return { x, y };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.running) return;
    audio.unlock();
    this.isDraggingPointer = true;
    const { x, y } = this.updateTargetFromPointer(e);

    // If clicking near a crate while already close, open immediately
    const nearCrate = this.crates.find(
      (c) => x >= c.x - 10 && x <= c.x + c.w + 10 && y >= c.y - 10 && y <= c.y + c.h + 10
    );
    if (nearCrate && Math.hypot(this.px - (nearCrate.x + nearCrate.w / 2), this.py - (nearCrate.y + nearCrate.h / 2)) < 90) {
      this.openCrate(nearCrate);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.running || !this.isDraggingPointer) return;
    this.updateTargetFromPointer(e);
  };

  private onPointerUp = () => {
    this.isDraggingPointer = false;
  };

  private openCrate(crate: RaidCrate): void {
    this.activeCrate = crate;
    crate.searched = true;
    this.scanTimer = 0.25;
    this.cb.onCrateSelected(crate);
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.render(ts / 1000);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.bumpFlash > 0) this.bumpFlash = Math.max(0, this.bumpFlash - dt * 2.5);

    if (this.timeLeft <= 0) {
      this.finishRaid(false);
      return;
    }

    // Player Movement (Keyboard overrides click-to-move)
    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      this.targetX = null;
      this.targetY = null;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    } else if (this.targetX !== null && this.targetY !== null) {
      const tx = this.targetX - this.px;
      const ty = this.targetY - this.py;
      const dist = Math.hypot(tx, ty);
      if (dist > 8) {
        dx = tx / dist;
        dy = ty / dist;
      } else {
        this.targetX = null;
        this.targetY = null;
      }
    }

    const stamLv = this.state.skills.stamina.level;
    const speed = (175 + stamLv * 1.6) * (this.stamina > 15 ? 1 : 0.72);
    if (dx !== 0 || dy !== 0) {
      this.px = Math.max(24, Math.min(this.W - 24, this.px + dx * speed * dt));
      this.py = Math.max(46, Math.min(this.H - 24, this.py + dy * speed * dt));
      if (stamLv < 51) this.stamina = Math.max(0, this.stamina - 4 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 20 * dt);
    }

    // Auto-open crate when walking up to one!
    let closest: RaidCrate | null = null;
    for (const c of this.crates) {
      const dist = Math.hypot(this.px - (c.x + c.w / 2), this.py - (c.y + c.h / 2));
      if (dist < 68) {
        closest = c;
        break;
      }
    }
    if (closest && closest !== this.activeCrate) {
      this.openCrate(closest);
    } else if (!closest && this.activeCrate) {
      this.activeCrate = null;
      this.cb.onCrateSelected(null);
    }

    // Tarkov item-by-item magnifying-glass scan reveal inside active crate!
    if (this.activeCrate) {
      const unrevealed = this.activeCrate.items.find((i) => !i.revealed);
      if (unrevealed) {
        const attnLv = this.state.skills.attention.level;
        const scanDuration = Math.max(0.18, 0.65 - attnLv * 0.012);
        this.scanTimer -= dt;
        if (this.scanTimer <= 0) {
          unrevealed.revealed = true;
          this.scanTimer = scanDuration;
          const def = ITEMS[unrevealed.itemId];
          if (def && (def.rarity === 'epic' || def.rarity === 'legendary')) {
            audio.playRareLoot();
          } else {
            audio.playLootScan();
          }
          grantSkillXp(this.state, 'attention', 4);
          this.cb.onCrateSelected(this.activeCrate);
        }
      }
    }

    // Update patrolling hazards
    for (const h of this.hazards) {
      if (h.stunCooldown > 0) h.stunCooldown -= dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.x < 130 || h.x > 685) h.vx = -h.vx;
      if (h.y < 65 || h.y > this.H - 45) h.vy = -h.vy;

      if (h.stunCooldown <= 0 && Math.hypot(this.px - h.x, this.py - h.y) < h.r + 16) {
        h.stunCooldown = 2.6;
        this.timeLeft = Math.max(0, this.timeLeft - 6);
        this.bumpFlash = 1;
        // Knock player back slightly
        const ang = Math.atan2(this.py - h.y, this.px - h.x);
        this.px = Math.max(24, Math.min(this.W - 24, this.px + Math.cos(ang) * 38));
        this.py = Math.max(46, Math.min(this.H - 24, this.py + Math.sin(ang) * 38));
        audio.playError();
        grantSkillXp(this.state, 'stress', 8);
      }
    }

    // Check Extraction Zone!
    const ez = this.extractZone;
    const inExtract =
      this.px >= ez.x && this.px <= ez.x + ez.w && this.py >= ez.y && this.py <= ez.y + ez.h;
    if (inExtract) {
      this.extractProgress += dt;
      if (this.extractProgress >= 2.8) {
        this.finishRaid(true);
      }
    } else {
      this.extractProgress = Math.max(0, this.extractProgress - dt * 2);
    }
  }

  public abortRaidNow(): void {
    this.finishRaid(false);
  }

  private finishRaid(extracted: boolean): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);

    this.state.stats.totalRaids++;
    const lootedItems: { itemId: string; qty: number; inSecure: boolean }[] = [];
    let totalValue = 0;

    for (const s of this.secureLootLog) {
      lootedItems.push({ itemId: s.itemId, qty: s.qty, inSecure: true });
      totalValue += (ITEMS[s.itemId]?.basePrice || 10) * s.qty;
    }

    if (extracted) {
      this.state.stats.successfulRaids++;
      for (const inst of this.backpack.items) {
        addItemToGrid(this.state.stash, inst.itemId, inst.qty, true, 100);
        lootedItems.push({ itemId: inst.itemId, qty: inst.qty, inSecure: false });
        totalValue += (ITEMS[inst.itemId]?.basePrice || 10) * inst.qty;
      }
      notifyQuestEvent(this.state, { type: 'raid_extract', mapId: this.map.id });
      audio.playQuestComplete();
    } else {
      audio.playError();
    }

    const xpGained = extracted ? Math.round(70 + this.map.difficulty * 35 + lootedItems.length * 14) : 25;
    grantPlayerXp(this.state, xpGained);
    grantSkillXp(this.state, 'stamina', 20);
    grantSkillXp(this.state, 'attention', extracted ? 25 : 10);

    this.cb.onRaidEnded({
      mapName: this.map.name,
      extracted,
      lootedItems,
      totalValue,
      xpGained,
    });
  }

  private render(t: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = this.map.palette.floor;
    ctx.fillRect(0, 0, this.W, this.H);

    // Subtle cobblestone / market grid
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H); ctx.stroke();
    }
    for (let y = 0; y < this.H; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W, y); ctx.stroke();
    }

    // Ambient dawn lighting glow
    ctx.fillStyle = this.map.palette.ambient;
    ctx.fillRect(0, 0, this.W, this.H);

    // Start Entry Zone
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    drawRoundRect(ctx, 18, 225, 86, 112, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(250,243,230,0.45)';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('早市入口', 61, 285);

    // Extraction Zone (Glowing Tarkov Green!)
    const ez = this.extractZone;
    const pulse = 0.25 + Math.sin(t * 5) * 0.1;
    ctx.fillStyle = `rgba(56, 178, 110, ${pulse})`;
    drawRoundRect(ctx, ez.x, ez.y, ez.w, ez.h, 14);
    ctx.fill();
    ctx.strokeStyle = '#52E0A1';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#9BF5C8';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🚚 撤离装货点', ez.x + ez.w / 2, ez.y + 44);
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    ctx.fillText('站立 2.8秒 撤离', ez.x + ez.w / 2, ez.y + 66);

    // Market Stalls & Detailed Wooden Loot Crates with Striped Canvas Awnings!
    for (const c of this.crates) {
      const remaining = c.items.filter((i) => !i.taken).length;
      const isSelected = this.activeCrate?.id === c.id;
      const hasRare = c.items.some((i) => !i.taken && i.revealed && ['epic', 'legendary'].includes(ITEMS[i.itemId]?.rarity || ''));

      // Ground stall shadow
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      drawRoundRect(ctx, c.x + 4, c.y + 6, c.w, c.h, 10);
      ctx.fill();

      // Timber wood stall body with plank lines
      const woodG = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
      woodG.addColorStop(0, remaining === 0 ? '#272320' : '#5E422E');
      woodG.addColorStop(1, remaining === 0 ? '#1B1816' : '#3B281B');
      ctx.fillStyle = woodG;
      drawRoundRect(ctx, c.x, c.y, c.w, c.h, 10);
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#FFE066' : hasRare ? '#F0B63A' : remaining > 0 ? this.map.palette.accent : '#46413D';
      ctx.lineWidth = isSelected || hasRare ? 3 : 1.6;
      ctx.stroke();

      // Striped market canopy awning along top of stall!
      if (remaining > 0) {
        const stripeCount = 5;
        const sw = (c.w - 4) / stripeCount;
        for (let s = 0; s < stripeCount; s++) {
          ctx.fillStyle = s % 2 === 0 ? this.map.palette.accent : '#FAF0DC';
          ctx.fillRect(c.x + 2 + s * sw, c.y + 2, sw, 11);
        }
        // Subtle warm stall lantern glow dot
        ctx.fillStyle = `rgba(255, 224, 130, ${0.45 + Math.sin(t * 5 + c.x) * 0.2})`;
        ctx.beginPath();
        ctx.arc(c.x + c.w - 10, c.y + 18, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = remaining > 0 ? '#FAF3E6' : '#7D7670';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.label, c.x + c.w / 2, c.y + 31);
      ctx.fillStyle = remaining > 0 ? '#F2C14E' : '#666';
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.fillText(remaining > 0 ? (c.searched ? `📦 ${remaining}` : '🔎 靠近搜') : '空', c.x + c.w / 2, c.y + 46);
    }

    // Patrolling Hazards
    for (const h of this.hazards) {
      // Warning aura
      ctx.fillStyle = 'rgba(224, 72, 56, 0.16)';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r + 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#D94336';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFE8E5';
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(h.name, h.x, h.y - 22);
    }

    // Move target indicator
    if (this.targetX !== null && this.targetY !== null) {
      ctx.strokeStyle = 'rgba(242, 193, 78, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.targetX, this.targetY, 10 + Math.sin(t * 10) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player Chef Cart Avatar!
    ctx.fillStyle = '#F2C14E';
    ctx.beginPath();
    ctx.arc(this.px, this.py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E1713';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Chef toque hat!
    ctx.fillStyle = '#FFF';
    ctx.beginPath();
    ctx.arc(this.px, this.py - 5, 9, 0, Math.PI * 2);
    ctx.fill();

    // Top HUD Bar inside Raid Canvas
    ctx.fillStyle = 'rgba(18, 20, 17, 0.88)';
    ctx.fillRect(0, 0, this.W, 40);
    ctx.fillStyle = '#E8B239';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🗺️ ${this.map.name} · WASD 或鼠标点击移动，靠近货箱自动搜刮！`, 14, 25);

    const sec = Math.ceil(this.timeLeft);
    ctx.fillStyle = sec <= 15 ? '#FF5E4D' : '#52E0A1';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`⏱ 剩余 ${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`, this.W - 14, 26);

    // Extraction Countdown Tarkov Banner!
    if (this.extractProgress > 0.05) {
      const rem = Math.max(0, 2.8 - this.extractProgress).toFixed(1);
      ctx.fillStyle = 'rgba(20, 70, 44, 0.94)';
      drawRoundRect(ctx, this.W / 2 - 170, 56, 340, 52, 12);
      ctx.fill();
      ctx.strokeStyle = '#52E0A1';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🚚 正在装车撤离… ${rem}s`, this.W / 2, 87);
    }

    // Bump damage red flash
    if (this.bumpFlash > 0) {
      ctx.fillStyle = `rgba(220, 45, 35, ${this.bumpFlash * 0.35})`;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠️ 被人群/巡查耽误了！剩余时间 -6秒！', this.W / 2, 125);
    }
  }
}

export { RARITY_COLORS };
