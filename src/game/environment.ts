import * as THREE from 'three';
import { TimeOfDay } from './types';
import {
  createGantrySignTexture,
  createGroundTexture,
  createRoadTexture,
  createSkyTexture,
} from './textures';

export const ROAD_WIDTH = 16; // 4 lanes * 3.4m + shoulders
export const LANE_POSITIONS = [-5.1, -1.7, 1.7, 5.1]; // Left-to-right centers
export const SEGMENT_LENGTH = 40;
export const NUM_SEGMENTS = 10; // 400m visible expressway ahead

interface ThemePalette {
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  groundBase: string;
  groundPatch: string;
  hillColor: number;
  lampIntensity: number;
  sunDiscColor: number;
}

const PALETTES: Record<TimeOfDay, ThemePalette> = {
  golden: {
    fogColor: 0xe6a874,
    fogDensity: 0.0042,
    sunColor: 0xffd2a0,
    sunIntensity: 2.35,
    sunPos: [45, 36, -120],
    hemiSky: 0x8fb9e6,
    hemiGround: 0x705843,
    hemiIntensity: 1.05,
    groundBase: '#4c5938',
    groundPatch: '#6e6a3c',
    hillColor: 0x765c52,
    lampIntensity: 0.15,
    sunDiscColor: 0xffdf9e,
  },
  dusk: {
    fogColor: 0x7d4c66,
    fogDensity: 0.0048,
    sunColor: 0xff8b62,
    sunIntensity: 1.55,
    sunPos: [-50, 18, -140],
    hemiSky: 0x5c68a3,
    hemiGround: 0x3b2c36,
    hemiIntensity: 0.85,
    groundBase: '#2c362e',
    groundPatch: '#3f3d33',
    hillColor: 0x3d2e47,
    lampIntensity: 1.6,
    sunDiscColor: 0xff9f68,
  },
  night: {
    fogColor: 0x0b1526,
    fogDensity: 0.0052,
    sunColor: 0x9fbce8,
    sunIntensity: 0.85,
    sunPos: [30, 60, -100],
    hemiSky: 0x263f66,
    hemiGround: 0x101824,
    hemiIntensity: 0.72,
    groundBase: '#131d19',
    groundPatch: '#1c2621',
    hillColor: 0x0f1a2d,
    lampIntensity: 3.2,
    sunDiscColor: 0xdbeafe,
  },
};

const GANTRY_LABELS: Array<[string, string]> = [
  ['YAMUNA EXPRESSWAY', 'AGRA  142 KM  ·  NOIDA  24 KM'],
  ['DELHI - MUMBAI NE4', 'JAIPUR  198 KM  ·  FAST LANE'],
  ['MUMBAI - PUNE EXP', 'LONAVALA  38 KM  ·  EXIT 4'],
];

export class HighwayEnvironment {
  public readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private sunDisc: THREE.Mesh;
  private roadTex: THREE.CanvasTexture;
  private roadMesh: THREE.Mesh;
  private groundMesh: THREE.Mesh;
  private groundMat: THREE.MeshStandardMaterial;
  private hillMat: THREE.MeshStandardMaterial;
  private lampBulbMat: THREE.MeshStandardMaterial;
  private segments: THREE.Group[] = [];
  private checkpointArch: THREE.Group;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private roadScroll = 0;
  private maxAnisotropy: number;
  private theme: TimeOfDay = 'golden';

  constructor(scene: THREE.Scene, maxAnisotropy: number, isSoftwareGl: boolean) {
    this.maxAnisotropy = maxAnisotropy;

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(360, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyTexture('golden'),
      side: THREE.BackSide,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.skyMesh);

    // Distant solar/lunar glow disc
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(18, 24),
      new THREE.MeshBasicMaterial({ color: 0xffdf9e, fog: false })
    );
    this.sunDisc.position.set(45, 34, -310);
    scene.add(this.sunDisc);

