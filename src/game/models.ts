import * as THREE from 'three';
import { GameTextureSet } from './textures';

export interface ShipRig {
  root: THREE.Group;
  turret: THREE.Group;
  barrel: THREE.Object3D;
  muzzleFlash: THREE.Sprite;
  muzzleLight: THREE.PointLight;
  hitMaterials: THREE.MeshStandardMaterial[];
  hpBarBg?: THREE.Mesh;
  hpBarFill?: THREE.Mesh;
  hpBarGroup?: THREE.Group;
  telegraphLight?: THREE.Sprite;
  radarDish?: THREE.Object3D;
  propellerL?: THREE.Object3D;
  propellerR?: THREE.Object3D;
  shadow: THREE.Mesh;
  flashTimer: number;
  recoil: number;
  isBoss: boolean;
}

export interface CrateRig {
  root: THREE.Group;
  box: THREE.Group;
  beaconSprite: THREE.Sprite;
  smokeSprites: THREE.Sprite[];
  ring: THREE.Mesh;
  phase: number;
}

function createHullGeometry(length: number, halfWidth: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Bow points toward +X, stern at -X
  const bow = length * 0.54;
  const shoulder = length * 0.16;
  const stern = -length * 0.46;
  const sternW = halfWidth * 0.84;

  shape.moveTo(bow, 0);
  shape.quadraticCurveTo(shoulder + length * 0.2, halfWidth * 0.82, shoulder, halfWidth);
  shape.lineTo(stern, sternW);
  shape.lineTo(stern - length * 0.04, sternW * 0.72);
  shape.lineTo(stern - length * 0.04, -sternW * 0.72);
  shape.lineTo(stern, -sternW);
  shape.lineTo(shoulder, -halfWidth);
  shape.quadraticCurveTo(shoulder + length * 0.2, -halfWidth * 0.82, bow, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.55,
    bevelSegments: 2,
  });
  // Rotate so shape lies in XZ plane and extrudes upward along +Y
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createArmoredGunner(helmetColor: number, vestColor: number, uniformColor: number): THREE.Group {
  const g = new THREE.Group();
  const uniMat = new THREE.MeshStandardMaterial({ color: uniformColor, roughness: 0.88, metalness: 0.05 });
  const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.82, metalness: 0.15 });
  const helmMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.65, metalness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xbf8c66, roughness: 0.85, metalness: 0 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.45, metalness: 0.75 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 2.8), uniMat);
  torso.position.set(0, 3.4, 0);
  g.add(torso);

  // Tactical vest
  const vest = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.8, 3.1), vestMat);
  vest.position.set(0, 3.6, 0);
  g.add(vest);

  // Shoulders / arms holding weapon forward (+X)
  const armL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.0), uniMat);
  armL.position.set(1.5, 4.0, 1.5);
  armL.rotation.y = -0.35;
  g.add(armL);

  const armR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.0), uniMat);
  armR.position.set(1.5, 4.0, -1.5);
  armR.rotation.y = 0.35;
  g.add(armR);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), skinMat);
  head.position.set(0, 6.2, 0);
  g.add(head);

  // Level-3 inspired tactical ballistic helmet + visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), helmMat);
  helmet.position.set(0, 6.35, 0);
  g.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.5, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.15, metalness: 0.9 })
  );
  visor.position.set(1.15, 6.15, 0);
  g.add(visor);

  // Rifle / HMG grip
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, 0.7), gunMat);
  rifle.position.set(3.2, 4.0, 0.25);
  g.add(rifle);

  return g;
}

