import * as THREE from 'three';

// ============================================================================
// V5.0 High-Craft PBR Culinary & Kitchen Texture Library for Three.js 3D Kitchen
// Every single texture is richly painted via procedural CanvasTexture so it works
// with 100% sharpness on BOTH http:// AND offline file:// with zero CORS errors!
// ============================================================================

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface KitchenTexturePack {
  // Architectural & Equipment surfaces
  butcherBlock: THREE.CanvasTexture;
  oakCounter: THREE.CanvasTexture;
  carraraMarble: THREE.CanvasTexture;
  brushedSteel: THREE.CanvasTexture;
  redBrick: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  castIron: THREE.CanvasTexture;
  chineseBowlRim: THREE.CanvasTexture;
  // Detailed Culinary Ingredient & Dish Textures
  rawBeef: THREE.CanvasTexture;
  searedSteakInterior: THREE.CanvasTexture;
  porkBelly: THREE.CanvasTexture;
  crispyBacon: THREE.CanvasTexture;
  rawPatty: THREE.CanvasTexture;
  searedPatty: THREE.CanvasTexture;
  pizzaTop: THREE.CanvasTexture;
  sesameBun: THREE.CanvasTexture;
  tomatoSkin: THREE.CanvasTexture;
  tomatoSlice: THREE.CanvasTexture;
  pastaDough: THREE.CanvasTexture;
  spaghettiStrand: THREE.CanvasTexture;
  russetPotato: THREE.CanvasTexture;
  potatoFlesh: THREE.CanvasTexture;
  lettuceLeaf: THREE.CanvasTexture;
  basilLeaf: THREE.CanvasTexture;
  tofuCurd: THREE.CanvasTexture;
  fishFillet: THREE.CanvasTexture;
  fishSkin: THREE.CanvasTexture;
  chickenMeat: THREE.CanvasTexture;
  pepperoniSlice: THREE.CanvasTexture;
  mushroomCap: THREE.CanvasTexture;
  onionSlice: THREE.CanvasTexture;
  friedRiceGrain: THREE.CanvasTexture;
  // Granular Spice Mise-en-Place Bowl Textures
  spiceScallion: THREE.CanvasTexture;
  spiceGarlic: THREE.CanvasTexture;
  spiceSalt: THREE.CanvasTexture;
  spiceChili: THREE.CanvasTexture;
}