    // Three-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x8fb9e6, 0x705843, 1.05);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd2a0, 2.35);
    this.sunLight.position.set(45, 36, -120);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 220;
      this.sunLight.shadow.camera.left = -28;
      this.sunLight.shadow.camera.right = 28;
      this.sunLight.shadow.camera.top = 45;
      this.sunLight.shadow.camera.bottom = -45;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x9bd0ff, 0.75);
    this.rimLight.position.set(-20, 18, 40);
    scene.add(this.rimLight);

    // Highway asphalt plane (endless UV scroll)
    this.roadTex = createRoadTexture(maxAnisotropy);
    this.roadTex.repeat.set(1, 22);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      roughness: 0.82,
      metalness: 0.08,
    });
    this.roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 420), roadMat);
    this.roadMesh.rotation.x = -Math.PI / 2;
    this.roadMesh.position.set(0, 0.0, -165);
    this.roadMesh.receiveShadow = true;
    this.group.add(this.roadMesh);

    // Surrounding ground terrain extending past fog horizon
    this.groundMat = new THREE.MeshStandardMaterial({
      map: createGroundTexture(maxAnisotropy, '#4c5938', '#6e6a3c'),
      roughness: 0.96,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(600, 480), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(0, -0.04, -170);
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);

    // Distant rolling hills flanking the expressway
    this.hillMat = new THREE.MeshStandardMaterial({ color: 0x765c52, roughness: 0.95 });
    const hillGeo = new THREE.ConeGeometry(42, 28, 7);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hill = new THREE.Mesh(hillGeo, this.hillMat);
      hill.position.set(
        side * (85 + (i % 4) * 32),
        10 + (i % 3) * 4,
        -i * 28 - 20
      );
      hill.scale.set(1.4 + (i % 3) * 0.4, 0.7 + (i % 2) * 0.5, 1.3);
      hill.rotation.y = i * 0.7;
      this.group.add(hill);
    }

    // Shared materials for scrolling roadside segments
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffd27a,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8f99a3, metalness: 0.75, roughness: 0.35 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x626b75, metalness: 0.5, roughness: 0.5 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.92 });
    const foliageMatA = new THREE.MeshStandardMaterial({ color: 0x325c31, roughness: 0.88 });
    const foliageMatB = new THREE.MeshStandardMaterial({ color: 0x416e35, roughness: 0.88 });

    // Create recyclable roadside highway segments
    for (let i = 0; i < NUM_SEGMENTS; i++) {
      const seg = new THREE.Group();
      seg.position.z = 20 - i * SEGMENT_LENGTH;

      // Steel W-beam guardrails on both shoulders
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, SEGMENT_LENGTH), steelMat);
        rail.position.set(sx * (ROAD_WIDTH / 2 + 0.45), 0.72, 0);
        seg.add(rail);

        for (let p = -15; p <= 15; p += 10) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), postMat);
          post.position.set(sx * (ROAD_WIDTH / 2 + 0.52), 0.4, p);
          seg.add(post);
        }

        // Twin streetlights per segment
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 7.6, 8), postMat);
        pole.position.set(sx * (ROAD_WIDTH / 2 + 1.45), 3.8, -10);
        seg.add(pole);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.14), postMat);
        arm.position.set(sx * (ROAD_WIDTH / 2 + 0.5), 7.55, -10);
        seg.add(arm);

        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.28), this.lampBulbMat);
        bulb.position.set(sx * (ROAD_WIDTH / 2 - 0.3), 7.45, -10);
        seg.add(bulb);

        // Multi-part roadside trees (neem/ashoka cluster silhouettes)
        const treeCount = 3;
        for (let t = 0; t < treeCount; t++) {
          const tz = -16 + t * 14 + ((i + t) % 2) * 3;
          const tx = sx * (ROAD_WIDTH / 2 + 5.5 + ((i * 3 + t * 5) % 9));
          const tree = new THREE.Group();
          const scale = 0.82 + ((i + t * 2) % 4) * 0.16;

          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 2.8, 7), trunkMat);
          trunk.position.y = 1.4;
          tree.add(trunk);

          const crownMat = (i + t) % 2 === 0 ? foliageMatA : foliageMatB;
          const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 0), crownMat);
          c1.position.set(0, 3.6, 0);
          c1.scale.set(1.15, 0.9, 1.05);
          tree.add(c1);

          const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2, 0), crownMat);
          c2.position.set(0.8 * sx, 3.1, 0.6);
          tree.add(c2);

          tree.position.set(tx, -0.05, tz);
          tree.scale.setScalar(scale);
          seg.add(tree);
        }
      }

      // Every 3rd segment gets a crisp green Indian expressway overhead gantry
      if (i % 3 === 1) {
        const gantry = new THREE.Group();
        const label = GANTRY_LABELS[Math.floor(i / 3) % GANTRY_LABELS.length];
        for (const sx of [-1, 1]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 7.6, 10), postMat);
          col.position.set(sx * (ROAD_WIDTH / 2 + 1.1), 3.8, 0);
          gantry.add(col);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.8, 0.45, 0.45), steelMat);
        beam.position.set(0, 7.4, 0);
        gantry.add(beam);

        const signTex = createGantrySignTexture(label[0], label[1], maxAnisotropy);
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 });
        const signBoard = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.25, 0.18), signMat);
        signBoard.position.set(0, 7.8, 0.25);
        gantry.add(signBoard);

        gantry.position.z = 6;
        seg.add(gantry);
      }

      this.segments.push(seg);
      this.group.add(seg);
    }

    // Glowing Checkpoint / Finish Arch (moved into place during Race mode)
    this.checkpointArch = new THREE.Group();
    const archPillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const archGlowMat = new THREE.MeshStandardMaterial({
      color: 0xb5ff39,
      emissive: 0xb5ff39,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.2, 0.65), archPillarMat);
      p.position.set(sx * (ROAD_WIDTH / 2 + 0.8), 4.1, 0);
      this.checkpointArch.add(p);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.6, 0.72), archGlowMat);
      strip.position.set(sx * (ROAD_WIDTH / 2 + 0.45), 4.0, 0);
      this.checkpointArch.add(strip);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.2, 1.15, 0.75), archGlowMat);
    topBar.position.set(0, 8.0, 0);
    this.checkpointArch.add(topBar);
    this.checkpointArch.visible = false;
    this.group.add(this.checkpointArch);

    scene.add(this.group);
    this.applyTheme('golden', scene);
  }

  public applyTheme(theme: TimeOfDay, scene: THREE.Scene): void {
    this.theme = theme;
    const p = PALETTES[theme];

    const skyMat = this.skyMesh.material as THREE.MeshBasicMaterial;
    skyMat.map?.dispose();
    skyMat.map = createSkyTexture(theme);
    skyMat.needsUpdate = true;

    (this.sunDisc.material as THREE.MeshBasicMaterial).color.setHex(p.sunDiscColor);
    this.sunDisc.position.set(p.sunPos[0] * 1.4, p.sunPos[1] * 0.9, -310);

    scene.background = new THREE.Color(p.fogColor);
    scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.groundMat.map?.dispose();
    this.groundMat.map = createGroundTexture(this.maxAnisotropy, p.groundBase, p.groundPatch);
    this.groundMat.needsUpdate = true;

    this.hillMat.color.setHex(p.hillColor);
    this.lampBulbMat.emissiveIntensity = p.lampIntensity;
  }

  public getTheme(): TimeOfDay {
    return this.theme;
  }

  public setCheckpointArchZ(z: number | null): void {
    if (z === null) {
      this.checkpointArch.visible = false;
      return;
    }
    this.checkpointArch.visible = true;
    this.checkpointArch.position.z = z;
  }

  public update(deltaMoveZ: number): void {
    // Scroll road asphalt UV texture seamlessly
    this.roadScroll += deltaMoveZ;
    this.roadTex.offset.y = (this.roadScroll * 0.052) % 1;
    if (this.groundMat.map) {
      this.groundMat.map.offset.y = (this.roadScroll * 0.032) % 1;
    }

    // Recycle roadside segments when behind camera
    const wrapZ = 42;
    const span = NUM_SEGMENTS * SEGMENT_LENGTH;
    for (const seg of this.segments) {
      seg.position.z += deltaMoveZ;
      if (seg.position.z > wrapZ) {
        seg.position.z -= span;
      } else if (seg.position.z < wrapZ - span) {
        seg.position.z += span;
      }
    }
  }

  public dispose(): void {
    this.roadTex.dispose();
    this.groundMat.map?.dispose();
    (this.skyMesh.material as THREE.MeshBasicMaterial).map?.dispose();
  }
}
