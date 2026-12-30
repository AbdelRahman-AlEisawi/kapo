import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TacticalAudio } from './audio';
import {
  ActiveQuiz,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  LEVELS,
  MinimapDot,
  QuestionTuple,
} from './levels';
import { buildChannelBuoy, buildCrateRig, buildIsland, buildShipRig, CrateRig, ShipRig } from './models';
import { createGameTextures, GameTextureSet } from './textures';

interface FoeEntity {
  id: number;
  x: number;
  z: number;
  angle: number;
  hp: number;
  maxHp: number;
  cd: number;
  maxCd: number;
  boss: boolean;
  rig: ShipRig;
  bobSeed: number;
}

interface CrateEntity {
  id: number;
  x: number;
  z: number;
  rig: CrateRig;
}

interface ShotEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  mine: boolean;
  boss: boolean;
  life: number;
  mesh: THREE.Mesh;
}

interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
  scale1: number;
  gravity: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const ARENA_HALF = 390;
const ZONE_START = 520;
const ZONE_MIN = 215;
const ZONE_SHRINK_PER_SEC = 9.2;
const PLAYER_SPEED = 215;
const FOE_SPEED = 56;
const MAX_SHOTS = 64;
const MAX_PARTICLES = 150;
const BEST_KEY = 'seaBest';

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const info = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    return /SwiftShader|llvmpipe|Software|Subzero|WARP/i.test(info);
  } catch {
    return false;
  }
}

