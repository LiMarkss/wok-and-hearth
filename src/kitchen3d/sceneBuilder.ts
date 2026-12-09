import * as THREE from 'three';
import { KitchenTexturePack, loadSafeTexture } from './materials';
import { buildBoilingPastaStrainer3D, makeMeltingCheeseSlice } from './foodModels3D';

// ============================================================================
// Full Connected 3D Open Commercial Kitchen Builder (4 Continuous Zones!)
// Zone 1 (x=-9.0): Front Oak Counter + 3D Drink Fountain Tap + Dining Pass
// Zone 2 (x=-3.0): End-Grain Walnut Butcher Block + 3D Chef Knife & Prep Bowls
// Zone 3 (x=+3.2): 5-Device 3D Hot Cooking Line (Wok, Griddle, Fryer, Brick Oven, Pasta Pot)
// Zone 4 (x=+9.6): White Carrara Marble Assembly Pass + 3D Hotel Pans + 3D Squeeze Sauce Bottles
// ============================================================================

export interface Kitchen3DRefs {
  // Lighting for dynamic flicker
  ovenFireLight: THREE.PointLight;
  wokFireLight: THREE.PointLight;

  // Zone 1: Front Counter & Interactive 3D Drink Fountain
  counterDinersGroup: THREE.Group;
  readyPassGroup: THREE.Group;
  counterCoinsGroup: THREE.Group;
  fountainLever: THREE.Mesh;
  fountainStream: THREE.Mesh;
  fountainLiquid: THREE.Mesh;
  fountainGlassGroup: THREE.Group;
  fountainFillRing: THREE.Mesh;
  fountainIceGroup: THREE.Group;

  // Zone 2: Prep Butcher Block
  prepIngredientGroup: THREE.Group;
  prepCutGuidesGroup: THREE.Group;
  prepKnifeGroup: THREE.Group;
  prepKnifeBladeMat: THREE.MeshStandardMaterial;

  // Zone 3: 5-Device Hot Line
  wokGroup: THREE.Group;
  wokMetalMat: THREE.MeshStandardMaterial;
  wokFlamesGroup: THREE.Group;
  wokFoodGroup: THREE.Group;
  grillMeatGroup: THREE.Group;
  grillMeatMat: THREE.MeshStandardMaterial;
  grillCheeseMesh: THREE.Mesh;
  grillSpatulaGroup: THREE.Group;
  fryerBasketGroup: THREE.Group;
  fryerFoodGroup: THREE.Group;
  ovenPizzaGroup: THREE.Group;
  ovenPeelGroup: THREE.Group;
  pastaStrainerGroup: THREE.Group;
  pastaNoodlesGroup: THREE.Group;

  // Zone 4: Marble Assembly & Freehand 3D Sauce Squeezing
  assemblePlateGroup: THREE.Group;
  plateMeshMat: THREE.MeshStandardMaterial;
  plateRingMat: THREE.MeshStandardMaterial;
  assembleStackGroup: THREE.Group;
  assembleSauceGroup: THREE.Group;
  assembleHitPlane: THREE.Mesh;
  heldBottleGroup: THREE.Group;
  heldBottleBodyMat: THREE.MeshStandardMaterial;
  hotelPanMeshes: { id: string; mesh: THREE.Mesh }[];

  // Shared 3D Particles Group
  particlesGroup: THREE.Group;
}

