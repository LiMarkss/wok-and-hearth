import * as THREE from 'three';
import type { RecipeDef } from '../types';
import type { KitchenTexturePack } from './materials';

// ============================================================================
// V5.0 Ultra-Detailed Sculpted 3D Culinary Model Factory
// Replaces EVERY primitive block/disc with authentic, appetizing, multi-part
// PBR-textured 3D ingredients & dishes across all 48 Chinese, American &
// Italian recipes!
// ============================================================================

export interface PrepAssembly3D {
  sliceMeshes: THREE.Object3D[];
  props: THREE.Object3D[];
  cutPositionsX: number[];
  cutGuideY: number;
  segmentSpan: number;
  burstColor: string;
}

export interface WokChunk3D {
  mesh: THREE.Object3D;
  angle: number;
  dist: number;
  phase: number;
  spin: number;
}

// ----------------------------------------------------------------------------
// 1. Reusable Organic & Botanical 3D Culinary Sub-Models
// ----------------------------------------------------------------------------

/** Sculpted plump multi-lobed glossy vine tomato with 5-pointed green star calyx & curved stem */
export function makeSculptedTomato(tex: KitchenTexturePack, scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const skinMat = new THREE.MeshPhysicalMaterial({
    map: tex.tomatoSkin,
    roughness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  // 5 subtly overlapping lobes create authentic ribbed heirloom/beefsteak silhouette
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), skinMat);
    lobe.scale.set(1.02, 0.84, 1.02);
    lobe.position.set(Math.cos(a) * 0.032, 0.14, Math.sin(a) * 0.032);
    lobe.castShadow = true;
    grp.add(lobe);
  }

  // 5-pointed star emerald calyx leaves + arched woody stem
  const stemMat = new THREE.MeshStandardMaterial({ color: '#287D36', roughness: 0.45 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sepal = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 5), stemMat);
    sepal.position.set(Math.cos(a) * 0.055, 0.275, Math.sin(a) * 0.055);
    sepal.rotation.z = -Math.cos(a) * 1.15;
    sepal.rotation.x = Math.sin(a) * 1.15;
    grp.add(sepal);
  }
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.08, 7), stemMat);
  stalk.position.set(0.01, 0.31, 0);
  stalk.rotation.z = -0.25;
  grp.add(stalk);

  grp.scale.setScalar(scale);
  return grp;
}

/** Juicy sliced tomato round showing detailed ruby skin edge + seed-gel cross-section! */
export function makeTomatoSlice(tex: KitchenTexturePack, radius = 0.22, thickness = 0.042): THREE.Mesh {
  const sideMat = new THREE.MeshPhysicalMaterial({ map: tex.tomatoSkin, roughness: 0.18, clearcoat: 0.7 });
  const faceMat = new THREE.MeshPhysicalMaterial({ map: tex.tomatoSlice, roughness: 0.16, clearcoat: 0.85 });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 26), [sideMat, faceMat, faceMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Curved botanical 3D sweet basil leaf with real teardrop shape & arched midrib */
export function makeCurvedBasilLeaf(tex: KitchenTexturePack, scale = 1): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(0.14, 0.22, 6, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.07 .. 0.07
    const y = pos.getY(i); // -0.11 .. 0.11
    const yn = (y + 0.11) / 0.22; // 0 (base) .. 1 (tip)
    // Teardrop leaf taper: wider near lower-middle, pointed at tip & stem base
    const widthProfile = Math.sin(Math.pow(yn, 0.78) * Math.PI);
    const nx = x * widthProfile * 1.35;
    // Gentle organic cup curve across width + slight arch along stem length
    const nz = Math.sin(yn * Math.PI) * 0.028 - Math.abs(nx) * 0.32;
    pos.setXYZ(i, nx, y, nz);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.basilLeaf,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });
  const leaf = new THREE.Mesh(geo, mat);
  leaf.rotation.x = -Math.PI / 2 + 0.22;
  leaf.castShadow = true;
  leaf.scale.setScalar(scale);
  return leaf;
}

/** Layered ruffled emerald curly lettuce crown with veined leaf texture */
export function makeRuffledLettuceCrown(tex: KitchenTexturePack, radius = 0.44): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.lettuceLeaf,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 9; i++) {
    const geo = new THREE.PlaneGeometry(radius * 0.95, radius * 1.05, 8, 8);
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vn = (vy + radius * 0.525) / (radius * 1.05);
      const fan = 0.45 + Math.sin(vn * Math.PI * 0.85) * 0.75;
      const nx = vx * fan;
      // Ruffled wavy edges typical of crisp romaine/iceberg lettuce!
      const ruffle = Math.sin(vx * 18 + i) * 0.028 * vn + Math.cos(vy * 14) * 0.015;
      pos.setXYZ(v, nx, vy, ruffle + vn * 0.04);
    }
    geo.computeVertexNormals();
    const leaf = new THREE.Mesh(geo, mat);
    const a = (i / 9) * Math.PI * 2;
    leaf.rotation.x = -Math.PI / 2 + 0.14;
    leaf.rotation.z = a;
    leaf.position.set(Math.cos(a) * radius * 0.36, 0.025 + (i % 2) * 0.012, Math.sin(a) * radius * 0.36);
    leaf.castShadow = true;
    grp.add(leaf);
  }
  return grp;
}

/** Sinusoidal crispy wavy smoked streaky bacon strip */
export function makeWavyBaconStrip(tex: KitchenTexturePack, length = 0.68, width = 0.16): THREE.Mesh {
  const geo = new THREE.BoxGeometry(length, 0.022, width, 16, 1, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wave = Math.sin((x / length) * Math.PI * 3.5) * 0.026;
    const edgeCurl = Math.abs(z) * 0.12 * Math.cos((x / length) * Math.PI * 4);
    pos.setY(i, y + wave + edgeCurl);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.crispyBacon,
    roughness: 0.28,
    clearcoat: 0.45,
  });
  const strip = new THREE.Mesh(geo, mat);
  strip.castShadow = true;
  return strip;
}

/** Warm melting cheddar cheese blanket whose 4 corners naturally droop over the burger patty! */
export function makeMeltingCheeseSlice(size = 0.72): THREE.Mesh {
  const geo = new THREE.BoxGeometry(size, 0.026, size, 12, 1, 12);
  const pos = geo.attributes.position;
  const half = size / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    const edgeStart = half * 0.82;
    if (dist > edgeStart) {
      const t = Math.min(1, (dist - edgeStart) / (half * 0.6));
      pos.setY(i, y - t * t * 0.085);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#F5AE24',
    roughness: 0.22,
    clearcoat: 0.4,
  });
  const cheese = new THREE.Mesh(geo, mat);
  cheese.castShadow = true;
  return cheese;
}

/** Organic contoured ribeye / sirloin steak silhouette built via ExtrudeGeometry (NEVER a flat box!) */
export function makeOrganicSteakCut(
  tex: KitchenTexturePack,
  opts: { isSeared?: boolean; isBoneIn?: boolean; scale?: number; thickness?: number } = {}
): THREE.Group {
  const grp = new THREE.Group();
  const { isSeared = false, isBoneIn = false, scale = 1, thickness = 0.14 } = opts;
  const shape = new THREE.Shape();
  shape.moveTo(-0.46, -0.18);
  shape.bezierCurveTo(-0.56, 0.12, -0.26, 0.36, 0.08, 0.3);
  shape.bezierCurveTo(0.42, 0.26, 0.56, 0.06, 0.48, -0.16);
  shape.bezierCurveTo(0.36, -0.34, -0.14, -0.34, -0.46, -0.18);

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.022,
    bevelSegments: 4,
  });
  extrude.rotateX(-Math.PI / 2);

  // Normalize UVs smoothly onto [0..1]
  const uv = extrude.attributes.uv;
  const pos = extrude.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pos.getX(i) + 0.58) / 1.16, (pos.getZ(i) + 0.38) / 0.76);
  }

  const mat = new THREE.MeshStandardMaterial({
    map: isSeared ? tex.searedPatty : tex.rawBeef,
    roughness: isSeared ? 0.36 : 0.42,
  });
  const steak = new THREE.Mesh(extrude, mat);
  steak.castShadow = true;
  steak.receiveShadow = true;
  grp.add(steak);

  // Creamy outer fat cap rim along top curve
  const fatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, thickness * 0.55, -0.14),
    new THREE.Vector3(-0.18, thickness * 0.55, -0.3),
    new THREE.Vector3(0.18, thickness * 0.55, -0.28),
    new THREE.Vector3(0.42, thickness * 0.55, -0.12),
  ]);
  const fatCap = new THREE.Mesh(
    new THREE.TubeGeometry(fatCurve, 14, 0.036, 8, false),
    new THREE.MeshStandardMaterial({ color: isSeared ? '#D9AE73' : '#FAF0DF', roughness: 0.48 })
  );
  grp.add(fatCap);

  if (isBoneIn) {
    // Protruding clean white tomahawk/T-bone rib shaft!
    const boneMat = new THREE.MeshStandardMaterial({ color: '#F0E6D2', roughness: 0.55 });
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.56, 10), boneMat);
    bone.rotation.z = Math.PI / 2 - 0.18;
    bone.position.set(0.56, thickness * 0.5, 0.06);
    bone.castShadow = true;
    grp.add(bone);
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), boneMat);
    knuckle.position.set(0.82, thickness * 0.5 + 0.04, 0.06);
    grp.add(knuckle);
  }

  grp.scale.setScalar(scale);
  return grp;
}

