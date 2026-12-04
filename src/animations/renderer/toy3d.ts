import { hexToRgb, rgbToHex, shadeColor, tintColor } from './visualResolve';

export type MaterialFinish =
  | 'vinyl_skin'
  | 'gloss_hair'
  | 'matte_cloth'
  | 'satin_jacket'
  | 'brushed_metal'
  | 'leather'
  | 'crystal_energy';

export interface VolumeBounds {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

/** Soft pigment-tinted edge rather than flat thick black comic ink. */
export function softEdgeColor(baseHex: string, darken = 0.54, alpha = 0.62): string {
  return hexWithAlpha(shadeColor(baseHex, darken), alpha);
}

export function createVolumeGradient(
  ctx: CanvasRenderingContext2D,
  bounds: VolumeBounds,
  baseHex: string,
  finish: MaterialFinish
): CanvasGradient {
  const { cx, cy, rx, ry } = bounds;
  const rOuter = Math.max(1, Math.max(rx, ry) * 1.18);
  // Studio front-top-right key light (oriented toward opponent)
  const lx = cx + rx * 0.28;
  const ly = cy - ry * 0.34;
  const grad = ctx.createRadialGradient(lx, ly, rOuter * 0.05, cx - rx * 0.08, cy + ry * 0.08, rOuter);

  switch (finish) {
    case 'vinyl_skin': {
      const spec = tintColor(baseHex, 0.34);
      const mid = baseHex;
      const core = mixHex(shadeColor(baseHex, 0.16), '#b87664', 0.18);
      const bounce = mixHex(tintColor(baseHex, 0.08), '#ffd8c8', 0.25);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.32, mid);
      grad.addColorStop(0.76, core);
      grad.addColorStop(1, bounce);
      return grad;
    }
    case 'gloss_hair': {
      const spec = tintColor(baseHex, 0.56);
      const lit = tintColor(baseHex, 0.24);
      const core = shadeColor(baseHex, 0.34);
      const deep = shadeColor(baseHex, 0.52);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.24, lit);
      grad.addColorStop(0.58, baseHex);
      grad.addColorStop(0.88, core);
      grad.addColorStop(1, deep);
      return grad;
    }
    case 'brushed_metal': {
      const spec = tintColor(baseHex, 0.78);
      const lit = tintColor(baseHex, 0.32);
      const darkRefl = shadeColor(baseHex, 0.44);
      const rim = tintColor(baseHex, 0.22);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.2, lit);
      grad.addColorStop(0.52, baseHex);
      grad.addColorStop(0.82, darkRefl);
      grad.addColorStop(1, rim);
      return grad;
    }
    case 'satin_jacket': {
      const spec = tintColor(baseHex, 0.42);
      const lit = tintColor(baseHex, 0.15);
      const core = shadeColor(baseHex, 0.28);
      const rim = shadeColor(baseHex, 0.4);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.28, lit);
      grad.addColorStop(0.64, baseHex);
      grad.addColorStop(0.9, core);
      grad.addColorStop(1, rim);
      return grad;
    }
    case 'leather': {
      const spec = tintColor(baseHex, 0.36);
      const core = shadeColor(baseHex, 0.36);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.3, baseHex);
      grad.addColorStop(0.85, core);
      grad.addColorStop(1, shadeColor(baseHex, 0.48));
      return grad;
    }
    case 'crystal_energy': {
      const spec = '#ffffff';
      const lit = tintColor(baseHex, 0.48);
      const deep = shadeColor(baseHex, 0.25);
      grad.addColorStop(0, spec);
      grad.addColorStop(0.22, lit);
      grad.addColorStop(0.66, baseHex);
      grad.addColorStop(1, deep);
      return grad;
    }
    case 'matte_cloth':
    default: {
      const lit = tintColor(baseHex, 0.22);
      const core = shadeColor(baseHex, 0.26);
      const deep = shadeColor(baseHex, 0.38);
      grad.addColorStop(0, lit);
      grad.addColorStop(0.42, baseHex);
      grad.addColorStop(0.84, core);
      grad.addColorStop(1, deep);
      return grad;
    }
  }
}