export function buildShipRig(
  kind: 'player' | 'enemy' | 'boss',
  textures: GameTextureSet,
  castShadow: boolean
): ShipRig {
  const isBoss = kind === 'boss';
  const isPlayer = kind === 'player';
  const scale = isBoss ? 1.85 : isPlayer ? 1.08 : 1.0;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  const hullMat = new THREE.MeshStandardMaterial({
    map: isBoss ? textures.bossHull : isPlayer ? textures.playerHull : textures.enemyHull,
    roughness: 0.58,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x20272c : isBoss ? 0x16181d : 0x1f2228,
    roughness: 0.72,
    metalness: 0.45,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.deckPlate,
    roughness: 0.75,
    metalness: 0.3,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x4b5740 : isBoss ? 0x312328 : 0x3d4248,
    roughness: 0.62,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x5aa6c9 : 0xe05240,
    emissive: isPlayer ? 0x0d2d40 : 0x3c0a06,
    emissiveIntensity: 0.5,
    roughness: 0.14,
    metalness: 0.9,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0xf2a900 : isBoss ? 0xff452e : 0xcf3829,
    emissive: isPlayer ? 0x3c2700 : 0x420a04,
    emissiveIntensity: 0.45,
    roughness: 0.42,
    metalness: 0.35,
  });

  const hitMaterials: THREE.MeshStandardMaterial[] = [hullMat, cabinMat];

  // Soft contact shadow directly under hull
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(42 * scale, 24 * scale),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.25;
  root.add(shadow);

  // Main beveled hull
  const hullGeo = createHullGeometry(32, 9.2, 5.2);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.8;
  hullMesh.castShadow = castShadow;
  hullMesh.receiveShadow = true;
  body.add(hullMesh);

  // Lower dark waterline keel skirt
  const keelGeo = createHullGeometry(33.2, 9.7, 2.0);
  const keelMesh = new THREE.Mesh(keelGeo, trimMat);
  keelMesh.position.y = -0.6;
  body.add(keelMesh);

  // Tactical rubber fenders / sponsons along flanks
  [-9.8, 9.8].forEach((zPos) => {
    const sponson = new THREE.Mesh(new THREE.BoxGeometry(19, 2.4, 2.1), trimMat);
    sponson.position.set(-2.5, 2.5, zPos);
    sponson.castShadow = castShadow;
    body.add(sponson);

    // Painted accent trim strip
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.7, 0.5), accentMat);
    stripe.position.set(-2.2, 4.1, zPos + (zPos > 0 ? 0.95 : -0.95));
    body.add(stripe);
  });

  // Armored deck plate
  const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.6, 14.5), deckMat);
  deck.position.set(-2.5, 6.25, 0);
  deck.receiveShadow = true;
  body.add(deck);

  // Forward armored bow breakwater
  const bowShield = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 9.5), cabinMat);
  bowShield.position.set(8.2, 7.2, 0);
  bowShield.rotation.z = 0.35;
  body.add(bowShield);

  // Wheelhouse / bridge cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(10.5, 6.2, 9.6), cabinMat);
  cabin.position.set(-4.8, 9.1, 0);
  cabin.castShadow = castShadow;
  cabin.receiveShadow = true;
  body.add(cabin);

  // Sloped bridge visor window
  const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, 8.2), glassMat);
  windowStrip.position.set(0.55, 10.2, 0);
  windowStrip.rotation.z = 0.25;
  body.add(windowStrip);

  // Roof deck plate & communications mast
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.8, 10.4), trimMat);
  roof.position.set(-4.8, 12.4, 0);
  roof.castShadow = castShadow;
  body.add(roof);

  // Radar mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 8.2, 8), trimMat);
  mast.position.set(-5.8, 16.4, 0);
  mast.castShadow = castShadow;
  body.add(mast);

  // Spinning radar dish/bar
  const radarDish = new THREE.Group();
  radarDish.position.set(-5.8, 20.6, 0);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 6.4), accentMat);
  radarDish.add(radarBar);
  body.add(radarDish);

  // Twin rear smokestacks / exhaust funnels
  [-2.6, 2.6].forEach((zPos) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 5.2, 10), trimMat);
    stack.position.set(-11.2, 9.8, zPos);
    stack.rotation.z = 0.14;
    stack.castShadow = castShadow;
    body.add(stack);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.25, 0.9, 10), accentMat);
    band.position.set(-11.35, 11.4, zPos);
    band.rotation.z = 0.14;
    body.add(band);
  });

  // Twin outboard engines at stern
  [-4.2, 4.2].forEach((zPos) => {
    const eng = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.2, 2.4), trimMat);
    eng.position.set(-16.8, 3.0, zPos);
    eng.castShadow = castShadow;
    body.add(eng);
  });

  // Rotating turret mount on forward deck
  const turret = new THREE.Group();
  turret.position.set(4.5, 7.0, 0);
  body.add(turret);

  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.1, 1.8, 14), trimMat);
  turretRing.position.y = 0.7;
  turret.add(turretRing);

  const barrel = new THREE.Group();
  barrel.position.set(0, 2.2, 0);
  turret.add(barrel);

  // Player shows armored tactical gunner manning deck turret + heavy gun; enemies show armored turret housing
  if (isPlayer) {
    const turretShield = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 6.2), accentMat);
    turretShield.position.set(1.6, 0.8, 0);
    barrel.add(turretShield);

    const gunner = createArmoredGunner(0x3a432d, 0x22261e, 0x4f5f3c);
    gunner.position.set(-1.5, -1.3, 0);
    gunner.scale.setScalar(0.92);
    barrel.add(gunner);

    const mainGun = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 11.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.35, metalness: 0.82 })
    );
    mainGun.rotation.z = -Math.PI / 2;
    mainGun.position.set(6.2, 1.2, 0);
    barrel.add(mainGun);
  } else {
    const turretHouse = new THREE.Mesh(
      new THREE.BoxGeometry(isBoss ? 7.8 : 5.4, isBoss ? 4.4 : 3.2, isBoss ? 7.0 : 5.0),
      hullMat
    );
    turretHouse.position.set(0, 1.2, 0);
    turretHouse.castShadow = castShadow;
    barrel.add(turretHouse);

    const cannonMat = new THREE.MeshStandardMaterial({ color: 0x191c20, roughness: 0.38, metalness: 0.85 });
    if (isBoss) {
      // Twin massive dreadnought barrels
      [-1.7, 1.7].forEach((zOff) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 13.5, 10), cannonMat);
        b.rotation.z = -Math.PI / 2;
        b.position.set(7.6, 1.5, zOff);
        barrel.add(b);
      });
    } else {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 10.6, 10), cannonMat);
      b.rotation.z = -Math.PI / 2;
      b.position.set(6.2, 1.3, 0);
      barrel.add(b);
    }
  }

  // Muzzle flash sprite + point light
  const muzzleFlash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: isPlayer ? 0xffe488 : 0xff7038,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  muzzleFlash.position.set(isBoss ? 15.2 : 12.6, 1.4, 0);
  muzzleFlash.scale.setScalar(isBoss ? 13 : 9.5);
  muzzleFlash.visible = false;
  barrel.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(isPlayer ? 0xffcf5a : 0xff5a2e, 0, isBoss ? 55 : 36, 2);
  muzzleLight.position.set(isBoss ? 15.2 : 12.6, 2.2, 0);
  barrel.add(muzzleLight);

  let telegraphLight: THREE.Sprite | undefined;
  let hpBarGroup: THREE.Group | undefined;
  let hpBarBg: THREE.Mesh | undefined;
  let hpBarFill: THREE.Mesh | undefined;

  if (!isPlayer) {
    // Telegraph warning flare before enemy shoots
    telegraphLight = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softGlow,
        color: 0xff2b1a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    telegraphLight.position.set(isBoss ? 14.5 : 11.8, 1.8, 0);
    telegraphLight.scale.setScalar(isBoss ? 11 : 7.5);
    barrel.add(telegraphLight);

    // Diegetic 3D health bar billboard above enemy ship
    hpBarGroup = new THREE.Group();
    const barW = isBoss ? 24 : 14;
    hpBarGroup.position.set(0, isBoss ? 48 : 29, 0);

    hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(barW + 1.4, isBoss ? 3.2 : 2.3),
      new THREE.MeshBasicMaterial({ color: 0x091017, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    hpBarGroup.add(hpBarBg);

    hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(barW, isBoss ? 2.1 : 1.4),
      new THREE.MeshBasicMaterial({
        color: isBoss ? 0xff9d00 : 0xe54832,
        side: THREE.DoubleSide,
      })
    );
    hpBarFill.position.z = 0.05;
    hpBarGroup.add(hpBarFill);
    root.add(hpBarGroup);
  }

  return {
    root,
    turret,
    barrel,
    muzzleFlash,
    muzzleLight,
    hitMaterials,
    hpBarBg,
    hpBarFill,
    hpBarGroup,
    telegraphLight,
    radarDish,
    shadow,
    flashTimer: 0,
    recoil: 0,
    isBoss,
  };
}

