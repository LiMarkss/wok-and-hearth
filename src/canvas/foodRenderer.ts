import { ItemDef, RecipeDef, ActiveOrder } from '../types';
import { getDishSprite } from './spriteBank';

// ============================================================================
// High-Craft Procedural 2D Food, Item & Customer Renderer (HiDPI Canvas)
// Zero Japanese elements — Strictly Chinese / American Diner / Italian Trattoria
// ============================================================================

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const ITEM_PNG_MAP: Record<string, string> = {
  fresh_tomato: 'assets/food/prep/raw_tomato.png',
  san_marzano: 'assets/food/prep/raw_tomato.png',
  angus_patty: 'assets/food/prep/grill_raw_patty.png',
  beef_brisket: 'assets/food/prep/raw_beef_steak.png',
  dry_aged_ribeye: 'assets/food/prep/grill_seared_steak.png',
  tomahawk_steak: 'assets/food/dishes/us_tomahawk_feast.png',
  florentine_tbone: 'assets/food/dishes/it_bistecca.png',
  pork_belly: 'assets/food/prep/raw_pork_belly.png',
  pork_ribs: 'assets/food/dishes/us_smoked_ribs.png',
  smoked_bacon: 'assets/food/prep/layer_bacon.png',
  chicken_breast: 'assets/food/prep/raw_tofu_chicken.png',
  soft_tofu: 'assets/food/prep/raw_tofu_chicken.png',
  chicken_wings: 'assets/food/dishes/us_buffalo_wings.png',
  sausage_frank: 'assets/food/dishes/us_nyc_hotdog.png',
  fresh_fish: 'assets/food/prep/raw_fish.png',
  russet_potato: 'assets/food/prep/raw_potato.png',
  flour_00: 'assets/food/prep/raw_dough.png',
  hand_noodles: 'assets/food/prep/raw_dough.png',
  brioche_bun: 'assets/food/prep/layer_bun_top.png',
  lettuce_pickle: 'assets/food/prep/layer_lettuce.png',
  cheddar_cheese: 'assets/food/prep/layer_cheese_tomato.png',
  wild_mushroom: 'assets/food/prep/raw_mushroom_truffle.png',
  black_truffle: 'assets/food/prep/raw_mushroom_truffle.png',
  white_truffle: 'assets/food/prep/raw_mushroom_truffle.png',
  yunnan_matsutake: 'assets/food/prep/raw_mushroom_truffle.png',
  plum_syrup: 'assets/food/sides/plum_juice.png',
  cola_syrup: 'assets/food/sides/cola.png',
  espresso_beans: 'assets/food/sides/espresso.png',
  roast_duck_raw: 'assets/food/dishes/cn_peking_duck.png',
  abalone_deluxe: 'assets/food/dishes/cn_fotiaoqiang.png',
  king_shrimp: 'assets/food/dishes/it_saffron_risotto.png',
  prosciutto: 'assets/food/dishes/it_prosciutto_pizza.png',
  pepperoni: 'assets/food/dishes/it_diavola_pizza.png',
  mascarpone: 'assets/food/dishes/it_tiramisu.png',
};

/**
 * Returns real studio-painted transparent PNG sprite when mapped, falling back to crisp SVG icon.
 */
