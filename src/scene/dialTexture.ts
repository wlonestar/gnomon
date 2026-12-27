import * as THREE from 'three';

export interface CompassDialConfig {
  domeRadius: number;
  gnomonHeight: number;
}

/**
 * Generates a high-DPI architectural compass & shadow-ratio drafting plate texture.
 * UV convention for CircleGeometry rotated -PI/2 around X:
 *   top (-Y canvas) = North (-Z world), right (+X canvas) = East (+X world),
 *   bottom (+Y canvas) = South (+Z world), left (-X canvas) = West (-X world).
 */
export function createCompassDialTexture(config: CompassDialConfig): THREE.CanvasTexture {
  const size = 2048;
  const half = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for compass dial');
  }

  const pxPerUnit = (size * 0.48) / config.domeRadius;
  const outerR = config.domeRadius * pxPerUnit;

  // Warm archival vellum background
  const bgGrad = ctx.createRadialGradient(half, half, outerR * 0.05, half, half, outerR * 1.05);
  bgGrad.addColorStop(0, '#fbf8f1');
  bgGrad.addColorStop(0.76, '#f6f1e5');
  bgGrad.addColorStop(1, '#ece5d4');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural drafting square grid inside plate
  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, outerR * 0.96, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = 'rgba(48, 39, 28, 0.048)';
  ctx.lineWidth = 1.25;
  const gridStep = pxPerUnit * 1.0;
  for (let offset = -config.domeRadius; offset <= config.domeRadius; offset += 1) {
    const pos = half + offset * gridStep;
    ctx.beginPath();
    ctx.moveTo(pos, half - outerR);
    ctx.lineTo(pos, half + outerR);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(half - outerR, pos);
    ctx.lineTo(half + outerR, pos);
    ctx.stroke();
  }
  ctx.restore();

  // Concentric shadow-length ratio rings calibrated to gnomon height H
  const ratios = [0.5, 1.0, 2.0, 3.0, 4.0];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (const ratio of ratios) {
    const r = ratio * config.gnomonHeight * pxPerUnit;
    if (r >= outerR * 0.9) continue;

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.strokeStyle = ratio === 1.0 ? 'rgba(48, 39, 28, 0.24)' : 'rgba(48, 39, 28, 0.13)';
    ctx.lineWidth = ratio === 1.0 ? 2 : 1.3;
    if (ratio !== 1.0) {
      ctx.setLineDash([7, 7]);
    }
    ctx.stroke();
    ctx.restore();

    const labelAngle = (135 * Math.PI) / 180;
    const lx = half + (r + 8) * Math.sin(labelAngle);
    const ly = half - (r + 8) * Math.cos(labelAngle);
    ctx.fillStyle = 'rgba(72, 60, 45, 0.68)';
    ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`L/H=${ratio.toFixed(1)}`, lx + 4, ly);
  }

  // Radial azimuth spokes every 30 deg
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    const inner = isCardinal ? pxPerUnit * 0.45 : pxPerUnit * 1.4;
    const outer = outerR * (isCardinal ? 0.96 : 0.92);

    ctx.beginPath();
    ctx.moveTo(half + inner * Math.sin(rad), half - inner * Math.cos(rad));
    ctx.lineTo(half + outer * Math.sin(rad), half - outer * Math.cos(rad));
    ctx.strokeStyle = isCardinal ? 'rgba(42, 34, 24, 0.28)' : 'rgba(48, 39, 28, 0.095)';
    ctx.lineWidth = isCardinal ? 2.2 : 1.25;
    ctx.stroke();
  }

  // Outer graduated compass bezel rings
  ctx.beginPath();
  ctx.arc(half, half, outerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(38, 31, 23, 0.44)';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(half, half, outerR * 0.935, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(38, 31, 23, 0.18)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Azimuth degree ticks around bezel
  for (let deg = 0; deg < 360; deg += 2.5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMedium = deg % 15 === 0 && !isMajor;
    const isFive = deg % 5 === 0 && !isMajor && !isMedium;

    const tickLen = isMajor ? 40 : isMedium ? 28 : isFive ? 18 : 10;
    const rOuter = outerR;
    const rInner = outerR - tickLen;

    ctx.beginPath();
    ctx.moveTo(half + rInner * Math.sin(rad), half - rInner * Math.cos(rad));
    ctx.lineTo(half + rOuter * Math.sin(rad), half - rOuter * Math.cos(rad));
    ctx.strokeStyle = isMajor
      ? 'rgba(34, 27, 19, 0.65)'
      : isMedium
        ? 'rgba(34, 27, 19, 0.42)'
        : 'rgba(34, 27, 19, 0.22)';
    ctx.lineWidth = isMajor ? 2.8 : isMedium ? 2.0 : 1.3;
    ctx.stroke();

    if (isMajor && deg % 90 !== 0) {
      const rText = outerR - 66;
      const tx = half + rText * Math.sin(rad);
      const ty = half - rText * Math.cos(rad);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rad);
      ctx.fillStyle = 'rgba(58, 48, 36, 0.74)';
      ctx.font = '500 26px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Prominent Cardinal direction calligraphy + True North vermilion indicator
  const cardinals = [
    { deg: 0, zh: '北', en: 'N · 0°', accent: true },
    { deg: 90, zh: '东', en: 'E · 90°', accent: false },
    { deg: 180, zh: '南', en: 'S · 180°', accent: false },
    { deg: 270, zh: '西', en: 'W · 270°', accent: false },
  ];

  for (const item of cardinals) {
    const rad = (item.deg * Math.PI) / 180;
    const rLabel = outerR - 92;
    const lx = half + rLabel * Math.sin(rad);
    const ly = half - rLabel * Math.cos(rad);

    ctx.save();
    ctx.fillStyle = '#f5f0e3';
    ctx.beginPath();
    ctx.arc(lx, ly, 50, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = item.accent ? '#b84220' : '#2a2219';
    ctx.font = '700 44px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.zh, lx, ly - 10);

    ctx.fillStyle = item.accent ? 'rgba(184, 66, 32, 0.85)' : 'rgba(58, 48, 36, 0.72)';
    ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(item.en, lx, ly + 26);
    ctx.restore();
  }

  // Crisp North drafting pointer triangle at outer bezel
  ctx.save();
  ctx.fillStyle = '#b84220';
  ctx.beginPath();
  ctx.moveTo(half, half - outerR - 4);
  ctx.lineTo(half - 16, half - outerR + 30);
  ctx.lineTo(half + 16, half - outerR + 30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Origin crosshair
  ctx.strokeStyle = 'rgba(42, 34, 24, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(half - 24, half);
  ctx.lineTo(half + 24, half);
  ctx.moveTo(half, half - 24);
  ctx.lineTo(half, half + 24);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export interface LabelSpriteOptions {
  text: string;
  accentColor?: string;
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
  scale?: number;
}

/**
 * Draws a crisp architectural tag onto a fixed-resolution canvas (no WebGL texture resize artifacts)
 * with centered pill geometry so dynamic text updates cleanly at 60fps.
 */
const TAG_CANVAS_W = 420;
const TAG_CANVAS_H = 88;

function paintTagOnFixedCanvas(canvas: HTMLCanvasElement, options: LabelSpriteOptions): void {
  canvas.width = TAG_CANVAS_W;
  canvas.height = TAG_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const {
    text,
    accentColor = '#c44b24',
    textColor = '#231d16',
    bgColor = 'rgba(251, 247, 239, 0.94)',
    borderColor = 'rgba(48, 38, 25, 0.30)',
  } = options;

  ctx.clearRect(0, 0, TAG_CANVAS_W, TAG_CANVAS_H);

  ctx.font = '600 30px "JetBrains Mono", "Noto Sans SC", monospace';
  const textWidth = ctx.measureText(text).width;
  const pillW = Math.min(TAG_CANVAS_W - 12, Math.max(128, Math.ceil(textWidth + 64)));
  const pillH = 62;
  const x0 = Math.round((TAG_CANVAS_W - pillW) / 2);
  const y0 = Math.round((TAG_CANVAS_H - pillH) / 2);

  // Pill frame
  ctx.beginPath();
  ctx.roundRect(x0, y0, pillW, pillH, 6);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Semantic dot accent
  ctx.beginPath();
  ctx.arc(x0 + 22, TAG_CANVAS_H / 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  // Crisp tabular label
  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + 38, TAG_CANVAS_H / 2 + 1);
}

export interface DraftingSpriteHandle {
  sprite: THREE.Sprite;
  update: (next: Partial<LabelSpriteOptions>) => void;
  dispose: () => void;
}

export function createDraftingSprite(options: LabelSpriteOptions): DraftingSpriteHandle {
  const canvas = document.createElement('canvas');
  let current: LabelSpriteOptions = { ...options };
  let lastRenderedKey = '';

  paintTagOnFixedCanvas(canvas, current);
  lastRenderedKey = `${current.text}|${current.accentColor ?? ''}`;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  const scaleFactor = options.scale ?? 0.0095;
  sprite.scale.set(TAG_CANVAS_W * scaleFactor, TAG_CANVAS_H * scaleFactor, 1);
  sprite.renderOrder = 20;

  const update = (next: Partial<LabelSpriteOptions>) => {
    current = { ...current, ...next };
    const key = `${current.text}|${current.accentColor ?? ''}`;
    if (key === lastRenderedKey) return;
    lastRenderedKey = key;
    paintTagOnFixedCanvas(canvas, current);
    texture.needsUpdate = true;
    const sf = current.scale ?? 0.0095;
    sprite.scale.set(TAG_CANVAS_W * sf, TAG_CANVAS_H * sf, 1);
  };

  const dispose = () => {
    texture.dispose();
    material.dispose();
  };

  return { sprite, update, dispose };
}
