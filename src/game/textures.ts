import * as THREE from 'three';

/**
 * Generates high-detail 4-lane expressway asphalt texture with aggregate grain,
 * shoulder lines, red/white rumble kerbs, and subtle tire wear tracks.
 */
export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base dark weathered asphalt
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, width, height);

  // Subtle shoulder tone
  ctx.fillStyle = '#2f343d';
  ctx.fillRect(0, 0, 86, height);
  ctx.fillRect(width - 86, 0, 86, height);

  // Faint darkened tire tracks in each of the 4 lanes
  const laneStart = 86;
  const roadInner = width - 172;
  const laneW = roadInner / 4;
  ctx.fillStyle = 'rgba(12, 14, 18, 0.24)';
  for (let i = 0; i < 4; i++) {
    const cx = laneStart + laneW * (i + 0.5);
    ctx.fillRect(cx - laneW * 0.24, 0, laneW * 0.14, height);
    ctx.fillRect(cx + laneW * 0.1, 0, laneW * 0.14, height);
  }

  // Asphalt micro-aggregate grain
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const v = 26 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Red & white painted rumble kerbs along edges
  const kerbW = 28;
  const blockH = 64;
  for (let y = 0; y < height; y += blockH) {
    ctx.fillStyle = (y / blockH) % 2 === 0 ? '#d9dde3' : '#cf3838';
    ctx.fillRect(0, y, kerbW, blockH);
    ctx.fillRect(width - kerbW, y, kerbW, blockH);
  }

  // Crisp outer white solid shoulder lines
  ctx.fillStyle = '#e8ecf0';
  ctx.fillRect(82, 0, 12, height);
  ctx.fillRect(width - 94, 0, 12, height);

  // Center yellow double divider line (2 lanes each way vibe or fast/slow expressway)
  const midX = width / 2;
  ctx.fillStyle = '#f0b829';
  ctx.fillRect(midX - 11, 0, 7, height);
  ctx.fillRect(midX + 4, 0, 7, height);

  // Dashed white lane dividers between lanes 1-2 and 3-4
  ctx.fillStyle = '#dde2e8';
  const d1 = laneStart + laneW;
  const d3 = laneStart + laneW * 3;
  for (let y = 40; y < height; y += 170) {
    ctx.fillRect(d1 - 5, y, 10, 92);
    ctx.fillRect(d3 - 5, y, 10, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates warm dry grass / scrubland texture flanking the expressway.
 */
export function createGroundTexture(maxAnisotropy: number, baseHex: string, patchHex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 8 + Math.random() * 28;
    ctx.fillStyle = patchHex;
    ctx.globalAlpha = 0.08 + Math.random() * 0.14;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft radial contact shadow decal placed underneath vehicles to ground them.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Indian expressway green overhead directional signboard texture.
 */
export function createGantrySignTexture(line1: string, line2: string, maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d5c3a';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, width / 2, height * 0.38);

  ctx.fillStyle = '#f8d249';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(line2, width / 2, height * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * License plate canvas texture (classic white Indian private vehicle plate).
 */
export function createPlateTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, 256, 64);

  // Blue IND strip
  ctx.fillStyle = '#1b4fa3';
  ctx.fillRect(0, 0, 28, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IND', 14, 42);

  ctx.strokeStyle = '#11161d';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#0e1318';
  ctx.font = '700 28px "Chakra Petch", monospace';
  ctx.fillText(text, 142, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Floating rival nameplate badge for AI Rivals lobby mode.
 */
export function createNameTagTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(10, 16, 26, 0.85)';
  ctx.beginPath();
  ctx.roundRect(18, 10, 220, 44, 10);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sky dome vertical gradient texture for golden hour, dusk, and night.
 */
export function createSkyTexture(theme: 'golden' | 'dusk' | 'night'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (theme === 'golden') {
    grad.addColorStop(0.0, '#18365e');
    grad.addColorStop(0.32, '#416a91');
    grad.addColorStop(0.56, '#c77f56');
    grad.addColorStop(0.72, '#f2a866');
    grad.addColorStop(0.84, '#f8cc8f');
    grad.addColorStop(1.0, '#6c5a4e');
  } else if (theme === 'dusk') {
    grad.addColorStop(0.0, '#0d1630');
    grad.addColorStop(0.35, '#282f5c');
    grad.addColorStop(0.58, '#753f63');
    grad.addColorStop(0.74, '#cf6a52');
    grad.addColorStop(0.86, '#e58e5a');
    grad.addColorStop(1.0, '#2c2536');
  } else {
    grad.addColorStop(0.0, '#03060f');
    grad.addColorStop(0.45, '#091429');
    grad.addColorStop(0.72, '#13243f');
    grad.addColorStop(0.88, '#1a2f4d');
    grad.addColorStop(1.0, '#0b111c');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Simple tire tread radial wheel cap texture.
 */
export function createAlloyTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#171a20';
  ctx.fillRect(0, 0, size, size);

  // Brake disc glow
  ctx.fillStyle = '#5c626d';
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.fill();

  // Outer rim lip
  ctx.strokeStyle = '#cfd6de';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  // 6 muscular SUV spokes
  ctx.strokeStyle = '#dde4ec';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
    ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
    ctx.stroke();
  }

  // Center hub
  ctx.fillStyle = '#262b33';
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d0d7df';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