/** Sculpted 3D Porcini / Cremini Mushroom (curved chestnut cap + gills + tapered stem) */
export function makeSculptedMushroom(tex: KitchenTexturePack, scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const capMat = new THREE.MeshStandardMaterial({ map: tex.mushroomCap, roughness: 0.55 });
  const stemMat = new THREE.MeshStandardMaterial({ color: '#EFE5D1', roughness: 0.62 });
  const gillMat = new THREE.MeshStandardMaterial({ color: '#9C8266', roughness: 0.8 });

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    capMat
  );
  cap.scale.set(1.05, 0.72, 1.05);
  cap.position.y = 0.14;
  cap.castShadow = true;
  grp.add(cap);

  const gills = new THREE.Mesh(new THREE.CircleGeometry(0.155, 16), gillMat);
  gills.rotation.x = Math.PI / 2;
  gills.position.y = 0.145;
  grp.add(gills);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.16, 12), stemMat);
  stem.position.y = 0.08;
  stem.castShadow = true;
  grp.add(stem);

  grp.scale.setScalar(scale);
  return grp;
}

/** Curved glossy red or green chili pepper with green calyx */
export function makeCurvedChiliPepper(color = '#D62418', scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.04, 0),
    new THREE.Vector3(-0.04, 0.05, 0.04),
    new THREE.Vector3(0.07, 0.035, 0.03),
    new THREE.Vector3(0.15, 0.02, -0.02),
  ]);
  const body = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 12, 0.026, 8, false),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, clearcoat: 0.8 })
  );
  body.castShadow = true;
  grp.add(body);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.025, 0.06, 7),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, clearcoat: 0.8 })
  );
  tip.rotation.z = -Math.PI / 2 - 0.3;
  tip.position.set(0.17, 0.018, -0.035);
  grp.add(tip);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.016, 0.05, 6),
    new THREE.MeshStandardMaterial({ color: '#2F8238', roughness: 0.5 })
  );
  stem.rotation.z = Math.PI / 2;
  stem.position.set(-0.16, 0.042, -0.005);
  grp.add(stem);
  grp.scale.setScalar(scale);
  return grp;
}

/** Curled cooked pink-orange 3D king prawn with banded tail */
export function makeCurledPrawn(scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: '#F0754A', roughness: 0.25, clearcoat: 0.55 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#D93B24', roughness: 0.35 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.07, 0.04, -0.04),
    new THREE.Vector3(0.02, 0.05, -0.08),
    new THREE.Vector3(-0.06, 0.045, -0.03),
    new THREE.Vector3(-0.05, 0.04, 0.05),
    new THREE.Vector3(0.02, 0.035, 0.08),
  ]);
  const body = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.032, 8, false), bodyMat);
  body.castShadow = true;
  grp.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.06, 5), tailMat);
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(0.05, 0.035, 0.08);
  grp.add(tail);
  grp.scale.setScalar(scale);
  return grp;
}

/** Hollow crisp green scallion ring */
export function makeScallionRing(scale = 1): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.034, 0.011, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#39A84B', roughness: 0.35 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.scale.setScalar(scale);
  return ring;
}

/**
 * SHOWSTOPPER: Real 3D Twirled Nest of 32+ Intertwined Spaghetti / Tagliatelle Strands!
 * Uses TubeGeometry along organic 3D spiral splines + glossy chunky sauce crown.
 */
