import * as THREE from 'three';

const CANVAS_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';

export interface CompassDialConfig {
  domeRadius: number;
  gnomonHeight: number;
}

export interface CompassDialHandle {
  texture: THREE.CanvasTexture;
  redraw: () => void;
}

function paintCompassDialCanvas(canvas: HTMLCanvasElement, config: CompassDialConfig): void {
  const size = 2048;
  const half = size / 2;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pxPerUnit = (size * 0.48) / config.domeRadius;
  const outerR = config.domeRadius * pxPerUnit;

  // Pearlescent optical-alabaster ceramic dial surface
  const bgGrad = ctx.createRadialGradient(half, half, outerR * 0.04, half, half, outerR * 1.05);
  bgGrad.addColorStop(0, '#ffffff');
  bgGrad.addColorStop(0.72, '#f4f8fd');
  bgGrad.addColorStop(1, '#e6eef8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine architectural coordinate grid inside plate
  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, outerR * 0.96, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = 'rgba(28, 44, 68, 0.045)';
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
    ctx.strokeStyle = ratio === 1.0 ? 'rgba(28, 44, 68, 0.22)' : 'rgba(28, 44, 68, 0.11)';
    ctx.lineWidth = ratio === 1.0 ? 2 : 1.3;
    if (ratio !== 1.0) {
      ctx.setLineDash([7, 7]);
    }
    ctx.stroke();
    ctx.restore();

    const labelAngle = (135 * Math.PI) / 180;
    const lx = half + (r + 8) * Math.sin(labelAngle);
    const ly = half - (r + 8) * Math.cos(labelAngle);
    ctx.fillStyle = 'rgba(54, 70, 96, 0.62)';
    ctx.font = `500 22px ${CANVAS_FONT_FAMILY}`;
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
    ctx.strokeStyle = isCardinal ? 'rgba(28, 44, 68, 0.24)' : 'rgba(28, 44, 68, 0.085)';
    ctx.lineWidth = isCardinal ? 2.1 : 1.25;
    ctx.stroke();
  }

  // Outer graduated compass bezel rings
  ctx.beginPath();
  ctx.arc(half, half, outerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(28, 44, 68, 0.34)';
  ctx.lineWidth = 3.0;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(half, half, outerR * 0.935, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(28, 44, 68, 0.14)';
  ctx.lineWidth = 1.5;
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
      ? 'rgba(24, 38, 60, 0.58)'
      : isMedium
        ? 'rgba(24, 38, 60, 0.36)'
        : 'rgba(24, 38, 60, 0.18)';
    ctx.lineWidth = isMajor ? 2.6 : isMedium ? 1.9 : 1.2;
    ctx.stroke();

    if (isMajor && deg % 90 !== 0) {
      const rText = outerR - 66;
      const tx = half + rText * Math.sin(rad);
      const ty = half - rText * Math.cos(rad);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rad);
      ctx.fillStyle = 'rgba(42, 58, 82, 0.72)';
      ctx.font = `500 26px ${CANVAS_FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Cardinal direction indicators + Apple solar vermilion True North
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
    ctx.fillStyle = '#f2f6fc';
    ctx.beginPath();
    ctx.arc(lx, ly, 50, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = item.accent ? '#df4b1e' : '#1b2638';
    ctx.font = `600 42px ${CANVAS_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.zh, lx, ly - 10);

    ctx.fillStyle = item.accent ? 'rgba(223, 75, 30, 0.85)' : 'rgba(54, 70, 96, 0.72)';
    ctx.font = `600 20px ${CANVAS_FONT_FAMILY}`;
    ctx.fillText(item.en, lx, ly + 26);
    ctx.restore();
  }

  // Crisp North pointer triangle at outer bezel
  ctx.save();
  ctx.fillStyle = '#df4b1e';
  ctx.beginPath();
  ctx.moveTo(half, half - outerR - 4);
  ctx.lineTo(half - 16, half - outerR + 30);
  ctx.lineTo(half + 16, half - outerR + 30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Origin crosshair
  ctx.strokeStyle = 'rgba(28, 44, 68, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(half - 24, half);
  ctx.lineTo(half + 24, half);
  ctx.moveTo(half, half - 24);
  ctx.lineTo(half, half + 24);
  ctx.stroke();
}

/**
 * Generates a high-DPI optical-ceramic compass & shadow-ratio plate texture
 * with a `redraw()` method so it can repaint cleanly once web fonts finish loading.
 */
export function createCompassDialTexture(config: CompassDialConfig): CompassDialHandle {
  const canvas = document.createElement('canvas');
  paintCompassDialCanvas(canvas, config);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return {
    texture,
    redraw() {
      paintCompassDialCanvas(canvas, config);
      texture.needsUpdate = true;
    },
  };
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
 * Draws a crisp HiDPI spatial Liquid Glass pill onto a fixed-resolution canvas
 * so dynamic text updates cleanly at 60fps with zero WebGL texture reallocation.
 */
const TAG_CANVAS_W = 512;
const TAG_CANVAS_H = 108;

function paintTagOnFixedCanvas(canvas: HTMLCanvasElement, options: LabelSpriteOptions): void {
  canvas.width = TAG_CANVAS_W;
  canvas.height = TAG_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const {
    text,
    accentColor = '#df4b1e',
    textColor = '#182232',
    bgColor = 'rgba(255, 255, 255, 0.86)',
    borderColor = 'rgba(255, 255, 255, 0.96)',
  } = options;

  ctx.clearRect(0, 0, TAG_CANVAS_W, TAG_CANVAS_H);

  ctx.font = `600 35px ${CANVAS_FONT_FAMILY}`;
  const textWidth = ctx.measureText(text).width;
  const pillW = Math.min(TAG_CANVAS_W - 22, Math.max(156, Math.ceil(textWidth + 80)));
  const pillH = 72;
  const pillR = pillH / 2;
  const x0 = Math.round((TAG_CANVAS_W - pillW) / 2);
  const y0 = Math.round((TAG_CANVAS_H - pillH) / 2);

  // Soft spatial drop shadow under frosted glass capsule
  ctx.save();
  ctx.shadowColor = 'rgba(24, 42, 72, 0.16)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, pillW, pillH, pillR);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.restore();

  // Subtle top-specular gradient inside the capsule
  const sheen = ctx.createLinearGradient(0, y0, 0, y0 + pillH);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  sheen.addColorStop(1, 'rgba(218, 232, 248, 0.22)');
  ctx.beginPath();
  ctx.roundRect(x0, y0, pillW, pillH, pillR);
  ctx.fillStyle = sheen;
  ctx.fill();

  // Luminous specular glass rim
  ctx.beginPath();
  ctx.roundRect(x0 + 1.5, y0 + 1.5, pillW - 3, pillH - 3, pillR - 1.5);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Semantic dot accent
  ctx.beginPath();
  ctx.arc(x0 + 31, TAG_CANVAS_H / 2, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  // Crisp unified label
  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + 50, TAG_CANVAS_H / 2 + 1);
}

export interface DraftingSpriteHandle {
  sprite: THREE.Sprite;
  update: (next: Partial<LabelSpriteOptions>) => void;
  redraw: () => void;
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
  // Keep physical world size identical to previous 420x88 sprites while increasing pixel density
  const scaleFactor = (options.scale ?? 0.0095) * (420 / TAG_CANVAS_W);
  sprite.scale.set(TAG_CANVAS_W * scaleFactor, TAG_CANVAS_H * scaleFactor, 1);
  sprite.renderOrder = 20;

  const redraw = () => {
    paintTagOnFixedCanvas(canvas, current);
    texture.needsUpdate = true;
  };

  const update = (next: Partial<LabelSpriteOptions>) => {
    current = { ...current, ...next };
    const key = `${current.text}|${current.accentColor ?? ''}`;
    if (key === lastRenderedKey) return;
    lastRenderedKey = key;
    paintTagOnFixedCanvas(canvas, current);
    texture.needsUpdate = true;
    const sf = (current.scale ?? 0.0095) * (420 / TAG_CANVAS_W);
    sprite.scale.set(TAG_CANVAS_W * sf, TAG_CANVAS_H * sf, 1);
  };

  const dispose = () => {
    texture.dispose();
    material.dispose();
  };

  return { sprite, update, redraw, dispose };
}
