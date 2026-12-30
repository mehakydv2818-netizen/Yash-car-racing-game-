import * as THREE from 'three';
import { CarId, CarPaint, CAR_SPECS } from './types';
import { createAlloyTexture, createContactShadowTexture, createNameTagTexture, createPlateTexture } from './textures';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  brakeMaterials: THREE.MeshStandardMaterial[];
  headlightBeams: THREE.Mesh[];
  nitroFlames: THREE.Mesh[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  setPaint: (paint: CarPaint) => void;
  setBraking: (on: boolean) => void;
  setNitro: (on: boolean) => void;
  setNightLights: (on: boolean) => void;
  dispose: () => void;
}

export interface TrafficRig {
  root: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  width: number;
  length: number;
  kind: 'sedan' | 'hatch' | 'truck' | 'suv';
}

let sharedAlloyTex: THREE.CanvasTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function getAlloyTex(): THREE.CanvasTexture {
  if (!sharedAlloyTex) sharedAlloyTex = createAlloyTexture();
  return sharedAlloyTex;
}

function getShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function buildWheel(radius: number, width: number, tireMat: THREE.Material, alloyMat: THREE.Material): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  const capGeo = new THREE.CircleGeometry(radius * 0.68, 20);
  const capL = new THREE.Mesh(capGeo, alloyMat);
  capL.rotation.y = -Math.PI / 2;
  capL.position.x = -width / 2 - 0.008;
  wheel.add(capL);

  const capR = new THREE.Mesh(capGeo, alloyMat);
  capR.rotation.y = Math.PI / 2;
  capR.position.x = width / 2 + 0.008;
  wheel.add(capR);

  return wheel;
}