export function makeTwirledPastaNest(
  tex: KitchenTexturePack,
  opts: {
    strandCount?: number;
    strandRadius?: number;
    nestRadius?: number;
    nestHeight?: number;
    noodleColor?: string;
    sauceStyle?: 'pomodoro' | 'bolognese' | 'carbonara' | 'aglio' | 'truffle' | 'zhajiang' | 'lanzhou' | 'plain';
  } = {}
): THREE.Group {
  const {
    strandCount = 32,
    strandRadius = 0.018,
    nestRadius = 0.42,
    nestHeight = 0.24,
    noodleColor = '#F7D26B',
    sauceStyle = 'pomodoro',
  } = opts;
  const grp = new THREE.Group();

  const noodleMat = new THREE.MeshPhysicalMaterial({
    map: tex.spaghettiStrand,
    color: noodleColor,
    roughness: 0.28,
    clearcoat: 0.35,
  });

  // Inner soft mound so there are zero empty holes looking straight through the strands
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(nestRadius * 0.72, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    noodleMat
  );
  core.scale.set(1, nestHeight / (nestRadius * 0.78), 1);
  core.position.y = 0.01;
  grp.add(core);

  // 32+ organically interwoven coiled 3D noodle ribbons wrapping around & over the mound!
  for (let i = 0; i < strandCount; i++) {
    const startA = (i / strandCount) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    const layerRatio = (i % 5) / 4; // 0 (bottom rim) .. 1 (top crown)
    const rBase = nestRadius * (0.94 - layerRatio * 0.54);
    const yBase = 0.025 + layerRatio * (nestHeight * 0.78);
    const arcLen = Math.PI * (0.95 + (i % 3) * 0.28);

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const a = startA + t * arcLen;
      const wobbleR = Math.sin(t * Math.PI * 2 + i * 1.7) * 0.055;
      const r = Math.max(0.04, rBase + wobbleR - Math.abs(t - 0.5) * 0.06);
      const archY = Math.sin(t * Math.PI) * (0.045 + layerRatio * 0.04);
      pts.push(new THREE.Vector3(Math.cos(a) * r, yBase + archY, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, strandRadius, 6, false), noodleMat);
    tube.castShadow = true;
    grp.add(tube);
  }

  // Glossy sculpted authentic sauce & topping crown!
  if (sauceStyle === 'pomodoro' || sauceStyle === 'bolognese') {
    const isMeat = sauceStyle === 'bolognese';
    const sauceMat = new THREE.MeshPhysicalMaterial({
      color: isMeat ? '#8C2314' : '#C92518',
      roughness: 0.16,
      clearcoat: 0.85,
    });
    // Irregular ladle-poured chunky tomato / ragù sauce mounds draped over the twirled nest!
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const d = k < 4 ? 0.06 : 0.14 + (k % 3) * 0.06;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.08 + (k % 3) * 0.025, 12, 10), sauceMat);
      blob.scale.set(1.28, 0.48, 1.18);
      blob.position.set(Math.cos(a) * d, nestHeight * 0.98 - d * 0.28, Math.sin(a) * d);
      grp.add(blob);
    }
    // Chunky braised beef crumbles or diced fresh Roma tomato chunks
    const chunkMat = new THREE.MeshStandardMaterial({
      color: isMeat ? '#541E12' : '#E33A26',
      roughness: 0.45,
    });
    for (let c = 0; c < 14; c++) {
      const a = c * 2.1;
      const d = 0.04 + (c / 14) * 0.24;
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.03 + (c % 2) * 0.012, 0), chunkMat);
      chunk.position.set(Math.cos(a) * d, nestHeight * 1.04 - d * 0.26, Math.sin(a) * d);
      grp.add(chunk);
    }
  } else if (sauceStyle === 'carbonara') {
    // Silky golden pecorino-egg glaze + crispy seared guanciale cubes + black pepper
    const eggSauceMat = new THREE.MeshPhysicalMaterial({ color: '#F5CA5B', roughness: 0.15, clearcoat: 0.7 });
    const glaze = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), eggSauceMat);
    glaze.scale.set(1.1, 0.35, 1.1);
    glaze.position.y = nestHeight * 0.78;
    grp.add(glaze);
    const guancialeMat = new THREE.MeshStandardMaterial({ map: tex.crispyBacon, roughness: 0.35 });
    for (let i = 0; i < 10; i++) {
      const a = i * 1.9;
      const d = 0.05 + (i % 4) * 0.06;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.04), guancialeMat);
      cube.position.set(Math.cos(a) * d, nestHeight * 0.9 - d * 0.22, Math.sin(a) * d);
      cube.rotation.set(i, i * 0.7, 0.3);
      grp.add(cube);
    }
  } else if (sauceStyle === 'truffle') {
    // Velvety ivory cream sauce + paper-thin shaved black Perigord truffle discs!
    const creamMat = new THREE.MeshPhysicalMaterial({ color: '#F7EED4', roughness: 0.18, clearcoat: 0.7 });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), creamMat);
      blob.scale.set(1.2, 0.35, 1.2);
      blob.position.set(Math.cos(a) * 0.14, nestHeight * 0.82, Math.sin(a) * 0.14);
      grp.add(blob);
    }
    const trufMat = new THREE.MeshStandardMaterial({ color: '#29201D', roughness: 0.55 });
    for (let t = 0; t < 8; t++) {
      const a = t * 1.7;
      const d = 0.04 + (t % 3) * 0.08;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.008, 12), trufMat);
      disc.position.set(Math.cos(a) * d, nestHeight * 0.94 - d * 0.2, Math.sin(a) * d);
      disc.rotation.set((t % 3) * 0.25, a, 0.2);
      grp.add(disc);
    }
  } else if (sauceStyle === 'aglio') {
    // Golden toasted garlic chips + red chili flakes + olive oil sheen
    const garlicMat = new THREE.MeshStandardMaterial({ color: '#E8C57B', roughness: 0.38 });
    for (let i = 0; i < 10; i++) {
      const a = i * 2.2;
      const d = 0.06 + (i % 4) * 0.065;
      const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 10), garlicMat);
      chip.position.set(Math.cos(a) * d, nestHeight * 0.9 - d * 0.2, Math.sin(a) * d);
      chip.rotation.x = 0.3;
      grp.add(chip);
    }
  } else if (sauceStyle === 'zhajiang') {
    // Glossy dark Beijing fermented bean pork paste + julienned emerald cucumber & crisp radish!
    const pasteMat = new THREE.MeshPhysicalMaterial({ color: '#3E1C0E', roughness: 0.14, clearcoat: 0.85 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), pasteMat);
      blob.scale.set(1.2, 0.45, 1.1);
      blob.position.set(Math.cos(a) * 0.09, nestHeight * 0.88, Math.sin(a) * 0.09);
      grp.add(blob);
    }
    const cucMat = new THREE.MeshStandardMaterial({ color: '#45B852', roughness: 0.3 });
    for (let j = 0; j < 10; j++) {
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.22), cucMat);
      stick.position.set(-0.2 + j * 0.018, nestHeight * 0.72, 0.08 + (j % 3) * 0.03);
      stick.rotation.y = 0.4 + (j % 2) * 0.15;
      grp.add(stick);
    }
  } else if (sauceStyle === 'lanzhou') {
    // Rich golden beef broth + sliced braised beef + crisp white radish + emerald cilantro
    const broth = new THREE.Mesh(
      new THREE.CylinderGeometry(nestRadius * 1.05, nestRadius * 0.98, 0.04, 24),
      new THREE.MeshPhysicalMaterial({ color: '#C98A3A', transparent: true, opacity: 0.78, roughness: 0.1 })
    );
    broth.position.y = nestHeight * 0.48;
    grp.add(broth);
    const beefMat = new THREE.MeshStandardMaterial({ map: tex.searedPatty, roughness: 0.4 });
    for (let b = 0; b < 4; b++) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.1), beefMat);
      sl.position.set(-0.14 + b * 0.09, nestHeight * 0.86, -0.05 + (b % 2) * 0.08);
      sl.rotation.y = 0.4 * b;
      grp.add(sl);
    }
  }

  return grp;
}

// ----------------------------------------------------------------------------
// 2. STATION 2: Sculpted 3D Prep Assembly Builder (All 48 Recipes!)
// ----------------------------------------------------------------------------