export function getItemSvgIcon(def: ItemDef): string {
  if (ITEM_PNG_MAP[def.id]) return ITEM_PNG_MAP[def.id];
  const c = def.color;
  const a = def.accentColor;
  let inner = '';

  switch (def.iconShape) {
    case 'meat':
      inner = `<ellipse cx="32" cy="34" rx="22" ry="16" fill="${c}" stroke="#2B1412" stroke-width="2.5"/>
        <path d="M16 30 Q26 24 38 30 T48 34" fill="none" stroke="${a}" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M18 39 Q30 35 44 40" fill="none" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="23" cy="33" r="4" fill="#FAF0E4" stroke="#8C6C54" stroke-width="1.5"/>`;
      break;
    case 'poultry':
      inner = `<ellipse cx="29" cy="30" rx="16" ry="13" fill="${c}" stroke="#592E1C" stroke-width="2.5"/>
        <rect x="38" y="34" width="14" height="6" rx="3" transform="rotate(28 38 34)" fill="#F7EBD5" stroke="#8F775A" stroke-width="1.5"/>
        <circle cx="50" cy="43" r="4" fill="#F7EBD5" stroke="#8F775A" stroke-width="1.5"/>
        <path d="M20 26 Q28 21 36 25" fill="none" stroke="${a}" stroke-width="2.5" stroke-linecap="round"/>`;
      break;
    case 'seafood':
      inner = `<path d="M12 34 Q28 14 48 26 Q54 32 48 40 Q28 50 12 34 Z" fill="${c}" stroke="#243B47" stroke-width="2.5"/>
        <polygon points="48,33 58,23 58,43" fill="${a}" stroke="#243B47" stroke-width="2"/>
        <circle cx="22" cy="30" r="2.6" fill="#1B1F23"/>
        <path d="M28 26 Q32 33 28 40 M36 25 Q40 33 36 41" fill="none" stroke="${a}" stroke-width="2" opacity="0.8"/>`;
      break;
    case 'tomato':
      inner = `<circle cx="32" cy="36" r="18" fill="${c}" stroke="#6B1710" stroke-width="2.5"/>
        <ellipse cx="25" cy="30" rx="5" ry="3" transform="rotate(-25 25 30)" fill="#FF8C7A" opacity="0.7"/>
        <path d="M32 18 L27 12 M32 18 L37 12 M32 18 L24 21 M32 18 L40 21" stroke="${a}" stroke-width="3.2" stroke-linecap="round"/>`;
      break;
    case 'chili':
      inner = `<path d="M18 46 Q24 24 46 18 Q48 28 34 44 Q24 52 18 46 Z" fill="${c}" stroke="#570D09" stroke-width="2.5"/>
        <path d="M46 18 Q50 12 54 14" fill="none" stroke="#3E8238" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="26" cy="40" r="2" fill="${a}"/><circle cx="34" cy="33" r="2" fill="${a}"/>`;
      break;
    case 'veggie':
      inner = `<circle cx="26" cy="36" r="13" fill="${c}" stroke="#1E4D24" stroke-width="2.2"/>
        <circle cx="38" cy="34" r="12" fill="${a}" stroke="#1E4D24" stroke-width="2.2"/>
        <circle cx="32" cy="26" r="11" fill="${c}" stroke="#1E4D24" stroke-width="2.2"/>
        <path d="M26 26 Q32 34 36 42" fill="none" stroke="#E4F5D0" stroke-width="2" opacity="0.7"/>`;
      break;
    case 'herb':
      inner = `<path d="M32 50 L32 22" stroke="#1E4D24" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="22" cy="34" rx="11" ry="7" transform="rotate(-30 22 34)" fill="${c}" stroke="#194220" stroke-width="2"/>
        <ellipse cx="42" cy="30" rx="11" ry="7" transform="rotate(28 42 30)" fill="${a}" stroke="#194220" stroke-width="2"/>
        <ellipse cx="32" cy="20" rx="9" ry="7" fill="${c}" stroke="#194220" stroke-width="2"/>`;
      break;
    case 'cheese':
      inner = `<polygon points="12,44 52,44 48,22 14,30" fill="${c}" stroke="#7A5218" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="24" cy="37" r="3.5" fill="${a}"/><circle cx="38" cy="35" r="4.2" fill="${a}"/><circle cx="31" cy="29" r="2.5" fill="${a}"/>`;
      break;
    case 'bun':
      inner = `<path d="M12 36 Q12 16 32 16 Q52 16 52 36 Z" fill="${c}" stroke="#693C13" stroke-width="2.5"/>
        <rect x="11" y="36" width="42" height="10" rx="4" fill="${a}" stroke="#693C13" stroke-width="2.2"/>
        <circle cx="24" cy="24" r="1.8" fill="#FFF7DF"/><circle cx="32" cy="22" r="1.8" fill="#FFF7DF"/><circle cx="40" cy="25" r="1.8" fill="#FFF7DF"/>`;
      break;
    case 'dough':
      inner = `<ellipse cx="32" cy="35" rx="21" ry="15" fill="${c}" stroke="#9C825C" stroke-width="2.5"/>
        <ellipse cx="32" cy="33" rx="15" ry="10" fill="${a}" opacity="0.45"/>
        <path d="M22 32 Q32 26 42 32" fill="none" stroke="#FFF" stroke-width="2" opacity="0.7" stroke-linecap="round"/>`;
      break;
    case 'noodle':
      inner = `<path d="M14 26 Q32 18 50 26 M14 33 Q32 25 50 33 M14 40 Q32 32 50 40 M16 46 Q32 39 48 46" fill="none" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M14 26 Q32 18 50 26 M14 40 Q32 32 50 40" fill="none" stroke="${a}" stroke-width="1.5" stroke-linecap="round"/>`;
      break;
    case 'rice':
      inner = `<path d="M12 34 Q14 52 32 52 Q50 52 52 34 Z" fill="#D94B38" stroke="#591C14" stroke-width="2.2"/>
        <path d="M14 34 Q32 14 50 34 Z" fill="${c}" stroke="${a}" stroke-width="2"/>
        <circle cx="26" cy="28" r="1.6" fill="${a}"/><circle cx="34" cy="25" r="1.6" fill="${a}"/><circle cx="39" cy="30" r="1.6" fill="${a}"/>`;
      break;
    case 'bottle':
      inner = `<rect x="26" y="10" width="12" height="10" rx="2" fill="${a}" stroke="#261B14" stroke-width="2"/>
        <path d="M26 20 L18 30 L18 52 Q18 55 22 55 L42 55 Q46 55 46 52 L46 30 L38 20 Z" fill="${c}" stroke="#261B14" stroke-width="2.5"/>
        <rect x="21" y="34" width="22" height="12" rx="2" fill="#FAF0DC" opacity="0.9"/>`;
      break;
    case 'jar':
      inner = `<rect x="19" y="13" width="26" height="8" rx="3" fill="${a}" stroke="#2E2118" stroke-width="2"/>
        <rect x="16" y="21" width="32" height="33" rx="6" fill="${c}" stroke="#2E2118" stroke-width="2.5"/>
        <rect x="20" y="30" width="24" height="14" rx="2" fill="#FFF4DE" opacity="0.9"/>`;
      break;
    case 'truffle':
      inner = `<path d="M16 36 Q15 20 32 16 Q49 20 48 36 Q46 50 32 50 Q18 50 16 36 Z" fill="${c}" stroke="#171210" stroke-width="2.5"/>
        <path d="M22 28 L29 33 L24 41 M36 25 L41 33 L35 42 M29 33 L36 33" fill="none" stroke="${a}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'mushroom':
      inner = `<rect x="26" y="33" width="12" height="19" rx="4" fill="${a}" stroke="#4D3520" stroke-width="2.2"/>
        <path d="M12 35 Q14 14 32 14 Q50 14 52 35 Z" fill="${c}" stroke="#4D3520" stroke-width="2.5"/>
        <circle cx="25" cy="24" r="2.8" fill="${a}" opacity="0.7"/><circle cx="38" cy="26" r="2.2" fill="${a}" opacity="0.7"/>`;
      break;
    case 'egg':
      inner = `<ellipse cx="26" cy="34" rx="13" ry="17" fill="${c}" stroke="#8A6E4B" stroke-width="2.2"/>
        <ellipse cx="40" cy="37" rx="11" ry="14" fill="${c}" stroke="#8A6E4B" stroke-width="2.2"/>
        <circle cx="40" cy="39" r="5" fill="${a}"/>`;
      break;
    case 'potato':
      inner = `<ellipse cx="32" cy="35" rx="20" ry="14" transform="rotate(-12 32 35)" fill="${c}" stroke="#593B19" stroke-width="2.5"/>
        <circle cx="24" cy="32" r="1.8" fill="${a}"/><circle cx="38" cy="30" r="1.8" fill="${a}"/><circle cx="33" cy="40" r="1.8" fill="${a}"/>`;
      break;
    case 'drink':
      inner = `<polygon points="18,18 46,18 42,54 22,54" fill="${c}" stroke="#241B19" stroke-width="2.5"/>
        <rect x="21" y="24" width="22" height="26" fill="${a}" opacity="0.45"/>
        <line x1="36" y1="8" x2="32" y2="26" stroke="#FAF2E4" stroke-width="3.2" stroke-linecap="round"/>`;
      break;
    case 'tool':
      inner = `<rect x="14" y="16" width="36" height="32" rx="6" fill="${c}" stroke="#1E2429" stroke-width="2.5"/>
        <circle cx="32" cy="32" r="9" fill="${a}" stroke="#1E2429" stroke-width="2"/>
        <circle cx="32" cy="32" r="3.5" fill="${c}"/>`;
      break;
    default:
      inner = `<rect x="12" y="20" width="40" height="26" rx="4" fill="${c}" stroke="#241D1A" stroke-width="2.5"/>
        <line x1="12" y1="33" x2="52" y2="33" stroke="${a}" stroke-width="2.5"/>
        <line x1="32" y1="20" x2="32" y2="46" stroke="${a}" stroke-width="2"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Draws a rich, appetizing plated dish on Canvas for ready tray, assembly, & preview.
 */
export function drawPlatedDish(
  ctx: CanvasRenderingContext2D,
  recipe: RecipeDef,
  cx: number,
  cy: number,
  radius: number,
  cookRatio = 0.78, // 0 raw .. 0.75 golden .. 1.15 charred
  garnished = true,
  bareFoodOnly = false
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Use studio-painted transparent PNG dish sprite when available!
  const sprite = !bareFoodOnly ? getDishSprite(recipe.id) : null;
  if (sprite) {
    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, radius * 0.2, radius * 0.96, radius * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    const size = radius * 2.28;
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);

    // Subtle dynamic burn darkening overlay if overcooked
    if (cookRatio > 0.96) {
      const burnAlpha = Math.min(0.65, (cookRatio - 0.96) * 2.6);
      ctx.fillStyle = `rgba(22, 14, 10, ${burnAlpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (!bareFoodOnly) {
    // Subtle shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 6, radius * 1.04, radius * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cuisine-specific vessel / plate
    if (recipe.cuisine === 'chinese') {
      // Cream porcelain plate with traditional cobalt-blue rim accent
      ctx.fillStyle = '#FAF5EA';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2B5B84';
      ctx.lineWidth = Math.max(2, radius * 0.08);
      ctx.stroke();
      ctx.strokeStyle = '#C94430';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.82, radius * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (recipe.cuisine === 'american') {
      // Classic diner metal basket / warm oak burger platter
      ctx.fillStyle = '#D9533D';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF1DC';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.86, radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      // Checkered paper hint
      ctx.strokeStyle = 'rgba(217,83,61,0.22)';
      ctx.lineWidth = 2;
      for (let i = -radius * 0.55; i <= radius * 0.55; i += radius * 0.28) {
        ctx.beginPath();
        ctx.moveTo(i, -radius * 0.55);
        ctx.lineTo(i, radius * 0.55);
        ctx.stroke();
      }
    } else {
      // Rustic Italian wood peel / stoneware plate
      ctx.fillStyle = recipe.assembleMethod === 'pizza_top' ? '#C78E52' : '#F4ECDD';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = recipe.assembleMethod === 'pizza_top' ? '#8C592B' : '#3C8C57';
      ctx.lineWidth = Math.max(2, radius * 0.07);
      ctx.stroke();
    }
  }

  // Char darkness factor if burnt
  const burnAlpha = cookRatio > 0.96 ? Math.min(0.7, (cookRatio - 0.96) * 2.5) : 0;

  // Dish-specific appetizing art!
  const style = recipe.visualStyle;

  if (recipe.assembleMethod === 'burger_stack' && style !== 'tiramisu' && style !== 'chicken_waffles' && style !== 'nyc_hotdog' && style !== 'onion_rings') {
    // Towering American Burger
    const bw = radius * 0.72;
    // Bottom bun
    ctx.fillStyle = '#D98E41';
    drawRoundRect(ctx, -bw, radius * 0.14, bw * 2, radius * 0.24, 6);
    ctx.fill();
    // Lettuce
    ctx.fillStyle = '#4DA64E';
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.12, bw * 1.06, radius * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Patty 1
    ctx.fillStyle = cookRatio < 0.45 ? '#B84A42' : '#5E2B19';
    drawRoundRect(ctx, -bw * 0.98, -radius * 0.04, bw * 1.96, radius * 0.2, 6);
    ctx.fill();
    // Melted cheddar drip
    ctx.fillStyle = '#F5B027';
    ctx.beginPath();
    ctx.moveTo(-bw * 0.95, -radius * 0.04);
    ctx.lineTo(bw * 0.95, -radius * 0.04);
    ctx.lineTo(bw * 0.72, radius * 0.14);
    ctx.lineTo(0, radius * 0.04);
    ctx.lineTo(-bw * 0.65, radius * 0.15);
    ctx.closePath();
    ctx.fill();
    // Optional second patty for double/triple smash
    if (style.includes('double') || style.includes('truffle') || style.includes('smoky')) {
      ctx.fillStyle = '#522214';
      drawRoundRect(ctx, -bw * 0.94, -radius * 0.24, bw * 1.88, radius * 0.18, 6);
      ctx.fill();
      ctx.fillStyle = '#F7BA31';
      drawRoundRect(ctx, -bw * 0.85, -radius * 0.26, bw * 1.7, radius * 0.09, 3);
      ctx.fill();
    }
    // Top glossy brioche dome
    const domeY = style.includes('double') || style.includes('truffle') ? -radius * 0.25 : -radius * 0.08;
    const domeGrad = ctx.createRadialGradient(-bw * 0.25, domeY - radius * 0.22, 3, 0, domeY, bw);
    domeGrad.addColorStop(0, '#F5B762');
    domeGrad.addColorStop(1, '#C47126');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, domeY, bw * 0.95, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // Sesame seeds
    if (garnished) {
      ctx.fillStyle = '#FFF7DF';
      for (const [sx, sy] of [[-0.4, -0.22], [-0.1, -0.32], [0.24, -0.26], [0.46, -0.15], [0.05, -0.14]]) {
        ctx.beginPath();
        ctx.ellipse(sx * bw, domeY + sy * radius, 2.5, 1.4, sx, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (recipe.assembleMethod === 'pizza_top') {
    // Wood-fired Neapolitan Pizza!
    const pr = radius * 0.82;
    // Blistered golden crust rim
    const crustGrad = ctx.createRadialGradient(0, 0, pr * 0.65, 0, 0, pr);
    crustGrad.addColorStop(0, '#E8BA74');
    crustGrad.addColorStop(0.85, '#C9833C');
    crustGrad.addColorStop(1, '#78411D');
    ctx.fillStyle = crustGrad;
    ctx.beginPath();
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
    ctx.fill();

    // Leopard spots on crust
    ctx.fillStyle = 'rgba(48,22,10,0.65)';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * pr * 0.89, Math.sin(a) * pr * 0.89, radius * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sauce base (red San Marzano or white cheese/truffle)
    const isWhite = style.includes('quattro') || style.includes('burrata');
    ctx.fillStyle = isWhite ? '#F5E8C6' : '#C92B1E';
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.77, 0, Math.PI * 2);
    ctx.fill();

    // Melted buffalo mozzarella blobs
    ctx.fillStyle = '#FFF9E8';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const dist = i === 0 ? 0 : pr * 0.42;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * dist, Math.sin(a) * dist, pr * 0.2, pr * 0.16, a, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pepperoni / Prosciutto / Truffle / Basil
    if (style.includes('diavola')) {
      ctx.fillStyle = '#A81E1A';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const d = i % 2 === 0 ? pr * 0.48 : pr * 0.25;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, pr * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style.includes('prosciutto')) {
      ctx.fillStyle = '#D6645F';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * pr * 0.36, Math.sin(a) * pr * 0.36, pr * 0.22, pr * 0.1, a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style.includes('burrata')) {
      // Whole burrata center + black truffle petals
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(0, 0, pr * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2A201E';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * pr * 0.45, Math.sin(a) * pr * 0.45, pr * 0.1, pr * 0.06, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (garnished) {
      ctx.fillStyle = '#2E8A42';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * pr * 0.34, Math.sin(a) * pr * 0.34, pr * 0.12, pr * 0.06, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (recipe.cuisine === 'italian' && recipe.assembleMethod === 'pasta_plate') {
    // Swirled Italian Pasta or Golden Risotto
    const isRisotto = style.includes('risotto');
    if (isRisotto) {
      ctx.fillStyle = style.includes('saffron') ? '#F0B63A' : '#F4EAD0';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.72, radius * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      if (style.includes('saffron')) {
        // King prawns on golden risotto
        ctx.fillStyle = '#E6683C';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(i * radius * 0.26, -radius * 0.05, radius * 0.15, 0.2, Math.PI * 1.4);
          ctx.lineWidth = radius * 0.12;
          ctx.strokeStyle = '#E6683C';
          ctx.stroke();
        }
      } else {
        // White truffle petals
        ctx.fillStyle = '#DFC9A0';
        for (let i = 0; i < 6; i++) {
          const a = i * 1.1;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * radius * 0.25, Math.sin(a) * radius * 0.2, radius * 0.13, radius * 0.08, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Twirled artisan pasta nest
      ctx.strokeStyle = style.includes('carbonara') ? '#F5CC5B' : '#E8BA54';
      ctx.lineWidth = Math.max(2.5, radius * 0.12);
      for (let r = radius * 0.16; r <= radius * 0.62; r += radius * 0.15) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.76, r * 0.05, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Sauce center
      ctx.fillStyle = style.includes('pomodoro') || style.includes('bolognese')
        ? '#C93224'
        : style.includes('truffle')
        ? '#EDE2C8'
        : '#F5C445';
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.04, radius * 0.42, radius * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (garnished) {
        // Basil leaf + grated Parmigiano snow
        ctx.fillStyle = '#2E8A42';
        ctx.beginPath();
        ctx.ellipse(-radius * 0.1, -radius * 0.12, radius * 0.16, radius * 0.08, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,250,232,0.85)';
        for (let i = 0; i < 10; i++) {
          ctx.fillRect((Math.sin(i * 7) * 0.38) * radius, (Math.cos(i * 5) * 0.28) * radius, 2.5, 2.5);
        }
      }
    }
  } else if (style === 'golden_fries') {
    // Crispy golden fries fan
    for (let i = -4; i <= 4; i++) {
      ctx.save();
      ctx.rotate(i * 0.12);
      ctx.fillStyle = i % 2 === 0 ? '#F2B830' : '#E09A1F';
      drawRoundRect(ctx, -radius * 0.08, -radius * 0.65, radius * 0.16, radius * 0.85, 3);
      ctx.fill();
      ctx.restore();
    }
    // Red fry carton front
    ctx.fillStyle = '#D93B2B';
    drawRoundRect(ctx, -radius * 0.42, -radius * 0.05, radius * 0.84, radius * 0.56, 6);
    ctx.fill();
  } else if (style === 'tiramisu') {
    // Layered Tiramisu square dusted with cocoa
    drawRoundRect(ctx, -radius * 0.52, -radius * 0.42, radius * 1.04, radius * 0.84, 6);
    ctx.fillStyle = '#FFF5DF';
    ctx.fill();
    ctx.fillStyle = '#5E3422';
    ctx.fillRect(-radius * 0.52, -radius * 0.04, radius * 1.04, radius * 0.14);
    ctx.fillRect(-radius * 0.52, -radius * 0.42, radius * 1.04, radius * 0.18);
  } else if (style.includes('steak') || style.includes('ribeye') || style.includes('tomahawk') || style.includes('bistecca') || style.includes('ribs') || style.includes('brisket')) {
    // Seared Steak / Ribs Platter with crosshatch grill marks!
    ctx.fillStyle = cookRatio < 0.45 ? '#AD3632' : '#5E2718';
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.68, radius * 0.44, -0.15, 0, Math.PI * 2);
    ctx.fill();
    // Crosshatch sear marks
    ctx.strokeStyle = 'rgba(28,12,8,0.65)';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * radius * 0.2 - 8, -radius * 0.3);
      ctx.lineTo(i * radius * 0.2 + 8, radius * 0.3);
      ctx.stroke();
    }
    // Melting herb butter pat
    if (garnished) {
      ctx.fillStyle = '#FCE17E';
      ctx.beginPath();
      ctx.arc(0, -radius * 0.04, radius * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2E8A42';
      ctx.fillRect(-3, -radius * 0.08, 6, 4);
    }
  } else if (recipe.cuisine === 'chinese') {
    // Rich Authentic Chinese Stir-Fry / Braised / Noodle / Banquet Bowls!
    const isRedOil = style.includes('mapo') || style.includes('shuizhu') || style.includes('kungpao') || style.includes('chili');
    const isRice = style.includes('fried_rice') || style.includes('char_siu');
    const isNoodle = style.includes('noodle') || style.includes('zhajiang') || style.includes('hofun');
    const isSoup = style.includes('fotiaoqiang') || style.includes('yunnan');

    if (isRice) {
      // Golden fried rice dome
      ctx.fillStyle = style.includes('fried_rice') ? '#F2C14E' : '#FAF5E6';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
      ctx.fill();
      // Char siu / egg / shrimp bits
      ctx.fillStyle = style.includes('char_siu') ? '#B83921' : '#E86C38';
      for (let i = 0; i < 8; i++) {
        const a = i * 0.85;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * radius * 0.3, Math.sin(a) * radius * 0.26, radius * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isNoodle) {
      // Lanzhou / Zhajiang / Ho Fun
      ctx.fillStyle = style.includes('lanzhou') ? '#D96B27' : '#EFE2BE';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = style.includes('hofun') ? '#965A2C' : '#F5E4AF';
      ctx.lineWidth = Math.max(2.5, radius * 0.11);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-radius * 0.5, i * radius * 0.16);
        ctx.quadraticCurveTo(0, i * radius * 0.16 + 8, radius * 0.5, i * radius * 0.16);
        ctx.stroke();
      }
      ctx.fillStyle = style.includes('zhajiang') ? '#4A2212' : '#8C351E';
      ctx.beginPath();
      ctx.arc(0, -radius * 0.05, radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (isSoup) {
      // Golden Imperial Broth / Fotiaoqiang
      ctx.fillStyle = '#D98E2B';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5C453';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7A3E1A';
      ctx.beginPath();
      ctx.ellipse(-radius * 0.15, 0, radius * 0.2, radius * 0.13, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Tomato Egg / Mapo Tofu / Kung Pao / Guobaorou / Peking Duck / Dongpo Pork
      ctx.fillStyle = style === 'tomato_egg' ? '#E34B2D' : isRedOil ? '#B82518' : '#C95B26';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.72, radius * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chunky dish pieces
      const chunkColor =
        style === 'tomato_egg'
          ? '#F7C948'
          : style === 'mapo_tofu'
          ? '#FAF3E1'
          : style === 'guobaorou' || style === 'squirrel_fish'
          ? '#E8922E'
          : '#A64621';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const d = i % 3 === 0 ? radius * 0.15 : radius * 0.36;
        ctx.fillStyle = chunkColor;
        drawRoundRect(
          ctx,
          Math.cos(a) * d - radius * 0.11,
          Math.sin(a) * d * 0.8 - radius * 0.09,
          radius * 0.22,
          radius * 0.18,
          3
        );
        ctx.fill();
      }
    }

    // Scallion / Peanut / Sesame finishing gleam
    if (garnished) {
      ctx.fillStyle = '#38A84E';
      for (let i = 0; i < 8; i++) {
        const a = i * 1.7;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * radius * 0.32, Math.sin(a) * radius * 0.24, Math.max(2, radius * 0.06), 0, Math.PI * 2);
        ctx.fill();
      }
      // Glossy oil sheen
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(-radius * 0.2, -radius * 0.2, radius * 0.2, radius * 0.08, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Remaining American combos (hotdog, onion rings, waffles, wings, philly)
    ctx.fillStyle = '#D98532';
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.66, radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B83324';
    drawRoundRect(ctx, -radius * 0.5, -radius * 0.15, radius * 1.0, radius * 0.3, 6);
    ctx.fill();
    ctx.strokeStyle = '#F5C438';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, 0);
    ctx.lineTo(-radius * 0.2, -8);
    ctx.lineTo(0, 8);
    ctx.lineTo(radius * 0.2, -8);
    ctx.lineTo(radius * 0.42, 0);
    ctx.stroke();
  }

  // Burnt char overlay if overcooked
  if (burnAlpha > 0) {
    ctx.fillStyle = `rgba(20, 14, 10, ${burnAlpha})`;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws animated, expressive customer avatars behind the front service counter.
 */
export function drawCustomerAvatar(
  ctx: CanvasRenderingContext2D,
  order: ActiveOrder,
  cx: number,
  cy: number,
  scale: number,
  t: number
): void {
  ctx.save();
  const bob = Math.sin(t * 3.2 + order.avatarSeed) * 3.5;
  const impatientShake = order.patience < 28 ? Math.sin(t * 28) * 3 : 0;
  ctx.translate(cx + impatientShake, cy + bob);
  ctx.scale(scale, scale);

  const isThief = order.archetype === 'thief';
  const isCritic = order.archetype === 'critic';
  const isRider = order.archetype === 'delivery_rider';
  const isBlogger = order.archetype === 'foodie_blogger';
  const isVip = order.archetype === 'vip_gourmet';

  // Shoulders & Torso
  ctx.fillStyle = isThief ? '#B82626' : order.outfitColor;
  ctx.beginPath();
  ctx.moveTo(-42, 68);
  ctx.quadraticCurveTo(-40, 18, 0, 16);
  ctx.quadraticCurveTo(40, 18, 42, 68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#241914';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Collar / scarf / apron detail
  if (isVip) {
    ctx.fillStyle = '#F0B63A';
    ctx.beginPath();
    ctx.moveTo(-12, 22);
    ctx.lineTo(0, 44);
    ctx.lineTo(12, 22);
    ctx.closePath();
    ctx.fill();
  } else if (isRider) {
    ctx.fillStyle = '#F7C93B';
    ctx.fillRect(-32, 32, 64, 14);
  }

  // Head
  ctx.fillStyle = order.skinTone;
  ctx.beginPath();
  ctx.arc(0, -14, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#241914';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Hair / Hat by archetype
  if (isRider) {
    // Yellow delivery helmet
    ctx.fillStyle = '#F5BD2E';
    ctx.beginPath();
    ctx.arc(0, -18, 30, Math.PI * 1.05, -0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2E3B47';
    ctx.fillRect(-26, -24, 52, 8);
  } else if (isCritic) {
    // Classic gourmet beret
    ctx.fillStyle = '#3B233D';
    ctx.beginPath();
    ctx.ellipse(-2, -39, 30, 11, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isThief) {
    // Sneaky dark mask + red bandana
    ctx.fillStyle = '#232024';
    ctx.fillRect(-27, -23, 54, 12);
    ctx.fillStyle = '#D93829';
    ctx.beginPath();
    ctx.arc(0, -24, 29, Math.PI, 0);
    ctx.fill();
  } else {
    // Hair
    ctx.fillStyle = order.hairColor;
    ctx.beginPath();
    ctx.arc(0, -21, 29, Math.PI * 0.95, 0.05);
    ctx.quadraticCurveTo(10, -26, 0, -24);
    ctx.quadraticCurveTo(-12, -26, -28, -18);
    ctx.fill();
  }

  // Eyes & Expression
  ctx.fillStyle = '#1E1714';
  if (order.mood === 'ecstatic') {
    // Golden starry eyes!
    ctx.fillStyle = '#F2B830';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', -10, -11);
    ctx.fillText('★', 10, -11);
  } else if (order.patience < 28 || order.mood === 'angry') {
    // Angry slanted brows
    ctx.beginPath();
    ctx.arc(-10, -14, 3.2, 0, Math.PI * 2);
    ctx.arc(10, -14, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241914';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-17, -22);
    ctx.lineTo(-5, -18);
    ctx.moveTo(17, -22);
    ctx.lineTo(5, -18);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-10, -14, 3.2, 0, Math.PI * 2);
    ctx.arc(10, -14, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Monocle for critic
    if (isCritic) {
      ctx.strokeStyle = '#F0B63A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(10, -14, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Mouth
  ctx.strokeStyle = '#4A231D';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (order.mood === 'ecstatic' || order.mood === 'happy') {
    ctx.arc(0, -4, 8, 0.1, Math.PI - 0.1);
  } else if (order.patience < 30 || order.mood === 'angry') {
    ctx.arc(0, 4, 7, Math.PI + 0.2, -0.2);
  } else {
    ctx.moveTo(-6, -2);
    ctx.quadraticCurveTo(0, 2, 6, -2);
  }
  ctx.stroke();

  // Blogger live phone prop!
  if (isBlogger) {
    ctx.fillStyle = '#222831';
    drawRoundRect(ctx, 26, -12, 16, 26, 3);
    ctx.fill();
    ctx.fillStyle = '#63D3FF';
    ctx.fillRect(28, -9, 12, 18);
    ctx.fillStyle = '#FF4D4D';
    ctx.beginPath();
    ctx.arc(34, -18, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Special Archetype Badge Pill above head
  const badge =
    isCritic
      ? { text: '⭐ 美食评论家', bg: '#7D3C98' }
      : isBlogger
      ? { text: '🎥 探店博主', bg: '#E04B5A' }
      : isRider
      ? { text: '🛵 催单骑手', bg: '#D68910' }
      : isVip
      ? { text: '👑 VIP贵宾', bg: '#B7861B' }
      : isThief
      ? { text: '🏃 点击拦截逃单！', bg: '#C0392B' }
      : null;

  if (badge) {
    ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(badge.text).width + 16;
    ctx.fillStyle = badge.bg;
    drawRoundRect(ctx, -tw / 2, -68, tw, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge.text, 0, -58);
  }

  ctx.restore();
}