export function buildCrateRig(textures: GameTextureSet, castShadow: boolean): CrateRig {
  const root = new THREE.Group();
  const box = new THREE.Group();
  root.add(box);

  const sideMat = new THREE.MeshStandardMaterial({
    map: textures.crateSide,
    roughness: 0.52,
    metalness: 0.25,
    emissive: 0x3b1200,
    emissiveIntensity: 0.35,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: textures.crateTop,
    roughness: 0.48,
    metalness: 0.2,
    emissive: 0x102a52,
    emissiveIntensity: 0.32,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf2a900,
    roughness: 0.35,
    metalness: 0.72,
    emissive: 0x5c3c00,
    emissiveIntensity: 0.3,
  });

  // Main supply crate cube (multi-material: top tarp, crimson/hazard sides)
  const crateMesh = new THREE.Mesh(new THREE.BoxGeometry(15, 13, 15), [
    sideMat,
    sideMat,
    topMat,
    topMat,
    sideMat,
    sideMat,
  ]);
  crateMesh.position.y = 6.5;
  crateMesh.castShadow = castShadow;
  box.add(crateMesh);

  // Corner bumper rails
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(16.2, 2.2, 16.2), goldTrimMat);
  bumper.position.y = 1.1;
  box.add(bumper);

  // Deployed buoy collar underneath so crate reads as floating in water
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(13.5, 0.9, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf7c948,
      transparent: true,
      opacity: 0.72,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.0;
  root.add(ring);

  // Beacon flare glow above crate
  const beaconSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: 0xffc84a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beaconSprite.position.y = 17;
  beaconSprite.scale.set(22, 22, 1);
  root.add(beaconSprite);

  // PUBG-style rising smoke flare column so air-drops are unmistakable from far away
  const smokeSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.smokePuff,
        color: i % 2 === 0 ? 0xff7b2e : 0xffcb5c,
        transparent: true,
        opacity: 0.42 - i * 0.08,
        depthWrite: false,
      })
    );
    sp.position.y = 18 + i * 16;
    const sz = 10 + i * 6;
    sp.scale.set(sz, sz, 1);
    root.add(sp);
    smokeSprites.push(sp);
  }

  return {
    root,
    box,
    beaconSprite,
    smokeSprites,
    ring,
    phase: Math.random() * Math.PI * 2,
  };
}