function addShadowDecal(parent: THREE.Group, width: number, length: number): void {
  const mat = new THREE.MeshBasicMaterial({
    map: getShadowTex(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  parent.add(mesh);
}

/**
 * Builds a high-detail composite 3D hero SUV facing -Z (forward).
 */
export function buildHeroSUV(
  carId: CarId,
  paint: CarPaint,
  options?: { plateOverride?: string; nameTag?: string; nameTagAccent?: string }
): VehicleRig {
  const spec = CAR_SPECS[carId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paint.hex),
    metalness: paint.metalness,
    roughness: paint.roughness,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  const claddingMat = new THREE.MeshStandardMaterial({
    color: 0x171a20,
    roughness: 0.78,
    metalness: 0.1,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    metalness: 0.92,
    roughness: 0.16,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c141f,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15171b,
    roughness: 0.9,
    metalness: 0.05,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    map: getAlloyTex(),
    roughness: 0.3,
    metalness: 0.75,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff2cc,
    emissiveIntensity: 1.25,
    roughness: 0.12,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991616,
    emissive: 0xdc2626,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });

  const brakeMaterials: THREE.MeshStandardMaterial[] = [tailLightMat];
  const wheelMeshes: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const headlightBeams: THREE.Mesh[] = [];
  const nitroFlames: THREE.Mesh[] = [];

  // Shared silhouette dimensions by SUV model
  const dims =
    carId === 'fortuner'
      ? { w: 2.02, len: 4.82, wheelR: 0.43, wheelW: 0.31, trackX: 0.94, wbF: -1.44, wbR: 1.44, lowerH: 0.68, cabinH: 0.74, cabinL: 2.85, roofY: 1.88 }
      : carId === 'scorpio'
      ? { w: 2.04, len: 4.66, wheelR: 0.44, wheelW: 0.32, trackX: 0.95, wbF: -1.38, wbR: 1.38, lowerH: 0.76, cabinH: 0.82, cabinL: 3.12, roofY: 2.02 }
      : { w: 2.12, len: 4.74, wheelR: 0.45, wheelW: 0.34, trackX: 0.99, wbF: -1.42, wbR: 1.42, lowerH: 0.78, cabinH: 0.84, cabinL: 3.05, roofY: 2.07 };

  const baseY = dims.wheelR - 0.02;
  addShadowDecal(root, dims.w + 0.95, dims.len + 0.95);

  // Underbody skid chassis
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w - 0.14, 0.22, dims.len - 0.3),
    claddingMat
  );
  chassis.position.set(0, baseY + 0.05, 0);
  chassis.castShadow = true;
  bodyGroup.add(chassis);

  // Primary lower body shell
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w, dims.lowerH, dims.len),
    paintMaterial
  );
  lowerBody.position.set(0, baseY + dims.lowerH / 2 + 0.08, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // Lower cladding bumpers (front + rear)
  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.w + 0.06, 0.28, 0.24), claddingMat);
  fBumper.position.set(0, baseY + 0.2, -dims.len / 2 - 0.02);
  bodyGroup.add(fBumper);

  const rBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.w + 0.06, 0.3, 0.24), claddingMat);
  rBumper.position.set(0, baseY + 0.21, dims.len / 2 + 0.02);
  bodyGroup.add(rBumper);

  // Silver skid plate accent front & rear
  const rSkid = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.56, 0.13, 0.08), chromeMat);
  rSkid.position.set(0, baseY + 0.15, dims.len / 2 + 0.12);
  bodyGroup.add(rSkid);

  const fSkid = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.54, 0.13, 0.08), chromeMat);
  fSkid.position.set(0, baseY + 0.15, -dims.len / 2 - 0.12);
  bodyGroup.add(fSkid);

  // Side footsteps / running boards
  for (const sx of [-1, 1]) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.2), claddingMat);
    step.position.set(sx * (dims.w / 2 + 0.04), baseY + 0.02, 0);
    bodyGroup.add(step);

    const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 2.12), chromeMat);
    stepTrim.position.set(sx * (dims.w / 2 + 0.12), baseY + 0.03, 0);
    bodyGroup.add(stepTrim);
  }

  // Flared wheel arches
  const archW = carId === 'gwagon' ? 0.18 : 0.11;
  const archGeo = new THREE.BoxGeometry(archW, 0.2, dims.wheelR * 2.15);
  for (const sx of [-1, 1]) {
    for (const az of [dims.wbF, dims.wbR]) {
      const arch = new THREE.Mesh(archGeo, claddingMat);
      arch.position.set(sx * (dims.w / 2 + archW / 2 - 0.02), baseY + 0.28, az);
      bodyGroup.add(arch);
    }
  }

  // Cabin glasshouse & pillars
  const cabinZ = carId === 'fortuner' ? 0.42 : 0.48;
  const cabinTopW = carId === 'gwagon' ? dims.w - 0.1 : carId === 'scorpio' ? dims.w - 0.22 : dims.w - 0.28;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(cabinTopW, dims.cabinH, dims.cabinL),
    paintMaterial
  );
  cabin.position.set(0, baseY + dims.lowerH + dims.cabinH / 2 + 0.03, cabinZ);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  // Dark wraparound greenhouse glass band
  const glassBand = new THREE.Mesh(
    new THREE.BoxGeometry(cabinTopW + 0.03, dims.cabinH * 0.64, dims.cabinL - 0.18),
    glassMat
  );
  glassBand.position.set(0, baseY + dims.lowerH + dims.cabinH * 0.48, cabinZ);
  bodyGroup.add(glassBand);

  // Rear window glass (flush dark plane on rear tailgate)
  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(cabinTopW - 0.24, dims.cabinH * 0.54, 0.06),
    glassMat
  );
  rearGlass.position.set(0, baseY + dims.lowerH + dims.cabinH * 0.48, cabinZ + dims.cabinL / 2 + 0.01);
  bodyGroup.add(rearGlass);

  // Front windshield
  const frontGlass = new THREE.Mesh(
    new THREE.BoxGeometry(cabinTopW - 0.2, dims.cabinH * 0.66, 0.08),
    glassMat
  );
  frontGlass.position.set(0, baseY + dims.lowerH + dims.cabinH * 0.46, cabinZ - dims.cabinL / 2 - 0.02);
  frontGlass.rotation.x = carId === 'gwagon' ? 0.16 : 0.34;
  bodyGroup.add(frontGlass);

  // Sunroof accent
  const sunroof = new THREE.Mesh(new THREE.BoxGeometry(cabinTopW * 0.56, 0.03, 0.85), glassMat);
  sunroof.position.set(0, baseY + dims.lowerH + dims.cabinH + 0.035, cabinZ - 0.45);
  bodyGroup.add(sunroof);

  // Side mirrors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.16), paintMaterial);
    mirror.position.set(sx * (dims.w / 2 + 0.12), baseY + dims.lowerH + 0.18, cabinZ - dims.cabinL / 2 + 0.22);
    bodyGroup.add(mirror);
  }

  // Model-specific iconic styling details
  const plateTex = createPlateTexture(options?.plateOverride || spec.plate);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });

  if (carId === 'fortuner') {
    // Roof rails
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.15), chromeMat);
      rail.position.set(sx * (cabinTopW / 2 - 0.16), baseY + dims.lowerH + dims.cabinH + 0.07, cabinZ + 0.15);
      bodyGroup.add(rail);
    }
    // Rear spoiler
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(cabinTopW - 0.08, 0.1, 0.34), paintMaterial);
    spoiler.position.set(0, baseY + dims.lowerH + dims.cabinH + 0.03, cabinZ + dims.cabinL / 2 + 0.09);
    bodyGroup.add(spoiler);
    // Sleek wide LED tail lamps + chrome tailgate garnish
    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.09), tailLightMat);
      lamp.position.set(sx * 0.62, baseY + dims.lowerH - 0.08, dims.len / 2 + 0.02);
      bodyGroup.add(lamp);
    }
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.06), chromeMat);
    garnish.position.set(0, baseY + dims.lowerH - 0.08, dims.len / 2 + 0.03);
    bodyGroup.add(garnish);
    // Chrome front grille bars
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.06), claddingMat);
    grilleBg.position.set(0, baseY + dims.lowerH - 0.12, -dims.len / 2 - 0.02);
    bodyGroup.add(grilleBg);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.045, 0.08), chromeMat);
      bar.position.set(0, baseY + dims.lowerH - 0.22 + i * 0.1, -dims.len / 2 - 0.03);
      bodyGroup.add(bar);
    }
    // Swept headlights
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), headlightMat);
      hl.position.set(sx * 0.72, baseY + dims.lowerH - 0.04, -dims.len / 2 - 0.02);
      bodyGroup.add(hl);
    }
  } else if (carId === 'scorpio') {
    // Hood air scoop bulge
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.92), paintMaterial);
    scoop.position.set(0, baseY + dims.lowerH + 0.1, -1.32);
    bodyGroup.add(scoop);
    const scoopSlot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.06), claddingMat);
    scoopSlot.position.set(0, baseY + dims.lowerH + 0.11, -1.78);
    bodyGroup.add(scoopSlot);
    // Roof rack bars
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 2.35), claddingMat);
      rail.position.set(sx * (cabinTopW / 2 - 0.14), baseY + dims.lowerH + dims.cabinH + 0.08, cabinZ + 0.1);
      bodyGroup.add(rail);
    }
    // Iconic vertical twin tail lamp towers
    for (const sx of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.09), tailLightMat);
      tower.position.set(sx * (dims.w / 2 - 0.15), baseY + dims.lowerH + 0.15, dims.len / 2 + 0.02);
      bodyGroup.add(tower);
    }
    // Bold 6-slat chrome vertical grille
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.4, 0.06), claddingMat);
    grilleBg.position.set(0, baseY + dims.lowerH - 0.12, -dims.len / 2 - 0.02);
    bodyGroup.add(grilleBg);
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.09), chromeMat);
      slat.position.set(-0.45 + i * 0.18, baseY + dims.lowerH - 0.12, -dims.len / 2 - 0.03);
      bodyGroup.add(slat);
    }
    // Dual blocky headlights + amber indicator strips
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.08), headlightMat);
      hl.position.set(sx * 0.75, baseY + dims.lowerH - 0.08, -dims.len / 2 - 0.02);
      bodyGroup.add(hl);
    }
  } else {
    // G-Wagon iconic rear-mounted spare wheel cover
    const spareOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 24), chromeMat);
    spareOuter.rotation.x = Math.PI / 2;
    spareOuter.position.set(0, baseY + dims.lowerH + 0.08, dims.len / 2 + 0.16);
    spareOuter.castShadow = true;
    bodyGroup.add(spareOuter);
    const spareFace = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24), paintMaterial);
    spareFace.rotation.x = Math.PI / 2;
    spareFace.position.set(0, baseY + dims.lowerH + 0.08, dims.len / 2 + 0.16);
    bodyGroup.add(spareFace);
    // Crisp rectangular horizontal LED tail lamps
    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.09), tailLightMat);
      lamp.position.set(sx * 0.76, baseY + 0.46, dims.len / 2 + 0.03);
      bodyGroup.add(lamp);
    }
    // Twin side exhaust tips
    for (const sx of [-1, 1]) {
      for (const ez of [0.35, 0.62]) {
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), chromeMat);
        tip.rotation.z = Math.PI / 2;
        tip.position.set(sx * (dims.w / 2 + 0.08), baseY + 0.02, ez);
        bodyGroup.add(tip);
      }
    }
    // Iconic top-of-fender turn signal pods
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), amberMat);
      pod.position.set(sx * (dims.w / 2 - 0.18), baseY + dims.lowerH + 0.12, -dims.len / 2 + 0.32);
      bodyGroup.add(pod);
    }
    // Rooftop expedition rack
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 2.55), claddingMat);
      rail.position.set(sx * (cabinTopW / 2 - 0.12), baseY + dims.lowerH + dims.cabinH + 0.09, cabinZ);
      bodyGroup.add(rail);
    }
    for (let i = -2; i <= 2; i++) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(cabinTopW - 0.2, 0.05, 0.07), claddingMat);
      cross.position.set(0, baseY + dims.lowerH + dims.cabinH + 0.13, cabinZ + i * 0.56);
      bodyGroup.add(cross);
    }
    // Round halo headlights & rectangular chrome grille
    const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.07), claddingMat);
    grilleBg.position.set(0, baseY + dims.lowerH - 0.12, -dims.len / 2 - 0.02);
    bodyGroup.add(grilleBg);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.09), chromeMat);
      bar.position.set(0, baseY + dims.lowerH - 0.24 + i * 0.12, -dims.len / 2 - 0.03);
      bodyGroup.add(bar);
    }
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 18), headlightMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx * 0.78, baseY + dims.lowerH - 0.08, -dims.len / 2 - 0.03);
      bodyGroup.add(ring);
    }
  }

  // Rear & Front License Plates
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.17), plateMat);
  rPlate.position.set(0, baseY + 0.34, dims.len / 2 + 0.145);
  bodyGroup.add(rPlate);

  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.17), plateMat);
  fPlate.rotation.y = Math.PI;
  fPlate.position.set(0, baseY + 0.3, -dims.len / 2 - 0.145);
  bodyGroup.add(fPlate);

  // Build 4 grounded spinning wheels (front pair inside steering pivots)
  for (const sx of [-1, 1]) {
    const fPivot = new THREE.Group();
    fPivot.position.set(sx * dims.trackX, dims.wheelR, dims.wbF);
    const fWheel = buildWheel(dims.wheelR, dims.wheelW, tireMat, alloyMat);
    fPivot.add(fWheel);
    root.add(fPivot);
    frontWheelPivots.push(fPivot);
    wheelMeshes.push(fWheel);

    const rWheel = buildWheel(dims.wheelR, dims.wheelW, tireMat, alloyMat);
    rWheel.position.set(sx * dims.trackX, dims.wheelR, dims.wbR);
    root.add(rWheel);
    wheelMeshes.push(rWheel);
  }

  // Soft headlight ground projection beams for dusk/night
  const beamGeo = new THREE.PlaneGeometry(1.8, 16);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(sx * 0.72, 0.08, -dims.len / 2 - 8.2);
    beam.visible = false;
    root.add(beam);
    headlightBeams.push(beam);
  }

  // Exhaust Nitro Flame Cones
  const flameGeo = new THREE.ConeGeometry(0.14, 0.95, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const sx of [-0.55, 0.55]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, baseY + 0.14, dims.len / 2 + 0.55);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Optional floating AI rival nameplate
  if (options?.nameTag) {
    const tagTex = createNameTagTexture(options.nameTag, options.nameTagAccent || '#f59e0b');
    const spriteMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(0, dims.roofY + 0.95, 0);
    sprite.scale.set(2.4, 0.6, 1);
    root.add(sprite);
  }

  return {
    root,
    bodyGroup,
    wheelMeshes,
    frontWheelPivots,
    brakeMaterials,
    headlightBeams,
    nitroFlames,
    paintMaterial,
    setPaint(nextPaint: CarPaint) {
      paintMaterial.color.set(nextPaint.hex);
      paintMaterial.metalness = nextPaint.metalness;
      paintMaterial.roughness = nextPaint.roughness;
    },
    setBraking(on: boolean) {
      const intensity = on ? 3.2 : 0.85;
      for (const m of brakeMaterials) {
        m.emissiveIntensity = intensity;
      }
    },
    setNitro(on: boolean) {
      for (const f of nitroFlames) {
        f.visible = on;
        if (on) {
          const pulse = 0.85 + Math.random() * 0.55;
          f.scale.set(1, 1, pulse);
        }
      }
    },
    setNightLights(on: boolean) {
      for (const b of headlightBeams) {
        b.visible = on;
      }
      headlightMat.emissiveIntensity = on ? 2.8 : 1.15;
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

/**
 * Lightweight traffic vehicle builder for smooth high-density expressway traffic.
 */
const TRAFFIC_COLORS = [0xc0392b, 0x2563eb, 0xd97706, 0x0f766e, 0xe2e8f0, 0x4b5563, 0x7c3aed];

export function buildTrafficVehicle(kind: 'sedan' | 'hatch' | 'truck' | 'suv'): TrafficRig {
  const root = new THREE.Group();
  const wheelMeshes: THREE.Object3D[] = [];

  const bodyHex = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: kind === 'truck' ? 0.58 : 0.3,
    metalness: kind === 'truck' ? 0.15 : 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.15, metalness: 0.3 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
  const alloyMat = new THREE.MeshStandardMaterial({ map: getAlloyTex(), roughness: 0.4, metalness: 0.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.1 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xfff4c2, emissiveIntensity: 0.9 });

  let width = 1.85;
  let length = 4.2;

  if (kind === 'truck') {
    width = 2.38;
    length = 7.4;
    addShadowDecal(root, width + 0.9, length + 0.9);

    // Classic Indian highway painted cargo truck
    const cargoMat = new THREE.MeshStandardMaterial({
      color: Math.random() > 0.5 ? 0x155e75 : 0x9a3412,
      roughness: 0.72,
      metalness: 0.1,
    });
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(width, 2.35, 5.15), cargoMat);
    cargo.position.set(0, 1.85, 0.92);
    cargo.castShadow = true;
    root.add(cargo);

    // Yellow reflective highway warning band on rear doors
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.12, 0.24, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    stripe.position.set(0, 1.1, 3.5);
    root.add(stripe);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 1.9, 1.85), bodyMat);
    cab.position.set(0, 1.5, -2.6);
    cab.castShadow = true;
    root.add(cab);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(width - 0.34, 0.72, 0.08), glassMat);
    wind.position.set(0, 1.82, -3.52);
    root.add(wind);

    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), tailMat);
      tl.position.set(sx * 0.85, 0.78, 3.5);
      root.add(tl);
    }

    for (const sx of [-1, 1]) {
      for (const wz of [-2.4, 1.2, 2.45]) {
        const w = buildWheel(0.5, 0.34, tireMat, alloyMat);
        w.position.set(sx * 1.12, 0.5, wz);
        root.add(w);
        wheelMeshes.push(w);
      }
    }
  } else {
    const h = kind === 'suv' ? 1.8 : kind === 'sedan' ? 1.44 : 1.48;
    length = kind === 'suv' ? 4.45 : kind === 'sedan' ? 4.3 : 3.65;
    width = kind === 'suv' ? 1.94 : 1.8;
    const wr = kind === 'suv' ? 0.39 : 0.33;
    addShadowDecal(root, width + 0.7, length + 0.7);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(width, h * 0.5, length), bodyMat);
    lower.position.set(0, wr + h * 0.25, 0);
    lower.castShadow = true;
    root.add(lower);

    const cabinLen = kind === 'sedan' ? length * 0.52 : length * 0.66;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, h * 0.44, cabinLen), bodyMat);
    cabin.position.set(0, wr + h * 0.7, kind === 'sedan' ? 0.18 : 0.25);
    cabin.castShadow = true;
    root.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, h * 0.3, cabinLen - 0.16), glassMat);
    glass.position.set(0, wr + h * 0.7, kind === 'sedan' ? 0.18 : 0.25);
    root.add(glass);

    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailMat);
      tl.position.set(sx * (width * 0.34), wr + h * 0.34, length / 2 + 0.02);
      root.add(tl);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), headMat);
      hl.position.set(sx * (width * 0.34), wr + h * 0.32, -length / 2 - 0.02);
      root.add(hl);
    }

    for (const sx of [-1, 1]) {
      for (const wz of [-length * 0.31, length * 0.31]) {
        const w = buildWheel(wr, 0.25, tireMat, alloyMat);
        w.position.set(sx * (width / 2 - 0.06), wr, wz);
        root.add(w);
        wheelMeshes.push(w);
      }
    }
  }

  return { root, wheelMeshes, width, length, kind };
}