export function buildPrep3DAssembly(rec: RecipeDef, cuts: number, tex: KitchenTexturePack): PrepAssembly3D {
  const s = rec.visualStyle;
  const sliceMeshes: THREE.Object3D[] = [];
  const props: THREE.Object3D[] = [];
  const cutPositionsX: number[] = [];
  let cutGuideY = 0.28;
  let segmentSpan = 1.6;
  let burstColor = '#F5D684';

  // ---- A. Pizza / Hand-Pulled Noodle Dough Stretching ----
  if (rec.prepMethod === 'dough') {
    const doughMat = new THREE.MeshStandardMaterial({ map: tex.pastaDough, roughness: 0.76 });
    // White flour dusting halo right on the walnut cutting board
    const flourDust = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 28),
      new THREE.MeshStandardMaterial({ color: '#FCF8EE', transparent: true, opacity: 0.45, roughness: 0.95 })
    );
    flourDust.rotation.x = -Math.PI / 2;
    flourDust.position.y = 0.008;
    props.push(flourDust);

    const dough = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 20), doughMat);
    dough.scale.set(1, 0.48, 1);
    dough.position.y = 0.16;
    dough.castShadow = true;
    sliceMeshes.push(dough);

    // Classic hardwood French rolling pin resting alongside the dough
    const pinGrp = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#C9965B', roughness: 0.48 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.78, 14), woodMat);
    barrel.rotation.z = Math.PI / 2;
    pinGrp.add(barrel);
    [-0.48, 0.48].forEach((hx) => {
      const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 10), woodMat);
      hdl.rotation.z = Math.PI / 2;
      hdl.position.x = hx;
      pinGrp.add(hdl);
    });
    pinGrp.position.set(0, 0.055, -0.46);
    props.push(pinGrp);

    return { sliceMeshes, props, cutPositionsX, cutGuideY: 0.28, segmentSpan, burstColor: '#FAF5EA' };
  }

  // ---- B. Handmade Italian Pastas (pomodoro, aglio_olio, carbonara, bolognese, truffle_pasta) ----
  // Shows a REAL flour-dusted folded golden egg-pasta sheet slicing into bundled golden
  // tagliatelle/spaghetti ribbons, flanked by the dish's signature fresh 3D ingredients!
  if (s === 'pomodoro' || s === 'aglio_olio' || s === 'carbonara' || s === 'bolognese' || s === 'truffle_pasta') {
    burstColor = '#F7DC88';
    const segCount = cuts + 1;
    segmentSpan = 1.48;
    const segW = segmentSpan / segCount;

    // White semolina flour dusting sheet beneath the pasta dough
    const flour = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 1.05),
      new THREE.MeshStandardMaterial({ color: '#FDF9EE', transparent: true, opacity: 0.36, roughness: 0.95 })
    );
    flour.rotation.x = -Math.PI / 2;
    flour.position.set(0, 0.008, 0.05);
    props.push(flour);

    const doughSheetMat = new THREE.MeshStandardMaterial({ map: tex.pastaDough, roughness: 0.62 });
    const ribbonMat = new THREE.MeshPhysicalMaterial({ map: tex.spaghettiStrand, roughness: 0.34, clearcoat: 0.2 });

    // Each cuttable slice is a folded golden artisan egg-pasta strip with visible ribbon strands!
    for (let i = 0; i < segCount; i++) {
      const segGrp = new THREE.Group();
      const xCenter = -segmentSpan / 2 + segW * (i + 0.5);
      // 5 tightly nested golden pasta ribbons forming the hand-rolled pasta sheet
      const strandsPerSeg = 5;
      const rw = (segW - 0.025) / strandsPerSeg;
      for (let r = 0; r < strandsPerSeg; r++) {
        const rx = -(segW - 0.03) / 2 + rw * (r + 0.5);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(rx, 0.028, -0.34),
          new THREE.Vector3(rx + Math.sin(r + i) * 0.008, 0.045, -0.1),
          new THREE.Vector3(rx - Math.cos(r) * 0.008, 0.038, 0.14),
          new THREE.Vector3(rx, 0.024, 0.34),
        ]);
        const strand = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, rw * 0.48, 7, false), r % 2 === 0 ? ribbonMat : doughSheetMat);
        strand.scale.set(1.15, 0.55, 1);
        strand.castShadow = true;
        segGrp.add(strand);
      }
      segGrp.position.set(xCenter, 0.015, 0.08);
      sliceMeshes.push(segGrp);
    }

    for (let c = 0; c < cuts; c++) {
      cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    }
    cutGuideY = 0.12;

    // Signature fresh Italian companion ingredients sitting right beside the pasta on the board!
    if (s === 'pomodoro' || s === 'bolognese') {
      const tom1 = makeSculptedTomato(tex, 0.85);
      tom1.position.set(-0.98, 0, -0.22);
      props.push(tom1);
      const tom2 = makeSculptedTomato(tex, 0.72);
      tom2.position.set(-0.74, 0, -0.36);
      props.push(tom2);
      const b1 = makeCurvedBasilLeaf(tex, 1.25);
      b1.position.set(0.92, 0.03, -0.22);
      b1.rotation.z = 0.4;
      props.push(b1);
      const b2 = makeCurvedBasilLeaf(tex, 1.05);
      b2.position.set(1.04, 0.03, -0.06);
      b2.rotation.z = -0.7;
      props.push(b2);
      if (s === 'bolognese') {
        const beef = makeOrganicSteakCut(tex, { scale: 0.42, thickness: 0.1 });
        beef.position.set(0.95, 0.01, 0.24);
        props.push(beef);
      }
    } else if (s === 'carbonara') {
      // Cured streaky guanciale strips + golden egg yolks in tiny prep bowl
      for (let b = 0; b < 2; b++) {
        const guanc = makeWavyBaconStrip(tex, 0.42, 0.12);
        guanc.position.set(-0.95, 0.03 + b * 0.03, -0.15 + b * 0.16);
        guanc.rotation.y = 0.4 + b * 0.3;
        props.push(guanc);
      }
      const yolk = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 16, 12),
        new THREE.MeshPhysicalMaterial({ color: '#FF9E1B', roughness: 0.08, clearcoat: 0.95 })
      );
      yolk.scale.set(1, 0.65, 1);
      yolk.position.set(0.95, 0.055, -0.18);
      props.push(yolk);
    } else if (s === 'truffle_pasta') {
      const m1 = makeSculptedMushroom(tex, 0.9);
      m1.position.set(-0.96, 0, -0.18);
      props.push(m1);
      const m2 = makeSculptedMushroom(tex, 0.78);
      m2.position.set(-0.76, 0, -0.34);
      props.push(m2);
      const truf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.11, 1),
        new THREE.MeshStandardMaterial({ color: '#29201C', roughness: 0.78 })
      );
      truf.position.set(0.96, 0.09, -0.16);
      props.push(truf);
    } else {
      // aglio_olio: whole garlic cloves + vibrant red Calabrian chili peppers + basil
      const gMat = new THREE.MeshStandardMaterial({ color: '#F7EED8', roughness: 0.55 });
      for (let k = 0; k < 3; k++) {
        const clove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), gMat);
        clove.scale.set(0.8, 0.85, 1.35);
        clove.position.set(-0.95 + k * 0.11, 0.06, -0.22 + (k % 2) * 0.12);
        props.push(clove);
      }
      const ch = makeCurvedChiliPepper('#D92416', 1.25);
      ch.position.set(0.94, 0.01, -0.18);
      props.push(ch);
    }

    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- C. Tomato & Egg / Bruschetta ----
  if (s === 'tomato_egg' || s === 'bruschetta') {
    burstColor = '#E84232';
    const segCount = cuts + 1;
    segmentSpan = 1.56;
    const segW = segmentSpan / segCount;

    // Row of sculpted ribbed vine tomatoes (sliceable halves reveal seed-gel cross-section!)
    for (let i = 0; i < segCount; i++) {
      const tomGrp = makeSculptedTomato(tex, 0.92);
      // Add subtle tomato cross-section disc tucked on side faces so cutting reveals juicy seed pockets!
      const sliceFace = makeTomatoSlice(tex, 0.145, 0.015);
      sliceFace.rotation.z = Math.PI / 2;
      sliceFace.position.set(0.13, 0.14, 0);
      tomGrp.add(sliceFace);
      tomGrp.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0, 0.04);
      sliceMeshes.push(tomGrp);
    }
    for (let c = 0; c < cuts; c++) {
      cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    }
    cutGuideY = 0.28;

    if (s === 'tomato_egg') {
      // 2 speckled farm brown eggs + fresh green scallion stalk resting beside the tomatoes!
      const eggMat = new THREE.MeshStandardMaterial({ color: '#E8C49B', roughness: 0.42 });
      [-0.95, -0.78].forEach((ex, idx) => {
        const egg = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), eggMat);
        egg.scale.set(0.86, 0.86, 1.24);
        egg.position.set(ex, 0.085, -0.26 + idx * 0.16);
        egg.rotation.y = 0.3 + idx * 0.6;
        egg.castShadow = true;
        props.push(egg);
      });
      const scallion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.028, 0.75, 10),
        new THREE.MeshStandardMaterial({ color: '#38A64A', roughness: 0.38 })
      );
      scallion.rotation.z = Math.PI / 2 - 0.1;
      scallion.position.set(0.65, 0.03, -0.38);
      props.push(scallion);
    } else {
      const b1 = makeCurvedBasilLeaf(tex, 1.3);
      b1.position.set(0.95, 0.03, -0.2);
      props.push(b1);
    }
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- D. French Fries (Sculpted Knobby Russet Potatoes -> Crisp Golden Batons) ----
  if (s === 'golden_fries') {
    burstColor = '#F5DA82';
    const segCount = cuts + 1;
    segmentSpan = 1.48;
    const segW = segmentSpan / segCount;
    const skinMat = new THREE.MeshStandardMaterial({ map: tex.russetPotato, roughness: 0.8 });
    const fleshMat = new THREE.MeshStandardMaterial({ map: tex.potatoFlesh, roughness: 0.5 });

    for (let i = 0; i < segCount; i++) {
      const potGrp = new THREE.Group();
      // Sculpted organic potato wedge segment with skin outer curve & golden cut cross-section!
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.155, segW - 0.016, 16), [skinMat, fleshMat, fleshMat]);
      body.rotation.z = Math.PI / 2;
      body.scale.set(0.82, 1, 1.22);
      body.position.y = 0.14;
      body.castShadow = true;
      potGrp.add(body);
      potGrp.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0, 0.04);
      sliceMeshes.push(potGrp);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.27;

    // Pile of freshly cut raw potato fry batons ready on the side
    for (let f = 0; f < 6; f++) {
      const baton = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.36), fleshMat);
      baton.position.set(-0.96 + (f % 3) * 0.068, 0.03 + Math.floor(f / 3) * 0.055, -0.18);
      baton.rotation.y = 0.25;
      props.push(baton);
    }
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- E. Red Onion Rings ----
  if (s === 'onion_rings') {
    burstColor = '#C98BB0';
    const segCount = cuts + 1;
    segmentSpan = 1.4;
    const segW = segmentSpan / segCount;
    const outerMat = new THREE.MeshPhysicalMaterial({ color: '#7D2256', roughness: 0.24, clearcoat: 0.6 });
    const ringMat = new THREE.MeshStandardMaterial({ map: tex.onionSlice, roughness: 0.32 });

    for (let i = 0; i < segCount; i++) {
      const rScale = 1 - Math.abs(i - (segCount - 1) / 2) * 0.18;
      const sl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * rScale, 0.24 * rScale, segW - 0.02, 22),
        [outerMat, ringMat, ringMat]
      );
      sl.rotation.z = Math.PI / 2;
      sl.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0.22 * rScale, 0.04);
      sl.castShadow = true;
      sliceMeshes.push(sl);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.34;
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- F. Mapo Tofu (Beveled Silken Pressed Tofu + Red Chilies + Scallions) ----
  if (s === 'mapo_tofu') {
    burstColor = '#FFFBF0';
    const segCount = cuts + 1;
    segmentSpan = 1.38;
    const segW = segmentSpan / segCount;
    const tofuMat = new THREE.MeshPhysicalMaterial({ map: tex.tofuCurd, roughness: 0.18, clearcoat: 0.55 });

    for (let i = 0; i < segCount; i++) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.018, 0.24, 0.62), tofuMat);
      blk.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0.12, 0.05);
      blk.castShadow = true;
      sliceMeshes.push(blk);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.27;

    // Bright red Sichuan chilies & scallions beside the tofu!
    const ch1 = makeCurvedChiliPepper('#D91E12', 1.3);
    ch1.position.set(-0.92, 0.01, -0.2);
    props.push(ch1);
    const ch2 = makeCurvedChiliPepper('#C4190E', 1.15);
    ch2.position.set(0.92, 0.01, -0.15);
    ch2.rotation.y = 1.6;
    props.push(ch2);
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- G. Fish / Seafood Dishes (squirrel_fish, saffron_risotto, fotiaoqiang) ----
  if (s === 'squirrel_fish' || s === 'saffron_risotto' || s === 'fotiaoqiang') {
    burstColor = '#F7DFD4';
    const segCount = cuts + 1;
    segmentSpan = 1.5;
    const segW = segmentSpan / segCount;

    if (s === 'saffron_risotto') {
      // Plump curled king prawns + wild mushrooms lined up for prep!
      for (let i = 0; i < segCount; i++) {
        const prawn = makeCurledPrawn(1.85);
        prawn.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0.02, 0.04);
        prawn.rotation.y = (i % 2) * 0.4;
        sliceMeshes.push(prawn);
      }
    } else {
      // Sculpted curved sea bass fillet with silver fish skin on top & flaky pearlescent flesh cross-section!
      const skinMat = new THREE.MeshStandardMaterial({ map: tex.fishSkin, metalness: 0.35, roughness: 0.28 });
      const fleshMat = new THREE.MeshPhysicalMaterial({ map: tex.fishFillet, roughness: 0.24, clearcoat: 0.45 });
      for (let i = 0; i < segCount; i++) {
        const taper = 1 - Math.abs(i - (segCount - 1) / 2) * 0.18;
        const sl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2 * taper, 0.22 * taper, segW - 0.018, 18, 1, false, 0, Math.PI),
          [skinMat, fleshMat, fleshMat]
        );
        sl.rotation.z = Math.PI / 2;
        sl.rotation.x = -Math.PI / 2;
        sl.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0.02, 0.04);
        sl.castShadow = true;
        sliceMeshes.push(sl);
      }
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.25;
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- H. Wild Mushrooms & Truffles (yunnan_pot, white_truffle_risotto) ----
  if (s === 'yunnan_pot' || s === 'white_truffle_risotto') {
    burstColor = '#DFC8A6';
    const segCount = cuts + 1;
    segmentSpan = 1.5;
    const segW = segmentSpan / segCount;
    for (let i = 0; i < segCount; i++) {
      const m = makeSculptedMushroom(tex, 1.15);
      m.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0, 0.04);
      sliceMeshes.push(m);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.28;
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- I. Chicken / Poultry / Duck (kungpao, crispy_chicken_burger, buffalo_wings, chicken_waffles, peking_duck) ----
  if (
    s === 'kungpao' ||
    s === 'crispy_chicken_burger' ||
    s === 'buffalo_wings' ||
    s === 'chicken_waffles' ||
    s === 'peking_duck'
  ) {
    burstColor = '#F5C4A8';
    const segCount = cuts + 1;
    segmentSpan = 1.52;
    const segW = segmentSpan / segCount;
    const cMat = new THREE.MeshStandardMaterial({
      map: tex.chickenMeat,
      color: s === 'peking_duck' ? '#C45B2A' : '#FFFFFF',
      roughness: 0.38,
    });
    for (let i = 0; i < segCount; i++) {
      const grp = new THREE.Group();
      const fillet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), cMat);
      fillet.scale.set(0.88, 0.58, 1.45);
      fillet.position.y = 0.11;
      fillet.castShadow = true;
      grp.add(fillet);
      if (s === 'buffalo_wings') {
        const bone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.025, 0.18, 8),
          new THREE.MeshStandardMaterial({ color: '#F5ECDA', roughness: 0.5 })
        );
        bone.rotation.x = Math.PI / 2;
        bone.position.set(0, 0.1, 0.28);
        grp.add(bone);
      }
      grp.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0, 0.04);
      sliceMeshes.push(grp);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.25;
    if (s === 'kungpao') {
      const ch = makeCurvedChiliPepper('#D42014', 1.25);
      ch.position.set(-0.96, 0.01, -0.2);
      props.push(ch);
      const pMat = new THREE.MeshStandardMaterial({ color: '#D49A52', roughness: 0.55 });
      for (let p = 0; p < 6; p++) {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pMat);
        nut.scale.set(1.3, 0.8, 0.9);
        nut.position.set(0.86 + (p % 3) * 0.075, 0.03, -0.24 + Math.floor(p / 3) * 0.09);
        props.push(nut);
      }
    }
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- J. Pork Belly / Ribs / Char Siu / Fried Rice Ham ----
  if (
    s === 'chili_pork' ||
    s === 'guobaorou' ||
    s === 'dongpo_pork' ||
    s === 'char_siu' ||
    s === 'pulled_pork' ||
    s === 'smoked_ribs' ||
    s === 'fried_rice'
  ) {
    burstColor = '#E69C88';
    const segCount = cuts + 1;
    segmentSpan = 1.54;
    const segW = segmentSpan / segCount;
    const porkMat = new THREE.MeshStandardMaterial({
      map: tex.porkBelly,
      color: s === 'char_siu' ? '#D66B4F' : '#FFFFFF',
      roughness: 0.4,
    });

    for (let i = 0; i < segCount; i++) {
      const grp = new THREE.Group();
      // Sculpted beveled arch-top pork slab (never a harsh sharp cube!)
      const slabShape = new THREE.Shape();
      const hw = (segW - 0.025) / 2;
      slabShape.moveTo(-hw, 0);
      slabShape.lineTo(hw, 0);
      slabShape.lineTo(hw, 0.16);
      slabShape.quadraticCurveTo(0, 0.23, -hw, 0.16);
      slabShape.closePath();
      const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.62,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 3,
      });
      slabGeo.translate(0, 0, -0.31);
      const slab = new THREE.Mesh(slabGeo, porkMat);
      slab.castShadow = true;
      grp.add(slab);

      if (s === 'smoked_ribs') {
        const bone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.026, 0.22, 8),
          new THREE.MeshStandardMaterial({ color: '#F2E7D3', roughness: 0.55 })
        );
        bone.rotation.x = Math.PI / 2;
        bone.position.set(0, 0.09, 0.36);
        grp.add(bone);
      }

      grp.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0, 0.04);
      sliceMeshes.push(grp);
    }
    for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
    cutGuideY = 0.27;

    if (s === 'chili_pork') {
      const gChili = makeCurvedChiliPepper('#2B963B', 1.35);
      gChili.position.set(-0.96, 0.01, -0.2);
      props.push(gChili);
      const rChili = makeCurvedChiliPepper('#D92418', 1.25);
      rChili.position.set(0.95, 0.01, -0.18);
      props.push(rChili);
    } else if (s === 'fried_rice') {
      const pr = makeCurledPrawn(1.3);
      pr.position.set(-0.95, 0.01, -0.2);
      props.push(pr);
      const egg = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 14, 10),
        new THREE.MeshStandardMaterial({ color: '#E8C49B', roughness: 0.42 })
      );
      egg.scale.set(0.85, 0.85, 1.22);
      egg.position.set(0.94, 0.08, -0.22);
      props.push(egg);
    }
    return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
  }

  // ---- K. Marbled Angus Steak / Beef / Lasagna / Tiramisu ----
  burstColor = '#D9584C';
  if (rec.prepMethod === 'marinate' || rec.prepMethod === 'sauce_brush') {
    const isBone = s === 'tomahawk_feast' || s === 'bistecca';
    if (s === 'lasagna' || s === 'tiramisu') {
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.16, 0.78),
        new THREE.MeshStandardMaterial({ color: s === 'tiramisu' ? '#F2DFBA' : '#D98C45', roughness: 0.55 })
      );
      tray.position.y = 0.08;
      tray.castShadow = true;
      sliceMeshes.push(tray);
    } else {
      const steak = makeOrganicSteakCut(tex, { isBoneIn: isBone, scale: 1.45, thickness: 0.16 });
      steak.position.set(isBone ? -0.22 : 0, 0.01, 0.04);
      sliceMeshes.push(steak);
    }
    return { sliceMeshes, props, cutPositionsX, cutGuideY: 0.25, segmentSpan, burstColor };
  }

  // Sculpted organic marbled beef slices
  const segCount = cuts + 1;
  segmentSpan = 1.54;
  const segW = segmentSpan / segCount;
  for (let i = 0; i < segCount; i++) {
    const piece = makeOrganicSteakCut(tex, { scale: 0.56, thickness: 0.15 });
    piece.rotation.y = Math.PI / 2;
    piece.scale.set(0.75, 1, 0.52);
    piece.position.set(-segmentSpan / 2 + segW * (i + 0.5), 0.01, 0.04);
    sliceMeshes.push(piece);
  }
  for (let c = 0; c < cuts; c++) cutPositionsX.push(-segmentSpan / 2 + segW * (c + 1));
  cutGuideY = 0.26;
  return { sliceMeshes, props, cutPositionsX, cutGuideY, segmentSpan, burstColor };
}