export function buildIsland(textures: GameTextureSet, radius: number, height: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.islandRock,
    roughness: 0.92,
    metalness: 0.04,
  });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d2c,
    roughness: 0.95,
    metalness: 0.02,
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xcbeaf5,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  // Main coastal rock massif
  const base = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 9, 2), rockMat);
  const pos = base.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > -height * 0.4) {
      const wobble = 0.8 + 0.35 * Math.sin(x * 0.09 + seed) * Math.cos(z * 0.09 - seed);
      pos.setX(i, x * wobble);
      pos.setZ(i, z * wobble);
    }
  }
  base.geometry.computeVertexNormals();
  base.position.y = height * 0.42;
  g.add(base);

  // Secondary shoulder peak
  const peak2 = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.56, height * 0.72, 7), rockMat);
  peak2.position.set(radius * 0.42, height * 0.25, radius * 0.22);
  g.add(peak2);

  // Subtle green ridge foliage patches
  for (let i = 0; i < 3; i++) {
    const ang = seed + i * 2.1;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.22, 0), shrubMat);
    bush.position.set(Math.cos(ang) * radius * 0.38, height * 0.22, Math.sin(ang) * radius * 0.38);
    bush.scale.set(1.2, 0.55, 1.1);
    g.add(bush);
  }

  // Coastal surf foam ring
  const foam = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius * 1.12, 24), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.5;
  g.add(foam);

  return g;
}

export function buildChannelBuoy(textures: GameTextureSet): { group: THREE.Group; lightMat: THREE.SpriteMaterial } {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.2, 3.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xb03025, roughness: 0.65, metalness: 0.3 })
  );
  base.position.y = 1.2;
  g.add(base);

  const cage = new THREE.Mesh(
    new THREE.ConeGeometry(2.1, 7.2, 6),
    new THREE.MeshStandardMaterial({ color: 0xf2a900, roughness: 0.5, metalness: 0.45 })
  );
  cage.position.y = 5.6;
  g.add(cage);

  const lightMat = new THREE.SpriteMaterial({
    map: textures.softGlow,
    color: 0xffd25a,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beacon = new THREE.Sprite(lightMat);
  beacon.position.y = 9.8;
  beacon.scale.set(9, 9, 1);
  g.add(beacon);

  return { group: g, lightMat };
}
