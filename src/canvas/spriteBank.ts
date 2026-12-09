import { RecipeDef } from '../types';

// ============================================================================
// High-Resolution Studio-Painted Transparent PNG Sprite Bank
// Loads all 48 Plated Dishes, 16 Raw Prep & Burger Layers, 5 Side Drinks,
// and 7 Expressive Diner Portraits cleanly on both file:// and http://!
// ============================================================================

const cache = new Map<string, HTMLImageElement>();
const loaded = new Set<string>();

function loadImg(key: string, path: string): HTMLImageElement {
  const existing = cache.get(key);
  if (existing) return existing;
  const img = new Image();
  img.onload = () => {
    loaded.add(key);
  };
  img.src = path;
  cache.set(key, img);
  return img;
}

export function getDishSprite(recipeId: string): HTMLImageElement | null {
  const key = `dish:${recipeId}`;
  const img = loadImg(key, `assets/food/dishes/${recipeId}.png`);
  return loaded.has(key) && img.naturalWidth > 0 ? img : null;
}

export function getPrepSprite(prepKey: string): HTMLImageElement | null {
  const key = `prep:${prepKey}`;
  const img = loadImg(key, `assets/food/prep/${prepKey}.png`);
  return loaded.has(key) && img.naturalWidth > 0 ? img : null;
}

export function getSideSprite(sideId: string): HTMLImageElement | null {
  const key = `side:${sideId}`;
  const img = loadImg(key, `assets/food/sides/${sideId}.png`);
  return loaded.has(key) && img.naturalWidth > 0 ? img : null;
}

export function getDinerSprite(dinerKey: string): HTMLImageElement | null {
  const key = `diner:${dinerKey}`;
  const img = loadImg(key, `assets/diners/${dinerKey}.png`);
  return loaded.has(key) && img.naturalWidth > 0 ? img : null;
}

/**
 * Maps any RecipeDef to its most authentic hand-painted raw prep ingredient PNG key!
 */
export function getPrepKeyForRecipe(recipe: RecipeDef): string {
  const s = recipe.visualStyle;
  if (recipe.prepMethod === 'dough') return 'raw_dough';
  if (s === 'tomato_egg' || s === 'pomodoro' || s === 'bruschetta') return 'raw_tomato';
  if (s === 'mapo_tofu' || s === 'kungpao' || s === 'yunnan_pot' || s === 'crispy_chicken_burger' || s === 'chicken_waffles' || s === 'buffalo_wings') {
    return 'raw_tofu_chicken';
  }
  if (s === 'golden_fries' || s === 'onion_rings') return 'raw_potato';
  if (s === 'squirrel_fish') return 'raw_fish';
  if (s === 'truffle_pasta' || s === 'white_truffle_risotto') return 'raw_mushroom_truffle';
  if (s === 'chili_pork' || s === 'guobaorou' || s === 'dongpo_pork' || s === 'char_siu' || s === 'pulled_pork' || s === 'smoked_ribs') {
    return 'raw_pork_belly';
  }
  return 'raw_beef_steak';
}

/**
 * Preloads the culinary sprite bank in gentle batches (6 per wave) so local HTTP servers
 * and file:// never experience burst connection drops.
 */
export function preloadAllFoodSprites(recipeIds: string[]): void {
  const queue: [string, string][] = [];
  const prepKeys = [
    'raw_tomato', 'raw_beef_steak', 'raw_pork_belly', 'raw_tofu_chicken',
    'raw_potato', 'raw_fish', 'raw_dough', 'raw_mushroom_truffle',
    'layer_bun_bottom', 'layer_lettuce', 'grill_raw_patty', 'layer_cooked_patty',
    'layer_cheese_tomato', 'layer_bacon', 'layer_bun_top', 'grill_seared_steak',
  ];
  for (const d of ['diner_woman', 'diner_uncle', 'diner_blogger', 'diner_rider', 'diner_critic', 'diner_vip', 'diner_thief']) {
    queue.push([`diner:${d}`, `assets/diners/${d}.png`]);
  }
  for (const s of ['plum_juice', 'cola', 'espresso', 'fries_cup', 'spring_roll']) {
    queue.push([`side:${s}`, `assets/food/sides/${s}.png`]);
  }
  for (const k of prepKeys) {
    queue.push([`prep:${k}`, `assets/food/prep/${k}.png`]);
  }
  for (const id of recipeIds) {
    queue.push([`dish:${id}`, `assets/food/dishes/${id}.png`]);
  }

  let idx = 0;
  const pump = () => {
    const end = Math.min(queue.length, idx + 6);
    for (; idx < end; idx++) {
      loadImg(queue[idx][0], queue[idx][1]);
    }
    if (idx < queue.length) {
      window.setTimeout(pump, 55);
    }
  };
  pump();
}