export function createKitchenTexturePack(): KitchenTexturePack {
  // 1. End-Grain Walnut Butcher Block
  const butcherBlock = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cols = 8;
    const rows = 8;
    const cw = w / cols;
    const ch = h / rows;
    const tones = ['#A86E3B', '#8E582B', '#BC814B', '#7C4B24', '#B27642', '#996030'];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = tones[(r * 5 + c * 3 + (r % 2)) % tones.length];
        ctx.fillRect(c * cw, r * ch, cw, ch);
        ctx.strokeStyle = 'rgba(42, 22, 10, 0.22)';
        ctx.lineWidth = 1.5;
        for (let k = 1; k <= 4; k++) {
          ctx.beginPath();
          ctx.arc(c * cw + (c % 2 ? 0 : cw), r * ch + (r % 2 ? 0 : ch), k * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(30, 16, 8, 0.28)';
        ctx.strokeRect(c * cw, r * ch, cw, ch);
      }
    }
  });

  // 2. Warm Oiled Oak Service Counter Planks
  const oakCounter = makeCanvasTex(512, 256, (ctx, w, h) => {
    const planks = 6;
    const ph = h / planks;
    const cols = ['#C98E4E', '#BA7D3E', '#D19758', '#B37538'];
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(0, i * ph, w, ph);
      ctx.strokeStyle = 'rgba(65, 36, 14, 0.22)';
      ctx.lineWidth = 1.2;
      for (let g = 0; g < 14; g++) {
        const y = i * ph + (g / 14) * ph;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + Math.sin(g + i) * 3, w * 0.7, y - Math.cos(g) * 3, w, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(45, 22, 8, 0.35)';
      ctx.fillRect(0, (i + 1) * ph - 2, w, 2);
    }
  }, 2, 1);

  // 3. White Carrara Marble with Subtle Grey-Gold Mineral Veins
  const carraraMarble = makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#F7F4EE');
    grad.addColorStop(0.5, '#EFECE4');
    grad.addColorStop(1, '#F5F1E9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle = v % 3 === 0 ? 'rgba(175, 162, 142, 0.26)' : 'rgba(145, 150, 156, 0.2)';
      ctx.lineWidth = 1 + (v % 3) * 1.4;
      ctx.beginPath();
      let x = (v * 67) % w;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += Math.sin(v * 3 + s * 1.7) * 58;
        y = (s / 6) * h;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });

  // 4. Brushed Commercial Stainless Steel
  const brushedSteel = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#B9C2CA');
    grad.addColorStop(0.5, '#CFD6DC');
    grad.addColorStop(1, '#9BA5AE');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,36,42,0.07)';
      ctx.fillRect(0, (i / 180) * h, w, 1.2);
    }
  });

  // 5. Terracotta Red Brick Oven Masonry
  const redBrick = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4B3C32';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 5;
    const bh = h / rows;
    const bw = w / cols;
    const bCols = ['#A84B32', '#943E28', '#B85A3D', '#8C3824', '#A2472E'];
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : bw / 2;
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = bCols[(r * 3 + c + 7) % bCols.length];
        ctx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);
        ctx.fillStyle = 'rgba(255, 220, 180, 0.1)';
        ctx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, 5);
      }
    }
  }, 2, 2);

  // 6. Warm Subway Ceramic Kitchen Backsplash Tile
  const kitchenTile = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#332A24';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 4;
    const th = h / rows;
    const tw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : tw / 2;
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = (r + c) % 3 === 0 ? '#EAE1D0' : '#F3ECDF';
        ctx.fillRect(c * tw + off + 3, r * th + 3, tw - 6, th - 6);
      }
    }
  }, 4, 2);

  // 7. Hammered Cast Iron Wok Texture
  const castIron = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#25282E';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.arc((i * 47) % w, (i * 83) % h, 8 + (i % 6), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 8. Traditional Qinghua Blue-and-White Chinese Porcelain Plate Pattern
  const chineseBowlRim = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.49;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    grad.addColorStop(0, '#FBF9F4');
    grad.addColorStop(0.75, '#F4F2EC');
    grad.addColorStop(1, '#E6E9EF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Double cobalt blue rings
    ctx.strokeStyle = '#1E4C8A';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.stroke();
    // Delicate cobalt cloud/petal scrollwork around border
    ctx.fillStyle = '#23599E';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const px = cx + Math.cos(a) * r * 0.85;
      const py = cy + Math.sin(a) * r * 0.85;
      ctx.beginPath();
      ctx.ellipse(px, py, 10, 5, a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 9. Richly Marbled Raw Angus Ribeye Beef Texture
  const rawBeef = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#A82320');
    grad.addColorStop(0.5, '#8F1C19');
    grad.addColorStop(1, '#B32B24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Muscle fiber grain lines
    ctx.strokeStyle = 'rgba(72, 10, 10, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 6.5);
      ctx.bezierCurveTo(w * 0.4, i * 6.5 + 8, w * 0.7, i * 6.5 - 6, w, i * 6.5 + 4);
      ctx.stroke();
    }
    // Creamy delicate intramuscular fat marbling veins
    ctx.strokeStyle = 'rgba(255, 236, 224, 0.8)';
    for (let i = 0; i < 16; i++) {
      ctx.lineWidth = i % 3 === 0 ? 4.5 : 2;
      ctx.beginPath();
      const y = (i / 16) * h;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + Math.sin(i * 2) * 26, w * 0.65, y - Math.cos(i) * 22, w, y + 10);
      ctx.stroke();
    }
  });

  // 10. Juicy Medium-Rare Sliced Steak Cross-Section (charred rim + rosy pink center)
  const searedSteakInterior = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3C1B0E'; // charred outer sear crust
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 16, 0, h - 16);
    grad.addColorStop(0, '#6B3624');
    grad.addColorStop(0.22, '#B84240');
    grad.addColorStop(0.5, '#D4575A');
    grad.addColorStop(0.78, '#B84240');
    grad.addColorStop(1, '#6B3624');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 14, w - 20, h - 28);
    ctx.strokeStyle = 'rgba(255, 210, 200, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      ctx.beginPath();
      ctx.moveTo(12, 20 + i * 11);
      ctx.lineTo(w - 12, 26 + i * 11);
      ctx.stroke();
    }
  });

  // 11. Authentic Five-Layer Pork Belly Texture
  const porkBelly = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#D99E68'; ctx.fillRect(0, 0, w, 28); // golden pork skin rind
    ctx.fillStyle = '#FCF3E6'; ctx.fillRect(0, 28, w, 54); // pearly fat 1
    ctx.fillStyle = '#BD3F36'; ctx.fillRect(0, 82, w, 58); // lean muscle 1
    ctx.fillStyle = '#F8ECD9'; ctx.fillRect(0, 140, w, 46); // fat 2
    ctx.fillStyle = '#A6312A'; ctx.fillRect(0, 186, w, 70); // lean muscle 2
    // Subtle organic wavy borders between fat & lean
    ctx.strokeStyle = 'rgba(255, 235, 218, 0.45)';
    ctx.lineWidth = 5;
    for (const y of [82, 140, 186]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y - 8, w * 0.66, y + 8, w, y);
      ctx.stroke();
    }
  });

  // 12. Crispy Smoked Streaky Bacon Texture
  const crispyBacon = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7A2214';
    ctx.fillRect(0, 0, w, h);
    // Glossy caramelized fat streaks
    const bands = [
      { y: 12, h: 16, col: '#E8B884' },
      { y: 34, h: 24, col: '#9E2B18' },
      { y: 64, h: 18, col: '#F2C999' },
      { y: 88, h: 26, col: '#691A0D' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.moveTo(0, b.y);
      ctx.bezierCurveTo(w * 0.35, b.y - 6, w * 0.7, b.y + 7, w, b.y);
      ctx.lineTo(w, b.y + b.h);
      ctx.bezierCurveTo(w * 0.7, b.y + b.h + 7, w * 0.35, b.y + b.h - 6, 0, b.y + b.h);
      ctx.closePath();
      ctx.fill();
    }
    // Charred crispy dark edges
    ctx.fillStyle = 'rgba(35, 10, 4, 0.55)';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
  });

  // 13. Raw Ground Beef Patty Texture
  const rawPatty = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#BA3B34';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#F2CFC2' : i % 2 === 0 ? '#8C231E' : '#D45448';
      ctx.beginPath();
      ctx.arc((i * 73) % w, (i * 137) % h, 4 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1E1512';
    for (let i = 0; i < 45; i++) {
      ctx.fillRect((i * 59) % w, (i * 97) % h, 3, 3);
    }
  });

  // 14. Juicy Crosshatch Char-Grilled Seared Patty Texture
  const searedPatty = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    grad.addColorStop(0, '#6B311C');
    grad.addColorStop(1, '#3D190C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130,68,36,0.35)' : 'rgba(28,12,6,0.35)';
      ctx.beginPath();
      ctx.arc((i * 61) % w, (i * 113) % h, 4 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(22, 9, 4, 0.78)';
    ctx.lineWidth = 10;
    for (let i = -2; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(i * 56, 0); ctx.lineTo(i * 56 + 120, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * 56 + 120, 0); ctx.lineTo(i * 56, h); ctx.stroke();
    }
  });

  // 15. Neapolitan Blistered Margherita Pizza Top Texture
  const pizzaTop = makeCanvasTex(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const rad = w * 0.48;
    const cGrad = ctx.createRadialGradient(cx, cy, rad * 0.72, cx, cy, rad);
    cGrad.addColorStop(0, '#E8BA72');
    cGrad.addColorStop(0.84, '#C97E36');
    cGrad.addColorStop(1, '#7D411A');
    ctx.fillStyle = cGrad;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(38, 16, 8, 0.68)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rad * 0.9, cy + Math.sin(a) * rad * 0.9, 10 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#C9281C';
    ctx.beginPath(); ctx.arc(cx, cy, rad * 0.78, 0, Math.PI * 2); ctx.fill();
    // Subtle crushed tomato texture pulp
    ctx.fillStyle = '#A81D12';
    for (let i = 0; i < 40; i++) {
      const a = (i * 2.39);
      const d = (i / 40) * rad * 0.72;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 6 + (i % 4) * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#FFF9E8';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = i === 0 ? 0 : rad * 0.42;
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 42, 34, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2B8A3E';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * rad * 0.34, cy + Math.sin(a) * rad * 0.34, 24, 12, a, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 16. Glossy Sesame Brioche Burger Top Bun Texture
  const sesameBun = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.4, h * 0.35, 16, w / 2, h / 2, w * 0.55);
    grad.addColorStop(0, '#F5B862');
    grad.addColorStop(0.65, '#CF7929');
    grad.addColorStop(1, '#8C4312');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFF6DC';
    for (let i = 0; i < 65; i++) {
      const sx = (i * 53) % w;
      const sy = (i * 89) % h;
      ctx.beginPath(); ctx.ellipse(sx, sy, 5, 2.5, (i % 6) * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 17. Vine-Ripened Glossy Tomato Skin Texture
  const tomatoSkin = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#9E2B14'); // slightly green-blushed stem shoulder
    grad.addColorStop(0.18, '#D9261A');
    grad.addColorStop(0.65, '#E8321E');
    grad.addColorStop(1, '#B31912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Subtle vertical tomato lobe shading + organic freckles
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(120, 10, 8, 0.14)';
      ctx.fillRect((i / 6) * w, 0, 8, h);
    }
    ctx.fillStyle = 'rgba(255, 235, 190, 0.14)';
    for (let i = 0; i < 90; i++) {
      ctx.fillRect((i * 41) % w, (i * 73) % h, 2, 2);
    }
  });

  // 18. Detailed Sliced Tomato Cross-Section (Seed Gel Chambers + Seeds + Pale Core!)
  const tomatoSlice = makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.48;
    // Outer ruby skin ring
    ctx.fillStyle = '#B81B14';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    // Fleshy outer tomato wall
    ctx.fillStyle = '#E84232';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.fill();
    // Inner pale-red fleshy septum
    ctx.fillStyle = '#F26B59';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.fill();
    // 4 translucent dark-red seed gel locules + tiny pale-yellow tomato seeds!
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#A61712';
      ctx.beginPath();
      ctx.ellipse(r * 0.42, 0, r * 0.25, r * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pale golden tomato seeds tucked in the crimson gel
      ctx.fillStyle = '#FCE6A4';
      for (let s = 0; s < 5; s++) {
        const sa = -0.8 + s * 0.4;
        ctx.beginPath();
        ctx.ellipse(r * 0.42 + Math.cos(sa) * 18, Math.sin(sa) * 14, 5.5, 3, sa, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // Pale pink center core
    ctx.fillStyle = '#F78A78';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2); ctx.fill();
  });

  // 19. Artisan Flour-Dusted Golden Egg Pasta Dough Sheet
  const pastaDough = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#F5D684');
    grad.addColorStop(0.5, '#EFC667');
    grad.addColorStop(1, '#F7DB94');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Subtle semolina speckle
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210, 155, 55, 0.2)' : 'rgba(255, 250, 232, 0.35)';
      ctx.fillRect((i * 37) % w, (i * 83) % h, 2.5, 2.5);
    }
    // Organic dusted white flour clouds across the sheet
    for (let i = 0; i < 9; i++) {
      const fx = (i * 71 + 30) % w;
      const fy = (i * 53 + 20) % h;
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 38);
      fg.addColorStop(0, 'rgba(255, 253, 245, 0.62)');
      fg.addColorStop(1, 'rgba(255, 253, 245, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fx, fy, 38, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 20. Bronze-Die Extruded Golden Spaghetti / Tagliatelle Ribbon Texture
  const spaghettiStrand = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#F4C95D';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 242, 188, 0.32)' : 'rgba(198, 138, 32, 0.24)';
      ctx.fillRect(0, i * 4, w, 2);
    }
  }, 4, 1);

  // 21. Earthy Russet Potato Skin Texture
  const russetPotato = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#B8844A');
    grad.addColorStop(0.5, '#A6723A');
    grad.addColorStop(1, '#C49154');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(85, 50, 20, 0.25)' : 'rgba(225, 190, 140, 0.16)';
      ctx.beginPath();
      ctx.arc((i * 47) % w, (i * 79) % h, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
    // Potato dimple eyes
    ctx.fillStyle = '#6E421C';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 63 + 22) % w, (i * 97 + 18) % h, 5, 2.5, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 22. Golden Crisp Potato Fry Texture
  const potatoFlesh = makeCanvasTex(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#D49A35');
    grad.addColorStop(0.2, '#F7D269');
    grad.addColorStop(0.8, '#F2C654');
    grad.addColorStop(1, '#C98A28');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Tiny sea salt sparkles & crisp air blisters
    ctx.fillStyle = 'rgba(255, 252, 240, 0.65)';
    for (let i = 0; i < 36; i++) {
      ctx.fillRect((i * 29) % w, (i * 53) % h, 2.5, 2.5);
    }
  });

  // 23. Crisp Veined Emerald Lettuce Leaf Texture
  const lettuceLeaf = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.85, 10, w * 0.5, h * 0.45, w * 0.65);
    grad.addColorStop(0, '#C8E898');
    grad.addColorStop(0.45, '#59B84B');
    grad.addColorStop(1, '#2B802E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Crisp white central midrib + lateral leaf veins
    ctx.strokeStyle = 'rgba(220, 248, 175, 0.72)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(w / 2, h); ctx.lineTo(w / 2, 24); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 1; i <= 5; i++) {
      const y = h - i * 42;
      ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.quadraticCurveTo(w * 0.25, y - 16, 18, y - 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.quadraticCurveTo(w * 0.75, y - 16, w - 18, y - 34); ctx.stroke();
    }
  });

  // 24. Sweet Italian Basil Leaf Texture
  const basilLeaf = makeCanvasTex(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2F8F3D');
    grad.addColorStop(0.5, '#1F732E');
    grad.addColorStop(1, '#185C24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(130, 215, 118, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2, h); ctx.lineTo(w / 2, 10); ctx.stroke();
    ctx.lineWidth = 1.6;
    for (let i = 1; i <= 4; i++) {
      const y = h - i * 24;
      ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.lineTo(18, y - 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.lineTo(w - 18, y - 16); ctx.stroke();
    }
  });

  // 25. Silken Pressed Tofu Texture
  const tofuCurd = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#FCF7E8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(218, 205, 175, 0.28)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath(); ctx.moveTo(i * 8, 0); ctx.lineTo(i * 8, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * 8); ctx.lineTo(w, i * 8); ctx.stroke();
    }
  });

  // 26. Translucent Pearlescent Fish Fillet Texture
  const fishFillet = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#FAF0E8');
    grad.addColorStop(0.5, '#F2D8CF');
    grad.addColorStop(1, '#F7ECE4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 20, 0);
      ctx.quadraticCurveTo(i * 20 + 18, h * 0.5, i * 20 - 8, h);
      ctx.stroke();
    }
  });

  // 27. Iridescent Silver-Blue Fish Scale Skin
  const fishSkin = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4E6578');
    grad.addColorStop(0.5, '#8FA5B5');
    grad.addColorStop(1, '#CFDCE5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        ctx.beginPath();
        ctx.arc(c * 24 + (r % 2) * 12, r * 22, 12, 0, Math.PI);
        ctx.stroke();
      }
    }
  });

  // 28. Tender Raw/Marinated Chicken Fillet Texture
  const chickenMeat = makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#F5C9B3');
    grad.addColorStop(0.5, '#EAB69C');
    grad.addColorStop(1, '#F2C5AC');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 240, 232, 0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 11);
      ctx.bezierCurveTo(w * 0.4, i * 11 + 6, w * 0.7, i * 11 - 6, w, i * 11 + 2);
      ctx.stroke();
    }
  });

  // 29. Spiced Italian Pepperoni / Salami Slice Texture
  const pepperoniSlice = makeCanvasTex(128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.48;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    grad.addColorStop(0, '#C93022');
    grad.addColorStop(0.8, '#9E1F14');
    grad.addColorStop(1, '#5E110B');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    // White pork fat flecks & black pepper dots
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const d = (i / 22) * r * 0.78;
      ctx.fillStyle = i % 5 === 0 ? '#241410' : '#F7DFC4';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 30. Earthy Chestnut Porcini / Cremini Mushroom Cap Texture
  const mushroomCap = makeCanvasTex(128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.45, h * 0.45, 8, w / 2, h / 2, w * 0.55);
    grad.addColorStop(0, '#8A6346');
    grad.addColorStop(0.65, '#6B482E');
    grad.addColorStop(1, '#4A311E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(235, 212, 185, 0.16)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath(); ctx.arc((i * 31) % w, (i * 59) % h, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  });

  // 31. Concentric Red Onion Cross-Section Rings
  const onionSlice = makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#F7F0F5';
    ctx.fillRect(0, 0, w, h);
    for (let k = 8; k >= 1; k--) {
      ctx.strokeStyle = k % 2 === 0 ? '#8C2D62' : '#C98BB0';
      ctx.lineWidth = k === 8 ? 10 : 5;
      ctx.beginPath();
      ctx.arc(cx, cy, k * 14.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  // 32. Golden Yangzhou Egg-Fried Rice Grain Texture
  const friedRiceGrain = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#E6B852';
    ctx.fillRect(0, 0, w, h);
    // Individual glossy rice grains
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#FFF6D8' : i % 3 === 0 ? '#F7D26B' : '#EBC054';
      ctx.beginPath();
      ctx.ellipse((i * 37) % w, (i * 71) % h, 5, 2.5, (i % 6) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Diced pink ham, emerald peas, sweet corn & green scallions
    for (let i = 0; i < 45; i++) {
      const gx = (i * 61 + 11) % w;
      const gy = (i * 89 + 17) % h;
      ctx.fillStyle = i % 3 === 0 ? '#3BA64C' : i % 3 === 1 ? '#E06C78' : '#FFE26A';
      ctx.beginPath();
      ctx.arc(gx, gy, 4 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 33-36. Granular Spice Mise-en-Place Bowl Textures
  const spiceScallion = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#266B2F';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i++) {
      const sx = (i * 29) % w;
      const sy = (i * 47) % h;
      ctx.strokeStyle = i % 2 === 0 ? '#5BD466' : '#3CA849';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#EBF7DF';
      ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
    }
  });

  const spiceGarlic = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#DFCFA8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#FAF2DA' : '#C9B384';
      ctx.fillRect((i * 23) % w, (i * 43) % h, 5, 4);
    }
  });

  const spiceSalt = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#E3E6EA';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#CBD3DC';
      ctx.fillRect((i * 19) % w, (i * 37) % h, 3.5, 3.5);
    }
  });

  const spiceChili = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8C140C';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 85; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#F2C96B' : i % 2 === 0 ? '#D92A18' : '#5E0B06';
      ctx.beginPath();
      ctx.ellipse((i * 27) % w, (i * 51) % h, 4.5, 2.5, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return {
    butcherBlock,
    oakCounter,
    carraraMarble,
    brushedSteel,
    redBrick,
    kitchenTile,
    castIron,
    chineseBowlRim,
    rawBeef,
    searedSteakInterior,
    porkBelly,
    crispyBacon,
    rawPatty,
    searedPatty,
    pizzaTop,
    sesameBun,
    tomatoSkin,
    tomatoSlice,
    pastaDough,
    spaghettiStrand,
    russetPotato,
    potatoFlesh,
    lettuceLeaf,
    basilLeaf,
    tofuCurd,
    fishFillet,
    fishSkin,
    chickenMeat,
    pepperoniSlice,
    mushroomCap,
    onionSlice,
    friedRiceGrain,
    spiceScallion,
    spiceGarlic,
    spiceSalt,
    spiceChili,
  };
}

/**
 * Safely loads an image texture on http(s): for 3D planes (diners, dish cards).
 * Never throws SecurityError on file://!
 */
export function loadSafeTexture(url: string, onLoaded?: (tex: THREE.Texture) => void): THREE.Texture | null {
  if (window.location.protocol === 'file:') {
    return null;
  }
  const loader = new THREE.TextureLoader();
  const tex = loader.load(
    url,
    (loaded) => {
      loaded.colorSpace = THREE.SRGBColorSpace;
      onLoaded?.(loaded);
    },
    undefined,
    () => {}
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
