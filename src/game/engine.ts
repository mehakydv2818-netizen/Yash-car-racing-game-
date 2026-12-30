import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAR_SPECS,
  CameraMode,
  CarId,
  ControlInput,
  GameMode,
  GamePhase,
  HudSnapshot,
  TimeOfDay,
} from './types';
import { HighwayEnvironment, LANE_POSITIONS, ROAD_WIDTH } from './environment';
import { buildHeroSUV, buildTrafficVehicle, TrafficRig, VehicleRig } from './vehicles';
import { SoundEngine } from './audio';

interface TrafficEntity {
  rig: TrafficRig;
  x: number;
  z: number;
  lane: number;
  speedMs: number;
  nearMissed: boolean;
  hitCooldown: number;
}

interface RivalEntity {
  name: string;
  rig: VehicleRig;
  lane: number;
  targetLane: number;
  x: number;
  distM: number;
  baseSpeedMs: number;
  laneTimer: number;
}

interface CoinEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  collected: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

const RACE_TARGET_M = 5000;
const CHECKPOINT_STEP_M = 1000;
const PLAYER_HALF_W = 0.98;
const PLAYER_HALF_L = 2.25;

// Pre-allocated math helpers to keep hot loop allocation-free
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class YashRacingEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onRunEnd: (result: {
    phase: 'finished' | 'crashed';
    mode: GameMode;
    distanceM: number;
    score: number;
    coins: number;
    elapsedSec: number;
    position: number;
    nearMisses: number;
  }) => void;
  private onWebGlLost?: () => void;

  public readonly audio = new SoundEngine();

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private env: HighwayEnvironment;
  private playerRig: VehicleRig;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'race';
  private carId: CarId = 'fortuner';
  private paintIdx = 0;
  private timeOfDay: TimeOfDay = 'golden';
  private cameraMode: CameraMode = 'chase';

  private input: ControlInput = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    nitro: false,
    wheelSteer: null,
  };

  // Player physics state
  private playerX = 0;
  private steerAngle = 0;
  private speedMs = 0; // m/s (multiply by 3.6 for km/h)
  private distanceM = 0;
  private score = 0;
  private coinsCollected = 0;
  private nearMisses = 0;
  private nitro = 65;
  private nitroActive = false;
  private hp = 3;
  private maxHp = 3;
  private invulnTimer = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private elapsedSec = 0;
  private timeLeftSec = 55;
  private nextCheckpointM = CHECKPOINT_STEP_M;
  private menuOrbitTime = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;

  // Banner notifications
  private bannerText: string | null = null;
  private bannerTone: 'gold' | 'lime' | 'red' | 'cyan' = 'gold';
  private bannerTimer = 0;

  // Entities
  private traffic: TrafficEntity[] = [];
  private rivals: RivalEntity[] = [];
  private coins: CoinEntity[] = [];
  private particles: Particle[] = [];
  private coinGeo: THREE.CylinderGeometry;
  private coinMat: THREE.MeshStandardMaterial;
  private particleGeo: THREE.BoxGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private spawnTimer = 0;
  private coinSpawnTimer = 0;

  // Loop management
  private frameId = 0;
  private lastTs = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  private handleResizeBound: () => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onHudUpdate: (snapshot: HudSnapshot) => void;
      onRunEnd: (result: {
        phase: 'finished' | 'crashed';
        mode: GameMode;
        distanceM: number;
        score: number;
        coins: number;
        elapsedSec: number;
        position: number;
        nearMisses: number;
      }) => void;
      onWebGlLost?: () => void;
    },
    initial: { carId: CarId; paintIdx: number; mode: GameMode; timeOfDay: TimeOfDay }
  ) {
    this.container = container;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onRunEnd = callbacks.onRunEnd;
    this.onWebGlLost = callbacks.onWebGlLost;
    this.carId = initial.carId;
    this.paintIdx = initial.paintIdx;
    this.mode = initial.mode;
    this.timeOfDay = initial.timeOfDay;

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Procedural studio environment map so metallic SUV paint & chrome shine
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      460
    );

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.env = new HighwayEnvironment(this.scene, maxAniso, this.isSoftwareGl);
    this.env.applyTheme(this.timeOfDay, this.scene);

    // Build initial hero SUV
    const spec = CAR_SPECS[this.carId];
    const paint = spec.paints[this.paintIdx % spec.paints.length];
    this.playerRig = buildHeroSUV(this.carId, paint);
    this.playerRig.setNightLights(this.timeOfDay !== 'golden');
    this.scene.add(this.playerRig.root);

    // Shared coin & particle resources
    this.coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 16);
    this.coinGeo.rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      metalness: 0.85,
      roughness: 0.18,
    });
    this.particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    // Pre-warm shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.handleResizeBound);

    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.onWebGlLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.lastTs = performance.now();
    this.emitHud();
    this.tick(this.lastTs);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public setCar(carId: CarId, paintIdx: number): void {
    const sameCar = carId === this.carId;
    this.carId = carId;
    this.paintIdx = paintIdx;
    const spec = CAR_SPECS[carId];
    const paint = spec.paints[paintIdx % spec.paints.length];

    if (sameCar) {
      this.playerRig.setPaint(paint);
    } else {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = buildHeroSUV(carId, paint);
      this.playerRig.root.position.set(this.playerX, 0, 0);
      this.playerRig.setNightLights(this.timeOfDay !== 'golden');
      this.scene.add(this.playerRig.root);
    }
    this.emitHud();
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitHud();
  }

  public setTimeOfDay(theme: TimeOfDay): void {
    this.timeOfDay = theme;
    this.env.applyTheme(theme, this.scene);
    this.playerRig.setNightLights(theme !== 'golden');
    for (const r of this.rivals) {
      r.rig.setNightLights(theme !== 'golden');
    }
    this.emitHud();
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'close', 'hood'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    this.emitHud();
    return next;
  }

  public setInput(partial: Partial<ControlInput>): void {
    Object.assign(this.input, partial);
  }

  public honk(): void {
    this.audio.playHorn();
    // Playfully nudge traffic slightly away if directly ahead when honking
    for (const t of this.traffic) {
      if (t.z < -6 && t.z > -32 && Math.abs(t.x - this.playerX) < 1.8 && t.rig.kind !== 'truck') {
        const shiftDir = t.x >= 0 ? -1 : 1;
        t.x = THREE.MathUtils.clamp(t.x + shiftDir * 1.1, LANE_POSITIONS[0], LANE_POSITIONS[3]);
      }
    }
  }

  public startRun(): void {
    this.audio.unlock();
    this.clearDynamicEntities();

    this.phase = 'playing';
    this.playerX = LANE_POSITIONS[1];
    this.steerAngle = 0;
    this.speedMs = 12; // rolling start feels punchy
    this.distanceM = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.nearMisses = 0;
    this.nitro = 75;
    this.nitroActive = false;
    this.hp = this.maxHp;
    this.invulnTimer = 1.2;
    this.shakeTime = 0;
    this.elapsedSec = 0;
    this.timeLeftSec = 52;
    this.nextCheckpointM = CHECKPOINT_STEP_M;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.spawnTimer = 0.6;
    this.coinSpawnTimer = 0.9;
    this.playerRig.root.position.set(this.playerX, 0, 0);
    this.playerRig.root.visible = true;

    // Seed initial traffic & coins ahead so the expressway immediately feels alive
    for (let i = 0; i < 6; i++) {
      this.spawnTrafficAt(-55 - i * 42);
    }
    for (let i = 0; i < 6; i++) {
      this.spawnCoinWave(-42 - i * 32);
    }

    if (this.mode === 'online') {
      this.spawnRivals();
      this.showBanner('AI Lobby Started — Race to 5 km!', 'cyan', 2.4);
    } else if (this.mode === 'race') {
      this.showBanner('Checkpoint Race — Go!', 'lime', 2.2);
    } else {
      this.showBanner('Endless Traffic — Dodge & Collect!', 'gold', 2.2);
    }

    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.updateEngine(false, 0, false, false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTs = performance.now();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.clearDynamicEntities();
    this.phase = 'menu';
    this.env.setCheckpointArchZ(null);
    this.playerX = 0;
    this.steerAngle = 0;
    this.speedMs = 0;
    this.nitroActive = false;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.bodyGroup.rotation.set(0, 0, 0);
    this.playerRig.setNitro(false);
    this.playerRig.setBraking(false);
    this.audio.updateEngine(false, 0, false, false);
    this.emitHud();
  }

  public toggleMute(): boolean {
    const m = this.audio.toggleMute();
    this.emitHud();
    return m;
  }

  private clearDynamicEntities(): void {
    for (const t of this.traffic) {
      this.scene.remove(t.rig.root);
    }
    this.traffic = [];

    for (const r of this.rivals) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.rivals = [];

    for (const c of this.coins) {
      this.scene.remove(c.mesh);
    }
    this.coins = [];

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
    this.env.setCheckpointArchZ(null);
  }

  private spawnRivals(): void {
    const configs: Array<{ name: string; carId: CarId; paintIdx: number; lane: number; speedKmh: number; accent: string; startDist: number }> = [
      { name: 'KABIR', carId: 'gwagon', paintIdx: 1, lane: 0, speedKmh: 186, accent: '#38bdf8', startDist: 16 },
      { name: 'ROHAN', carId: 'scorpio', paintIdx: 2, lane: 2, speedKmh: 174, accent: '#f59e0b', startDist: 10 },
      { name: 'VIKRAM', carId: 'fortuner', paintIdx: 1, lane: 3, speedKmh: 164, accent: '#b5ff39', startDist: 5 },
    ];

    for (const cfg of configs) {
      const spec = CAR_SPECS[cfg.carId];
      const paint = spec.paints[cfg.paintIdx % spec.paints.length];
      const rig = buildHeroSUV(cfg.carId, paint, {
        plateOverride: `${cfg.name.slice(0, 2)} 0${cfg.lane + 1} AI`,
        nameTag: cfg.name,
        nameTagAccent: cfg.accent,
      });
      rig.setNightLights(this.timeOfDay !== 'golden');
      const x = LANE_POSITIONS[cfg.lane];
      rig.root.position.set(x, 0, -cfg.startDist);
      this.scene.add(rig.root);
      this.rivals.push({
        name: cfg.name,
        rig,
        lane: cfg.lane,
        targetLane: cfg.lane,
        x,
        distM: cfg.startDist,
        baseSpeedMs: cfg.speedKmh / 3.6,
        laneTimer: 2.5 + Math.random() * 2.5,
      });
    }
  }

  private spawnTrafficAt(zPos: number): void {
    // Always leave at least 1 lane clearly open
    const occupiedLanes = new Set<number>();
    for (const t of this.traffic) {
      if (Math.abs(t.z - zPos) < 22) {
        occupiedLanes.add(t.lane);
      }
    }
    if (occupiedLanes.size >= 3) return;

    const avail = [0, 1, 2, 3].filter((l) => !occupiedLanes.has(l));
    if (avail.length === 0) return;

    const lane = avail[Math.floor(Math.random() * avail.length)];
    const r = Math.random();
    const kind: TrafficRig['kind'] = r < 0.22 ? 'truck' : r < 0.48 ? 'suv' : r < 0.75 ? 'sedan' : 'hatch';
    const rig = buildTrafficVehicle(kind);
    const x = LANE_POSITIONS[lane];
    rig.root.position.set(x, 0, zPos);
    this.scene.add(rig.root);

    const speedKmh = kind === 'truck' ? 68 + Math.random() * 14 : 84 + Math.random() * 34;
    this.traffic.push({
      rig,
      x,
      z: zPos,
      lane,
      speedMs: speedKmh / 3.6,
      nearMissed: false,
      hitCooldown: 0,
    });
  }

  private spawnCoinWave(zStart: number): void {
    const lane = Math.floor(Math.random() * 4);
    const x = LANE_POSITIONS[lane];
    const count = 4;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      const z = zStart - i * 4.8;
      mesh.position.set(x, 1.05, z);
      this.scene.add(mesh);
      this.coins.push({ mesh, x, z, collected: false });
    }
  }

  private spawnBurst(x: number, y: number, z: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          2.5 + Math.random() * 5.5,
          (Math.random() - 0.5) * 6
        ),
        life: 0.45 + Math.random() * 0.2,
      });
    }
  }

  private showBanner(text: string, tone: 'gold' | 'lime' | 'red' | 'cyan', duration = 1.6): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private computeRacePosition(): number {
    if (this.mode !== 'online') return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (r.distM > this.distanceM) rank++;
    }
    return rank;
  }

  private emitHud(): void {
    const spec = CAR_SPECS[this.carId];
    const speedKmh = Math.max(0, this.speedMs * 3.6);
    const maxKmh = spec.topSpeedKmh + (this.nitroActive ? 46 : 0);
    const gearBreakpoints = [0, 38, 76, 118, 162, 204, 290];
    let gear = 1;
    for (let i = 1; i < gearBreakpoints.length - 1; i++) {
      if (speedKmh >= gearBreakpoints[i]) gear = i + 1;
    }
    const gMin = gearBreakpoints[gear - 1];
    const gMax = gearBreakpoints[gear];
    const rpmRatio = this.speedMs <= 0.5 ? 0.12 : THREE.MathUtils.clamp((speedKmh - gMin) / Math.max(1, gMax - gMin), 0.22, 0.98);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      carId: this.carId,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      speedKmh: Math.round(speedKmh),
      maxSpeedKmh: spec.topSpeedKmh,
      gear,
      rpmRatio,
      distanceM: Math.floor(this.distanceM),
      targetDistanceM: this.mode === 'traffic' ? 0 : RACE_TARGET_M,
      score: Math.floor(this.score),
      coins: this.coinsCollected,
      nearMisses: this.nearMisses,
      nitro: Math.round(this.nitro),
      nitroActive: this.nitroActive,
      hp: this.hp,
      maxHp: this.maxHp,
      elapsedSec: this.elapsedSec,
      timeLeftSec: Math.max(0, this.timeLeftSec),
      position: this.computeRacePosition(),
      totalRacers: this.mode === 'online' ? 4 : 1,
      steerAngle: this.steerAngle,
      wrongWay: false,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      muted: this.audio.isMuted(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync && gl.deleteSync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(ts: number): void {
    if (this.disposed) return;
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase === 'menu') {
      this.updateMenuShowcase(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    }

    // Update banner timer
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
      }
    }

    // Always render
    this.renderer.render(this.scene, this.camera);

    // Emit HUD at ~15 Hz to keep React ultra light
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.066) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame((nextTs) => this.tick(nextTs));
    }
  }

  private updateMenuShowcase(dt: number): void {
    this.menuOrbitTime += dt;
    const cruiseSpeedMs = 15;
    this.env.update(cruiseSpeedMs * dt);

    // Spin wheels smoothly
    for (const w of this.playerRig.wheelMeshes) {
      w.rotation.x -= (cruiseSpeedMs * dt) / 0.43;
    }

    // Gentle highway sway
    this.playerRig.root.position.set(Math.sin(this.menuOrbitTime * 0.45) * 0.55, 0, 0);
    this.playerRig.bodyGroup.rotation.z = Math.cos(this.menuOrbitTime * 0.45) * 0.012;

    // Dramatic 3/4 rear-side showcase camera showing the SUV clearly above bottom menu
    const angle = Math.sin(this.menuOrbitTime * 0.25) * 0.52 + 0.58;
    const radius = 8.4;
    _camTargetPos.set(Math.sin(angle) * radius, 2.75 + Math.sin(this.menuOrbitTime * 0.4) * 0.2, Math.cos(angle) * radius);
    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-3 * dt));
    _camLookAt.set(this.playerRig.root.position.x, 0.72, -0.4);
    this.camera.lookAt(_camLookAt);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
    this.camera.updateProjectionMatrix();
  }

  private updateGameplay(dt: number): void {
    const spec = CAR_SPECS[this.carId];
    this.elapsedSec += dt;

    // Read steering input (-1 left to +1 right)
    let targetSteer = 0;
    if (this.input.wheelSteer !== null) {
      targetSteer = this.input.wheelSteer;
    } else {
      if (this.input.left) targetSteer -= 1;
      if (this.input.right) targetSteer += 1;
    }
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, 11, dt);

    // Nitro logic
    const wantsNitro = this.input.nitro && this.nitro > 2 && this.speedMs > 10 && !this.input.brake;
    this.nitroActive = wantsNitro;
    if (wantsNitro) {
      this.nitro = Math.max(0, this.nitro - 28 * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + 3.2 * dt);
    }

    // Acceleration / Braking / Reverse physics
    const maxSpeedMs = (spec.topSpeedKmh + (this.nitroActive ? 48 : 0)) / 3.6;
    if (this.input.gas || this.nitroActive) {
      const accel = (this.nitroActive ? 29 : 19.5) * spec.accelRate;
      this.speedMs = Math.min(maxSpeedMs, this.speedMs + accel * dt);
    } else if (this.input.brake) {
      const decel = 30 * spec.braking;
      this.speedMs = Math.max(-12, this.speedMs - decel * dt);
    } else {
      // Natural engine drag rolling slowdown
      if (this.speedMs > 0) this.speedMs = Math.max(0, this.speedMs - 8.5 * dt);
      else if (this.speedMs < 0) this.speedMs = Math.min(0, this.speedMs + 10 * dt);
    }

    const forwardMove = this.speedMs * dt;
    this.distanceM += Math.max(0, forwardMove);
    this.score += Math.max(0, forwardMove) * (this.nitroActive ? 2 : 1);

    // Lateral steering (stronger when moving, clamped cleanly inside guardrails)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speedMs) / 14, 0.25, 1.15);
    const dirSign = this.speedMs >= -0.5 ? 1 : -1;
    this.playerX += this.steerAngle * 11.4 * spec.handling * speedFactor * dirSign * dt;
    const maxEdgeX = ROAD_WIDTH / 2 - 1.55;
    if (this.playerX < -maxEdgeX || this.playerX > maxEdgeX) {
      this.playerX = THREE.MathUtils.clamp(this.playerX, -maxEdgeX, maxEdgeX);
      // Slight scrape slowdown against guardrail
      this.speedMs *= 1 - 0.8 * dt;
    }

    // Suspension pitch & roll kinematics
    const targetRoll = -this.steerAngle * 0.065 * speedFactor;
    const targetPitch = this.input.brake ? 0.032 : this.nitroActive ? -0.042 : this.input.gas ? -0.018 : 0;
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 9, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 8, dt);

    // Apply transforms to hero SUV
    this.playerRig.root.position.set(this.playerX, 0, 0);
    this.playerRig.bodyGroup.rotation.z = this.bodyRoll;
    this.playerRig.bodyGroup.rotation.x = this.bodyPitch;
    this.playerRig.setBraking(this.input.brake);
    this.playerRig.setNitro(this.nitroActive);

    // Spin wheels & steer front wheel pivots
    for (const w of this.playerRig.wheelMeshes) {
      w.rotation.x -= forwardMove / 0.43;
    }
    for (const p of this.playerRig.frontWheelPivots) {
      p.rotation.y = -this.steerAngle * 0.34;
    }

    // Post-hit invulnerability blink
    if (this.invulnTimer > 0) {
      this.invulnTimer -= dt;
      this.playerRig.root.visible = Math.floor(this.invulnTimer * 14) % 2 === 0;
    } else {
      this.playerRig.root.visible = true;
    }

    // Scroll world
    this.env.update(forwardMove);

    // Update Race Mode checkpoint arch & timer
    if (this.mode === 'race' || this.mode === 'online') {
      const distToGoal = RACE_TARGET_M - this.distanceM;
      const distToCp = this.nextCheckpointM - this.distanceM;
      const showZ = this.mode === 'race' ? -Math.min(distToCp, distToGoal) : -distToGoal;
      this.env.setCheckpointArchZ(showZ > -220 && showZ < 30 ? showZ : null);

      if (this.mode === 'race') {
        this.timeLeftSec -= dt;
        if (this.distanceM >= this.nextCheckpointM && this.nextCheckpointM < RACE_TARGET_M) {
          this.nextCheckpointM += CHECKPOINT_STEP_M;
          this.timeLeftSec += 14;
          this.score += 300;
          this.nitro = Math.min(100, this.nitro + 25);
          this.audio.playCheckpoint();
          this.showBanner('Checkpoint +14s', 'lime', 1.8);
        }
        if (this.timeLeftSec <= 0) {
          this.finishRun('crashed');
          return;
        }
      }

      if (this.distanceM >= RACE_TARGET_M) {
        this.finishRun('finished');
        return;
      }
    } else {
      this.env.setCheckpointArchZ(null);
    }

    // Traffic spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.traffic.length < (this.mode === 'traffic' ? 11 : 7)) {
      this.spawnTrafficAt(-210 - Math.random() * 55);
      this.spawnTimer = (this.mode === 'traffic' ? 0.62 : 0.95) + Math.random() * 0.5;
    }

    // Update traffic & check collisions / near misses
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      const relZ = (this.speedMs - t.speedMs) * dt;
      t.z += relZ;
      t.rig.root.position.set(t.x, 0, t.z);
      for (const w of t.rig.wheelMeshes) {
        w.rotation.x -= (t.speedMs * dt) / 0.35;
      }
      if (t.hitCooldown > 0) t.hitCooldown -= dt;

      const tHalfW = t.rig.width * 0.45;
      const tHalfL = t.rig.length * 0.46;
      const dx = Math.abs(this.playerX - t.x);
      const dz = Math.abs(t.z);

      // Collision check
      if (dx < PLAYER_HALF_W + tHalfW && dz < PLAYER_HALF_L + tHalfL) {
        if (this.invulnTimer <= 0 && t.hitCooldown <= 0) {
          this.handleCollision(t);
          if (this.phase !== 'playing') return;
        }
      } else if (!t.nearMissed && t.z > 2.8 && t.z < 9 && dx < PLAYER_HALF_W + tHalfW + 1.35 && this.speedMs > 22) {
        // Exciting near-miss reward!
        t.nearMissed = true;
        this.nearMisses++;
        this.score += 60;
        this.nitro = Math.min(100, this.nitro + 12);
        this.audio.playNearMiss();
        this.showBanner('Near Miss +60', 'cyan', 1.1);
      }

      if (t.z > 32 || t.z < -300) {
        this.scene.remove(t.rig.root);
        this.traffic.splice(i, 1);
      }
    }

    // AI Rivals logic
    if (this.mode === 'online') {
      for (const r of this.rivals) {
        r.laneTimer -= dt;
        if (r.laneTimer <= 0) {
          r.targetLane = Math.floor(Math.random() * 4);
          r.laneTimer = 2.6 + Math.random() * 3.0;
        }
        const targetX = LANE_POSITIONS[r.targetLane];
        r.x = THREE.MathUtils.damp(r.x, targetX, 2.2, dt);

        // Gentle rubber-banding so AI lobby race stays exciting
        const gap = this.distanceM - r.distM;
        const speedBoost = THREE.MathUtils.clamp(gap * 0.08, -4, 6.5);
        const rSpeed = Math.max(24, r.baseSpeedMs + speedBoost);
        r.distM += rSpeed * dt;

        const relZ = this.distanceM - r.distM;
        r.rig.root.position.set(r.x, 0, relZ);
        r.rig.root.visible = relZ > -240 && relZ < 40;
        r.rig.bodyGroup.rotation.z = THREE.MathUtils.clamp((r.x - targetX) * 0.04, -0.05, 0.05);
        for (const w of r.rig.wheelMeshes) {
          w.rotation.x -= (rSpeed * dt) / 0.43;
        }
      }
    }

    // Coin spawning & collection
    this.coinSpawnTimer -= dt;
    if (this.coinSpawnTimer <= 0 && this.coins.length < 18) {
      this.spawnCoinWave(-180 - Math.random() * 50);
      this.coinSpawnTimer = 2.1 + Math.random() * 1.4;
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += forwardMove;
      c.mesh.position.z = c.z;
      c.mesh.rotation.y += 3.2 * dt;
      c.mesh.position.y = 1.05 + Math.sin(this.elapsedSec * 4 + i) * 0.14;

      if (!c.collected && Math.abs(c.z) < 2.6 && Math.abs(c.x - this.playerX) < 1.65) {
        c.collected = true;
        this.coinsCollected++;
        this.score += 25;
        this.nitro = Math.min(100, this.nitro + 6);
        this.audio.playCoin();
        this.spawnBurst(c.x, 1.1, c.z, 6);
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
        continue;
      }

      if (c.z > 22) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // Sparkle particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.01, p.life * 2.1));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Engine sound modulation
    const speedRatio = THREE.MathUtils.clamp((this.speedMs * 3.6) / spec.topSpeedKmh, 0, 1.2);
    this.audio.updateEngine(true, speedRatio, this.input.gas || this.nitroActive, this.nitroActive);

    // Dynamic chase camera choreography (damping, speed FOV widening, shake, banking)
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      shakeX = (Math.random() - 0.5) * this.shakeMag;
      shakeY = (Math.random() - 0.5) * this.shakeMag;
    }

    if (this.cameraMode === 'chase') {
      _camTargetPos.set(this.playerX * 0.88 + shakeX, 3.85 + shakeY, 9.2 + (this.nitroActive ? 0.9 : 0));
      _camLookAt.set(this.playerX * 0.94, 1.35, -18);
    } else if (this.cameraMode === 'close') {
      _camTargetPos.set(this.playerX * 0.94 + shakeX, 2.55 + shakeY, 6.2 + (this.nitroActive ? 0.6 : 0));
      _camLookAt.set(this.playerX * 0.98, 1.2, -16);
    } else {
      // Hood view
      _camTargetPos.set(this.playerX + shakeX * 0.4, 1.98 + shakeY * 0.4, -0.35);
      _camLookAt.set(this.playerX + this.steerAngle * 3.5, 1.65, -36);
    }

    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-10 * dt));
    _tmpVec.copy(_camLookAt);
    this.camera.lookAt(_tmpVec);
    this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, -this.steerAngle * 0.032, 6, dt);

    const targetFov = (this.cameraMode === 'hood' ? 66 : 56) + speedRatio * 14 + (this.nitroActive ? 9 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private handleCollision(t: TrafficEntity): void {
    t.hitCooldown = 0.8;
    this.shakeTime = 0.32;
    this.shakeMag = 0.72;
    this.audio.playCrash(1.0);
    this.spawnBurst(this.playerX, 1.2, -1.6, 12);

    // Push player slightly away from hit car
    const push = this.playerX >= t.x ? 1.15 : -1.15;
    this.playerX = THREE.MathUtils.clamp(this.playerX + push, -(ROAD_WIDTH / 2 - 1.6), ROAD_WIDTH / 2 - 1.6);

    if (this.mode === 'traffic') {
      this.hp -= 1;
      this.speedMs *= 0.45;
      this.invulnTimer = 1.6;
      if (this.hp <= 0) {
        this.finishRun('crashed');
        return;
      }
      this.showBanner(`Crash! ${this.hp} Shield Left`, 'red', 1.5);
    } else {
      // In Race/AI mode, bounce back and lose speed instead of ending instantly
      this.speedMs *= 0.48;
      this.invulnTimer = 1.1;
      this.showBanner('Impact!', 'red', 1.0);
    }
  }

  private finishRun(outcome: 'finished' | 'crashed'): void {
    this.phase = outcome;
    this.nitroActive = false;
    this.playerRig.setNitro(false);
    this.playerRig.setBraking(false);
    this.playerRig.root.visible = true;
    this.audio.updateEngine(false, 0, false, false);
    if (outcome === 'finished') {
      this.audio.playFinish();
    }
    this.emitHud();
    this.onRunEnd({
      phase: outcome,
      mode: this.mode,
      distanceM: Math.floor(this.distanceM),
      score: Math.floor(this.score),
      coins: this.coinsCollected,
      elapsedSec: this.elapsedSec,
      position: this.computeRacePosition(),
      nearMisses: this.nearMisses,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.clearDynamicEntities();
    this.playerRig.dispose();
    this.env.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