export function buildKitchen3DScene(scene: THREE.Scene, tex: KitchenTexturePack): Kitchen3DRefs {
  // ---- Warm Atmospheric Lighting ----
  scene.background = new THREE.Color('#1A1411');
  scene.fog = new THREE.Fog('#1A1411', 16, 36);

  const hemi = new THREE.HemisphereLight('#FFF0D4', '#3D2B1F', 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFE5B8', 1.45);
  keyLight.position.set(2, 11, 8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  // Warm overhead brass pendant lights above each of the 4 stations!
  const lampXs = [-9, -3, 3.2, 9.6];
  for (const lx of lampXs) {
    const pLight = new THREE.PointLight('#FFCC7A', 2.2, 11, 1.5);
    pLight.position.set(lx, 3.1, 0.4);
    scene.add(pLight);

    // Brass pendant lamp fixture
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8),
      new THREE.MeshStandardMaterial({ color: '#1E1916', roughness: 0.6 })
    );
    cord.position.set(lx, 4.1, 0.2);
    scene.add(cord);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.32, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: '#C9953B', metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide })
    );
    shade.position.set(lx, 3.4, 0.2);
    scene.add(shade);
  }

  // Dynamic firelights for Wok & Brick Pizza Oven
  const wokFireLight = new THREE.PointLight('#FF7722', 2.4, 5.5, 1.6);
  wokFireLight.position.set(1.5, 1.1, 0.2);
  scene.add(wokFireLight);

  const ovenFireLight = new THREE.PointLight('#FF6A1A', 3.4, 6.5, 1.5);
  ovenFireLight.position.set(4.85, 1.65, -0.55);
  scene.add(ovenFireLight);

  // ---- Shared Room Floor & Backsplash Wall ----
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 18),
    new THREE.MeshStandardMaterial({ color: '#26201B', roughness: 0.85 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 7),
    new THREE.MeshStandardMaterial({ map: tex.kitchenTile, roughness: 0.35, metalness: 0.05 })
  );
  backWall.position.set(1, 3.2, -1.7);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // ==========================================================================
  // ZONE 1 (x = -9.0): FRONT OAK COUNTER + DINING PASS + 3D SODA FOUNTAIN TAP!
  // ==========================================================================
  const oakMat = new THREE.MeshStandardMaterial({ map: tex.oakCounter, roughness: 0.42, metalness: 0.05 });
  const counterBaseMat = new THREE.MeshStandardMaterial({ color: '#3B2518', roughness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ map: tex.brushedSteel, metalness: 0.82, roughness: 0.26 });

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 2.2), oakMat);
  counterTop.position.set(-9.0, 0.92, 0.2);
  counterTop.receiveShadow = true;
  counterTop.castShadow = true;
  scene.add(counterTop);

  const counterCabinet = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 2.0), counterBaseMat);
  counterCabinet.position.set(-9.0, 0.425, 0.2);
  scene.add(counterCabinet);

  // Warm painted dining room backdrop behind the pass window (on http://!)
  const diningBgTex = loadSafeTexture('assets/art/scene_counter.jpg');
  const diningBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 3.6),
    new THREE.MeshStandardMaterial({
      map: diningBgTex || tex.redBrick,
      color: diningBgTex ? '#FFFFFF' : '#7D4E34',
      roughness: 0.85,
    })
  );
  diningBackdrop.position.set(-9.0, 2.35, -1.62);
  scene.add(diningBackdrop);

  // ---- Interactive 3D Beverage Fountain Tower (Left side of oak counter: x = -11.1, z = 0.25) ----
  const fountainBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.85), steelMat);
  fountainBase.position.set(-11.15, 1.04, 0.35);
  fountainBase.castShadow = true;
  scene.add(fountainBase);

  const fountainTower = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.15, 0.48), steelMat);
  fountainTower.position.set(-11.15, 1.62, 0.05);
  fountainTower.castShadow = true;
  scene.add(fountainTower);

  // Brass decorative cap on fountain
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D9A441', metalness: 0.88, roughness: 0.22 });
  const fountainCrown = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.09, 0.54), brassMat);
  fountainCrown.position.set(-11.15, 2.22, 0.05);
  scene.add(fountainCrown);

  // Nozzle spout
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.22, 16), brassMat);
  nozzle.position.set(-11.15, 1.82, 0.42);
  scene.add(nozzle);

  // Interactive Tilt Lever (tilts forward when player holds to pour!)
  const fountainLever = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 12), new THREE.MeshStandardMaterial({ color: '#D63E2E', roughness: 0.35 }));
  fountainLever.position.set(-11.15, 2.02, 0.44);
  fountainLever.rotation.x = 0.2;
  scene.add(fountainLever);

  // Pouring translucent 3D liquid stream (hidden when not pouring)
  const fountainStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.032, 0.62, 12),
    new THREE.MeshPhysicalMaterial({ color: '#421E12', transparent: true, opacity: 0.88, roughness: 0.1 })
  );
  fountainStream.position.set(-11.15, 1.44, 0.42);
  fountainStream.visible = false;
  scene.add(fountainStream);

  // Clear Glass Tumbler on drip tray
  const fountainGlassGroup = new THREE.Group();
  fountainGlassGroup.position.set(-11.15, 1.09, 0.42);
  scene.add(fountainGlassGroup);

  const glassWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.46, 24, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  glassWall.position.y = 0.23;
  fountainGlassGroup.add(glassWall);

  // Rising 3D Liquid Mesh inside Glass!
  const fountainLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.132, 0.42, 24),
    new THREE.MeshStandardMaterial({ color: '#4A2012', roughness: 0.15, transparent: true, opacity: 0.92 })
  );
  fountainLiquid.position.y = 0.02;
  fountainLiquid.scale.y = 0.01;
  fountainLiquid.visible = false;
  fountainGlassGroup.add(fountainLiquid);

  // Glowing Green Target Fill Ring around upper glass rim!
  const fountainFillRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.014, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#45E088' })
  );
  fountainFillRing.rotation.x = Math.PI / 2;
  fountainFillRing.position.y = 0.37;
  fountainGlassGroup.add(fountainFillRing);

  // Floating 3D Ice Cubes inside Glass
  const fountainIceGroup = new THREE.Group();
  const iceMat = new THREE.MeshPhysicalMaterial({ color: '#E8F7FF', transparent: true, opacity: 0.72, roughness: 0.12 });
  for (let i = 0; i < 4; i++) {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), iceMat);
    cube.position.set(Math.cos(i * 1.6) * 0.06, 0.08 + i * 0.04, Math.sin(i * 1.6) * 0.06);
    cube.rotation.set(i * 0.4, i * 0.7, i * 0.3);
    fountainIceGroup.add(cube);
  }
  fountainGlassGroup.add(fountainIceGroup);

  // Brass Ready Pass Mat (right side of oak counter)
  const readyMat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.03, 1.35), new THREE.MeshStandardMaterial({ color: '#2E2219', roughness: 0.5 }));
  readyMat.position.set(-7.15, 1.0, 0.35);
  readyMat.receiveShadow = true;
  scene.add(readyMat);
  const readyTrim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.02, 1.42), brassMat);
  readyTrim.position.set(-7.15, 0.99, 0.35);
  scene.add(readyTrim);

  const counterDinersGroup = new THREE.Group();
  scene.add(counterDinersGroup);
  const readyPassGroup = new THREE.Group();
  scene.add(readyPassGroup);
  const counterCoinsGroup = new THREE.Group();
  scene.add(counterCoinsGroup);

  // ==========================================================================
  // ZONE 2 (x = -3.0): WALNUT BUTCHER BLOCK 3D PREP & KNIFE SLICING STATION
  // ==========================================================================
  const slateMat = new THREE.MeshStandardMaterial({ color: '#2B2F34', roughness: 0.65, metalness: 0.15 });
  const prepDesk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.98, 2.4), slateMat);
  prepDesk.position.set(-3.0, 0.49, 0.1);
  prepDesk.receiveShadow = true;
  scene.add(prepDesk);

  // Thick beveled End-Grain Walnut Butcher Block!
  const butcherBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.14, 1.65),
    new THREE.MeshStandardMaterial({ map: tex.butcherBlock, roughness: 0.52 })
  );
  butcherBoard.position.set(-3.0, 1.05, 0.2);
  butcherBoard.castShadow = true;
  butcherBoard.receiveShadow = true;
  scene.add(butcherBoard);

  // 4 Stainless Steel Mise-en-Place Prep Bowls with textured granular 3D spice mounds!
  const bowlSpices = [tex.spiceScallion, tex.spiceGarlic, tex.spiceSalt, tex.spiceChili];
  bowlSpices.forEach((spiceTex, i) => {
    const bx = -4.25 + i * 0.58;
    const bz = -0.82;
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.14, 22, 1, true),
      new THREE.MeshStandardMaterial({ map: tex.brushedSteel, metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide })
    );
    bowl.position.set(bx, 1.05, bz);
    bowl.castShadow = true;
    scene.add(bowl);
    const bowlLip = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 8, 22), steelMat);
    bowlLip.rotation.x = Math.PI / 2;
    bowlLip.position.set(bx, 1.12, bz);
    scene.add(bowlLip);
    // Domed granular spice mound inside each steel bowl!
    const fill = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ map: spiceTex, roughness: 0.62 })
    );
    fill.scale.set(1, 0.44, 1);
    fill.position.set(bx, 1.08, bz);
    scene.add(fill);
  });

  // Glass Olive Oil Cruet on right side of butcher block
  const oilBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 0.48, 18),
    new THREE.MeshPhysicalMaterial({ color: '#B5C932', transparent: true, opacity: 0.85, roughness: 0.12 })
  );
  oilBottle.position.set(-1.1, 1.22, -0.55);
  oilBottle.castShadow = true;
  scene.add(oilBottle);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.16, 10), brassMat);
  spout.position.set(-1.1, 1.52, -0.55);
  scene.add(spout);

  const prepIngredientGroup = new THREE.Group();
  prepIngredientGroup.position.set(-3.0, 1.13, 0.22);
  scene.add(prepIngredientGroup);

  const prepCutGuidesGroup = new THREE.Group();
  prepCutGuidesGroup.position.set(-3.0, 1.14, 0.22);
  scene.add(prepCutGuidesGroup);

  // 3D Gleaming Chef's Cleaver!
  const prepKnifeGroup = new THREE.Group();
  const prepKnifeBladeMat = new THREE.MeshStandardMaterial({ color: '#D8E2EB', metalness: 0.92, roughness: 0.15 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.32, 0.72), prepKnifeBladeMat);
  blade.position.set(0, 0.16, 0);
  blade.castShadow = true;
  prepKnifeGroup.add(blade);
  const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.08), brassMat);
  bolster.position.set(0, 0.26, 0.39);
  prepKnifeGroup.add(bolster);
  const kHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.09, 0.42),
    new THREE.MeshStandardMaterial({ color: '#6E3619', roughness: 0.45 })
  );
  kHandle.position.set(0, 0.26, 0.62);
  prepKnifeGroup.add(kHandle);
  prepKnifeGroup.position.set(-3.0, 1.65, 0.22);
  scene.add(prepKnifeGroup);

  // ==========================================================================
  // ZONE 3 (x = +3.2): 5-DEVICE 3D HOT COOKING LINE
  // ==========================================================================
  const hotDesk = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.96, 2.5), steelMat);
  hotDesk.position.set(3.2, 0.48, 0.15);
  hotDesk.receiveShadow = true;
  scene.add(hotDesk);

  // ---- 3A: Left (x = +1.35, z = +0.2): 3D Chinese Gas Wok Range + Hammered Iron Wok ----
  const burnerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.08, 12, 28),
    new THREE.MeshStandardMaterial({ color: '#2B2E33', metalness: 0.65, roughness: 0.55 })
  );
  burnerRing.rotation.x = Math.PI / 2;
  burnerRing.position.set(1.35, 1.0, 0.25);
  scene.add(burnerRing);

  const wokFlamesGroup = new THREE.Group();
  wokFlamesGroup.position.set(1.35, 1.02, 0.25);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const fCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.26, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#42B6FF' : '#FF7A24', transparent: true, opacity: 0.85 })
    );
    fCone.position.set(Math.cos(a) * 0.36, 0.08, Math.sin(a) * 0.36);
    wokFlamesGroup.add(fCone);
  }
  scene.add(wokFlamesGroup);

  const wokGroup = new THREE.Group();
  wokGroup.position.set(1.35, 1.24, 0.25);
  const wokMetalMat = new THREE.MeshStandardMaterial({
    map: tex.castIron,
    color: '#3A3E45',
    metalness: 0.78,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });
  const wokBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 28, 16, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
    wokMetalMat
  );
  wokBowl.position.y = 0.52;
  wokBowl.castShadow = true;
  wokGroup.add(wokBowl);

  const wokHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.72, 12),
    new THREE.MeshStandardMaterial({ color: '#6E3E22', roughness: 0.5 })
  );
  wokHandle.rotation.z = -Math.PI / 2 + 0.25;
  wokHandle.position.set(1.02, 0.36, 0);
  wokGroup.add(wokHandle);

  const wokFoodGroup = new THREE.Group();
  wokFoodGroup.position.set(0, 0.05, 0);
  wokGroup.add(wokFoodGroup);
  scene.add(wokGroup);

  // ---- 3B: Center-Back (x = +3.2, z = -0.35): 3D American Flat-Top Griddle ----
  const griddlePlate = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 0.08, 1.08),
    new THREE.MeshStandardMaterial({ map: tex.brushedSteel, color: '#9EA7B0', metalness: 0.88, roughness: 0.28 })
  );
  griddlePlate.position.set(3.2, 1.01, -0.35);
  griddlePlate.receiveShadow = true;
  scene.add(griddlePlate);

  // Griddle side splash walls
  const backGuard = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.22, 0.06), steelMat);
  backGuard.position.set(3.2, 1.12, -0.9);
  scene.add(backGuard);

  const grillMeatGroup = new THREE.Group();
  grillMeatGroup.position.set(3.2, 1.12, -0.35);
  const grillMeatMat = new THREE.MeshStandardMaterial({ map: tex.rawPatty, roughness: 0.55 });
  const meatDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.14, 24), grillMeatMat);
  meatDisc.castShadow = true;
  grillMeatGroup.add(meatDisc);
  // Melting Cheddar Cheese Blanket with drooping corners resting above patty (hidden until added!)
  const grillCheeseMesh = makeMeltingCheeseSlice(0.64);
  grillCheeseMesh.position.y = 0.088;
  grillCheeseMesh.rotation.y = 0.3;
  grillCheeseMesh.visible = false;
  grillMeatGroup.add(grillCheeseMesh);
  grillMeatGroup.visible = false;
  scene.add(grillMeatGroup);

  // 3D Stainless Smash Spatula hovering beside griddle
  const grillSpatulaGroup = new THREE.Group();
  const spBlade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.36), steelMat);
  grillSpatulaGroup.add(spBlade);
  const spHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.42), new THREE.MeshStandardMaterial({ color: '#6E3C1E', roughness: 0.5 }));
  spHandle.position.set(0, 0.07, 0.36);
  spHandle.rotation.x = 0.25;
  grillSpatulaGroup.add(spHandle);
  grillSpatulaGroup.position.set(3.85, 1.15, -0.1);
  grillSpatulaGroup.visible = false;
  scene.add(grillSpatulaGroup);

  // ---- 3C: Center-Front (x = +3.2, z = +0.8): 3D Commercial Golden Deep Fryer ----
  const fryerRim = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.92), steelMat);
  fryerRim.position.set(3.2, 0.99, 0.8);
  scene.add(fryerRim);

  const fryerOil = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.06, 0.74),
    new THREE.MeshPhysicalMaterial({ color: '#E09B1F', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.9 })
  );
  fryerOil.position.set(3.2, 1.03, 0.8);
  scene.add(fryerOil);

  const fryerBasketGroup = new THREE.Group();
  fryerBasketGroup.position.set(3.2, 1.12, 0.8);
  const basketWire = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.28, 0.58),
    new THREE.MeshStandardMaterial({ color: '#DCE4EC', metalness: 0.88, roughness: 0.2, wireframe: true })
  );
  fryerBasketGroup.add(basketWire);
  const basketHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10),
    new THREE.MeshStandardMaterial({ color: '#C9382B', roughness: 0.4 })
  );
  basketHandle.rotation.x = Math.PI / 2 - 0.35;
  basketHandle.position.set(0, 0.18, 0.45);
  fryerBasketGroup.add(basketHandle);
  const fryerFoodGroup = new THREE.Group();
  fryerBasketGroup.add(fryerFoodGroup);
  fryerBasketGroup.visible = false;
  scene.add(fryerBasketGroup);

  // ---- 3D: Right-Back (x = +5.05, z = -0.85): TRUE 3D Domed Italian Red-Brick Wood-Fired Pizza Oven ----
  const brickMat = new THREE.MeshStandardMaterial({ map: tex.redBrick, roughness: 0.78 });
  // Hemispherical red-brick masonry dome (front face reaches z = +0.10)
  const ovenBaseWall = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.99, 0.56, 28), brickMat);
  ovenBaseWall.position.set(5.05, 1.26, -0.85);
  ovenBaseWall.castShadow = true;
  scene.add(ovenBaseWall);

  const ovenDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
    brickMat
  );
  ovenDome.position.set(5.05, 1.52, -0.85);
  ovenDome.castShadow = true;
  scene.add(ovenDome);

  // Brick chimney flue on top of dome
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.68, 16), brickMat);
  chimney.position.set(5.05, 2.6, -0.68);
  scene.add(chimney);

  // Protruding Front Brick Arch Tunnel & Collar framing the blazing open fire mouth!
  const archTunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.26, 24, 1, true, 0, Math.PI),
    brickMat
  );
  archTunnel.rotation.z = Math.PI / 2;
  archTunnel.rotation.y = Math.PI / 2;
  archTunnel.position.set(5.05, 1.08, 0.14);
  scene.add(archTunnel);

  const archCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.12, 12, 24, Math.PI),
    brickMat
  );
  archCollar.position.set(5.05, 1.08, 0.26);
  scene.add(archCollar);

  // Deep dark soot-charred firebox cavity strictly IN FRONT of the dome wall (z = 0.16 > 0.10)!
  const ovenMouthGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.53, 24, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#1C0904' })
  );
  ovenMouthGlow.position.set(5.05, 1.08, 0.16);
  scene.add(ovenMouthGlow);

  // Warm inner firelight halo + glowing wood log & dancing orange/gold flames inside the arch!
  const ovenFireHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 20, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#8A280A', transparent: true, opacity: 0.8 })
  );
  ovenFireHalo.position.set(5.05, 1.08, 0.18);
  scene.add(ovenFireHalo);

  const emberLog = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.07, 0.68, 10),
    new THREE.MeshStandardMaterial({ color: '#2B140A', emissive: '#C4380A', emissiveIntensity: 0.85, roughness: 0.9 })
  );
  emberLog.rotation.z = Math.PI / 2;
  emberLog.position.set(5.05, 1.12, 0.21);
  scene.add(emberLog);

  for (let e = -2; e <= 2; e++) {
    const ember = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.26 + (e === 0 ? 0.08 : 0), 8),
      new THREE.MeshBasicMaterial({ color: e % 2 === 0 ? '#FF6A1A' : '#FFD13B' })
    );
    ember.position.set(5.05 + e * 0.14, 1.24, 0.21);
    scene.add(ember);
  }

  const ovenHearth = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.1, 0.78),
    new THREE.MeshStandardMaterial({ color: '#5A4F48', roughness: 0.85 })
  );
  ovenHearth.position.set(5.05, 1.02, 0.28);
  ovenHearth.receiveShadow = true;
  scene.add(ovenHearth);

  const ovenPizzaGroup = new THREE.Group();
  ovenPizzaGroup.position.set(5.05, 1.1, 0.26);
  const pizzaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28),
    new THREE.MeshStandardMaterial({ map: tex.pizzaTop, roughness: 0.48 })
  );
  ovenPizzaGroup.add(pizzaDisc);
  const pizzaRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.41, 0.046, 12, 32),
    new THREE.MeshStandardMaterial({ color: '#C9833C', roughness: 0.65 })
  );
  pizzaRim.rotation.x = Math.PI / 2;
  pizzaRim.position.y = 0.02;
  ovenPizzaGroup.add(pizzaRim);
  ovenPizzaGroup.visible = false;
  scene.add(ovenPizzaGroup);

  const ovenPeelGroup = new THREE.Group();
  const peelPaddle = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.02, 24), oakMat);
  ovenPeelGroup.add(peelPaddle);
  const peelStick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10), oakMat);
  peelStick.rotation.x = Math.PI / 2;
  peelStick.position.set(0, 0, 0.85);
  ovenPeelGroup.add(peelStick);
  ovenPeelGroup.position.set(5.05, 1.08, 0.26);
  ovenPeelGroup.visible = false;
  scene.add(ovenPeelGroup);

  // ---- 3E: Right-Front (x = +5.05, z = +0.92): Hollow 3D Boiling Stainless Stockpot ----
  const potWallMat = new THREE.MeshStandardMaterial({
    map: tex.brushedSteel,
    color: '#B8C2CC',
    metalness: 0.85,
    roughness: 0.24,
    side: THREE.DoubleSide,
  });
  const pastaPot = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.36, 28, 1, true), potWallMat);
  pastaPot.position.set(5.05, 1.14, 0.92);
  pastaPot.castShadow = true;
  scene.add(pastaPot);

  // Rolled brushed-steel top rim + dark recessed stockpot interior base + 2 side handles
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.026, 10, 28), steelMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.set(5.05, 1.32, 0.92);
  scene.add(potRim);

  const potInteriorFloor = new THREE.Mesh(
    new THREE.CircleGeometry(0.47, 24),
    new THREE.MeshStandardMaterial({ color: '#27343D', metalness: 0.5, roughness: 0.45 })
  );
  potInteriorFloor.rotation.x = -Math.PI / 2;
  potInteriorFloor.position.set(5.05, 0.98, 0.92);
  scene.add(potInteriorFloor);

  [-0.56, 0.56].forEach((hx) => {
    const potHandle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 16), steelMat);
    potHandle.rotation.y = Math.PI / 2;
    potHandle.position.set(5.05 + hx, 1.24, 0.92);
    scene.add(potHandle);
  });

  // Simmering recessed sky-blue salted boiling water below the pot rim + simmering white bubbles!
  const pastaWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.49, 0.47, 0.05, 24),
    new THREE.MeshPhysicalMaterial({ color: '#4EA6D9', transparent: true, opacity: 0.78, roughness: 0.14, metalness: 0.05 })
  );
  pastaWater.position.set(5.05, 1.24, 0.92);
  scene.add(pastaWater);

  for (let b = 0; b < 9; b++) {
    const ang = (b / 9) * Math.PI * 2;
    const rad = 0.12 + (b % 3) * 0.11;
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.024 + (b % 2) * 0.012, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#E8F7FF', transparent: true, opacity: 0.75 })
    );
    bubble.position.set(5.05 + Math.cos(ang) * rad, 1.27, 0.92 + Math.sin(ang) * rad);
    scene.add(bubble);
  }

  const pastaStrainerGroup = new THREE.Group();
  pastaStrainerGroup.position.set(5.05, 1.28, 0.92);
  const pastaNoodlesGroup = buildBoilingPastaStrainer3D(tex);
  pastaStrainerGroup.add(pastaNoodlesGroup);
  pastaStrainerGroup.visible = false;
  scene.add(pastaStrainerGroup);

  // ==========================================================================
  // ZONE 4 (x = +9.6): 3D CARRARA MARBLE ASSEMBLY & FREEHAND SAUCE SQUEEZE PASS
  // ==========================================================================
  const marbleMat = new THREE.MeshStandardMaterial({ map: tex.carraraMarble, roughness: 0.22, metalness: 0.04 });
  const marbleTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 2.5), marbleMat);
  marbleTop.position.set(9.6, 0.96, 0.15);
  marbleTop.receiveShadow = true;
  scene.add(marbleTop);

  const marbleBase = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.89, 2.3), counterBaseMat);
  marbleBase.position.set(9.6, 0.445, 0.15);
  scene.add(marbleBase);

  // Stainless steel condiment rail housing 6 interactive 3D Ingredient Hotel Pans!
  const condimentRail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.24, 0.78), steelMat);
  condimentRail.position.set(9.6, 1.15, -0.78);
  condimentRail.castShadow = true;
  scene.add(condimentRail);

  const panSpecs = [
    { id: 'bun', color: '#D98E41', img: 'assets/food/prep/layer_bun_top.png' },
    { id: 'lettuce', color: '#45A84C', img: 'assets/food/prep/layer_lettuce.png' },
    { id: 'patty_main', color: '#632B18', img: 'assets/food/prep/layer_cooked_patty.png' },
    { id: 'cheese', color: '#F5B027', img: 'assets/food/prep/layer_cheese_tomato.png' },
    { id: 'tomato_veg', color: '#D93424', img: 'assets/food/prep/raw_tomato.png' },
    { id: 'bacon_herb', color: '#A83A28', img: 'assets/food/prep/layer_bacon.png' },
  ];
  const hotelPanMeshes: { id: string; mesh: THREE.Mesh }[] = [];
  panSpecs.forEach((ps, i) => {
    const px = 7.75 + i * 0.74;
    const pz = -0.78;
    // Gleaming brushed steel hotel pan rim
    const panRim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.64), steelMat);
    panRim.position.set(px, 1.24, pz);
    scene.add(panRim);

    const panTex = loadSafeTexture(ps.img);
    const panMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.08, 0.56),
      new THREE.MeshStandardMaterial({
        map: panTex || undefined,
        color: panTex ? '#FFFFFF' : ps.color,
        roughness: 0.42,
      })
    );
    panMesh.position.set(px, 1.275, pz);
    panMesh.userData = { panId: ps.id };
    scene.add(panMesh);
    hotelPanMeshes.push({ id: ps.id, mesh: panMesh });
  });

  // Central 3D Porcelain Serving Plate on the Marble Slab (dynamically themed per cuisine!)
  const assemblePlateGroup = new THREE.Group();
  assemblePlateGroup.position.set(9.6, 1.05, 0.42);
  const plateMeshMat = new THREE.MeshStandardMaterial({ color: '#FAF5EC', roughness: 0.18 });
  const plateMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.64, 0.52, 0.05, 36),
    plateMeshMat
  );
  plateMesh.receiveShadow = true;
  plateMesh.castShadow = true;
  assemblePlateGroup.add(plateMesh);
  const plateRingMat = new THREE.MeshStandardMaterial({ color: '#C94430', roughness: 0.3 });
  const plateRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.60, 0.016, 10, 36),
    plateRingMat
  );
  plateRing.rotation.x = Math.PI / 2;
  plateRing.position.y = 0.03;
  assemblePlateGroup.add(plateRing);
  scene.add(assemblePlateGroup);

  const assembleStackGroup = new THREE.Group();
  assembleStackGroup.position.set(9.6, 1.09, 0.42);
  scene.add(assembleStackGroup);

  const assembleSauceGroup = new THREE.Group();
  assembleSauceGroup.position.set(9.6, 1.09, 0.42);
  scene.add(assembleSauceGroup);

  // Invisible raycast hit-plane right above the plate for smooth freehand 3D sauce squeezing!
  const assembleHitPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  assembleHitPlane.rotation.x = -Math.PI / 2;
  assembleHitPlane.position.set(9.6, 1.25, 0.42);
  scene.add(assembleHitPlane);

  // Realistic Tapered 3D Squeeze Sauce Bottle with Screw Collar & Fine Nozzle Tip!
  const heldBottleGroup = new THREE.Group();
  const heldBottleBodyMat = new THREE.MeshStandardMaterial({ color: '#D92E1E', roughness: 0.28, metalness: 0.05 });
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.44, 20), heldBottleBodyMat);
  bBody.position.y = 0.36;
  bBody.castShadow = true;
  heldBottleGroup.add(bBody);
  const bBaseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20), heldBottleBodyMat);
  bBaseCap.position.y = 0.59;
  heldBottleGroup.add(bBaseCap);
  const bScrewCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.118, 0.055, 20),
    new THREE.MeshStandardMaterial({ color: '#FAF5EB', roughness: 0.3 })
  );
  bScrewCollar.position.y = 0.13;
  heldBottleGroup.add(bScrewCollar);
  const bTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: '#FAF5EB', roughness: 0.25 })
  );
  bTip.rotation.x = Math.PI;
  bTip.position.y = 0.03;
  heldBottleGroup.add(bTip);
  heldBottleGroup.visible = false;
  scene.add(heldBottleGroup);

  const particlesGroup = new THREE.Group();
  scene.add(particlesGroup);

  return {
    ovenFireLight,
    wokFireLight,
    counterDinersGroup,
    readyPassGroup,
    counterCoinsGroup,
    fountainLever,
    fountainStream,
    fountainLiquid,
    fountainGlassGroup,
    fountainFillRing,
    fountainIceGroup,
    prepIngredientGroup,
    prepCutGuidesGroup,
    prepKnifeGroup,
    prepKnifeBladeMat,
    wokGroup,
    wokMetalMat,
    wokFlamesGroup,
    wokFoodGroup,
    grillMeatGroup,
    grillMeatMat,
    grillCheeseMesh,
    grillSpatulaGroup,
    fryerBasketGroup,
    fryerFoodGroup,
    ovenPizzaGroup,
    ovenPeelGroup,
    pastaStrainerGroup,
    pastaNoodlesGroup,
    assemblePlateGroup,
    plateMeshMat,
    plateRingMat,
    assembleStackGroup,
    assembleSauceGroup,
    assembleHitPlane,
    heldBottleGroup,
    heldBottleBodyMat,
    hotelPanMeshes,
    particlesGroup,
  };
}