// ----------------------------------------------------------------------------
// 3. STATION 3: Detailed 3D Food Inside Wok, Fryer, Oven & Boiling Stockpot
// ----------------------------------------------------------------------------

export function buildWokFood3D(rec: RecipeDef, tex: KitchenTexturePack): WokChunk3D[] {
  const s = rec.visualStyle;
  const chunks: WokChunk3D[] = [];
  const count = 24;

  const eggMat = new THREE.MeshStandardMaterial({ color: '#F7C948', roughness: 0.35 });
  const tomMat = new THREE.MeshPhysicalMaterial({ map: tex.tomatoSlice, roughness: 0.2, clearcoat: 0.7 });
  const tofuMat = new THREE.MeshPhysicalMaterial({ map: tex.tofuCurd, roughness: 0.2, clearcoat: 0.5 });
  const chickenMat = new THREE.MeshStandardMaterial({ color: '#C96D34', roughness: 0.36 });
  const beefMat = new THREE.MeshStandardMaterial({ map: tex.searedPatty, roughness: 0.42 });
  const porkMat = new THREE.MeshStandardMaterial({ map: tex.porkBelly, roughness: 0.38 });
  const riceMat = new THREE.MeshStandardMaterial({ map: tex.friedRiceGrain, roughness: 0.35 });
  const peanutMat = new THREE.MeshStandardMaterial({ color: '#D49A52', roughness: 0.5 });

  for (let i = 0; i < count; i++) {
    let obj: THREE.Object3D;
    if (s === 'tomato_egg') {
      if (i % 3 === 0) {
        obj = makeTomatoSlice(tex, 0.085, 0.04);
      } else if (i % 3 === 1) {
        // Fluffy curved scrambled egg curd
        obj = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), eggMat);
        obj.scale.set(1.25, 0.65, 0.9);
      } else {
        obj = makeScallionRing(1.3);
      }
    } else if (s === 'mapo_tofu') {
      if (i % 4 < 2) {
        obj = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.095), tofuMat);
      } else if (i % 4 === 2) {
        obj = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045, 0), beefMat);
      } else {
        obj = makeScallionRing(1.2);
      }
    } else if (s === 'kungpao') {
      if (i % 4 === 0) {
        obj = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 1), chickenMat);
      } else if (i % 4 === 1) {
        obj = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), peanutMat);
        obj.scale.set(1.4, 0.85, 0.85);
      } else if (i % 4 === 2) {
        obj = makeCurvedChiliPepper('#B8190E', 0.55);
      } else {
        obj = makeScallionRing(1.25);
      }
    } else if (s === 'fried_rice' || s === 'saffron_risotto' || s === 'white_truffle_risotto') {
      if (i % 5 === 0 && (s === 'fried_rice' || s === 'saffron_risotto')) {
        obj = makeCurledPrawn(0.75);
      } else if (i % 5 === 1 && s === 'white_truffle_risotto') {
        obj = makeSculptedMushroom(tex, 0.35);
      } else {
        obj = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), riceMat);
        obj.scale.set(1.2, 0.65, 1.1);
      }
    } else if (s === 'chili_pork' || s === 'dongpo_pork') {
      obj = i % 3 === 0 ? makeCurvedChiliPepper('#2B963B', 0.6) : new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.085), porkMat);
    } else {
      obj = i % 3 === 0 ? makeScallionRing(1.2) : i % 3 === 1 ? new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.09), beefMat) : new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), tomMat);
    }

    const a = (i / count) * Math.PI * 2;
    const d = 0.07 + ((i * 19) % 34) / 100;
    obj.position.set(Math.cos(a) * d, 0.08, Math.sin(a) * d);
    chunks.push({ mesh: obj, angle: a, dist: d, phase: i * 0.5, spin: (i % 2 ? 1 : -1) * 3 });
  }
  return chunks;
}

