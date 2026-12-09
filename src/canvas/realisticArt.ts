import { ActiveOrder, RecipeDef } from '../types';
import { drawPlatedDish, drawRoundRect } from './foodRenderer';
import { getDinerSprite, getPrepKeyForRecipe, getPrepSprite } from './spriteBank';

// ============================================================================
// Ultra-Detailed Painterly 2D Culinary Renderer (V2.0 — Papa's Gameria Grade!)
// Realistic ingredients, metallic/wooden tools, 3D-arcing wok food chunks,
// brass analog cook gauges, visual order tickets, & expressive blinking diners!
// ============================================================================

export interface WokChunk {
  angle: number;
  dist: number;
  size: number;
  color: string;
  accent: string;
  shape: 'cube' | 'wedge' | 'strip' | 'oval' | 'ring';
  spinSpeed: number;
  phase: number;
}

/**
 * Generates 22 realistic individual diced/sliced food pieces for the live Chinese Wok!
 */
export function generateWokChunks(recipe: RecipeDef): WokChunk[] {
  const s = recipe.visualStyle;
  const palettes: Record<string, { color: string; accent: string; shape: WokChunk['shape'] }[]> = {
    tomato_egg: [
      { color: '#E03B26', accent: '#FF8A75', shape: 'wedge' },
      { color: '#F7C948', accent: '#FFF1A8', shape: 'cube' },
      { color: '#38A84E', accent: '#7AE088', shape: 'ring' },
    ],
    fried_rice: [
      { color: '#F2C75C', accent: '#FFF3BD', shape: 'oval' },
      { color: '#E8734A', accent: '#F7B494', shape: 'oval' },
      { color: '#45A852', accent: '#8CE094', shape: 'ring' },
      { color: '#D94336', accent: '#F79A92', shape: 'cube' },
    ],
    mapo_tofu: [
      { color: '#FAF4E4', accent: '#FFFFFF', shape: 'cube' },
      { color: '#B82214', accent: '#E84D2C', shape: 'oval' },
      { color: '#349E48', accent: '#7AE088', shape: 'ring' },
    ],
    kungpao: [
      { color: '#C96832', accent: '#F0A46C', shape: 'cube' },
      { color: '#D49A52', accent: '#F2C98A', shape: 'oval' },
      { color: '#C71F16', accent: '#FF5745', shape: 'strip' },
      { color: '#3B9E4B', accent: '#80D98E', shape: 'ring' },
    ],
    chili_pork: [
      { color: '#9E4B2E', accent: '#E8A88C', shape: 'strip' },
      { color: '#2E8A3E', accent: '#6CE07A', shape: 'strip' },
      { color: '#D6281E', accent: '#FF6B57', shape: 'strip' },
    ],
    beef_hofun: [
      { color: '#A66838', accent: '#D69E68', shape: 'strip' },
      { color: '#6E2E1E', accent: '#A6543C', shape: 'strip' },
      { color: '#F5EAD0', accent: '#FFF', shape: 'strip' },
      { color: '#3E9E4C', accent: '#82DF90', shape: 'strip' },
    ],
    shuizhu_beef: [
      { color: '#872B22', accent: '#C95E50', shape: 'strip' },
      { color: '#D62418', accent: '#FF6947', shape: 'strip' },
      { color: '#FAF0D4', accent: '#FFF', shape: 'oval' },
    ],
    saffron_risotto: [
      { color: '#F2BC3D', accent: '#FFE68F', shape: 'oval' },
      { color: '#E86A3C', accent: '#FFB08A', shape: 'wedge' },
      { color: '#3CA358', accent: '#8CE09F', shape: 'ring' },
    ],
    white_truffle_risotto: [
      { color: '#F5EBD0', accent: '#FFFDF5', shape: 'oval' },
      { color: '#D4BC94', accent: '#EFE0C4', shape: 'wedge' },
      { color: '#F5C443', accent: '#FFF0A8', shape: 'cube' },
    ],
  };

  const pal = palettes[s] || palettes.kungpao;
  const chunks: WokChunk[] = [];
  for (let i = 0; i < 24; i++) {
    const p = pal[i % pal.length];
    chunks.push({
      angle: (i / 24) * Math.PI * 2 + (i % 3) * 0.25,
      dist: 12 + ((i * 23) % 62),
      size: 7 + (i % 4) * 2.8,
      color: p.color,
      accent: p.accent,
      shape: p.shape,
      spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 4) * 0.6),
      phase: i * 0.42,
    });
  }
  return chunks;
}

/**
 * Draws realistic raw culinary ingredients on the butcher block that visually split
 * along exact cut lines with realistic cross-sections (tomato seeds, marbled beef, tofu, potato, fish!).
 */