export function fill3DVolumePath(
  ctx: CanvasRenderingContext2D,
  buildPath: () => void,
  bounds: VolumeBounds,
  baseHex: string,
  finish: MaterialFinish,
  lw: number,
  edgeAlpha = 0.56
): void {
  buildPath();
  ctx.fillStyle = createVolumeGradient(ctx, bounds, baseHex, finish);
  ctx.fill();

  // Subtle studio rim-light inside upper-right contour + crisp soft-AO edge
  ctx.save();
  buildPath();
  ctx.clip();

  if (finish === 'satin_jacket' || finish === 'brushed_metal' || finish === 'gloss_hair' || finish === 'crystal_energy') {
    const specAlpha = finish === 'brushed_metal' ? 0.38 : finish === 'crystal_energy' ? 0.48 : 0.24;
    const specGrad = ctx.createLinearGradient(
      bounds.cx + bounds.rx * 0.9,
      bounds.cy - bounds.ry * 0.95,
      bounds.cx - bounds.rx * 0.65,
      bounds.cy + bounds.ry * 0.65
    );
    specGrad.addColorStop(0, `rgba(255,255,255,${specAlpha})`);
    specGrad.addColorStop(0.32, `rgba(255,255,255,${(specAlpha * 0.3).toFixed(3)})`);
    specGrad.addColorStop(0.65, 'rgba(255,255,255,0)');
    specGrad.addColorStop(1, 'rgba(10,8,20,0.16)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(
      bounds.cx - bounds.rx * 1.4,
      bounds.cy - bounds.ry * 1.4,
      bounds.rx * 2.8,
      bounds.ry * 2.8
    );
  }
  ctx.restore();

  if (edgeAlpha > 0) {
    buildPath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.9, lw * 0.52);
    ctx.strokeStyle = softEdgeColor(baseHex, 0.55, edgeAlpha);
    ctx.stroke();
  }
}

export function drawCreviceAO(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
  alpha = 0.24,
  tintHex = '#140c1e'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const grad = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.1, 0, 0, Math.max(rx, ry));
  grad.addColorStop(0, hexWithAlpha(tintHex, alpha));
  grad.addColorStop(0.65, hexWithAlpha(tintHex, alpha * 0.42));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function fill3DCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  baseHex: string,
  finish: MaterialFinish,
  lw: number,
  bulge = 1.08
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (x1 + x2) * 0.5;
  const midY = (y1 + y2) * 0.5;
  const rMid = (r1 + r2) * 0.5 * bulge;

  const buildLimb = () => {
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.quadraticCurveTo(midX + nx * rMid, midY + ny * rMid, x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.quadraticCurveTo(midX - nx * rMid, midY - ny * rMid, x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    ctx.closePath();
  };

  buildLimb();
  // Cylindrical cross-light perpendicular to bone axis (lit side on +n)
  const cross = ctx.createLinearGradient(
    midX + nx * rMid * 1.15,
    midY + ny * rMid * 1.15,
    midX - nx * rMid * 1.15,
    midY - ny * rMid * 1.15
  );
  const specTint = finish === 'brushed_metal' ? 0.62 : finish === 'satin_jacket' || finish === 'leather' ? 0.36 : 0.25;
  const shadowShade = finish === 'vinyl_skin' ? 0.24 : 0.38;
  cross.addColorStop(0, tintColor(baseHex, specTint * 0.72));
  cross.addColorStop(0.24, tintColor(baseHex, specTint));
  cross.addColorStop(0.54, baseHex);
  cross.addColorStop(0.86, shadeColor(baseHex, shadowShade));
  cross.addColorStop(1, shadeColor(baseHex, shadowShade * 0.72));
  ctx.fillStyle = cross;
  ctx.fill();

  buildLimb();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.85, lw * 0.46);
  ctx.strokeStyle = softEdgeColor(baseHex, 0.54, 0.52);
  ctx.stroke();
}

export function drawGlossySpecularHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  alpha = 0.42
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
  grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(255,255,255,${(alpha * 0.35).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