export function buildFryerFood3D(rec: RecipeDef, tex: KitchenTexturePack): THREE.Group {
  const grp = new THREE.Group();
  const s = rec.visualStyle;
  if (s === 'onion_rings') {
    const ringMat = new THREE.MeshStandardMaterial({ color: '#D68D34', roughness: 0.68 });
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.038, 10, 18), ringMat);
      ring.rotation.x = Math.PI / 2 + (i % 2) * 0.25;
      ring.position.set(-0.3 + (i % 4) * 0.2, -0.02 + Math.floor(i / 4) * 0.07, (i % 2 ? -0.08 : 0.08));
      grp.add(ring);
    }
  } else if (s === 'buffalo_wings' || s === 'crispy_chicken_burger' || s === 'chicken_waffles') {
    const crispMat = new THREE.MeshStandardMaterial({ color: '#C97528', roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const piece = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), crispMat);
      piece.scale.set(1.4, 0.65, 0.9);
      piece.position.set(-0.28 + (i % 3) * 0.28, 0.02, i < 3 ? -0.1 : 0.1);
      piece.rotation.y = i * 0.5;
      grp.add(piece);
    }
  } else {
    // 26 varied tilted crisp golden potato fries with potatoFlesh texture!
    const fryMat = new THREE.MeshStandardMaterial({ map: tex.potatoFlesh, roughness: 0.45 });
    for (let i = 0; i < 26; i++) {
      const len = 0.28 + (i % 4) * 0.04;
      const fry = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, len), fryMat);
      fry.position.set(
        -0.38 + (i % 13) * 0.064,
        -0.03 + Math.floor(i / 13) * 0.06,
        ((i * 17) % 10 - 5) * 0.022
      );
      fry.rotation.set((i % 3 - 1) * 0.16, ((i * 23) % 10 - 5) * 0.12, 0);
      grp.add(fry);
    }
  }
  return grp;
}

/** Realistic 3D stainless mesh spider strainer filled with 24 curved swirling spaghetti noodles! */
export function buildBoilingPastaStrainer3D(tex: KitchenTexturePack): THREE.Group {
  const grp = new THREE.Group();
  const noodleMat = new THREE.MeshPhysicalMaterial({
    map: tex.spaghettiStrand,
    color: '#F6D36E',
    roughness: 0.3,
    clearcoat: 0.3,
  });

  // 24 intertwined organic curved golden noodles swirling inside the simmering pot
  for (let i = 0; i < 24; i++) {
    const startA = (i / 24) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const a = startA + t * Math.PI * 1.15;
      const r = 0.08 + ((i % 4) * 0.065) + Math.sin(t * Math.PI * 2 + i) * 0.04;
      const y = -0.02 + Math.sin(t * Math.PI) * 0.065 + (i % 3) * 0.018;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.015, 6, false),
      noodleMat
    );
    grp.add(tube);
  }

  // Stainless steel spider-skimmer rim + handle lifting out of the pot
  const wireMat = new THREE.MeshStandardMaterial({ color: '#D0D8E0', metalness: 0.88, roughness: 0.22 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.014, 8, 24), wireMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  grp.add(ring);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.55, 8), wireMat);
  handle.rotation.x = Math.PI / 2 - 0.55;
  handle.position.set(0, 0.16, 0.52);
  grp.add(handle);

  return grp;
}

// ----------------------------------------------------------------------------
// 4. STATION 4: True Volumetric 3D Plated Dishes & Sculpted Burger/Pizza Layers
// ----------------------------------------------------------------------------