export class SeaBattleEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private audio = new TacticalAudio();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: GameTextureSet;
  private isSoftwareGl = false;
  private webglError = false;

  // World props
  private seaMesh!: THREE.Mesh;
  private seaGeo!: THREE.PlaneGeometry;
  private seaBaseZ!: Float32Array;
  private zoneWallMesh!: THREE.Mesh;
  private zoneRingMesh!: THREE.Mesh;
  private zoneFillRing!: THREE.Mesh;
  private buoyLights: THREE.SpriteMaterial[] = [];
  private cloudsTime = 0;

  // Entities
  private playerRig!: ShipRig;
  private playerX = 0;
  private playerZ = 0;
  private playerAngle = -Math.PI / 2;
  private turretWorldAngle = -Math.PI / 2;
  private playerMoveSpeedRatio = 0;

  private foes: FoeEntity[] = [];
  private crates: CrateEntity[] = [];
  private shots: ShotEntity[] = [];
  private particles: ParticleEntity[] = [];
  private pool: QuestionTuple[] = [];
  private nextId = 1;

  // Game state
  private phase: GamePhase = 'title';
  private stage = 0;
  private hp = 100;
  private maxHp = 100;
  private ghostHp = 100;
  private ammo = 10;
  private score = 0;
  private best = 0;
  private zoneRadius = ZONE_START;
  private kills = 0;
  private correctAnswers = 0;
  private totalAnswers = 0;
  private streak = 0;
  private fireCooldown = 0;
  private zoneBeepTimer = 0;
  private wakeTimer = 0;
  private shake = 0;
  private hitstop = 0;
  private hitMarker = 0;
  private damageFlash = 0;
  private damageIndicatorAngle: number | null = null;
  private damageIndicatorAlpha = 0;
  private cameraZoom: 'close' | 'tactical' = 'tactical';
  private activeQuiz: ActiveQuiz | null = null;
  private killFeed: KillFeedItem[] = [];
  private feedSeq = 1;

  // Input
  private keys = new Set<string>();
  private pointerTarget: { x: number; z: number } | null = null;
  private pointerDown = false;
  private raycaster = new THREE.Raycaster();
  private waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Pre-allocated math temps (zero GC in loop)
  private _hitPoint = new THREE.Vector3();
  private _ndc = new THREE.Vector2();
  private _camDesired = new THREE.Vector3();
  private _camLook = new THREE.Vector3();
  private _camLookCurrent = new THREE.Vector3(0, 8, 0);
  private _tmpColor = new THREE.Color();

  // Loop & timers
  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private lastFrameTime = 0;
  private simTime = 0;
  private hudTimer = 0;
  private disposed = false;
  private resizedW = 0;
  private resizedH = 0;
  private contextLost = false;

  // Shared geometries for pools
  private playerShotGeo!: THREE.SphereGeometry;
  private playerShotMat!: THREE.MeshBasicMaterial;
  private enemyShotMat!: THREE.MeshBasicMaterial;
  private bossShotMat!: THREE.MeshBasicMaterial;
  private particleGeo!: THREE.BoxGeometry;

  // Bound event listeners
  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onBlurBound = () => this.handleBlur();
  private onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUpBound = () => this.handlePointerUp();
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
  };

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;

    try {
      const saved = Number(localStorage.getItem(BEST_KEY));
      if (Number.isFinite(saved) && saved > 0) this.best = saved;
    } catch {
      this.best = 0;
    }

    this.initScene();
    this.spawnTitleShowcase();
    this.bindEvents();
    this.emitSnapshot(true);

    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      this.webglError = true;
      this.emitSnapshot(true);
      return;
    }

    this.isSoftwareGl = detectSoftwareGl(renderer.getContext());
    if (this.isSoftwareGl) {
      renderer.setPixelRatio(1);
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.innerHTML = '';
    this.container.appendChild(canvas);
    this.renderer = renderer;
    this.resizedW = width;
    this.resizedH = height;

    this.scene = new THREE.Scene();
    this.textures = createGameTextures(renderer.capabilities.getMaxAnisotropy());
    this.scene.background = this.textures.skyEquirect;
    this.scene.fog = new THREE.FogExp2(0x7c97a8, 0.00072);

    // Mandatory RoomEnvironment + PMREMGenerator for crisp PBR reflections on hulls & water
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(50, width / height, 2, 3200);
    this.camera.position.set(0, 210, 290);
    this.camera.lookAt(0, 0, 0);

    // Three-point outdoor maritime lighting
    const hemi = new THREE.HemisphereLight(0xbcd8ee, 0x164159, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1ae, 2.15);
    sun.position.set(240, 340, -180);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 60;
      sun.shadow.camera.far = 1100;
      const d = 440;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.8;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x74b8e8, 0.65);
    rim.position.set(-220, 120, 260);
    this.scene.add(rim);

    // Animated PBR Ocean
    const segs = this.isSoftwareGl ? 32 : 54;
    this.seaGeo = new THREE.PlaneGeometry(2600, 2600, segs, segs);
    const pos = this.seaGeo.attributes.position as THREE.BufferAttribute;
    this.seaBaseZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.seaBaseZ[i] = pos.getZ(i);
    }
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0f5878,
      map: this.textures.oceanColor,
      bumpMap: this.textures.oceanBump,
      bumpScale: 1.8,
      roughness: 0.24,
      metalness: 0.22,
    });
    this.seaMesh = new THREE.Mesh(this.seaGeo, seaMat);
    this.seaMesh.rotation.x = -Math.PI / 2;
    this.seaMesh.position.y = 0;
    this.seaMesh.receiveShadow = true;
    this.scene.add(this.seaMesh);

    // Electric Blue Shrinking Safe-Zone Curtain (iconic PUBG circle)
    this.zoneWallMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 78, 72, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.textures.zoneWall,
        color: 0x3ec6ff,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.zoneWallMesh.position.y = 37;
    this.scene.add(this.zoneWallMesh);

    this.zoneRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.0085, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0x99ebff,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.zoneRingMesh.rotation.x = Math.PI / 2;
    this.zoneRingMesh.position.y = 2.6;
    this.scene.add(this.zoneRingMesh);

    // Outer storm darken ring on water surface
    this.zoneFillRing = new THREE.Mesh(
      new THREE.RingGeometry(1, 3.2, 72),
      new THREE.MeshBasicMaterial({
        color: 0x07264d,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.zoneFillRing.rotation.x = -Math.PI / 2;
    this.zoneFillRing.position.y = 1.4;
    this.scene.add(this.zoneFillRing);

    // Environmental storytelling: rocky volcanic islands & channel buoys beyond arena
    const islandSpecs: Array<[number, number, number, number, number]> = [
      [-620, -490, 115, 92, 1.2],
      [610, -520, 130, 110, 2.7],
      [680, 310, 96, 74, 4.1],
      [-660, 340, 108, 86, 5.5],
      [40, -760, 155, 118, 0.4],
      [-180, 740, 110, 70, 3.3],
    ];
    for (const [ix, iz, ir, ih, seed] of islandSpecs) {
      const island = buildIsland(this.textures, ir, ih, seed);
      island.position.set(ix, -2, iz);
      this.scene.add(island);
    }

    const buoyPositions: Array<[number, number]> = [
      [-370, -370],
      [370, -370],
      [-370, 370],
      [370, 370],
      [0, -415],
      [0, 415],
    ];
    for (const [bx, bz] of buoyPositions) {
      const { group, lightMat } = buildChannelBuoy(this.textures);
      group.position.set(bx, 0, bz);
      this.scene.add(group);
      this.buoyLights.push(lightMat);
    }

    // Player tactical gunboat
    this.playerRig = buildShipRig('player', this.textures, !this.isSoftwareGl);
    this.scene.add(this.playerRig.root);

    // Pre-allocate shot pool
    this.playerShotGeo = new THREE.SphereGeometry(3.2, 8, 8);
    this.playerShotMat = new THREE.MeshBasicMaterial({ color: 0xffe478 });
    this.enemyShotMat = new THREE.MeshBasicMaterial({ color: 0xff5533 });
    this.bossShotMat = new THREE.MeshBasicMaterial({ color: 0xff2b64 });

    for (let i = 0; i < MAX_SHOTS; i++) {
      const mesh = new THREE.Mesh(this.playerShotGeo, this.playerShotMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shots.push({
        active: false,
        x: 0,
        y: 11,
        z: 0,
        vx: 0,
        vz: 0,
        mine: true,
        boss: false,
        life: 0,
        mesh,
      });
    }

    // Pre-allocate particle pool
    this.particleGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale0: 1,
        scale1: 1,
        gravity: 0,
        mesh,
        mat,
      });
    }

    if (!this.isSoftwareGl) {
      renderer.compile(this.scene, this.camera);
    }
  }

  private clearDynamicEntities(): void {
    for (const f of this.foes) {
      this.scene.remove(f.rig.root);
    }
    this.foes = [];

    for (const c of this.crates) {
      this.scene.remove(c.rig.root);
    }
    this.crates = [];

    for (const s of this.shots) {
      s.active = false;
      s.mesh.visible = false;
    }

    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  private spawnTitleShowcase(): void {
    this.clearDynamicEntities();
    this.playerX = 0;
    this.playerZ = 0;
    this.playerAngle = -Math.PI * 0.25;
    this.zoneRadius = 410;
    this.updateZoneVisuals();

    // Place scenic air-drop crates & distant patrol boats for a lively first impression
    const crateCoords: Array<[number, number]> = [
      [-110, -85],
      [135, -70],
      [75, 115],
    ];
    for (const [cx, cz] of crateCoords) {
      this.spawnCrate(cx, cz);
    }

    const foeCoords: Array<[number, number, boolean]> = [
      [-235, -195, false],
      [250, -165, false],
      [-220, 175, false],
    ];
    for (const [fx, fz, boss] of foeCoords) {
      this.spawnFoe(fx, fz, boss);
    }
  }

  private spawnCrate(x: number, z: number): void {
    const rig = buildCrateRig(this.textures, !this.isSoftwareGl);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);
    this.crates.push({ id: this.nextId++, x, z, rig });
  }

  private spawnFoe(x: number, z: number, boss: boolean): void {
    const rig = buildShipRig(boss ? 'boss' : 'enemy', this.textures, !this.isSoftwareGl);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);
    const maxHp = boss ? 10 : 3;
    const baseCd = Math.max(0.85, 1.9 - this.stage * 0.14);
    this.foes.push({
      id: this.nextId++,
      x,
      z,
      angle: Math.atan2(this.playerZ - z, this.playerX - x),
      hp: maxHp,
      maxHp,
      cd: 1.0 + Math.random() * 1.4,
      maxCd: baseCd,
      boss,
      rig,
      bobSeed: Math.random() * Math.PI * 2,
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.addEventListener('pointerdown', this.onPointerDownBound);
      window.addEventListener('pointermove', this.onPointerMoveBound);
      window.addEventListener('pointerup', this.onPointerUpBound);
      dom.addEventListener('webglcontextlost', this.onContextLostBound);
      dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    }
  }

  private handleResize(): void {
    if (!this.renderer || this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    if (w === this.resizedW && h === this.resizedH) return;
    this.resizedW = w;
    this.resizedH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.pointerDown = false;
    this.pointerTarget = null;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.audio.unlock();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.audio.playButtonClick();
        this.phase = 'paused';
        this.keys.clear();
        this.emitSnapshot(true);
        return;
      } else if (this.phase === 'paused') {
        this.audio.playButtonClick();
        this.resumeFromPause();
        return;
      }
    }

    if (code === 'Enter' || code === 'Space') {
      if (this.phase === 'title') {
        this.openBriefing(this.stage);
        return;
      }
      if (this.phase === 'briefing') {
        this.startStage();
        return;
      }
      if (this.phase === 'quiz' && this.activeQuiz?.answered) {
        this.closeQuizAndResume();
        return;
      }
      if (this.phase === 'paused') {
        this.resumeFromPause();
        return;
      }
      if (this.phase === 'stageVictory') {
        this.nextStage();
        return;
      }
      if (this.phase === 'gameOver') {
        this.retryStage();
        return;
      }
      if (this.phase === 'campaignVictory') {
        this.restartCampaign();
        return;
      }
    }

    // Keyboard shortcuts 1/2/3 for quiz answers
    if (this.phase === 'quiz' && this.activeQuiz && !this.activeQuiz.answered) {
      if (code === 'Digit1' || code === 'Numpad1') this.submitQuizAnswer(this.activeQuiz.options[0]);
      if (code === 'Digit2' || code === 'Numpad2') this.submitQuizAnswer(this.activeQuiz.options[1]);
      if (code === 'Digit3' || code === 'Numpad3') this.submitQuizAnswer(this.activeQuiz.options[2]);
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private setPointerTargetFromEvent(e: PointerEvent): void {
    if (!this.renderer || this.phase !== 'playing') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.waterPlane, this._hitPoint)) {
      this.pointerTarget = {
        x: THREE.MathUtils.clamp(this._hitPoint.x, -ARENA_HALF + 22, ARENA_HALF - 22),
        z: THREE.MathUtils.clamp(this._hitPoint.z, -ARENA_HALF + 22, ARENA_HALF - 22),
      };
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    this.pointerDown = true;
    this.setPointerTargetFromEvent(e);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.pointerDown || this.phase !== 'playing') return;
    this.setPointerTargetFromEvent(e);
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
  }

  // ===== Public UI Control Methods =====
  public playButtonClick(): void {
    this.audio.playButtonClick();
  }

  public playButtonHover(): void {
    this.audio.playButtonHover();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitSnapshot(true);
  }

  public toggleCameraZoom(): void {
    this.audio.playButtonClick();
    this.cameraZoom = this.cameraZoom === 'tactical' ? 'close' : 'tactical';
    this.emitSnapshot(true);
  }

  public selectStageFromTitle(stageIdx: number): void {
    this.audio.playButtonClick();
    this.stage = Math.max(0, Math.min(LEVELS.length - 1, stageIdx));
    this.emitSnapshot(true);
  }

  public openBriefing(stageIdx?: number): void {
    this.audio.playButtonClick();
    if (typeof stageIdx === 'number') {
      this.stage = Math.max(0, Math.min(LEVELS.length - 1, stageIdx));
    }
    this.phase = 'briefing';
    this.keys.clear();
    this.pointerTarget = null;
    this.emitSnapshot(true);
  }

  public startStage(): void {
    this.audio.playBattleStart();
    this.clearDynamicEntities();

    if (this.stage === 0 && this.phase === 'briefing' && this.kills === 0) {
      this.score = 0;
    }

    this.playerX = 0;
    this.playerZ = 0;
    this.playerAngle = -Math.PI / 2;
    this.turretWorldAngle = -Math.PI / 2;
    this.hp = 100;
    this.ghostHp = 100;
    this.ammo = 10;
    this.zoneRadius = ZONE_START;
    this.fireCooldown = 0.25;
    this.zoneBeepTimer = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.hitMarker = 0;
    this.damageFlash = 0;
    this.damageIndicatorAlpha = 0;
    this.damageIndicatorAngle = null;
    this.activeQuiz = null;
    this.pointerTarget = null;
    this.pointerDown = false;
    this.keys.clear();
    this.killFeed = [];

    // Populate all 12 questions as air-drop crates spread tactically across arena
    const lvl = LEVELS[this.stage];
    this.pool = lvl.q.slice();
    for (let i = 0; i < this.pool.length; i++) {
      const ang = (i / this.pool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = 105 + Math.random() * 195;
      this.spawnCrate(Math.cos(ang) * dist, Math.sin(ang) * dist);
    }

    // Spawn 3 + stage enemy gunboats along flanks
    const foeCount = 3 + this.stage;
    for (let j = 0; j < foeCount; j++) {
      const side = j % 2 === 0 ? -1 : 1;
      const fx = side * (ARENA_HALF - 42 - Math.random() * 35);
      const fz = -ARENA_HALF + 85 + ((j + 0.5) / foeCount) * (ARENA_HALF * 2 - 170);
      this.spawnFoe(fx, fz, false);
    }

    // Boss dreadnought on Stage 5 (index 4)
    if (this.stage === LEVELS.length - 1) {
      this.spawnFoe(0, -ARENA_HALF + 52, true);
      this.pushFeed('تحذير: اقتراب المدمرة القائدة!', 'boss');
    }

    this.pushFeed(`المرحلة ${this.stage + 1}: ${lvl.name}`, 'alert');
    this.updateZoneVisuals();
    this.phase = 'playing';
    this.emitSnapshot(true);
  }

  public submitQuizAnswer(option: string): void {
    if (this.phase !== 'quiz' || !this.activeQuiz || this.activeQuiz.answered) return;
    const ok = option === this.activeQuiz.correct;
    this.totalAnswers++;
    this.activeQuiz = {
      ...this.activeQuiz,
      answered: true,
      picked: option,
      wasCorrect: ok,
    };

    if (ok) {
      this.correctAnswers++;
      this.streak++;
      this.ammo += 12;
      this.hp = Math.min(this.maxHp, this.hp + 15);
      this.ghostHp = Math.max(this.ghostHp, this.hp);
      this.score += 50;
      this.updateBest();
      this.audio.playCorrect();
      this.spawnBurst(this.playerX, 12, this.playerZ, 0x45e69a, 24, 150, 2.6);
      this.pushFeed('إجابة صحيحة! +12 ذخيرة · +15 صحة', 'crate');
    } else {
      this.streak = 0;
      this.audio.playWrong();
      // Re-queue question and drop a replacement crate inside safe zone
      const q = this.currentQuizTuple;
      if (q) {
        this.pool.push(q);
        const ang = Math.random() * Math.PI * 2;
        const r = Math.min(this.zoneRadius * 0.55, 160) * (0.35 + Math.random() * 0.65);
        this.spawnCrate(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      this.pushFeed('إجابة خاطئة — أُعيد إسقاط الصندوق', 'alert');
    }

    this.emitSnapshot(true);
  }

  private currentQuizTuple: QuestionTuple | null = null;

  public closeQuizAndResume(): void {
    this.audio.playButtonClick();
    this.activeQuiz = null;
    this.currentQuizTuple = null;
    this.pointerTarget = null;
    this.pointerDown = false;
    this.keys.clear();
    this.phase = 'playing';
    this.emitSnapshot(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.audio.playButtonClick();
    this.phase = 'paused';
    this.keys.clear();
    this.emitSnapshot(true);
  }

  public resumeFromPause(): void {
    this.audio.playButtonClick();
    this.phase = 'playing';
    this.lastFrameTime = performance.now();
    this.emitSnapshot(true);
  }

  public nextStage(): void {
    this.audio.playButtonClick();
    this.stage = Math.min(LEVELS.length - 1, this.stage + 1);
    this.openBriefing(this.stage);
  }

  public retryStage(): void {
    this.audio.playButtonClick();
    this.openBriefing(this.stage);
  }

  public restartCampaign(): void {
    this.audio.playButtonClick();
    this.stage = 0;
    this.score = 0;
    this.kills = 0;
    this.correctAnswers = 0;
    this.totalAnswers = 0;
    this.streak = 0;
    this.openBriefing(0);
  }

  public backToTitle(): void {
    this.audio.playButtonClick();
    this.phase = 'title';
    this.activeQuiz = null;
    this.currentQuizTuple = null;
    this.keys.clear();
    this.pointerTarget = null;
    this.spawnTitleShowcase();
    this.emitSnapshot(true);
  }

  // ===== Internal Helpers =====
  private updateBest(): void {
    if (this.score > this.best) {
      this.best = this.score;
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        // ignore storage error
      }
    }
  }

  private pushFeed(text: string, tone: KillFeedItem['tone']): void {
    this.killFeed.unshift({ id: this.feedSeq++, text, tone });
    if (this.killFeed.length > 3) {
      this.killFeed.length = 3;
    }
  }

  private openCrateQuiz(): void {
    const q = this.pool.shift();
    if (!q) return;
    this.currentQuizTuple = q;
    const options = [q[1], q[2], q[3]].sort(() => Math.random() - 0.5);
    this.activeQuiz = {
      question: q[0],
      correct: q[1],
      options,
      answered: false,
      picked: null,
      wasCorrect: false,
    };
    this.phase = 'quiz';
    this.keys.clear();
    this.pointerTarget = null;
    this.pointerDown = false;
    this.audio.playCratePickup();
    this.emitSnapshot(true);
  }

  private spawnShot(
    x: number,
    z: number,
    tx: number,
    tz: number,
    mine: boolean,
    boss: boolean
  ): void {
    const slot = this.shots.find((s) => !s.active);
    if (!slot) return;
    const dx = tx - x;
    const dz = tz - z;
    const len = Math.hypot(dx, dz) || 1;
    const speed = mine ? 460 : boss ? 210 : 185;
    slot.active = true;
    slot.x = x + (dx / len) * 14;
    slot.y = boss ? 15 : 10.5;
    slot.z = z + (dz / len) * 14;
    slot.vx = (dx / len) * speed;
    slot.vz = (dz / len) * speed;
    slot.mine = mine;
    slot.boss = boss;
    slot.life = 2.0;
    slot.mesh.material = mine ? this.playerShotMat : boss ? this.bossShotMat : this.enemyShotMat;
    slot.mesh.scale.set(boss ? 1.5 : 1.0, boss ? 1.5 : 1.0, mine ? 1.7 : 1.2);
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.visible = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
    size = 3.2
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 6;
      p.y = y + (Math.random() - 0.5) * 4;
      p.z = z + (Math.random() - 0.5) * 6;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      p.vx = Math.cos(ang) * spd;
      p.vz = Math.sin(ang) * spd;
      p.vy = speed * (0.35 + Math.random() * 0.7);
      p.maxLife = 0.35 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.scale0 = size * (0.7 + Math.random() * 0.7);
      p.scale1 = 0.2;
      p.gravity = 220;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 1;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.scale.setScalar(p.scale0);
      p.mesh.visible = true;
      spawned++;
    }
  }

  private spawnWakeFoam(x: number, z: number, angle: number): void {
    const p = this.particles.find((q) => !q.active);
    if (!p) return;
    p.active = true;
    const backX = x - Math.cos(angle) * 20;
    const backZ = z - Math.sin(angle) * 20;
    const spread = (Math.random() - 0.5) * 10;
    p.x = backX - Math.sin(angle) * spread;
    p.y = 0.9;
    p.z = backZ + Math.cos(angle) * spread;
    p.vx = -Math.cos(angle) * 12 + (Math.random() - 0.5) * 14;
    p.vy = 2;
    p.vz = -Math.sin(angle) * 12 + (Math.random() - 0.5) * 14;
    p.maxLife = 0.55 + Math.random() * 0.25;
    p.life = p.maxLife;
    p.scale0 = 4.2;
    p.scale1 = 9.5;
    p.gravity = 0;
    p.mat.color.setHex(0xcbeff9);
    p.mat.opacity = 0.62;
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.scale.set(p.scale0, 0.5, p.scale0);
    p.mesh.visible = true;
  }

  private updateZoneVisuals(): void {
    this.zoneWallMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
    this.zoneRingMesh.scale.set(this.zoneRadius, this.zoneRadius, 1);
    this.zoneFillRing.scale.set(this.zoneRadius, this.zoneRadius, 1);
  }

  private stepSimulation(dt: number): void {
    this.simTime += dt;
    this.cloudsTime += dt;

    // Animate ocean surface swells & texture drift
    const seaTex = this.textures.oceanColor;
    seaTex.offset.x = this.simTime * 0.018;
    seaTex.offset.y = this.simTime * 0.011;
    this.textures.oceanBump.offset.x = -this.simTime * 0.022;
    this.textures.oceanBump.offset.y = this.simTime * 0.016;
    this.textures.zoneWall.offset.x = this.simTime * 0.08;

    const pos = this.seaGeo.attributes.position as THREE.BufferAttribute;
    const t = this.simTime * 1.8;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const wave =
        Math.sin(px * 0.016 + t) * 3.1 +
        Math.cos(py * 0.019 + t * 0.8) * 2.6;
      pos.setZ(i, this.seaBaseZ[i] + wave);
    }
    pos.needsUpdate = true;

    // Blink buoy beacon lights via emissive/opacity (no HUD pulse dots)
    for (let i = 0; i < this.buoyLights.length; i++) {
      this.buoyLights[i].opacity = 0.45 + 0.5 * Math.sin(this.simTime * 2.6 + i * 1.1);
    }

    // Animate crates bobbing + smoke flare drift
    for (const c of this.crates) {
      const bob = Math.sin(this.simTime * 2.6 + c.rig.phase) * 2.2;
      c.rig.box.position.y = bob;
      c.rig.box.rotation.y = this.simTime * 0.9 + c.rig.phase;
      c.rig.ring.scale.setScalar(0.95 + Math.sin(this.simTime * 3.2 + c.rig.phase) * 0.12);
      c.rig.beaconSprite.position.y = 18 + bob;
      for (let i = 0; i < c.rig.smokeSprites.length; i++) {
        const sp = c.rig.smokeSprites[i];
        const cycle = (this.simTime * 0.55 + i * 0.25 + c.rig.phase) % 1;
        sp.position.y = 18 + cycle * 66;
        sp.position.x = Math.sin(this.simTime * 1.4 + i) * cycle * 11;
        const sz = 9 + cycle * 17;
        sp.scale.set(sz, sz, 1);
        (sp.material as THREE.SpriteMaterial).opacity = (1 - cycle) * 0.42;
      }
    }

    // Ambient title/briefing showcase motion
    if (this.phase !== 'playing') {
      if (this.phase === 'title' || this.phase === 'briefing') {
        const orbit = this.simTime * 0.24;
        this.playerX = Math.sin(orbit) * 65;
        this.playerZ = Math.sin(orbit * 2) * 32;
        this.playerAngle = Math.atan2(
          Math.cos(orbit * 2) * 64,
          Math.cos(orbit) * 65
        );
        this.playerRig.root.position.set(this.playerX, Math.sin(this.simTime * 2.8) * 1.6, this.playerZ);
        this.playerRig.root.rotation.y = -this.playerAngle;
        this.playerRig.root.rotation.z = Math.sin(this.simTime * 2.1) * 0.04;
        if (this.playerRig.radarDish) this.playerRig.radarDish.rotation.y += dt * 3.0;
        this.wakeTimer -= dt;
        if (this.wakeTimer <= 0) {
          this.wakeTimer = 0.09;
          this.spawnWakeFoam(this.playerX, this.playerZ, this.playerAngle);
        }
        for (const f of this.foes) {
          f.rig.root.position.y = Math.sin(this.simTime * 2.4 + f.bobSeed) * 1.8;
          f.rig.root.rotation.y = -Math.atan2(this.playerZ - f.z, this.playerX - f.x);
          if (f.rig.radarDish) f.rig.radarDish.rotation.y += dt * 2.2;
          if (f.rig.hpBarGroup) f.rig.hpBarGroup.visible = false;
        }
        this.updateParticles(dt);
      }
      return;
    }

    // Hitstop freeze for heavy impact feel
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.shake *= 0.92;
      return;
    }

    // Decay HUD feedbacks
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.damageIndicatorAlpha = Math.max(0, this.damageIndicatorAlpha - dt * 1.15);
    if (this.ghostHp > this.hp) {
      this.ghostHp = Math.max(this.hp, this.ghostHp - dt * 24);
    } else {
      this.ghostHp = this.hp;
    }

    // Player steering (WASD / Arrows / pointer drag target)
    let dx = (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
    let dz = (this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0) -
      (this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0);

    if (dx !== 0 || dz !== 0) {
      this.pointerTarget = null;
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;
    } else if (this.pointerTarget) {
      const pdx = this.pointerTarget.x - this.playerX;
      const pdz = this.pointerTarget.z - this.playerZ;
      const pd = Math.hypot(pdx, pdz);
      if (pd > 12) {
        dx = pdx / pd;
        dz = pdz / pd;
      } else {
        this.pointerTarget = null;
      }
    }

    const moving = dx !== 0 || dz !== 0;
    this.playerMoveSpeedRatio = THREE.MathUtils.lerp(this.playerMoveSpeedRatio, moving ? 1 : 0, dt * 8);

    if (moving) {
      this.playerX = THREE.MathUtils.clamp(this.playerX + dx * PLAYER_SPEED * dt, -ARENA_HALF + 20, ARENA_HALF - 20);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ + dz * PLAYER_SPEED * dt, -ARENA_HALF + 20, ARENA_HALF - 20);
      const targetAngle = Math.atan2(dz, dx);
      let diff = targetAngle - this.playerAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerAngle += diff * Math.min(1, dt * 9.5);

      this.wakeTimer -= dt;
      if (this.wakeTimer <= 0) {
        this.wakeTimer = 0.065;
        this.spawnWakeFoam(this.playerX, this.playerZ, this.playerAngle);
      }
    }

    // Update player rig transform
    this.playerRig.root.position.set(this.playerX, Math.sin(this.simTime * 3.1) * 1.5, this.playerZ);
    this.playerRig.root.rotation.y = -this.playerAngle;
    this.playerRig.root.rotation.z = Math.sin(this.simTime * 2.5) * 0.045;
    this.playerRig.root.rotation.x = moving ? -0.03 : Math.sin(this.simTime * 1.8) * 0.025;
    if (this.playerRig.radarDish) this.playerRig.radarDish.rotation.y += dt * 3.2;
    this.updateRigFlash(this.playerRig, dt);

    // Shrink Blue Zone
    this.zoneRadius = Math.max(ZONE_MIN, this.zoneRadius - ZONE_SHRINK_PER_SEC * dt);
    this.updateZoneVisuals();

    // Outside-zone damage
    const distCenter = Math.hypot(this.playerX, this.playerZ);
    if (distCenter > this.zoneRadius) {
      this.hp -= 7.8 * dt;
      this.damageFlash = Math.max(this.damageFlash, 0.25);
      this.zoneBeepTimer -= dt;
      if (this.zoneBeepTimer <= 0) {
        this.zoneBeepTimer = 0.95;
        this.audio.playZoneBeep();
      }
    }

    // Enemy AI & nearest target selection
    let nearestFoe: FoeEntity | null = null;
    let nearestDist = Infinity;

    for (const f of this.foes) {
      const fdx = this.playerX - f.x;
      const fdz = this.playerZ - f.z;
      const d = Math.hypot(fdx, fdz) || 1;
      if (d < nearestDist) {
        nearestDist = d;
        nearestFoe = f;
      }

      // Approach until comfortable engagement distance
      const keepDist = f.boss ? 195 : 150;
      if (d > keepDist) {
        const spd = f.boss ? FOE_SPEED * 0.72 : FOE_SPEED + this.stage * 4;
        f.x += (fdx / d) * spd * dt;
        f.z += (fdz / d) * spd * dt;
      } else if (d < 105) {
        f.x -= (fdx / d) * FOE_SPEED * 0.45 * dt;
        f.z -= (fdz / d) * FOE_SPEED * 0.45 * dt;
      }

      f.angle = Math.atan2(fdz, fdx);
      f.rig.root.position.set(f.x, Math.sin(this.simTime * 2.8 + f.bobSeed) * 1.6, f.z);
      f.rig.root.rotation.y = -f.angle;
      f.rig.root.rotation.z = Math.sin(this.simTime * 2.1 + f.bobSeed) * 0.04;
      if (f.rig.radarDish) f.rig.radarDish.rotation.y += dt * 2.2;
      this.updateRigFlash(f.rig, dt);

      // Update billboard health bar facing camera
      if (f.rig.hpBarGroup && f.rig.hpBarFill) {
        f.rig.hpBarGroup.visible = true;
        f.rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
        const ratio = Math.max(0.01, f.hp / f.maxHp);
        f.rig.hpBarFill.scale.x = ratio;
        f.rig.hpBarFill.position.x = -((1 - ratio) * (f.boss ? 24 : 14)) / 2;
      }

      // Enemy firing + red telegraph warning windup
      f.cd -= dt;
      const range = f.boss ? 420 : 345;
      if (f.rig.telegraphLight) {
        const mat = f.rig.telegraphLight.material as THREE.SpriteMaterial;
        if (d < range && f.cd < 0.55 && f.cd > 0) {
          mat.opacity = 0.9 * (1 - f.cd / 0.55);
        } else {
          mat.opacity = 0;
        }
      }
      if (f.cd <= 0 && d < range) {
        this.spawnShot(f.x, f.z, this.playerX, this.playerZ, false, f.boss);
        f.rig.flashTimer = 0.1;
        f.rig.recoil = 2.4;
        f.cd = f.boss ? Math.max(1.15, f.maxCd * 0.92) : f.maxCd + Math.random() * 0.45;
        this.audio.playEnemyShot(f.boss);
        if (f.boss) {
          // Slight spread twin volley
          const perpX = -(fdz / d) * 18;
          const perpZ = (fdx / d) * 18;
          this.spawnShot(f.x + perpX, f.z + perpZ, this.playerX + perpX * 0.5, this.playerZ + perpZ * 0.5, false, true);
        }
      }
    }

    // Rotate player turret smoothly toward nearest enemy in range and auto-fire
    this.fireCooldown -= dt;
    if (nearestFoe && nearestDist < 340) {
      const aimAngle = Math.atan2(nearestFoe.z - this.playerZ, nearestFoe.x - this.playerX);
      let aDiff = aimAngle - this.turretWorldAngle;
      while (aDiff > Math.PI) aDiff -= Math.PI * 2;
      while (aDiff < -Math.PI) aDiff += Math.PI * 2;
      this.turretWorldAngle += aDiff * Math.min(1, dt * 12);

      if (this.ammo > 0 && this.fireCooldown <= 0) {
        this.spawnShot(this.playerX, this.playerZ, nearestFoe.x, nearestFoe.z, true, false);
        this.ammo--;
        this.fireCooldown = 0.39;
        this.playerRig.flashTimer = 0.085;
        this.playerRig.recoil = 2.8;
        this.shake = Math.max(this.shake, 2.2);
        this.audio.playPlayerShot();
      }
    } else {
      let aDiff = this.playerAngle - this.turretWorldAngle;
      while (aDiff > Math.PI) aDiff -= Math.PI * 2;
      while (aDiff < -Math.PI) aDiff += Math.PI * 2;
      this.turretWorldAngle += aDiff * Math.min(1, dt * 5);
    }
    this.playerRig.turret.rotation.y = -(this.turretWorldAngle - this.playerAngle);

    // Update projectiles & collisions
    for (const s of this.shots) {
      if (!s.active) continue;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.life -= dt;
      s.mesh.position.set(s.x, s.y, s.z);

      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        this.audio.playWaterSplash();
        this.spawnBurst(s.x, 2, s.z, 0xcbeff9, 5, 55, 2.4);
        continue;
      }

      if (s.mine) {
        for (let i = this.foes.length - 1; i >= 0; i--) {
          const f = this.foes[i];
          const hitR = f.boss ? 34 : 22;
          if (Math.hypot(s.x - f.x, s.z - f.z) < hitR) {
            s.active = false;
            s.mesh.visible = false;
            f.hp--;
            f.rig.hitMaterials.forEach((m) => m.emissive.setHex(0xffffff));
            setTimeout(() => {
              if (!this.disposed) {
                f.rig.hitMaterials.forEach((m) => m.emissive.setHex(0x000000));
              }
            }, 75);
            this.hitMarker = 1;
            this.audio.playHitMarker();

            if (f.hp <= 0) {
              this.kills++;
              this.score += f.boss ? 500 : 100;
              this.updateBest();
              this.shake = Math.max(this.shake, f.boss ? 18 : 11);
              this.hitstop = f.boss ? 0.08 : 0.035;
              this.audio.playExplosion(f.boss);
              this.spawnBurst(f.x, 12, f.z, 0xff7b24, f.boss ? 42 : 26, f.boss ? 210 : 165, f.boss ? 5.2 : 3.8);
              this.spawnBurst(f.x, 6, f.z, 0xffe066, f.boss ? 18 : 12, 130, 3.0);
              this.scene.remove(f.rig.root);
              this.foes.splice(i, 1);
              this.pushFeed(f.boss ? 'دمرت المدمرة القائدة! +500' : 'أغرقت سفينة عدو! +100', f.boss ? 'boss' : 'kill');
            } else {
              this.spawnBurst(s.x, 10, s.z, 0xffd04d, 8, 95, 2.2);
            }
            break;
          }
        }
      } else {
        if (Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 20) {
          const dmg = s.boss ? 11 : 7;
          this.hp -= dmg;
          this.damageFlash = 0.85;
          this.damageIndicatorAngle = Math.atan2(s.z - s.vz * 0.1 - this.playerZ, s.x - s.vx * 0.1 - this.playerX);
          this.damageIndicatorAlpha = 1;
          this.shake = Math.max(this.shake, s.boss ? 10 : 6.5);
          this.audio.playPlayerDamage();
          this.spawnBurst(s.x, 10, s.z, 0xff4938, 12, 115, 2.8);
          s.active = false;
          s.mesh.visible = false;
        }
      }
    }

    // Update particles
    this.updateParticles(dt);

    // Fallback emergency ammo if all crates gone & no ammo left
    if (this.crates.length === 0 && this.ammo <= 0 && this.foes.length > 0) {
      this.ammo = 20;
      this.audio.playAmmoReload();
      this.pushFeed('إمداد طوارئ! +20 طلقة', 'ammo');
    }

    // Check Game Over
    if (this.hp <= 0) {
      this.hp = 0;
      this.audio.playExplosion(true);
      this.spawnBurst(this.playerX, 12, this.playerZ, 0xff6229, 36, 185, 4.4);
      this.phase = 'gameOver';
      this.keys.clear();
      this.emitSnapshot(true);
      return;
    }

    // Check Stage Clear
    if (this.foes.length === 0 && this.crates.length === 0) {
      this.audio.playVictory();
      this.updateBest();
      this.phase = this.stage === LEVELS.length - 1 ? 'campaignVictory' : 'stageVictory';
      this.keys.clear();
      this.emitSnapshot(true);
      return;
    }

    // Check Crate Pickup -> Quiz
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (Math.hypot(this.playerX - c.x, this.playerZ - c.z) < 29) {
        this.scene.remove(c.rig.root);
        this.crates.splice(i, 1);
        this.spawnBurst(c.x, 10, c.z, 0xf7c948, 14, 110, 2.6);
        this.openCrateQuiz();
        return;
      }
    }
  }

  private updateRigFlash(rig: ShipRig, dt: number): void {
    if (rig.flashTimer > 0) {
      rig.flashTimer -= dt;
      rig.muzzleFlash.visible = true;
      rig.muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
      rig.muzzleLight.intensity = rig.isBoss ? 12 : 8;
    } else {
      rig.muzzleFlash.visible = false;
      rig.muzzleLight.intensity = 0;
    }
    if (rig.recoil > 0.01) {
      rig.recoil = THREE.MathUtils.lerp(rig.recoil, 0, dt * 16);
      rig.barrel.position.x = -rig.recoil;
    } else {
      rig.barrel.position.x = 0;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.6 && p.gravity > 0) {
        p.y = 0.6;
        p.vy *= -0.2;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const t = 1 - p.life / p.maxLife;
      const sc = THREE.MathUtils.lerp(p.scale0, p.scale1, t);
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.scale.set(sc, p.gravity > 0 ? sc : 0.6, sc);
      p.mat.opacity = 1 - t;
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title' || this.phase === 'briefing') {
      const orbit = this.simTime * 0.16;
      this._camDesired.set(
        this.playerX + Math.sin(orbit) * 245,
        118 + Math.sin(this.simTime * 0.4) * 14,
        this.playerZ + Math.cos(orbit) * 245
      );
      this._camLook.set(this.playerX, 14, this.playerZ - 12);
      this.camera.position.lerp(this._camDesired, Math.min(1, dt * 3.5));
      this._camLookCurrent.lerp(this._camLook, Math.min(1, dt * 4));
      this.camera.lookAt(this._camLookCurrent);
      return;
    }

    const isClose = this.cameraZoom === 'close';
    const distY = isClose ? 155 : 225;
    const distZ = isClose ? 205 : 275;
    const fovTarget = 48 + this.playerMoveSpeedRatio * 4.5;
    if (Math.abs(this.camera.fov - fovTarget) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fovTarget, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }

    let jx = 0;
    let jy = 0;
    if (this.shake > 0.25) {
      jx = (Math.random() - 0.5) * this.shake;
      jy = (Math.random() - 0.5) * this.shake * 0.7;
      this.shake *= Math.pow(0.06, dt);
    } else {
      this.shake = 0;
    }

    this._camDesired.set(this.playerX + jx, distY + jy, this.playerZ + distZ);
    this._camLook.set(this.playerX, 12, this.playerZ - 36);
    this.camera.position.lerp(this._camDesired, Math.min(1, dt * 6.5));
    this._camLookCurrent.lerp(this._camLook, Math.min(1, dt * 8));
    this.camera.lookAt(this._camLookCurrent);
  }

  private emitSnapshot(force = false): void {
    const boss = this.foes.find((f) => f.boss);
    const foeDots: MinimapDot[] = this.foes.map((f) => ({
      x: f.x / ARENA_HALF,
      z: f.z / ARENA_HALF,
      boss: f.boss,
    }));
    const crateDots: MinimapDot[] = this.crates.map((c) => ({
      x: c.x / ARENA_HALF,
      z: c.z / ARENA_HALF,
    }));

    const headingDeg = ((Math.round((this.playerAngle * 180) / Math.PI) + 90) % 360 + 360) % 360;
    const inDangerZone =
      this.phase === 'playing' && Math.hypot(this.playerX, this.playerZ) > this.zoneRadius;

    // Tint sky/fog subtly cooler if outside the electric zone
    if (this.scene && this.scene.fog instanceof THREE.FogExp2) {
      this._tmpColor.setHex(inDangerZone ? 0x1d4f7a : 0x7c97a8);
      this.scene.fog.color.lerp(this._tmpColor, force ? 1 : 0.08);
    }

    this.onSnapshot({
      phase: this.phase,
      stage: this.stage,
      totalStages: LEVELS.length,
      stageName: LEVELS[this.stage].name,
      stageTip: LEVELS[this.stage].tip,
      hp: Math.ceil(Math.max(0, this.hp)),
      maxHp: this.maxHp,
      ghostHp: Math.ceil(Math.max(0, this.ghostHp)),
      ammo: this.ammo,
      score: this.score,
      best: this.best,
      foesLeft: this.foes.length,
      cratesLeft: this.crates.length,
      zoneRadius: this.zoneRadius / ARENA_HALF,
      zoneMaxRadius: ZONE_START / ARENA_HALF,
      inDangerZone,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      playerX: this.playerX / ARENA_HALF,
      playerZ: this.playerZ / ARENA_HALF,
      playerAngle: this.playerAngle,
      foeDots,
      crateDots,
      muted: this.audio.isMuted(),
      cameraZoom: this.cameraZoom,
      kills: this.kills,
      correctAnswers: this.correctAnswers,
      totalAnswers: this.totalAnswers,
      streak: this.streak,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      quiz: this.activeQuiz,
      killFeed: [...this.killFeed],
      headingDeg,
      webglError: this.webglError,
      damageIndicatorAngle: this.damageIndicatorAngle,
      damageIndicatorAlpha: this.damageIndicatorAlpha,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timeoutId = window.setTimeout(() => {
        this.rafId = requestAnimationFrame(() => this.tick());
      }, 80);
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.handleResize();

    if (!this.contextLost && this.renderer) {
      this.stepSimulation(dt);
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.085) {
      this.hudTimer = 0;
      this.emitSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timeoutId !== null) clearTimeout(this.timeoutId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDownBound);
      dom.removeEventListener('webglcontextlost', this.onContextLostBound);
      dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
      this.renderer.dispose();
    }

    if (this.textures) {
      this.textures.dispose();
    }
  }
}