export function drawRealisticPrepIngredient(
  ctx: CanvasRenderingContext2D,
  recipe: RecipeDef,
  cutLines: { x: number; cut: boolean }[],
  doughScale: number,
  brushPoints: { x: number; y: number; painted: boolean }[],
  t: number
): void {
  const s = recipe.visualStyle;
  const prepSprite = getPrepSprite(getPrepKeyForRecipe(recipe));

  if (recipe.prepMethod === 'dough') {
    // Realistic flour-dusted Neapolitan dough / Lanzhou hand-pulled dough!
    ctx.save();
    const flourGrad = ctx.createRadialGradient(580, 360, 40, 580, 360, 235);
    flourGrad.addColorStop(0, 'rgba(255, 250, 240, 0.36)');
    flourGrad.addColorStop(0.65, 'rgba(255, 248, 235, 0.14)');
    flourGrad.addColorStop(1, 'rgba(255, 248, 235, 0)');
    ctx.fillStyle = flourGrad;
    ctx.beginPath();
    ctx.ellipse(580, 360, 240, 155, 0, 0, Math.PI * 2);
    ctx.fill();

    const rx = 185 * doughScale;
    const ry = 135 * doughScale;
    if (prepSprite) {
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(584, 372, rx * 0.92, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(prepSprite, 580 - rx * 1.15, 360 - ry * 1.15, rx * 2.3, ry * 2.3);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(584, 368, rx * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
      const doughGrad = ctx.createRadialGradient(555, 335, rx * 0.12, 580, 360, rx);
      doughGrad.addColorStop(0, '#FFF8E8');
      doughGrad.addColorStop(0.72, '#F2DFBE');
      doughGrad.addColorStop(0.9, '#DEC193');
      doughGrad.addColorStop(1, '#C4A16E');
      ctx.fillStyle = doughGrad;
      ctx.beginPath();
      ctx.ellipse(580, 360, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (doughScale < 0.99) {
      const pulse = Math.sin(t * 6) * 8;
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(580, 360, 188, 136, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const ax = 580 + dx * (rx + 18 + pulse);
        const ay = 360 + dy * (ry + 16 + pulse);
        ctx.fillStyle = '#FFE066';
        ctx.beginPath();
        ctx.arc(ax, ay, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (recipe.prepMethod === 'sauce_brush' || recipe.prepMethod === 'marinate') {
    ctx.save();
    const isItalian = recipe.cuisine === 'italian';
    if (prepSprite) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(586, 376, 175, 112, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(prepSprite, 580 - 185, 360 - 145, 370, 290);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      drawRoundRect(ctx, 405, 260, 354, 206, 42);
      ctx.fill();
      ctx.fillStyle = isItalian ? '#E8CFA2' : '#9E2B24';
      drawRoundRect(ctx, 400, 255, 354, 202, 40);
      ctx.fill();
    }

    for (const pt of brushPoints) {
      if (pt.painted) {
        const sGrad = ctx.createRadialGradient(pt.x - 10, pt.y - 10, 4, pt.x, pt.y, 48);
        if (isItalian) {
          sGrad.addColorStop(0, 'rgba(224, 56, 36, 0.88)');
          sGrad.addColorStop(1, 'rgba(168, 28, 18, 0.72)');
        } else {
          sGrad.addColorStop(0, 'rgba(148, 46, 22, 0.86)');
          sGrad.addColorStop(1, 'rgba(84, 22, 12, 0.72)');
        }
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.ellipse(pt.x - 14, pt.y - 14, 14, 7, -0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.9)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 20 + Math.sin(t * 7 + pt.x) * 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // ---- CHOP MODE: Physically Slice the REAL Studio-Painted Raw Ingredient PNG!! ----
  ctx.save();
  const segCount = cutLines.length + 1;
  const startX = 335;
  const totalW = 490;
  const segW = totalW / segCount;

  if (prepSprite) {
    const imgW = 470;
    const imgH = 310;
    const imgX = 580 - imgW / 2;
    const imgY = 360 - imgH / 2;

    for (let i = 0; i < segCount; i++) {
      let shift = 0;
      for (let c = 0; c < cutLines.length; c++) {
        if (cutLines[c].cut) {
          if (i <= c) shift -= 8;
          else shift += 8;
        }
      }
      const clipX = i === 0 ? imgX - 20 : startX + i * segW;
      const clipRight = i === segCount - 1 ? imgX + imgW + 20 : startX + (i + 1) * segW;
      const clipW = clipRight - clipX;

      ctx.save();
      ctx.translate(shift, 0);
      ctx.beginPath();
      ctx.rect(clipX, imgY - 15, clipW, imgH + 30);
      ctx.clip();

      // Ground contact shadow under sliced painted piece
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(prepSprite, imgX, imgY, imgW, imgH);
      ctx.restore();
    }
  } else {
    // Fallback vector slicing if PNG still loading
    for (let i = 0; i < segCount; i++) {
      let shift = 0;
      for (let c = 0; c < cutLines.length; c++) {
        if (cutLines[c].cut) shift += i <= c ? -6 : 6;
      }
      ctx.fillStyle = '#B8332C';
      drawRoundRect(ctx, startX + i * segW + shift, 290, segW - 3, 142, 16);
      ctx.fill();
    }
  }

  // Animated glowing golden knife-cut lines with downward slicing chevron cues!
  for (const line of cutLines) {
    if (line.cut) continue;
    ctx.save();
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(line.x, 235);
    ctx.lineTo(line.x, 485);
    ctx.stroke();
    ctx.setLineDash([]);

    const cy = 224 + Math.sin(t * 7 + line.x) * 5;
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.moveTo(line.x - 9, cy - 6);
    ctx.lineTo(line.x + 9, cy - 6);
    ctx.lineTo(line.x, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Draws a gleaming, beveled realistic Chef's Knife (or Modded Damascus/Imperial Cleaver!)
 */
export function drawChefKnife(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  slashAnim: number,
  bodyColor: string,
  accentColor: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.42 + slashAnim * 0.68);

  // Drop shadow on cutting board
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.moveTo(-64, -18);
  ctx.lineTo(28, -22);
  ctx.lineTo(28, 30);
  ctx.lineTo(-54, 22);
  ctx.closePath();
  ctx.fill();

  // Metallic forged blade gradient
  const bladeGrad = ctx.createLinearGradient(-64, -24, 26, 24);
  bladeGrad.addColorStop(0, '#E8EEF5');
  bladeGrad.addColorStop(0.4, bodyColor);
  bladeGrad.addColorStop(0.85, '#6C757D');
  bladeGrad.addColorStop(1, accentColor);
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-66, -22);
  ctx.lineTo(24, -26);
  ctx.lineTo(24, 24);
  ctx.quadraticCurveTo(-24, 26, -60, 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2B3036';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Razor-sharp gleaming bottom bevel edge!
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-58, 12);
  ctx.quadraticCurveTo(-24, 23, 22, 22);
  ctx.stroke();

  // Brass bolster collar
  ctx.fillStyle = '#D9A441';
  drawRoundRect(ctx, 22, -14, 12, 26, 3);
  ctx.fill();

  // Polished rosewood ergonomic handle with 3 brass rivets
  const hGrad = ctx.createLinearGradient(34, -12, 34, 12);
  hGrad.addColorStop(0, '#8C4D2B');
  hGrad.addColorStop(0.5, '#5E2E16');
  hGrad.addColorStop(1, '#3D1C0D');
  ctx.fillStyle = hGrad;
  drawRoundRect(ctx, 32, -11, 66, 20, 8);
  ctx.fill();
  ctx.strokeStyle = '#261208';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#F2C76E';
  for (const rx of [46, 64, 82]) {
    ctx.beginPath();
    ctx.arc(rx, -1, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Metallic slash trail glint during chop!
  if (slashAnim > 0.15) {
    ctx.strokeStyle = `rgba(255, 250, 220, ${slashAnim * 0.85})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-20, 0, 56, 0.4, 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a realistic wooden sauce ladle / basting brush for Prep Station.
 */
export function drawBastingBrush(ctx: CanvasRenderingContext2D, x: number, y: number, isRedSauce: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.55);
  // Wooden handle
  ctx.fillStyle = '#8C5932';
  drawRoundRect(ctx, 8, -7, 68, 14, 6);
  ctx.fill();
  ctx.strokeStyle = '#3B2312';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Metal ferrule
  ctx.fillStyle = '#C2CCD4';
  ctx.fillRect(-4, -9, 14, 18);
  // Bristles dipped in glossy sauce!
  ctx.fillStyle = '#E8D5B0';
  drawRoundRect(ctx, -30, -11, 26, 22, 4);
  ctx.fill();
  ctx.fillStyle = isRedSauce ? '#D42E1E' : '#7D2816';
  drawRoundRect(ctx, -32, -11, 14, 22, 4);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws Papa's Burgeria-style gleaming Brass Analog Cooking Gauge!
 * Eliminates ugly rectangular progress bars and text clutter!
 */
export function drawBrassCookDial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  heatProgress: number, // 0..118
  idealMin: number,
  idealMax: number,
  t: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const inSweet = heatProgress >= idealMin && heatProgress <= idealMax;
  const burning = heatProgress > idealMax;

  // Outer glow when in Sweet Spot or Burning!
  if (inSweet || burning) {
    const glow = ctx.createRadialGradient(0, 0, radius * 0.7, 0, 0, radius * 1.45);
    glow.addColorStop(0, burning ? `rgba(235, 55, 40, ${0.55 + Math.sin(t * 14) * 0.25})` : `rgba(82, 224, 145, ${0.45 + Math.sin(t * 9) * 0.2})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brass casing bezel
  const bezel = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bezel.addColorStop(0, '#F5D689');
  bezel.addColorStop(0.5, '#B88435');
  bezel.addColorStop(1, '#6E4B18');
  ctx.fillStyle = bezel;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
  ctx.fill();

  // Cream porcelain dial face
  ctx.fillStyle = '#FAF3E6';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Colored temperature zone wedges (-210deg to +30deg = 240deg sweep)
  const startA = Math.PI * 0.8;
  const sweep = Math.PI * 1.4;
  const valToAngle = (v: number) => startA + (Math.min(115, Math.max(0, v)) / 115) * sweep;

  // Raw cool zone
  ctx.strokeStyle = '#5CA4D6';
  ctx.lineWidth = radius * 0.26;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, valToAngle(0), valToAngle(idealMin));
  ctx.stroke();

  // Golden-Green Sweet Spot zone
  ctx.strokeStyle = '#2FB86A';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, valToAngle(idealMin), valToAngle(idealMax));
  ctx.stroke();

  // Danger Burn zone
  ctx.strokeStyle = '#D93B2B';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.76, valToAngle(idealMax), valToAngle(115));
  ctx.stroke();

  // Tick marks
  ctx.strokeStyle = '#4A3A2C';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 8; i++) {
    const a = startA + (i / 8) * sweep;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.56, Math.sin(a) * radius * 0.56);
    ctx.lineTo(Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9);
    ctx.stroke();
  }

  // Sweeping red/brass needle
  const needleA = valToAngle(heatProgress);
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(needleA) * radius * 0.74, Math.sin(needleA) * radius * 0.74);
  ctx.stroke();

  ctx.fillStyle = inSweet ? '#2FB86A' : burning ? '#D93B2B' : '#B88435';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Center status icon (✔ or 🔥)
  if (inSweet) {
    ctx.fillStyle = '#197A42';
    ctx.font = `bold ${Math.round(radius * 0.44)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓', 0, radius * 0.48);
  } else if (burning) {
    ctx.fillStyle = '#D93B2B';
    ctx.font = `bold ${Math.round(radius * 0.44)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, radius * 0.48);
  }

  ctx.restore();
}

/**
 * Draws realistic hammered iron wok + roaring layered blue/orange flames + 3D-arcing individual chunks!
 */
export function drawHammeredWokWithFood(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  flameLevel: number,
  tossAnim: number,
  heatProgress: number,
  seasoned: boolean,
  chunks: WokChunk[],
  bodyColor: string,
  accentColor: string,
  t: number
): void {
  ctx.save();

  // 1. Multi-layer realistic gas range flames licking beneath & around the wok!
  const flameIntensity = chunks.length > 0 ? flameLevel : 0.4;
  for (let i = -5; i <= 5; i++) {
    const fx = cx + i * 21;
    const baseH = 22 + flameIntensity * 19 + tossAnim * 48;
    const h = baseH + Math.sin(t * 22 + i * 1.9) * 11;
    // Outer orange flame tongue
    ctx.fillStyle = flameLevel === 3 || tossAnim > 0.2 ? 'rgba(255, 102, 28, 0.88)' : 'rgba(245, 160, 48, 0.8)';
    ctx.beginPath();
    ctx.moveTo(fx - 13, cy + 56);
    ctx.quadraticCurveTo(fx - 4, cy + 56 - h * 0.7, fx, cy + 56 - h);
    ctx.quadraticCurveTo(fx + 4, cy + 56 - h * 0.7, fx + 13, cy + 56);
    ctx.fill();
    // Bright blue/white gas jet core
    ctx.fillStyle = 'rgba(110, 210, 255, 0.78)';
    ctx.beginPath();
    ctx.moveTo(fx - 5, cy + 56);
    ctx.quadraticCurveTo(fx, cy + 56 - h * 0.45, fx + 5, cy + 56);
    ctx.fill();
  }

  // 2. Wok physical lift & tilt during Wok Toss!
  const liftY = Math.sin(tossAnim * Math.PI) * 34;
  ctx.translate(cx, cy - liftY);
  ctx.rotate(-tossAnim * 0.18);

  // Drop shadow on stove
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(6, 18 + liftY * 0.5, 134, 82, 0, 0, Math.PI * 2);
  ctx.fill();

  // Walnut insulated wok handle with brass ferrule
  const hGrad = ctx.createLinearGradient(112, -12, 112, 14);
  hGrad.addColorStop(0, '#965A32');
  hGrad.addColorStop(0.5, '#5E341A');
  hGrad.addColorStop(1, '#3B1E0E');
  ctx.fillStyle = hGrad;
  drawRoundRect(ctx, 114, -12, 68, 22, 9);
  ctx.fill();
  ctx.fillStyle = '#D9A441';
  ctx.fillRect(112, -13, 12, 24);

  // Outer hammered cast-iron body
  const outerGrad = ctx.createRadialGradient(-30, -25, 18, 0, 0, 136);
  outerGrad.addColorStop(0, accentColor);
  outerGrad.addColorStop(0.35, bodyColor);
  outerGrad.addColorStop(1, '#14161A');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 134, 84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,245,220,0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Deep concave seasoned wok interior
  const innerGrad = ctx.createRadialGradient(0, 8, 12, 0, 4, 120);
  innerGrad.addColorStop(0, '#2B2F36');
  innerGrad.addColorStop(0.6, '#1A1C21');
  innerGrad.addColorStop(1, '#0F1014');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.ellipse(0, 4, 118, 69, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hammered iron texture rings
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1.5;
  for (let r = 36; r <= 96; r += 28) {
    ctx.beginPath();
    ctx.ellipse(0, 6, r, r * 0.58, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Sizzling oil & glossy glazed sauce pool + 24 individual tumbling 3D-arcing ingredients!
  if (chunks.length > 0) {
    const oilGrad = ctx.createRadialGradient(0, 10, 6, 0, 10, 86);
    oilGrad.addColorStop(0, seasoned ? 'rgba(186, 54, 24, 0.78)' : 'rgba(230, 175, 65, 0.45)');
    oilGrad.addColorStop(1, 'rgba(120, 42, 16, 0)');
    ctx.fillStyle = oilGrad;
    ctx.beginPath();
    ctx.ellipse(0, 10, 88, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    const searDark = heatProgress > 94 ? Math.min(0.68, (heatProgress - 94) * 0.03) : 0;

    for (const ch of chunks) {
      const orbitA = ch.angle + t * (1.2 + flameLevel * 0.45) + tossAnim * 2.8;
      const fx = Math.cos(orbitA) * ch.dist;
      const baseFy = Math.sin(orbitA) * ch.dist * 0.55 + 6;
      // Realistic parabolic leap into the air when tossing!
      const tossHeight = Math.sin(tossAnim * Math.PI) * (75 + Math.sin(ch.phase) * 32);
      const fy = baseFy - tossHeight;
      const scale = 1 + (tossHeight / 140) * 0.45;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(scale, scale);
      ctx.rotate(t * ch.spinSpeed + tossAnim * 4);

      // Subtle shadow beneath airborne piece
      if (tossHeight > 8) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(0, tossHeight * 0.5, ch.size * 0.8, ch.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = ch.color;
      if (ch.shape === 'cube') {
        drawRoundRect(ctx, -ch.size * 0.65, -ch.size * 0.55, ch.size * 1.3, ch.size * 1.1, 3);
        ctx.fill();
      } else if (ch.shape === 'strip') {
        drawRoundRect(ctx, -ch.size, -ch.size * 0.35, ch.size * 2, ch.size * 0.7, 3);
        ctx.fill();
      } else if (ch.shape === 'wedge') {
        ctx.beginPath();
        ctx.arc(0, 0, ch.size, 0, Math.PI * 1.25);
        ctx.closePath();
        ctx.fill();
      } else if (ch.shape === 'ring') {
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, ch.size * 0.6, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, ch.size * 0.85, ch.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Oil sheen highlight on each food chunk
      ctx.fillStyle = ch.accent;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(-ch.size * 0.2, -ch.size * 0.2, ch.size * 0.28, 0, Math.PI * 2);
      ctx.fill();

      if (searDark > 0) {
        ctx.fillStyle = `rgba(18, 12, 8, ${searDark})`;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, ch.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Roaring golden Wok-Hei flame burst UP OVER the wok lip during toss!
    if (tossAnim > 0.15) {
      for (let i = -3; i <= 3; i++) {
        const fx = i * 28;
        const fh = 55 + tossAnim * 75 + Math.sin(t * 28 + i) * 18;
        const fg = ctx.createLinearGradient(fx, 10, fx, 10 - fh);
        fg.addColorStop(0, 'rgba(255, 110, 20, 0.85)');
        fg.addColorStop(0.5, 'rgba(255, 205, 55, 0.72)');
        fg.addColorStop(1, 'rgba(255, 240, 150, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(fx - 22, 12);
        ctx.quadraticCurveTo(fx, 12 - fh, fx + 22, 12);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Draws realistic sizzling American Grill Patty / Steak + Melting Cheddar + Slotted Metal Smash Spatula!
 */
export function drawSizzlingGrillMeat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  recipe: RecipeDef,
  heatProgress: number,
  flipped: boolean,
  smashHold: boolean,
  flipAnim: number,
  spatulaColor: string,
  t: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Sizzling oil halo around meat on hot stainless steel griddle
  ctx.fillStyle = 'rgba(255, 200, 95, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 78 + Math.sin(t * 16) * 3, 48 + Math.cos(t * 14) * 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3D Flip foreshortening & leap!
  const leapY = Math.sin(flipAnim * Math.PI) * 36;
  const flipScaleY = Math.max(0.25, Math.abs(Math.cos(flipAnim * Math.PI)));
  ctx.translate(0, -leapY);
  ctx.scale(smashHold ? 1.12 : 1, (smashHold ? 0.9 : 1) * flipScaleY);

  // Real studio-painted Raw -> Seared Angus Patty / Ribeye Steak crossfade!
  const isSteak = recipe.visualStyle.includes('steak') || recipe.visualStyle.includes('ribeye') || recipe.visualStyle.includes('tomahawk') || recipe.visualStyle.includes('bistecca');
  const rawSprite = getPrepSprite(isSteak ? 'raw_beef_steak' : 'grill_raw_patty');
  const cookedSprite = getPrepSprite(isSteak ? 'grill_seared_steak' : 'layer_cooked_patty');
  const cheeseSprite = getPrepSprite('layer_cheese_tomato');

  if (rawSprite && cookedSprite) {
    const sw = isSteak ? 178 : 162;
    const sh = isSteak ? 128 : 112;
    const cookBlend = Math.min(1, Math.max(0, (heatProgress - 18) / 58));

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 6;
    ctx.globalAlpha = 1 - cookBlend * 0.85;
    ctx.drawImage(rawSprite, -sw / 2, -sh / 2, sw, sh);
    ctx.globalAlpha = cookBlend;
    ctx.drawImage(cookedSprite, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();

    // Melting golden cheddar cheese layer draping over flipped burger patty!
    if (flipped && recipe.assembleMethod === 'burger_stack' && heatProgress > 44 && cheeseSprite) {
      ctx.drawImage(cheeseSprite, -74, -46, 148, 72);
    }
    // Char darkening if overcooked
    if (heatProgress > 96) {
      ctx.fillStyle = `rgba(18, 10, 6, ${Math.min(0.65, (heatProgress - 96) * 0.032)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, sw * 0.42, sh * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const cookFrac = Math.min(1, heatProgress / 88);
    const r = Math.round(196 - cookFrac * 108);
    const g = Math.round(68 - cookFrac * 24);
    const b = Math.round(60 - cookFrac * 35);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 64, 38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated Stainless Smash Spatula hovering / pressing down!
  if (smashHold || flipAnim > 0.05) {
    ctx.save();
    ctx.translate(42, smashHold ? -8 : -22);
    ctx.rotate(smashHold ? 0.05 : -0.35);
    ctx.fillStyle = spatulaColor;
    drawRoundRect(ctx, -64, -22, 68, 44, 6);
    ctx.fill();
    ctx.strokeStyle = '#2B3036';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Slotted cutouts
    ctx.fillStyle = '#2A2520';
    for (let sx = -52; sx <= -12; sx += 18) {
      drawRoundRect(ctx, sx, -12, 8, 24, 3);
      ctx.fill();
    }
    // Wood handle
    ctx.fillStyle = '#734222';
    drawRoundRect(ctx, 12, -8, 54, 16, 6);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws realistic commercial chrome Wire Fry Basket bubbling inside golden oil!
 */
export function drawWireFryBasket(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  recipe: RecipeDef,
  heatProgress: number,
  shakeAnim: number,
  t: number
): void {
  ctx.save();
  const shakeY = Math.sin(shakeAnim * Math.PI * 3) * 14;
  ctx.translate(cx, cy - shakeY);

  // Golden churning oil bubbles
  for (let i = 0; i < 16; i++) {
    const bx = -105 + ((i * 39 + t * 28) % 210);
    const by = -22 + Math.sin(t * 10 + i * 1.3) * 20;
    ctx.fillStyle = 'rgba(255, 242, 185, 0.55)';
    ctx.beginPath();
    ctx.arc(bx, by, 3 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }

  // Color progression: Pale raw -> Golden Crispy -> Dark Burnt
  const f = Math.min(1, heatProgress / 82);
  const foodCol =
    heatProgress > 96
      ? '#4A2B14'
      : f < 0.45
      ? '#F7E7AE'
      : '#EBA628';

  // Individual golden fries / crispy chicken / pork / fish pieces inside basket
  for (let i = 0; i < 14; i++) {
    const px = -72 + (i % 7) * 23 + Math.sin(i * 3) * 5;
    const py = -12 + Math.floor(i / 7) * 18 + Math.sin(t * 7 + i) * 2;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((i % 5 - 2) * 0.22);
    ctx.fillStyle = foodCol;
    if (recipe.visualStyle === 'golden_fries') {
      drawRoundRect(ctx, -16, -4, 32, 9, 3);
    } else {
      drawRoundRect(ctx, -14, -9, 28, 18, 7);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 58, 12, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Chrome wire mesh basket frame & lattice
  ctx.strokeStyle = '#DCE4EC';
  ctx.lineWidth = 3;
  drawRoundRect(ctx, -92, -28, 184, 58, 8);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(220, 230, 240, 0.52)';
  ctx.lineWidth = 1.2;
  for (let x = -76; x <= 76; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, -26); ctx.lineTo(x, 28); ctx.stroke();
  }
  for (let y = -14; y <= 14; y += 14) {
    ctx.beginPath(); ctx.moveTo(-90, y); ctx.lineTo(90, y); ctx.stroke();
  }

  // Heat-insulated red/brass fryer basket handle
  ctx.fillStyle = '#C9382B';
  drawRoundRect(ctx, 88, -10, 38, 18, 6);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws realistic baking pizza/roast inside the brick oven with an animated wooden Pizza Peel & quadrant indicators!
 */
export function drawOvenFoodAndPeel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  recipe: RecipeDef,
  heatProgress: number,
  rotationAngle: number,
  quadrants: [boolean, boolean, boolean, boolean],
  peelColor: string,
  t: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Crackling warm wood-fire embers glow along rear brick wall
  for (let i = -3; i <= 3; i++) {
    const ex = i * 24;
    const ey = -46 + Math.abs(i) * 4;
    const h = 16 + Math.sin(t * 14 + i * 2) * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 115, 25, 0.78)' : 'rgba(255, 200, 60, 0.72)';
    ctx.beginPath();
    ctx.moveTo(ex - 10, ey);
    ctx.quadraticCurveTo(ex, ey - h, ex + 10, ey);
    ctx.fill();
  }

  // Wooden / Perforated Aluminum Pizza Peel handle peeking out from hearth mouth
  ctx.fillStyle = peelColor;
  drawRoundRect(ctx, -10, 34, 20, 52, 6);
  ctx.fill();
  ctx.strokeStyle = '#4A2B14';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rotating Pizza / Peking Duck / BBQ Ribs on glowing stone floor
  ctx.save();
  ctx.rotate(rotationAngle);
  drawPlatedDish(ctx, recipe, 0, 0, 54, heatProgress / 100, true, false);
  ctx.restore();

  // 4-Quadrant Even-Bake visual indicator gems around rim (replaces text!)
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2 - Math.PI / 4;
    const gx = Math.cos(a) * 66;
    const gy = Math.sin(a) * 52;
    ctx.fillStyle = quadrants[q] ? '#4DB87A' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1C1410';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws realistic boiling pasta / hand-pulled noodle strands swaying in a stainless strainer basket!
 */
export function drawBoilingPastaBasket(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  recipe: RecipeDef,
  stirAnim: number,
  t: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Rolling salted boiling foam rings
  for (let i = 0; i < 14; i++) {
    const bx = -88 + ((i * 33 + t * 24) % 176);
    const by = -18 + Math.cos(t * 9 + i) * 18;
    ctx.fillStyle = 'rgba(235, 248, 255, 0.62)';
    ctx.beginPath();
    ctx.arc(bx, by, 3.5 + (i % 3.5), 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying golden pasta / Lanzhou noodle strands!
  ctx.save();
  ctx.rotate(Math.sin(stirAnim * Math.PI * 2) * 0.25);
  ctx.strokeStyle = recipe.cuisine === 'chinese' ? '#FAF0CC' : '#F2CA5E';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const wave = Math.sin(t * 7 + i * 0.9) * 8;
    ctx.beginPath();
    ctx.moveTo(-64, i * 7);
    ctx.bezierCurveTo(-20, i * 7 + wave, 20, i * 7 - wave, 64, i * 7);
    ctx.stroke();
  }
  ctx.restore();

  // Stainless steel mesh pasta spider rim
  ctx.strokeStyle = '#D8E3EC';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 78, 30, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an animated Finishing Tool following mouse on Station 4 (Cheese Grater / Hot Oil Ladle / Squeeze Bottle!)
 */
export function drawFinishingTool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cuisine: RecipeDef['cuisine'],
  isActive: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  if (cuisine === 'italian') {
    // Brushed steel Parmigiano Box Grater + Wedge of Parmigiano!
    ctx.rotate(isActive ? -0.35 : -0.18);
    ctx.fillStyle = '#CFD8E0';
    drawRoundRect(ctx, -20, -32, 40, 56, 6);
    ctx.fill();
    ctx.strokeStyle = '#4B5563';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#525C68';
    for (let gy = -20; gy <= 14; gy += 9) {
      for (let gx = -10; gx <= 10; gx += 10) {
        ctx.beginPath(); ctx.arc(gx, gy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Golden cheese wedge pressed to grater
    ctx.fillStyle = '#F5DA82';
    ctx.beginPath();
    ctx.moveTo(14, -18); ctx.lineTo(44, -6); ctx.lineTo(38, 16); ctx.lineTo(14, 10);
    ctx.closePath();
    ctx.fill();
  } else if (cuisine === 'chinese') {
    // Traditional hammered copper Hot-Oil Ladle pouring shimmering golden scallion oil!
    ctx.rotate(isActive ? -0.65 : -0.25);
    ctx.fillStyle = '#8C522B';
    drawRoundRect(ctx, 18, -6, 64, 12, 5);
    ctx.fill();
    const cup = ctx.createRadialGradient(-8, -4, 4, 0, 0, 26);
    cup.addColorStop(0, '#F5C469');
    cup.addColorStop(1, '#9E5422');
    ctx.fillStyle = cup;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E89B24';
    ctx.beginPath();
    ctx.arc(-4, 2, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic American Diner Squeeze Sauce Bottle (Mustard/BBQ/Truffle Mayo)
    ctx.rotate(isActive ? 2.4 : 2.1);
    ctx.fillStyle = '#E8A825';
    drawRoundRect(ctx, -16, -28, 32, 52, 8);
    ctx.fill();
    ctx.strokeStyle = '#6E460A';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, -28); ctx.lineTo(0, -48); ctx.lineTo(10, -28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws a rich, shaded, blinking, expressive animated Customer (Papa's Gameria style!).
 */
export function drawDetailedCustomer(
  ctx: CanvasRenderingContext2D,
  order: ActiveOrder,
  cx: number,
  cy: number,
  scale: number,
  t: number
): void {
  ctx.save();
  const breathe = Math.sin(t * 2.8 + order.avatarSeed) * 3;
  const impatientShake = order.patience < 28 ? Math.sin(t * 28) * 3.5 : 0;
  ctx.translate(cx + impatientShake, cy + breathe);
  ctx.scale(scale, scale);

  const isThief = order.archetype === 'thief';
  const isCritic = order.archetype === 'critic';
  const isRider = order.archetype === 'delivery_rider';
  const isBlogger = order.archetype === 'foodie_blogger';
  const isVip = order.archetype === 'vip_gourmet';

  // Use studio-painted transparent diner portrait sprite when available!
  const dinerKey = isThief
    ? 'diner_thief'
    : isCritic
    ? 'diner_critic'
    : isRider
    ? 'diner_rider'
    : isBlogger
    ? 'diner_blogger'
    : isVip
    ? 'diner_vip'
    : Math.floor(order.avatarSeed) % 2 === 0
    ? 'diner_woman'
    : 'diner_uncle';

  const dinerImg = getDinerSprite(dinerKey);
  if (dinerImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(dinerImg, -74, -84, 148, 178);
    ctx.restore();

    // Subtle red sweat/anger aura when patience is low!
    if (order.patience < 28 && !isThief) {
      ctx.fillStyle = 'rgba(220, 48, 36, 0.22)';
      ctx.beginPath();
      ctx.arc(0, -18, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    const badge = isCritic
      ? { icon: '⭐', label: '食评家', bg: '#7D3C98' }
      : isBlogger
      ? { icon: '🎥', label: '探店直播', bg: '#D63D52' }
      : isRider
      ? { icon: '🛵', label: '急单骑手', bg: '#C97B12' }
      : isVip
      ? { icon: '👑', label: 'VIP', bg: '#B58316' }
      : isThief
      ? { icon: '🥊', label: '点我拦截！', bg: '#C92B24' }
      : null;

    if (badge) {
      const txt = `${badge.icon} ${badge.label}`;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      const w = ctx.measureText(txt).width + 16;
      ctx.fillStyle = badge.bg;
      drawRoundRect(ctx, -w / 2, -92, w, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 0, -82);
    }

    ctx.restore();
    return;
  }

  // Soft depth drop shadow behind diner
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(4, 28, 46, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Detailed Torso & Jacket/Shirt Shading
  const outfitGrad = ctx.createLinearGradient(-44, 18, 44, 72);
  outfitGrad.addColorStop(0, isThief ? '#C92B24' : order.outfitColor);
  outfitGrad.addColorStop(1, '#1E1A18');
  ctx.fillStyle = outfitGrad;
  ctx.beginPath();
  ctx.moveTo(-46, 74);
  ctx.quadraticCurveTo(-44, 20, -14, 16);
  ctx.lineTo(14, 16);
  ctx.quadraticCurveTo(44, 20, 46, 74);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1E1510';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Shirt Collar / Lapels / Vest Accent
  ctx.fillStyle = '#FAF3E6';
  ctx.beginPath();
  ctx.moveTo(-14, 16); ctx.lineTo(0, 36); ctx.lineTo(14, 16);
  ctx.closePath();
  ctx.fill();

  if (isVip) {
    // Golden silk necktie & lapel pin
    ctx.fillStyle = '#F0B63A';
    ctx.beginPath();
    ctx.moveTo(-4, 22); ctx.lineTo(4, 22); ctx.lineTo(6, 54); ctx.lineTo(0, 62); ctx.lineTo(-6, 54);
    ctx.closePath();
    ctx.fill();
  } else if (isRider) {
    // High-vis delivery uniform stripes
    ctx.fillStyle = '#F7C93B';
    ctx.fillRect(-38, 34, 76, 12);
    ctx.fillStyle = '#E6F2FF';
    ctx.fillRect(-38, 48, 76, 5);
  } else if (isCritic) {
    // Burgundy silk cravat
    ctx.fillStyle = '#8E284E';
    ctx.beginPath();
    ctx.arc(0, 26, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shaded Neck
  ctx.fillStyle = order.skinTone;
  drawRoundRect(ctx, -10, 6, 20, 18, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(-10, 8, 20, 7);

  // Ears
  ctx.fillStyle = order.skinTone;
  ctx.beginPath();
  ctx.ellipse(-29, -12, 6, 9, -0.1, 0, Math.PI * 2);
  ctx.ellipse(29, -12, 6, 9, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Sculpted Shaded Head
  const skinGrad = ctx.createRadialGradient(-10, -24, 6, 0, -14, 34);
  skinGrad.addColorStop(0, '#FFF0E0');
  skinGrad.addColorStop(0.45, order.skinTone);
  skinGrad.addColorStop(1, '#BA8562');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(0, -15, 29, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2A1B14';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Soft warm rosy cheeks
  ctx.fillStyle = 'rgba(232, 108, 92, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-16, -6, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(16, -6, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Headwear
  if (isRider) {
    const hGrad = ctx.createLinearGradient(-30, -48, 30, -18);
    hGrad.addColorStop(0, '#FFE066');
    hGrad.addColorStop(1, '#D98E14');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.arc(0, -20, 32, Math.PI * 1.04, -0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(40, 58, 76, 0.85)';
    drawRoundRect(ctx, -26, -28, 52, 9, 4);
    ctx.fill();
  } else if (isCritic) {
    ctx.fillStyle = '#4B244F';
    ctx.beginPath();
    ctx.ellipse(-2, -41, 33, 12, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-3, -55, 6, 7);
  } else if (isThief) {
    // Classic sneaky red bandana + black domino eye mask
    ctx.fillStyle = '#D93829';
    ctx.beginPath();
    ctx.arc(0, -24, 31, Math.PI * 1.02, -0.02);
    ctx.fill();
    ctx.fillStyle = '#1F1C22';
    drawRoundRect(ctx, -27, -23, 54, 13, 6);
    ctx.fill();
  } else {
    ctx.fillStyle = order.hairColor;
    ctx.beginPath();
    ctx.arc(0, -23, 31, Math.PI * 0.96, 0.04);
    ctx.quadraticCurveTo(14, -30, 0, -26);
    ctx.quadraticCurveTo(-14, -30, -30, -18);
    ctx.fill();
    // Hair shine highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -25, 22, Math.PI * 1.25, Math.PI * 1.72);
    ctx.stroke();
  }

  // Expressive Blinking Eyes (with sclera + iris + glossy white catchlight!)
  const blinkPhase = (t + order.avatarSeed) % 4.2;
  const isBlinking = blinkPhase > 4.05;

  for (const ex of [-11, 11]) {
    if (isBlinking) {
      ctx.strokeStyle = '#241812';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - 5, -16);
      ctx.quadraticCurveTo(ex, -13, ex + 5, -16);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, -16, 5.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2A1E18';
      ctx.beginPath();
      ctx.arc(ex + (isThief ? 1.5 : 0), -16, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.beginPath();
      ctx.arc(ex - 1.2, -17.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Golden Monocle for Food Critic
  if (isCritic) {
    ctx.strokeStyle = '#F2C14E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(11, -16, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(19, -12);
    ctx.quadraticCurveTo(24, 6, 16, 22);
    ctx.stroke();
  }

  // Eyebrows reflecting mood
  ctx.strokeStyle = '#2A1D16';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  if (order.patience < 30) {
    ctx.beginPath();
    ctx.moveTo(-18, -26); ctx.lineTo(-6, -22);
    ctx.moveTo(18, -26); ctx.lineTo(6, -22);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-17, -24); ctx.quadraticCurveTo(-11, -27, -5, -24);
    ctx.moveTo(5, -24); ctx.quadraticCurveTo(11, -27, 17, -24);
    ctx.stroke();
  }

  // Subtle nose shadow
  ctx.strokeStyle = 'rgba(130, 78, 52, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.quadraticCurveTo(2.5, -8, -1, -6);
  ctx.stroke();

  // Expressive Mouth
  ctx.strokeStyle = '#5E241C';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (order.patience < 28) {
    ctx.arc(0, 4, 7, Math.PI + 0.25, -0.25);
  } else if (order.taken) {
    ctx.arc(0, -3, 7.5, 0.12, Math.PI - 0.12);
  } else {
    ctx.moveTo(-6, -1);
    ctx.quadraticCurveTo(0, 3, 6, -1);
  }
  ctx.stroke();

  // Blogger glowing ring-light phone prop!
  if (isBlogger) {
    ctx.fillStyle = '#1E232B';
    drawRoundRect(ctx, 29, -12, 16, 28, 3);
    ctx.fill();
    ctx.fillStyle = '#7CE0FF';
    ctx.fillRect(31, -9, 12, 20);
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(37, -18, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iconic Archetype Badge Pill above head
  const badge = isCritic
    ? { icon: '⭐', label: '食评家', bg: '#7D3C98' }
    : isBlogger
    ? { icon: '🎥', label: '探店直播', bg: '#D63D52' }
    : isRider
    ? { icon: '🛵', label: '急单骑手', bg: '#C97B12' }
    : isVip
    ? { icon: '👑', label: 'VIP', bg: '#B58316' }
    : isThief
    ? { icon: '🥊', label: '点我拦截！', bg: '#C92B24' }
    : null;

  if (badge) {
    const txt = `${badge.icon} ${badge.label}`;
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    const w = ctx.measureText(txt).width + 16;
    ctx.fillStyle = badge.bg;
    drawRoundRect(ctx, -w / 2, -68, w, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 0, -58);
  }

  ctx.restore();
}

/**
 * Draws Papa's Burgeria-style VISUAL Order Ticket on the overhead rail!
 * Minimal text — uses a real mini plated dish illustration + visual step/modifier icons!
 */
export function drawVisualOrderTicket(
  ctx: CanvasRenderingContext2D,
  ord: ActiveOrder,
  rec: RecipeDef,
  tx: number,
  selected: boolean,
  isReady: boolean,
  sideIcon: string | null
): void {
  ctx.save();
  // Ticket shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  drawRoundRect(ctx, tx + 3, 13, 202, 82, 8);
  ctx.fill();

  // Warm cream receipt paper
  ctx.fillStyle = selected ? '#FFFBF0' : '#F3E9D4';
  drawRoundRect(ctx, tx, 10, 202, 82, 8);
  ctx.fill();
  ctx.strokeStyle = isReady ? '#2FB86A' : selected ? '#E05A2B' : '#A6885E';
  ctx.lineWidth = selected || isReady ? 2.6 : 1.5;
  ctx.stroke();

  // Metallic rail clip at top center
  ctx.fillStyle = '#B8C2CC';
  drawRoundRect(ctx, tx + 86, 4, 30, 11, 3);
  ctx.fill();
  ctx.strokeStyle = '#5C6670';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Cuisine color header bar
  const cColor = rec.cuisine === 'chinese' ? '#D64531' : rec.cuisine === 'american' ? '#D9862B' : '#2F8A56';
  ctx.fillStyle = cColor;
  drawRoundRect(ctx, tx + 1, 11, 200, 19, 6);
  ctx.fill();

  ctx.fillStyle = '#FFF';
  ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`#${ord.ticketNumber} ${ord.customerName}`, tx + 8, 24);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(ord.patience)}%`, tx + 194, 24);

  // Miniature REALISTIC illustrated dish icon right on the ticket!!
  drawPlatedDish(ctx, rec, tx + 32, 58, 22, 0.78, true, false);

  // Dish short name + compact visual requirement icon badges
  ctx.fillStyle = '#241812';
  ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(rec.name.slice(0, 9), tx + 58, 46);

  // Visual icon pills (Prep / Heat device / Modifier / Side)
  const devIcon =
    rec.heatDevice === 'wok'
      ? '🍳'
      : rec.heatDevice === 'grill'
      ? '🥩'
      : rec.heatDevice === 'fryer'
      ? '🍟'
      : rec.heatDevice === 'oven'
      ? '🍕'
      : '🍝';
  const icons = `${rec.prepMethod !== 'none' ? '🔪' : ''}${devIcon}${ord.modifier ? '⭐' : ''}${sideIcon && !ord.sideServed ? sideIcon : ''}`;
  ctx.font = '13px sans-serif';
  ctx.fillText(icons, tx + 60, 68);

  // Crisp Cook / Serve visual button pill
  ctx.fillStyle = isReady ? '#2FB86A' : '#D64531';
  drawRoundRect(ctx, tx + 136, 52, 58, 26, 7);
  ctx.fill();
  ctx.fillStyle = '#FFF';
  ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isReady ? '🛎️上菜' : '🔥做菜', tx + 165, 69);

  // Patience bottom accent strip
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(tx + 8, 84, 186, 4);
  ctx.fillStyle = ord.patience > 50 ? '#3CA370' : ord.patience > 25 ? '#E8A825' : '#D93B2B';
  ctx.fillRect(tx + 8, 84, 186 * Math.max(0, ord.patience / 100), 4);

  ctx.restore();
}