/** Builds a rich, true 3D volumetric main dish on the Station 4 serving plate! */
export function buildVolumetricMainDish3D(rec: RecipeDef, tex: KitchenTexturePack): { object: THREE.Group; heightDelta: number } {
  const s = rec.visualStyle;
  const grp = new THREE.Group();

  // 1. ALL Italian Pastas & Chinese Noodle Bowls -> Real 3D Twirled Nest of Strands + Chunky Sauce!
  if (
    s === 'pomodoro' ||
    s === 'bolognese' ||
    s === 'carbonara' ||
    s === 'aglio_olio' ||
    s === 'truffle_pasta' ||
    s === 'zhajiangmian' ||
    s === 'lanzhou_noodles'
  ) {
    const sauceStyle =
      s === 'pomodoro'
        ? 'pomodoro'
        : s === 'bolognese'
        ? 'bolognese'
        : s === 'carbonara'
        ? 'carbonara'
        : s === 'truffle_pasta'
        ? 'truffle'
        : s === 'aglio_olio'
        ? 'aglio'
        : s === 'zhajiangmian'
        ? 'zhajiang'
        : 'lanzhou';

    const nest = makeTwirledPastaNest(tex, {
      strandCount: 34,
      strandRadius: s === 'bolognese' || s === 'truffle_pasta' ? 0.022 : 0.017,
      nestRadius: 0.44,
      nestHeight: 0.25,
      noodleColor: s === 'zhajiangmian' || s === 'lanzhou_noodles' ? '#FAF0D2' : '#F6CE62',
      sauceStyle,
    });
    grp.add(nest);
    return { object: grp, heightDelta: 0.24 };
  }

  // 2. Classic American Golden Fries Basket -> 34 Tilted Crisp Golden 3D Fries!
  if (s === 'golden_fries') {
    // Classic red diner fries basket + checkered paper liner
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.34, 0.18, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: '#C92B22', roughness: 0.45, side: THREE.DoubleSide })
    );
    basket.position.y = 0.09;
    grp.add(basket);
    const fryMat = new THREE.MeshStandardMaterial({ map: tex.potatoFlesh, roughness: 0.42 });
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.2;
      const d = 0.05 + (i % 5) * 0.062;
      const fry = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.34 + (i % 3) * 0.05, 0.044), fryMat);
      fry.position.set(Math.cos(a) * d, 0.16, Math.sin(a) * d);
      fry.rotation.set(Math.sin(a) * 0.38, a, -Math.cos(a) * 0.38);
      fry.castShadow = true;
      grp.add(fry);
    }
    return { object: grp, heightDelta: 0.26 };
  }

  // 3. Steaks, Brisket, Smoked Ribs, Char Siu, Peking Duck -> Fanned Diagonally-Sliced Seared 3D Meat!
  if (
    s === 'dry_aged_ribeye' ||
    s === 'tomahawk_feast' ||
    s === 'bistecca' ||
    s === 'texas_brisket' ||
    s === 'smoked_ribs' ||
    s === 'char_siu' ||
    s === 'peking_duck'
  ) {
    const crustMat = new THREE.MeshStandardMaterial({
      map: tex.searedPatty,
      color: s === 'char_siu' || s === 'peking_duck' ? '#B54222' : '#FFFFFF',
      roughness: 0.3,
    });
    const innerMat = new THREE.MeshStandardMaterial({ map: tex.searedSteakInterior, roughness: 0.28 });
    // 6 overlapping diagonally carved rosy medium-rare slices fanned across the platter!
    for (let i = 0; i < 6; i++) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.48 - Math.abs(i - 2.5) * 0.04), [
        innerMat,
        innerMat,
        crustMat,
        crustMat,
        crustMat,
        crustMat,
      ]);
      sl.position.set(-0.28 + i * 0.115, 0.075, (i % 2) * 0.015);
      sl.rotation.z = -0.32;
      sl.rotation.y = 0.08 * (i - 2.5);
      sl.castShadow = true;
      grp.add(sl);
    }
    // Melting golden compound herb butter pat on center!
    const butter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.032, 16),
      new THREE.MeshPhysicalMaterial({ color: '#FCE277', roughness: 0.18, clearcoat: 0.6 })
    );
    butter.position.set(0.02, 0.16, 0.02);
    grp.add(butter);
    return { object: grp, heightDelta: 0.18 };
  }

  // 4. Chinese Stir-Fry & Heritage Classics (tomato_egg, fried_rice, mapo_tofu, kungpao, dongpo_pork, etc.)
  if (s === 'tomato_egg') {
    const saucePool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.42, 0.03, 24),
      new THREE.MeshPhysicalMaterial({ color: '#D93B1E', roughness: 0.14, clearcoat: 0.9 })
    );
    saucePool.position.y = 0.02;
    grp.add(saucePool);
    const eggMat = new THREE.MeshStandardMaterial({ color: '#FAD04B', roughness: 0.34 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const d = 0.08 + (i % 3) * 0.11;
      const piece =
        i % 2 === 0
          ? makeTomatoSlice(tex, 0.11, 0.045)
          : new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), eggMat);
      if (i % 2 !== 0) piece.scale.set(1.25, 0.68, 0.92);
      piece.position.set(Math.cos(a) * d, 0.06 + (1 - d) * 0.09, Math.sin(a) * d);
      piece.rotation.set((i % 3) * 0.3, a, 0.25);
      grp.add(piece);
    }
    return { object: grp, heightDelta: 0.17 };
  }

  if (s === 'fried_rice' || s === 'saffron_risotto' || s === 'white_truffle_risotto') {
    const riceDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.43, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({
        map: tex.friedRiceGrain,
        color: s === 'white_truffle_risotto' ? '#F7EFD4' : '#FFFFFF',
        roughness: 0.36,
      })
    );
    riceDome.scale.set(1, 0.54, 1);
    riceDome.position.y = 0.01;
    riceDome.castShadow = true;
    grp.add(riceDome);
    if (s !== 'white_truffle_risotto') {
      for (let p = 0; p < 3; p++) {
        const pr = makeCurledPrawn(1.25);
        const a = (p / 3) * Math.PI * 2;
        pr.position.set(Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16);
        pr.rotation.y = a;
        grp.add(pr);
      }
    }
    return { object: grp, heightDelta: 0.22 };
  }

  if (s === 'mapo_tofu') {
    const chiliPool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.43, 0.04, 24),
      new THREE.MeshPhysicalMaterial({ color: '#9E1A0E', roughness: 0.12, clearcoat: 0.95 })
    );
    chiliPool.position.y = 0.025;
    grp.add(chiliPool);
    const tofuMat = new THREE.MeshPhysicalMaterial({ map: tex.tofuCurd, roughness: 0.16, clearcoat: 0.7 });
    for (let i = 0; i < 18; i++) {
      const a = i * 2.1;
      const d = 0.05 + (i / 18) * 0.3;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.08, 0.105), tofuMat);
      cube.position.set(Math.cos(a) * d, 0.065 + (1 - d) * 0.08, Math.sin(a) * d);
      cube.rotation.set((i % 3) * 0.15, a, 0.12);
      grp.add(cube);
    }
    return { object: grp, heightDelta: 0.16 };
  }

  if (s === 'dongpo_pork') {
    // Glossy caramelized mahogany Dongpo braised pork belly cube tied with golden straw ribbon!
    const glazeMat = new THREE.MeshPhysicalMaterial({
      map: tex.porkBelly,
      color: '#B84B28',
      roughness: 0.14,
      clearcoat: 0.9,
    });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.42), glazeMat);
    cube.position.y = 0.13;
    cube.castShadow = true;
    grp.add(cube);
    const strawMat = new THREE.MeshStandardMaterial({ color: '#D6B167', roughness: 0.7 });
    const tie1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.255, 0.03), strawMat);
    tie1.position.y = 0.13;
    const tie2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.255, 0.44), strawMat);
    tie2.position.y = 0.13;
    grp.add(tie1, tie2);
    return { object: grp, heightDelta: 0.24 };
  }

  // Rich generic sculpted stir-fry / wings / lasagna / fish platter (never a flat sticker!)
  const glazePool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.42, 0.03, 24),
    new THREE.MeshPhysicalMaterial({ color: '#9E3818', roughness: 0.16, clearcoat: 0.85 })
  );
  glazePool.position.y = 0.02;
  grp.add(glazePool);
  const chunks = buildWokFood3D(rec, tex);
  chunks.slice(0, 18).forEach((c, idx) => {
    c.mesh.scale.multiplyScalar(1.35);
    const a = (idx / 18) * Math.PI * 2;
    const d = 0.06 + (idx % 4) * 0.085;
    c.mesh.position.set(Math.cos(a) * d, 0.07 + (1 - d) * 0.08, Math.sin(a) * d);
    grp.add(c.mesh);
  });
  return { object: grp, heightDelta: 0.18 };
}

