import * as THREE from 'three';

export interface GameTextureSet {
  oceanColor: THREE.CanvasTexture;
  oceanBump: THREE.CanvasTexture;
  skyEquirect: THREE.CanvasTexture;
  playerHull: THREE.CanvasTexture;
  enemyHull: THREE.CanvasTexture;
  bossHull: THREE.CanvasTexture;
  deckPlate: THREE.CanvasTexture;
  crateTop: THREE.CanvasTexture;
  crateSide: THREE.CanvasTexture;
  islandRock: THREE.CanvasTexture;
  zoneWall: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
    wrap?: THREE.Wrapping;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeatX || opts.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  if (opts.anisotropy) {
    tex.anisotropy = opts.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createGameTextures(maxAnisotropy: number): GameTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Tactical coastal ocean albedo (tileable deep teal-blue with foam flecks)
  const [oc, octx] = makeCanvas(512, 512);
  octx.fillStyle = '#0c435d';
  octx.fillRect(0, 0, 512, 512);
  const randO = seededRandom(101);
  // Broad swell bands (periodic using sin/cos)
  for (let y = 0; y < 512; y += 4) {
    for (let x = 0; x < 512; x += 4) {
      const nx = (x / 512) * Math.PI * 2;
      const ny = (y / 512) * Math.PI * 2;
      const v =
        Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.35 +
        Math.cos(ny * 3 - nx) * 0.35 +
        Math.sin((nx + ny) * 4) * 0.3;
      if (v > 0.52) {
        octx.fillStyle = `rgba(118, 200, 224, ${(v - 0.52) * 0.42})`;
        octx.fillRect(x, y, 4, 4);
      } else if (v > 0.05) {
        octx.fillStyle = `rgba(24, 114, 146, ${v * 0.5})`;
        octx.fillRect(x, y, 4, 4);
      } else if (v < -0.3) {
        octx.fillStyle = `rgba(6, 36, 56, ${Math.min(0.65, -v * 0.6)})`;
        octx.fillRect(x, y, 4, 4);
      }
    }
  }
  // Crisp seafoam streaks
  octx.strokeStyle = 'rgba(202, 236, 246, 0.16)';
  octx.lineWidth = 2;
  for (let i = 0; i < 65; i++) {
    const px = randO() * 512;
    const py = randO() * 512;
    const len = 14 + randO() * 32;
    octx.beginPath();
    octx.moveTo(px, py);
    octx.quadraticCurveTo(px + len * 0.5, py + (randO() - 0.5) * 8, px + len, py);
    octx.stroke();
  }
  const oceanColor = finalizeTexture(oc, { repeatX: 16, repeatY: 16, anisotropy: aniso });

  // 2. Ocean bump map (linear)
  const [ob, obctx] = makeCanvas(256, 256);
  const img = obctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const h =
        Math.sin(u * 3 + Math.sin(v * 2) * 0.8) * 0.35 +
        Math.cos(v * 4 + Math.cos(u * 3) * 0.6) * 0.3 +
        Math.sin(u * 7 - v * 5) * 0.2 +
        Math.cos(u * 11 + v * 9) * 0.15;
      const byte = Math.max(0, Math.min(255, Math.floor((h * 0.5 + 0.5) * 255)));
      const idx = (y * 256 + x) * 4;
      img.data[idx] = byte;
      img.data[idx + 1] = byte;
      img.data[idx + 2] = byte;
      img.data[idx + 3] = 255;
    }
  }
  obctx.putImageData(img, 0, 0);
  const oceanBump = finalizeTexture(ob, { srgb: false, repeatX: 20, repeatY: 20, anisotropy: aniso });

  // 3. Dramatic golden-hour coastal sky dome (equirectangular-style gradient with wispy clouds)
  const [sk, sctx] = makeCanvas(1024, 512);
  const grad = sctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#16324f');
  grad.addColorStop(0.28, '#2d5d83');
  grad.addColorStop(0.45, '#729bb5');
  grad.addColorStop(0.51, '#d9b991');
  grad.addColorStop(0.55, '#c48f65');
  grad.addColorStop(0.62, '#1f4e68');
  grad.addColorStop(1.0, '#0a2233');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 1024, 512);

  // Sun glow on horizon
  const sunGlow = sctx.createRadialGradient(240, 232, 6, 240, 232, 220);
  sunGlow.addColorStop(0, 'rgba(255, 248, 220, 0.98)');
  sunGlow.addColorStop(0.08, 'rgba(255, 226, 168, 0.72)');
  sunGlow.addColorStop(0.32, 'rgba(244, 182, 114, 0.25)');
  sunGlow.addColorStop(1, 'rgba(244, 182, 114, 0)');
  sctx.fillStyle = sunGlow;
  sctx.fillRect(0, 40, 520, 320);

  // Soft dramatic clouds
  const randS = seededRandom(777);
  for (let i = 0; i < 48; i++) {
    const cx = randS() * 1024;
    const cy = 70 + randS() * 165;
    const rw = 55 + randS() * 130;
    const rh = 8 + randS() * 20;
    const alpha = 0.08 + randS() * 0.14;
    const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    const warm = cy > 180;
    cg.addColorStop(0, warm ? `rgba(255, 224, 190, ${alpha})` : `rgba(220, 232, 242, ${alpha})`);
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    sctx.save();
    sctx.translate(cx, cy);
    sctx.scale(1, rh / rw);
    sctx.fillStyle = cg;
    sctx.beginPath();
    sctx.arc(0, 0, rw, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();
  }
  const skyEquirect = finalizeTexture(sk, { wrap: THREE.ClampToEdgeWrapping });
  skyEquirect.mapping = THREE.EquirectangularReflectionMapping;

  // 4. Player olive-slate military camo hull texture
  const makeHullTex = (base: string, stripe1: string, stripe2: string, accent: string, seed: number) => {
    const [hc, hctx] = makeCanvas(256, 256);
    hctx.fillStyle = base;
    hctx.fillRect(0, 0, 256, 256);
    const r = seededRandom(seed);
    // Digital/angular camo patches
    for (let i = 0; i < 36; i++) {
      hctx.fillStyle = i % 2 === 0 ? stripe1 : stripe2;
      const w = 18 + r() * 48;
      const h = 12 + r() * 34;
      hctx.globalAlpha = 0.55;
      hctx.fillRect(r() * 256 - 20, r() * 256 - 10, w, h);
    }
    hctx.globalAlpha = 1;
    // Panel seams & rivets
    hctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    hctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 64) {
      hctx.beginPath();
      hctx.moveTo(x, 0);
      hctx.lineTo(x, 256);
      hctx.stroke();
    }
    for (let y = 0; y < 256; y += 64) {
      hctx.beginPath();
      hctx.moveTo(0, y);
      hctx.lineTo(256, y);
      hctx.stroke();
    }
    // High-vis tactical stripe
    hctx.fillStyle = accent;
    hctx.fillRect(0, 118, 256, 14);
    hctx.fillStyle = 'rgba(255,255,255,0.22)';
    hctx.fillRect(0, 114, 256, 3);
    // Rivet dots
    hctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = 8; x < 256; x += 16) {
      hctx.fillRect(x, 108, 2, 2);
      hctx.fillRect(x, 138, 2, 2);
    }
    // Subtle weathering streaks
    for (let i = 0; i < 40; i++) {
      hctx.fillStyle = `rgba(10, 14, 18, ${0.06 + r() * 0.1})`;
      hctx.fillRect(r() * 256, r() * 256, 3, 24 + r() * 44);
    }
    return finalizeTexture(hc, { anisotropy: aniso });
  };

  const playerHull = makeHullTex('#47533b', '#36402d', '#5c694d', '#f2a900', 42);
  const enemyHull = makeHullTex('#383e46', '#262b31', '#4c5259', '#c9382c', 99);
  const bossHull = makeHullTex('#24272e', '#171a1f', '#3c2529', '#e54832', 202);

  // 5. Steel deck grating texture
  const [dc, dctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#2d3338';
  dctx.fillRect(0, 0, 256, 256);
  dctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  dctx.lineWidth = 2;
  for (let i = -256; i < 512; i += 24) {
    dctx.beginPath();
    dctx.moveTo(i, 0);
    dctx.lineTo(i + 256, 256);
    dctx.stroke();
    dctx.beginPath();
    dctx.moveTo(i + 256, 0);
    dctx.lineTo(i, 256);
    dctx.stroke();
  }
  dctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  dctx.lineWidth = 3;
  dctx.strokeRect(4, 4, 248, 248);
  const deckPlate = finalizeTexture(dc, { repeatX: 2, repeatY: 2, anisotropy: aniso });

  // 6. PUBG-style Air-Drop Crate top (blue tarpaulin with stenciled strap cross)
  const [ct, ctctx] = makeCanvas(256, 256);
  ctctx.fillStyle = '#1f4e8c';
  ctctx.fillRect(0, 0, 256, 256);
  // Subtle tarp weave
  ctctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 8) {
    ctctx.fillRect(0, y, 256, 2);
  }
  // Golden-amber corner armor bands
  ctctx.strokeStyle = '#f2a900';
  ctctx.lineWidth = 22;
  ctctx.strokeRect(11, 11, 234, 234);
  // Cross straps
  ctctx.fillStyle = '#d99a1e';
  ctctx.fillRect(112, 0, 32, 256);
  ctctx.fillRect(0, 112, 256, 32);
  // Center badge
  ctctx.fillStyle = '#0e1824';
  ctctx.beginPath();
  ctctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctctx.fill();
  ctctx.strokeStyle = '#f7c948';
  ctctx.lineWidth = 6;
  ctctx.stroke();
  ctctx.fillStyle = '#ffdf6b';
  ctctx.font = 'bold 84px Cairo, Tahoma, sans-serif';
  ctctx.textAlign = 'center';
  ctctx.textBaseline = 'middle';
  ctctx.fillText('؟', 128, 134);
  const crateTop = finalizeTexture(ct, { anisotropy: aniso, wrap: THREE.ClampToEdgeWrapping });

  // 7. Air-Drop Crate side (crimson bottom / blue top military drop box with hazard band)
  const [cs, csctx] = makeCanvas(256, 256);
  csctx.fillStyle = '#a82c24';
  csctx.fillRect(0, 0, 256, 256);
  csctx.fillStyle = '#1f4e8c';
  csctx.fillRect(0, 0, 256, 62);
  // Hazard stripe divider
  csctx.fillStyle = '#f2a900';
  csctx.fillRect(0, 58, 256, 22);
  csctx.fillStyle = '#1a1f24';
  for (let x = -32; x < 288; x += 36) {
    csctx.beginPath();
    csctx.moveTo(x, 58);
    csctx.lineTo(x + 18, 58);
    csctx.lineTo(x + 4, 80);
    csctx.lineTo(x - 14, 80);
    csctx.closePath();
    csctx.fill();
  }
  // Vertical ribs
  csctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let x = 22; x < 256; x += 52) {
    csctx.fillRect(x, 82, 12, 152);
  }
  // Stencil border & Arabic "?"
  csctx.strokeStyle = '#f7c948';
  csctx.lineWidth = 14;
  csctx.strokeRect(7, 7, 242, 242);
  csctx.fillStyle = '#fff0b8';
  csctx.font = 'bold 104px Cairo, Tahoma, sans-serif';
  csctx.textAlign = 'center';
  csctx.textBaseline = 'middle';
  csctx.fillText('؟', 128, 168);
  const crateSide = finalizeTexture(cs, { anisotropy: aniso, wrap: THREE.ClampToEdgeWrapping });

  // 8. Rocky island cliff texture
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#534e45';
  rctx.fillRect(0, 0, 256, 256);
  const randR = seededRandom(321);
  for (let i = 0; i < 180; i++) {
    const shade = Math.floor(60 + randR() * 48);
    rctx.fillStyle = `rgba(${shade + 6}, ${shade + 2}, ${shade - 4}, 0.55)`;
    rctx.fillRect(randR() * 256, randR() * 256, 12 + randR() * 34, 6 + randR() * 18);
  }
  for (let i = 0; i < 55; i++) {
    rctx.fillStyle = `rgba(58, 76, 42, ${0.18 + randR() * 0.25})`;
    rctx.fillRect(randR() * 256, randR() * 100, 14 + randR() * 28, 8 + randR() * 16);
  }
  const islandRock = finalizeTexture(rc, { repeatX: 2, repeatY: 2, anisotropy: aniso });

  // 9. Electric Blue Safe-Zone Wall texture (PUBG iconic blue storm curtain)
  const [zw, zwctx] = makeCanvas(256, 256);
  const zg = zwctx.createLinearGradient(0, 0, 0, 256);
  zg.addColorStop(0, 'rgba(30, 144, 255, 0.02)');
  zg.addColorStop(0.55, 'rgba(42, 168, 255, 0.25)');
  zg.addColorStop(0.92, 'rgba(92, 212, 255, 0.62)');
  zg.addColorStop(1, 'rgba(190, 245, 255, 0.92)');
  zwctx.fillStyle = zg;
  zwctx.fillRect(0, 0, 256, 256);
  // Subtle vertical energy scanlines
  zwctx.fillStyle = 'rgba(170, 232, 255, 0.16)';
  for (let x = 0; x < 256; x += 16) {
    zwctx.fillRect(x, 0, 2, 256);
  }
  // Horizontal pulse rings
  zwctx.fillStyle = 'rgba(190, 245, 255, 0.26)';
  for (let y = 32; y < 256; y += 48) {
    zwctx.fillRect(0, y, 256, 2);
  }
  const zoneWall = finalizeTexture(zw, { repeatX: 12, repeatY: 1, wrap: THREE.RepeatWrapping });

  // 10. Soft radial glow sprite (for beacons, muzzle flares, tracers)
  const [sg, sgctx] = makeCanvas(128, 128);
  const gg = sgctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gg.addColorStop(0, 'rgba(255,255,255,1)');
  gg.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  gg.addColorStop(0.7, 'rgba(255,255,255,0.14)');
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  sgctx.fillStyle = gg;
  sgctx.fillRect(0, 0, 128, 128);
  const softGlow = finalizeTexture(sg, { wrap: THREE.ClampToEdgeWrapping });

  // 11. Smoke puff sprite
  const [sm, smctx] = makeCanvas(128, 128);
  const smg = smctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  smg.addColorStop(0, 'rgba(255,255,255,0.85)');
  smg.addColorStop(0.55, 'rgba(235,235,235,0.45)');
  smg.addColorStop(1, 'rgba(255,255,255,0)');
  smctx.fillStyle = smg;
  smctx.fillRect(0, 0, 128, 128);
  const smokePuff = finalizeTexture(sm, { wrap: THREE.ClampToEdgeWrapping });

  // 12. Dark contact shadow ellipse
  const [sh, shctx] = makeCanvas(128, 128);
  const shg = shctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  shg.addColorStop(0, 'rgba(4, 16, 28, 0.58)');
  shg.addColorStop(0.55, 'rgba(4, 16, 28, 0.28)');
  shg.addColorStop(1, 'rgba(4, 16, 28, 0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(sh, { wrap: THREE.ClampToEdgeWrapping });

  const all = [
    oceanColor,
    oceanBump,
    skyEquirect,
    playerHull,
    enemyHull,
    bossHull,
    deckPlate,
    crateTop,
    crateSide,
    islandRock,
    zoneWall,
    softGlow,
    smokePuff,
    contactShadow,
  ];

  return {
    oceanColor,
    oceanBump,
    skyEquirect,
    playerHull,
    enemyHull,
    bossHull,
    deckPlate,
    crateTop,
    crateSide,
    islandRock,
    zoneWall,
    softGlow,
    smokePuff,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