/** Builds EVERY sculpted burger, pizza, pasta & Chinese garnish layer in Station 4! */
export function buildAssemblyLayer3D(
  key: string,
  rec: RecipeDef,
  tex: KitchenTexturePack,
  baseY: number
): { object: THREE.Object3D; heightDelta: number } {
  if (key === 'main_dish') {
    const built = buildVolumetricMainDish3D(rec, tex);
    built.object.position.y = baseY;
    return built;
  }

  if (key === 'bun_bottom') {
    const grp = new THREE.Group();
    const crustMat = new THREE.MeshStandardMaterial({ color: '#D17E34', roughness: 0.55 });
    const toastedTopMat = new THREE.MeshStandardMaterial({ color: '#F2C98A', roughness: 0.72 });
    const bun = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 0.11, 28), [crustMat, toastedTopMat, crustMat]);
    bun.position.y = baseY + 0.055;
    bun.castShadow = true;
    grp.add(bun);
    return { object: grp, heightDelta: 0.11 };
  }

  if (key === 'lettuce') {
    const crown = makeRuffledLettuceCrown(tex, 0.46);
    crown.position.y = baseY + 0.02;
    return { object: crown, heightDelta: 0.065 };
  }

  if (key === 'patty') {
    const grp = new THREE.Group();
    // Slightly irregular organic hand-smashed burger patty with deep seared crosshatch!
    const geo = new THREE.CylinderGeometry(0.45, 0.46, 0.125, 28, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const bump = 1 + Math.sin(a * 7) * 0.035 + Math.cos(a * 11) * 0.022;
      pos.setX(i, x * bump);
      pos.setZ(i, z * bump);
    }
    geo.computeVertexNormals();
    const patty = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({ map: tex.searedPatty, roughness: 0.36, clearcoat: 0.25 })
    );
    patty.position.y = baseY + 0.062;
    patty.castShadow = true;
    grp.add(patty);
    return { object: grp, heightDelta: 0.125 };
  }

  if (key === 'cheese') {
    const ch = makeMeltingCheeseSlice(0.74);
    ch.position.y = baseY + 0.02;
    ch.rotation.y = 0.42 + Math.random() * 0.28;
    return { object: ch, heightDelta: 0.032 };
  }

  if (key === 'tomato') {
    const grp = new THREE.Group();
    for (const [tx, tz] of [[-0.17, 0.09], [0.17, -0.08]]) {
      const sl = makeTomatoSlice(tex, 0.23, 0.042);
      sl.position.set(tx, baseY + 0.022, tz);
      sl.rotation.y = tx * 4;
      grp.add(sl);
    }
    return { object: grp, heightDelta: 0.046 };
  }

  if (key === 'bacon') {
    const grp = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
      const strip = makeWavyBaconStrip(tex, 0.68, 0.145);
      strip.position.set(0, baseY + 0.028, i * 0.14);
      strip.rotation.y = i * 0.26;
      grp.add(strip);
    }
    return { object: grp, heightDelta: 0.05 };
  }

  if (key === 'bun_top') {
    const grp = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.47, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshPhysicalMaterial({ map: tex.sesameBun, roughness: 0.36, clearcoat: 0.35 })
    );
    dome.scale.set(1, 0.66, 1);
    dome.position.y = baseY;
    dome.castShadow = true;
    grp.add(dome);

    // 26 real raised 3D white sesame seed beads nestled across the brioche dome!
    const seedMat = new THREE.MeshStandardMaterial({ color: '#FFF8E2', roughness: 0.45 });
    for (let i = 0; i < 26; i++) {
      const phi = 0.22 + (i / 26) * 0.92;
      const theta = i * 2.39996;
      const sx = Math.sin(phi) * Math.cos(theta) * 0.465;
      const sy = Math.cos(phi) * 0.465 * 0.66;
      const sz = Math.sin(phi) * Math.sin(theta) * 0.465;
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), seedMat);
      seed.scale.set(1.6, 0.65, 0.9);
      seed.position.set(sx, baseY + sy + 0.008, sz);
      seed.lookAt(sx * 2, baseY + sy * 2, sz * 2);
      grp.add(seed);
    }
    return { object: grp, heightDelta: 0.27 };
  }

  // ---- Organic Garnishes, Cheeses, Herbs & Pizza Toppings! ----
  const grp = new THREE.Group();
  if (key === 'basil') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const d = i === 0 ? 0.02 : 0.14 + (i % 2) * 0.08;
      const leaf = makeCurvedBasilLeaf(tex, 1.1);
      leaf.position.set(Math.cos(a) * d, baseY + 0.032, Math.sin(a) * d);
      leaf.rotation.z = a;
      grp.add(leaf);
    }
    return { object: grp, heightDelta: 0.025 };
  }

  if (key === 'scallion') {
    for (let i = 0; i < 18; i++) {
      const a = i * 2.3;
      const d = 0.04 + (i / 18) * 0.34;
      const ring = makeScallionRing(0.95);
      ring.position.set(Math.cos(a) * d, baseY + 0.02, Math.sin(a) * d);
      ring.rotation.x = Math.PI / 2 + (i % 3 - 1) * 0.3;
      grp.add(ring);
    }
    return { object: grp, heightDelta: 0.02 };
  }

  if (key === 'pepperoni') {
    const pepMat = new THREE.MeshPhysicalMaterial({ map: tex.pepperoniSlice, roughness: 0.24, clearcoat: 0.55 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const d = i === 0 ? 0 : 0.26;
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.018, 20), pepMat);
      sl.position.set(Math.cos(a) * d, baseY + 0.018, Math.sin(a) * d);
      grp.add(sl);
    }
    return { object: grp, heightDelta: 0.022 };
  }

  if (key === 'mozzarella') {
    const mozMat = new THREE.MeshPhysicalMaterial({ color: '#FFFBF0', roughness: 0.18, clearcoat: 0.5 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const d = i === 0 ? 0 : 0.24;
      const pool = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), mozMat);
      pool.scale.set(1.25, 0.25, 1.05);
      pool.position.set(Math.cos(a) * d, baseY + 0.018, Math.sin(a) * d);
      pool.rotation.y = a;
      grp.add(pool);
    }
    return { object: grp, heightDelta: 0.024 };
  }

  if (key === 'peanut_cheese') {
    // Grated Parmigiano curls (Italian) OR crunchy roasted peanuts (Chinese)!
    const isItalian = rec.cuisine === 'italian';
    const mat = new THREE.MeshStandardMaterial({ color: isItalian ? '#FAF1CE' : '#D49A52', roughness: 0.45 });
    const n = isItalian ? 34 : 16;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39;
      const d = 0.03 + Math.sqrt(i / n) * 0.34;
      const piece = isItalian
        ? new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.008, 0.018), mat)
        : new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), mat);
      if (!isItalian) piece.scale.set(1.4, 0.85, 0.9);
      piece.position.set(Math.cos(a) * d, baseY + 0.022, Math.sin(a) * d);
      piece.rotation.set(0.2, a, (i % 3) * 0.25);
      grp.add(piece);
    }
    return { object: grp, heightDelta: 0.02 };
  }

  if (key === 'truffle') {
    const trufMat = new THREE.MeshStandardMaterial({ color: '#2B221F', roughness: 0.58 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1;
      const d = 0.06 + (i % 3) * 0.1;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.01, 12), trufMat);
      disc.position.set(Math.cos(a) * d, baseY + 0.02, Math.sin(a) * d);
      disc.rotation.set(0.18, a, 0.15);
      grp.add(disc);
    }
    return { object: grp, heightDelta: 0.018 };
  }

  // chili_garlic / roasted rosemary & garlic cloves
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ch = makeCurvedChiliPepper('#D4261A', 0.85);
    ch.position.set(Math.cos(a) * 0.18, baseY + 0.01, Math.sin(a) * 0.18);
    ch.rotation.y = a;
    grp.add(ch);
  }
  const herb = makeCurvedBasilLeaf(tex, 1.0);
  herb.position.set(0, baseY + 0.03, 0);
  grp.add(herb);
  return { object: grp, heightDelta: 0.024 };
}
