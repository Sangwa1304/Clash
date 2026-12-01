import * as THREE from 'three';
import { AnimationState, FighterConfig } from '../core/types';
import {
  ANIM_ORDER,
  ANIM_TRACKS,
  ChibiPose,
  GRID_COLS,
  GRID_ROWS,
  getPoseForFrame,
} from './chibiPose';

const OUTLINE = '#0e0a16';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function shadeColor(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = 1 - amount;
  return rgbToHex(r * f, g * f, b * f);
}

function tintColor(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
}

function drawDojoCrest(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  cx: number,
  cy: number,
  r: number,
  lw: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fffbeb';
  ctx.fill();
  ctx.lineWidth = lw * 0.72;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.fillStyle = OUTLINE;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw * 0.55;

  switch (fighter.id) {
    case 'kaito': {
      // Flame kanji-inspired mark
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.65);
      ctx.quadraticCurveTo(r * 0.52, -r * 0.1, 0, r * 0.62);
      ctx.quadraticCurveTo(-r * 0.52, -r * 0.1, 0, -r * 0.65);
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ryuzen': {
      // Lightning bolt crest
      ctx.beginPath();
      ctx.moveTo(r * 0.18, -r * 0.64);
      ctx.lineTo(-r * 0.34, r * 0.04);
      ctx.lineTo(r * 0.04, r * 0.04);
      ctx.lineTo(-r * 0.18, r * 0.64);
      ctx.lineTo(r * 0.36, -r * 0.06);
      ctx.lineTo(-r * 0.04, -r * 0.06);
      ctx.closePath();
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      break;
    }
    case 'akuma': {
      // Abyssal crescent seal
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.2, -r * 0.12, r * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      break;
    }
    case 'hikari': {
      // 4-point solar star
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r * 0.64 : r * 0.24;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      break;
    }
    case 'kaze': {
      // Twin wind swirl
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0.2, Math.PI * 1.45);
      ctx.strokeStyle = fighter.palette.primary;
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      break;
    }
    case 'yuki': {
      // Frost hexagon
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.54;
        const py = Math.sin(a) * r * 0.54;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      break;
    }
    case 'tekko': {
      // Steel anvil bar
      ctx.fillStyle = fighter.palette.primary;
      ctx.fillRect(-r * 0.52, -r * 0.28, r * 1.04, r * 0.24);
      ctx.fillRect(-r * 0.28, -r * 0.04, r * 0.56, r * 0.42);
      break;
    }
    case 'shiori': {
      // Twin spirit diamond
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.58);
      ctx.lineTo(r * 0.42, 0);
      ctx.lineTo(0, r * 0.58);
      ctx.lineTo(-r * 0.42, 0);
      ctx.closePath();
      ctx.fillStyle = fighter.palette.primary;
      ctx.fill();
      break;
    }
    default: {
      // Universe / element signature chest emblem for all anime & manga fighters
      const uni = fighter.universe ?? 'original';
      if (uni === 'dragon_ball') {
        // Star emblem inside warm crest
        ctx.fillStyle = fighter.palette.secondary;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI * 0.5;
          const rad = i % 2 === 0 ? r * 0.62 : r * 0.28;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (uni === 'naruto') {
        // Shinobi swirl / Sharingan ring
        ctx.strokeStyle = fighter.palette.primary;
        ctx.lineWidth = lw * 0.72;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.48, 0, Math.PI * 1.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = fighter.palette.accent;
        ctx.fill();
      } else if (uni === 'one_piece') {
        // Crossed pirate emblem
        ctx.strokeStyle = fighter.palette.primary;
        ctx.lineWidth = lw * 0.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -r * 0.45);
        ctx.lineTo(r * 0.45, r * 0.45);
        ctx.moveTo(r * 0.45, -r * 0.45);
        ctx.lineTo(-r * 0.45, r * 0.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = fighter.palette.secondary;
        ctx.fill();
      } else {
        // Heroic geometric crest colored by fighter accent
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.62);
        ctx.lineTo(r * 0.5, 0);
        ctx.lineTo(0, r * 0.62);
        ctx.lineTo(-r * 0.5, 0);
        ctx.closePath();
        ctx.fillStyle = fighter.palette.primary;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

function drawKungFuShoe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shinAngle: number,
  u: number,
  lw: number,
  shoeColor: string,
  showForeshortenedSole: boolean
): void {
  ctx.save();
  ctx.translate(x, y);

  if (showForeshortenedSole) {
    // Dynamic angled kung-fu shoe showing white rubber sole & tread lines (reference middle jump pose!)
    ctx.rotate(shinAngle * 0.45 + 0.12);
    const rx = u * 0.044;
    const ry = u * 0.068;

    // Dark upper rim
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.08, rx * 1.05, ry * 0.96, 0, 0, Math.PI * 2);
    ctx.fillStyle = shoeColor;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Crisp white sole facing camera
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.08, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = lw * 0.78;
    ctx.stroke();

    // Horizontal tread lines
    ctx.beginPath();
    for (const ty of [-0.48, -0.22, 0.04, 0.3, 0.54]) {
      const half = rx * 0.72 * Math.sqrt(Math.max(0.15, 1 - ty * ty));
      ctx.moveTo(-half, ry * ty + ry * 0.08);
      ctx.lineTo(half, ry * ty + ry * 0.08);
    }
    ctx.lineWidth = lw * 0.55;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
  } else {
    // Grounded martial-arts shoe with crisp white sole
    const tilt = Math.max(-0.35, Math.min(0.35, shinAngle * 0.28));
    ctx.rotate(tilt);

    const heelX = -u * 0.036;
    const toeX = u * 0.072;
    const topY = -u * 0.022;
    const soleTopY = u * 0.016;
    const soleBotY = u * 0.034;

    // Upper shoe
    ctx.beginPath();
    ctx.moveTo(heelX, soleTopY);
    ctx.quadraticCurveTo(heelX - u * 0.008, topY, u * 0.005, topY - u * 0.008);
    ctx.quadraticCurveTo(toeX * 0.82, topY - u * 0.005, toeX, soleTopY - u * 0.003);
    ctx.closePath();
    ctx.fillStyle = shoeColor;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // White shoe tongue/strap accent
    ctx.beginPath();
    ctx.arc(u * 0.012, topY + u * 0.008, u * 0.012, 0, Math.PI, false);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    // Crisp white rubber sole
    ctx.beginPath();
    ctx.moveTo(heelX - u * 0.004, soleTopY);
    ctx.lineTo(toeX + u * 0.004, soleTopY);
    ctx.quadraticCurveTo(toeX + u * 0.008, soleBotY, toeX - u * 0.008, soleBotY);
    ctx.lineTo(heelX, soleBotY);
    ctx.quadraticCurveTo(heelX - u * 0.01, soleBotY, heelX - u * 0.004, soleTopY);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.stroke();
  }

  ctx.restore();
}

function drawBaggyLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  u: number,
  baseColor: string,
  cuffColor: string,
  shoeColor: string,
  lw: number,
  isTuckedJump: boolean
): void {
  const shadowColor = shadeColor(baseColor, 0.28);
  const thighR = u * 0.062;
  const kneeR = u * 0.068;
  const ankleR = u * 0.032;

  const dx1 = kneeX - hipX;
  const dy1 = kneeY - hipY;
  const l1 = Math.hypot(dx1, dy1) || 1;
  const n1x = -dy1 / l1; // points generally toward +X (front edge of thigh) when leg points down
  const n1y = dx1 / l1;

  const dx2 = footX - kneeX;
  const dy2 = footY - kneeY;
  const l2 = Math.hypot(dx2, dy2) || 1;
  const n2x = -dy2 / l2;
  const n2y = dx2 / l2;

  const nKx = (n1x + n2x) * 0.5;
  const nKy = (n1y + n2y) * 0.5;
  const nKl = Math.hypot(nKx, nKy) || 1;
  const knx = nKx / nKl;
  const kny = nKy / nKl;

  const fHipX = hipX + n1x * thighR;
  const fHipY = hipY + n1y * thighR;
  const fKneeX = kneeX + knx * kneeR;
  const fKneeY = kneeY + kny * kneeR;
  const fAnkleX = footX + n2x * ankleR;
  const fAnkleY = footY + n2y * ankleR;

  const bHipX = hipX - n1x * thighR * 0.9;
  const bHipY = hipY - n1y * thighR * 0.9;
  const bKneeX = kneeX - knx * kneeR * 0.85;
  const bKneeY = kneeY - kny * kneeR * 0.85;
  const bAnkleX = footX - n2x * ankleR;
  const bAnkleY = footY - n2y * ankleR;

  // Draw baggy pleated gi trouser silhouette
  const buildPantPath = () => {
    ctx.beginPath();
    ctx.moveTo(fHipX, fHipY);
    ctx.quadraticCurveTo(
      (fHipX + fKneeX) * 0.5 + n1x * u * 0.022,
      (fHipY + fKneeY) * 0.5 + n1y * u * 0.022,
      fKneeX,
      fKneeY
    );
    ctx.quadraticCurveTo(
      (fKneeX + fAnkleX) * 0.5 + n2x * u * 0.032,
      (fKneeY + fAnkleY) * 0.5 + n2y * u * 0.032,
      fAnkleX,
      fAnkleY
    );
    ctx.lineTo(bAnkleX, bAnkleY);
    ctx.quadraticCurveTo(
      (bKneeX + bAnkleX) * 0.5 - n2x * u * 0.028,
      (bKneeY + bAnkleY) * 0.5 - n2y * u * 0.028,
      bKneeX,
      bKneeY
    );
    ctx.quadraticCurveTo(
      (bHipX + bKneeX) * 0.5 - n1x * u * 0.015,
      (bHipY + bKneeY) * 0.5 - n1y * u * 0.015,
      bHipX,
      bHipY
    );
    ctx.closePath();
  };

  buildPantPath();
  ctx.fillStyle = baseColor;
  ctx.fill();

  // Cel shadow inside baggy pant leg (back/inner fold)
  ctx.save();
  buildPantPath();
  ctx.clip();
  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.moveTo(hipX - n1x * u * 0.01, hipY);
  ctx.lineTo(kneeX + knx * u * 0.005, kneeY);
  ctx.lineTo(footX + n2x * u * 0.01, footY);
  ctx.lineTo(bAnkleX - n2x * u * 0.04, bAnkleY);
  ctx.lineTo(bKneeX - knx * u * 0.05, bKneeY);
  ctx.lineTo(bHipX - n1x * u * 0.04, bHipY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Outer ink outline
  buildPantPath();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Crisp Toriyama diagonal fabric fold ink lines
  ctx.beginPath();
  ctx.moveTo(kneeX - knx * u * 0.035, kneeY - kny * u * 0.02);
  ctx.quadraticCurveTo(kneeX, kneeY + u * 0.012, kneeX + knx * u * 0.042, kneeY + kny * u * 0.005);
  ctx.moveTo((hipX + kneeX) * 0.5 - n1x * u * 0.02, (hipY + kneeY) * 0.5);
  ctx.lineTo((hipX + kneeX) * 0.5 + n1x * u * 0.028, (hipY + kneeY) * 0.5 + u * 0.016);
  ctx.lineWidth = lw * 0.65;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Ankle cuff / shinobi wrap
  const shinAngle = Math.atan2(dx2, dy2);
  ctx.save();
  ctx.translate(footX, footY);
  ctx.rotate(-shinAngle);
  ctx.fillStyle = cuffColor;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw * 0.85;
  ctx.beginPath();
  ctx.roundRect(-ankleR * 1.15, -u * 0.03, ankleR * 2.3, u * 0.032, u * 0.01);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Kung-fu / shinobi shoe
  drawKungFuShoe(ctx, footX, footY, shinAngle, u, lw, shoeColor, isTuckedJump);
}

function drawArticulatedHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  forearmAngle: number,
  u: number,
  skin: string,
  skinShadow: string,
  lw: number,
  openHand: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  // forearmAngle is measured from +Y downward toward +X (dx = sin, dy = cos)
  // Rotate so local +Y points along the forearm direction
  ctx.rotate(-forearmAngle);

  ctx.lineWidth = lw * 0.85;
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = 'round';

  if (openHand) {
    // Open energy/guard palm with thumb & spread fingers
    const r = u * 0.034;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.25, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.stroke();

    // Thumb & 3 visible finger silhouettes
    const fingers = [
      { x: -r * 0.95, y: r * 0.15, a: -0.7, len: r * 0.9 },
      { x: -r * 0.45, y: r * 0.85, a: -0.15, len: r * 1.05 },
      { x: r * 0.05, y: r * 0.95, a: 0.05, len: r * 1.12 },
      { x: r * 0.55, y: r * 0.82, a: 0.24, len: r * 0.95 },
    ];
    for (const f of fingers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.a);
      ctx.beginPath();
      ctx.roundRect(-r * 0.22, -r * 0.1, r * 0.44, f.len, r * 0.22);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Classic curled Toriyama martial-arts fist with 4 distinct knuckle segments + thumb!
    const fw = u * 0.044;
    const fh = u * 0.038;

    // Fist body
    ctx.beginPath();
    ctx.roundRect(-fw, -fh * 0.35, fw * 2, fh * 1.45, fh * 0.45);
    ctx.fillStyle = skin;
    ctx.fill();

    // Shadow on lower curled fingers
    ctx.save();
    ctx.clip();
    ctx.fillStyle = skinShadow;
    ctx.fillRect(-fw, fh * 0.25, fw * 2, fh);
    ctx.restore();

    ctx.stroke();

    // Knuckle crease lines (4 fingers)
    ctx.beginPath();
    for (const kx of [-fw * 0.45, 0, fw * 0.45]) {
      ctx.moveTo(kx, fh * 0.15);
      ctx.lineTo(kx, fh * 1.05);
    }
    ctx.lineWidth = lw * 0.62;
    ctx.stroke();

    // Overlapping thumb tucked across the side/top
    ctx.beginPath();
    ctx.roundRect(-fw * 0.92, -fh * 0.42, fw * 1.08, fh * 0.68, fh * 0.3);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.lineWidth = lw * 0.78;
    ctx.stroke();
  }

  ctx.restore();
}

function drawMuscularArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  elbX: number,
  elbY: number,
  handX: number,
  handY: number,
  u: number,
  skin: string,
  skinShadow: string,
  sleeveColor: string,
  wristColor: string,
  lw: number,
  openHand: boolean,
  isHeavyBuild: boolean
): void {
  const scale = isHeavyBuild ? 1.18 : 1;
  const upperW = u * 0.044 * scale;
  const foreW = u * 0.038 * scale;

  // Upper arm (curved bicep contour + cel shadow)
  const dx1 = elbX - shX;
  const dy1 = elbY - shY;
  const l1 = Math.hypot(dx1, dy1) || 1;
  const n1x = -dy1 / l1;
  const n1y = dx1 / l1;

  ctx.beginPath();
  ctx.moveTo(shX + n1x * upperW * 0.9, shY + n1y * upperW * 0.9);
  ctx.quadraticCurveTo(
    (shX + elbX) * 0.5 + n1x * upperW * 1.25,
    (shY + elbY) * 0.5 + n1y * upperW * 1.25,
    elbX + n1x * upperW * 0.75,
    elbY + n1y * upperW * 0.75
  );
  ctx.arc(elbX, elbY, upperW * 0.75, Math.atan2(n1y, n1x), Math.atan2(-n1y, -n1x), false);
  ctx.quadraticCurveTo(
    (shX + elbX) * 0.5 - n1x * upperW * 1.0,
    (shY + elbY) * 0.5 - n1y * upperW * 1.0,
    shX - n1x * upperW * 0.9,
    shY - n1y * upperW * 0.9
  );
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();

  // Cel shadow along underside of bicep
  ctx.save();
  ctx.clip();
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.lineTo(elbX, elbY);
  ctx.lineTo(elbX - n1x * upperW * 1.5, elbY - n1y * upperW * 1.5);
  ctx.lineTo(shX - n1x * upperW * 1.5, shY - n1y * upperW * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Short gi sleeve cap at shoulder
  const slEnd = 0.36;
  const sEndX = shX + dx1 * slEnd;
  const sEndY = shY + dy1 * slEnd;
  ctx.beginPath();
  ctx.moveTo(shX + n1x * upperW * 1.18, shY + n1y * upperW * 1.18);
  ctx.lineTo(sEndX + n1x * upperW * 1.28, sEndY + n1y * upperW * 1.28);
  ctx.lineTo(sEndX - n1x * upperW * 1.18, sEndY - n1y * upperW * 1.18);
  ctx.lineTo(shX - n1x * upperW * 1.12, shY - n1y * upperW * 1.12);
  ctx.closePath();
  ctx.fillStyle = sleeveColor;
  ctx.fill();
  ctx.stroke();

  // Forearm (muscular taper toward wristband)
  const dx2 = handX - elbX;
  const dy2 = handY - elbY;
  const l2 = Math.hypot(dx2, dy2) || 1;
  const n2x = -dy2 / l2;
  const n2y = dx2 / l2;

  ctx.beginPath();
  ctx.moveTo(elbX + n2x * foreW * 0.95, elbY + n2y * foreW * 0.95);
  ctx.quadraticCurveTo(
    (elbX + handX) * 0.5 + n2x * foreW * 1.05,
    (elbY + handY) * 0.5 + n2y * foreW * 1.05,
    handX + n2x * foreW * 0.65,
    handY + n2y * foreW * 0.65
  );
  ctx.lineTo(handX - n2x * foreW * 0.65, handY - n2y * foreW * 0.65);
  ctx.quadraticCurveTo(
    (elbX + handX) * 0.5 - n2x * foreW * 0.95,
    (elbY + handY) * 0.5 - n2y * foreW * 0.95,
    elbX - n2x * foreW * 0.9,
    elbY - n2y * foreW * 0.9
  );
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(elbX, elbY);
  ctx.lineTo(handX, handY);
  ctx.lineTo(handX - n2x * foreW * 1.5, handY - n2y * foreW * 1.5);
  ctx.lineTo(elbX - n2x * foreW * 1.5, elbY - n2y * foreW * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Bicep/elbow crease tick
  ctx.beginPath();
  ctx.moveTo(elbX - n2x * foreW * 0.35, elbY - n2y * foreW * 0.35);
  ctx.lineTo(elbX + n2x * foreW * 0.35, elbY + n2y * foreW * 0.35);
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();

  // Cloth wristband / bracer right before the hand
  const foreAngle = Math.atan2(dx2, dy2);
  ctx.save();
  ctx.translate(handX - (dx2 / l2) * u * 0.018, handY - (dy2 / l2) * u * 0.018);
  ctx.rotate(-foreAngle);
  ctx.beginPath();
  ctx.roundRect(-foreW * 0.85, -u * 0.022, foreW * 1.7, u * 0.032, u * 0.008);
  ctx.fillStyle = wristColor;
  ctx.fill();
  ctx.lineWidth = lw * 0.82;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();

  // Articulated fist / open hand
  drawArticulatedHand(ctx, handX, handY, foreAngle, u, skin, skinShadow, lw, openHand);
}

function drawWeapon(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  x: number,
  y: number,
  angle: number,
  u: number,
  swing: number
): void {
  const pal = fighter.palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const lw = Math.max(1.8, u * 0.021);

  if (swing > 0) {
    ctx.save();
    const arcRadius = u * (swing === 2 ? 0.44 : 0.34);
    const grad = ctx.createRadialGradient(0, 0, arcRadius * 0.35, 0, 0, arcRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.65, pal.weaponGlow + 'bb');
    grad.addColorStop(1, '#ffffff');
    ctx.beginPath();
    ctx.arc(0, 0, arcRadius, -1.15, 0.65);
    ctx.arc(0, 0, arcRadius * 0.55, 0.65, -1.15, true);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  switch (fighter.weaponType) {
    case 'katana': {
      ctx.fillStyle = '#2a1f3d';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.06, -u * 0.015, u * 0.1, u * 0.03);
      ctx.strokeRect(-u * 0.06, -u * 0.015, u * 0.1, u * 0.03);

      ctx.fillStyle = pal.secondary;
      ctx.fillRect(u * 0.03, -u * 0.036, u * 0.022, u * 0.072);
      ctx.strokeRect(u * 0.03, -u * 0.036, u * 0.022, u * 0.072);

      ctx.beginPath();
      ctx.moveTo(u * 0.05, -u * 0.014);
      ctx.quadraticCurveTo(u * 0.25, -u * 0.036, u * 0.41, -u * 0.006);
      ctx.lineTo(u * 0.36, u * 0.018);
      ctx.quadraticCurveTo(u * 0.21, u * 0.005, u * 0.05, u * 0.014);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      // Crisp cel-edge highlight along blade back
      ctx.beginPath();
      ctx.moveTo(u * 0.06, -u * 0.008);
      ctx.quadraticCurveTo(u * 0.24, -u * 0.024, u * 0.37, -u * 0.006);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw * 0.55;
      ctx.stroke();

      ctx.lineWidth = lw;
      ctx.strokeStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(u * 0.05, -u * 0.014);
      ctx.quadraticCurveTo(u * 0.25, -u * 0.036, u * 0.41, -u * 0.006);
      ctx.lineTo(u * 0.36, u * 0.018);
      ctx.quadraticCurveTo(u * 0.21, u * 0.005, u * 0.05, u * 0.014);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'gauntlets': {
      ctx.beginPath();
      ctx.roundRect(-u * 0.04, -u * 0.048, u * 0.115, u * 0.096, u * 0.028);
      ctx.fillStyle = pal.primary;
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(u * 0.075, -u * 0.028);
      ctx.lineTo(u * 0.145, 0);
      ctx.lineTo(u * 0.075, u * 0.028);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'claws': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-u * 0.03, -u * 0.042, u * 0.095, u * 0.084, u * 0.022);
      ctx.fill();
      ctx.stroke();
      for (const offset of [-0.026, 0, 0.026]) {
        ctx.beginPath();
        ctx.moveTo(u * 0.055, u * offset - u * 0.008);
        ctx.lineTo(u * 0.22, u * offset * 1.35);
        ctx.lineTo(u * 0.055, u * offset + u * 0.008);
        ctx.closePath();
        ctx.fillStyle = pal.weaponGlow;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'halberd': {
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.22, -u * 0.012, u * 0.56, u * 0.024);
      ctx.strokeRect(-u * 0.22, -u * 0.012, u * 0.56, u * 0.024);
      ctx.beginPath();
      ctx.moveTo(u * 0.3, -u * 0.015);
      ctx.lineTo(u * 0.45, 0);
      ctx.lineTo(u * 0.3, u * 0.065);
      ctx.quadraticCurveTo(u * 0.24, u * 0.02, u * 0.3, -u * 0.015);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'dual_blades': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.05, -u * 0.012, u * 0.08, u * 0.024);
      ctx.beginPath();
      ctx.moveTo(u * 0.03, -u * 0.014);
      ctx.lineTo(u * 0.31, -u * 0.02);
      ctx.lineTo(u * 0.25, u * 0.016);
      ctx.lineTo(u * 0.03, u * 0.014);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'fans': {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, u * 0.175, -0.7, 0.7);
      ctx.closePath();
      ctx.fillStyle = pal.primary;
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, u * 0.11, -0.65, 0.65);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      break;
    }

    case 'hammer': {
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.08, -u * 0.017, u * 0.31, u * 0.034);
      ctx.strokeRect(-u * 0.08, -u * 0.017, u * 0.31, u * 0.034);
      ctx.fillStyle = pal.primary;
      ctx.beginPath();
      ctx.roundRect(u * 0.18, -u * 0.092, u * 0.125, u * 0.184, u * 0.022);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(u * 0.21, -u * 0.072, u * 0.028, u * 0.144);
      break;
    }

    case 'sickles': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.04, -u * 0.012, u * 0.135, u * 0.024);
      ctx.beginPath();
      ctx.moveTo(u * 0.08, -u * 0.015);
      ctx.quadraticCurveTo(u * 0.2, -u * 0.015, u * 0.16, u * 0.13);
      ctx.quadraticCurveTo(u * 0.13, u * 0.04, u * 0.07, u * 0.015);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'kunai': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(-u * 0.05, 0, u * 0.025, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(-u * 0.025, -u * 0.01, u * 0.08, u * 0.02);
      ctx.beginPath();
      ctx.moveTo(u * 0.055, -u * 0.032);
      ctx.lineTo(u * 0.23, 0);
      ctx.lineTo(u * 0.055, u * 0.032);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'staff': {
      ctx.fillStyle = pal.secondary;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-u * 0.24, -u * 0.016, u * 0.68, u * 0.032, u * 0.014);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.weaponGlow;
      ctx.beginPath();
      ctx.arc(u * 0.44, 0, u * 0.028, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'greatsword': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.07, -u * 0.018, u * 0.11, u * 0.036);
      ctx.strokeRect(-u * 0.07, -u * 0.018, u * 0.11, u * 0.036);
      ctx.beginPath();
      ctx.moveTo(u * 0.04, -u * 0.045);
      ctx.lineTo(u * 0.43, -u * 0.034);
      ctx.lineTo(u * 0.5, 0);
      ctx.lineTo(u * 0.42, u * 0.042);
      ctx.lineTo(u * 0.04, u * 0.045);
      ctx.closePath();
      ctx.fillStyle = pal.secondary;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fillRect(u * 0.06, -u * 0.012, u * 0.34, u * 0.022);
      break;
    }

    case 'orb': {
      const orbX = u * 0.08;
      const orbR = u * 0.068;
      const grad = ctx.createRadialGradient(orbX, 0, orbR * 0.15, orbX, 0, orbR * 1.4);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, pal.weaponGlow);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(orbX, 0, orbR * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(orbX, 0, orbR * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      break;
    }

    case 'scythe': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.18, -u * 0.014, u * 0.56, u * 0.028);
      ctx.strokeRect(-u * 0.18, -u * 0.014, u * 0.56, u * 0.028);
      ctx.beginPath();
      ctx.moveTo(u * 0.34, -u * 0.02);
      ctx.quadraticCurveTo(u * 0.48, u * 0.02, u * 0.34, u * 0.24);
      ctx.quadraticCurveTo(u * 0.35, u * 0.08, u * 0.22, u * 0.02);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'energy_blade': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.fillRect(-u * 0.05, -u * 0.016, u * 0.09, u * 0.032);
      ctx.strokeRect(-u * 0.05, -u * 0.016, u * 0.09, u * 0.032);
      ctx.beginPath();
      ctx.moveTo(u * 0.04, -u * 0.028);
      ctx.lineTo(u * 0.42, -u * 0.008);
      ctx.lineTo(u * 0.36, u * 0.034);
      ctx.lineTo(u * 0.04, u * 0.024);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw * 0.65;
      ctx.stroke();
      break;
    }

    case 'cannon': {
      ctx.fillStyle = pal.outfitDark;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-u * 0.04, -u * 0.068, u * 0.185, u * 0.136, u * 0.032);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.primary;
      ctx.fillRect(u * 0.03, -u * 0.04, u * 0.11, u * 0.08);
      ctx.fillStyle = pal.weaponGlow;
      ctx.beginPath();
      ctx.arc(u * 0.15, 0, u * 0.036, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  cx: number,
  cy: number,
  u: number,
  pose: ChibiPose
): void {
  const pal = fighter.palette;
  const lw = Math.max(2, u * 0.021);
  const headR = u * 0.178;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(pose.headTilt);

  const hairShadow = shadeColor(pal.hair, 0.32);
  const hairSheen = tintColor(pal.hair, 0.22);

  // 1. Back Hair Layer (Behind ears & jaw)
  ctx.fillStyle = pal.hair;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';

  if (fighter.hairStyle === 'twintails') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * headR * 0.72, -headR * 0.35);
      ctx.quadraticCurveTo(
        side * headR * 1.56,
        headR * (0.08 + pose.scarfWave * 0.16),
        side * headR * 1.24,
        headR * 1.18
      );
      ctx.quadraticCurveTo(side * headR * 0.82, headR * 0.72, side * headR * 0.68, -headR * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (fighter.hairStyle === 'ribbons') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * headR * 0.58, -headR * 0.56);
      ctx.quadraticCurveTo(
        side * headR * 1.42,
        -headR * 0.18,
        side * headR * 1.25,
        headR * (0.88 - pose.scarfWave * 0.22)
      );
      ctx.lineTo(side * headR * 0.86, headR * 0.66);
      ctx.closePath();
      ctx.fillStyle = pal.primary;
      ctx.fill();
      ctx.stroke();
    }
  } else if (fighter.hairStyle === 'spiky' || fighter.hairStyle === 'wild') {
    // Signature sweeping asymmetrical Toriyama-inspired anime hair spikes!
    const extra = fighter.hairStyle === 'wild' ? 1.1 : 1.0;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.85, headR * 0.15);
    // Low left sweeping spike
    ctx.lineTo(-headR * 1.42 * extra, -headR * 0.05);
    ctx.lineTo(-headR * 1.02, -headR * 0.28);
    // Mid-left big sweeping spike
    ctx.lineTo(-headR * 1.52 * extra, -headR * 0.62);
    ctx.lineTo(-headR * 0.92, -headR * 0.72);
    // Top-left hero spike
    ctx.lineTo(-headR * 1.16 * extra, -headR * 1.44 * extra);
    ctx.lineTo(-headR * 0.34, -headR * 1.02);
    // Top-center crown spike
    ctx.lineTo(headR * 0.12, -headR * 1.56 * extra);
    ctx.lineTo(headR * 0.44, -headR * 1.02);
    // Top-right sweeping wing spike
    ctx.lineTo(headR * 1.38 * extra, -headR * 1.18 * extra);
    ctx.lineTo(headR * 0.88, -headR * 0.65);
    // Mid-right wing spike
    ctx.lineTo(headR * 1.32 * extra, -headR * 0.35);
    ctx.lineTo(headR * 0.85, -headR * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'swept' || fighter.hairStyle === 'flame') {
    // Wind-swept or rising flame spikes
    const flameBoost = fighter.hairStyle === 'flame' ? 1.18 : 1.0;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.85, headR * 0.15);
    ctx.lineTo(-headR * 1.48, -headR * 0.32 * flameBoost);
    ctx.lineTo(-headR * 1.02, -headR * 0.56);
    ctx.lineTo(-headR * 1.25, -headR * 1.25 * flameBoost);
    ctx.lineTo(-headR * 0.35, -headR * 1.02);
    ctx.lineTo(headR * 0.28, -headR * 1.48 * flameBoost);
    ctx.lineTo(headR * 0.72, -headR * 0.85);
    ctx.lineTo(headR * 1.22, -headR * 0.62);
    ctx.lineTo(headR * 0.85, -headR * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'long') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.88, -headR * 0.3);
    ctx.quadraticCurveTo(-headR * 1.38, headR * 0.35, -headR * 1.12, headR * (1.28 + pose.scarfWave * 0.16));
    ctx.lineTo(-headR * 0.52, headR * 1.1);
    ctx.quadraticCurveTo(0, -headR * 0.9, headR * 0.82, -headR * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.78, -headR * 0.48);
    ctx.quadraticCurveTo(-headR * 1.56, -headR * 0.36, -headR * 1.65, headR * (0.48 - pose.scarfWave * 0.18));
    ctx.lineTo(-headR * 1.22, headR * 0.58);
    ctx.quadraticCurveTo(-headR * 0.96, -headR * 0.08, -headR * 0.68, -headR * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'dual_tone') {
    ctx.beginPath();
    ctx.arc(-headR * 0.22, -headR * 0.22, headR * 1.02, Math.PI * 0.75, Math.PI * 1.9);
    ctx.closePath();
    ctx.fillStyle = pal.hair;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(headR * 0.22, -headR * 0.22, headR * 1.02, -Math.PI * 0.1, Math.PI * 0.25);
    ctx.fillStyle = pal.hairTip;
    ctx.fill();
  }

  // 2. Side Ear (back -x edge with inner cartilage ink S-curve)
  ctx.save();
  const earX = -headR * 0.96;
  const earY = headR * 0.14;
  ctx.beginPath();
  ctx.ellipse(earX, earY, headR * 0.2, headR * 0.27, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = pal.skin;
  ctx.fill();
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.ellipse(earX + headR * 0.03, earY + headR * 0.04, headR * 0.11, headR * 0.16, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(earX, earY, headR * 0.2, headR * 0.27, -0.2, 0, Math.PI * 2);
  ctx.lineWidth = lw * 0.88;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  // Inner ear curl line
  ctx.beginPath();
  ctx.arc(earX + headR * 0.02, earY - headR * 0.02, headR * 0.09, Math.PI * 0.9, Math.PI * 1.9);
  ctx.lineWidth = lw * 0.58;
  ctx.stroke();
  ctx.restore();

  // 3. Chibi Face Contour (Rounded full cheeks tapering to cute pointed chin)
  const buildFacePath = () => {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.96, -headR * 0.08);
    ctx.bezierCurveTo(-headR * 0.96, -headR * 1.05, headR * 0.96, -headR * 1.05, headR * 0.96, -headR * 0.04);
    ctx.bezierCurveTo(headR * 0.98, headR * 0.62, headR * 0.48, headR * 0.9, headR * 0.12, headR * 0.96);
    ctx.quadraticCurveTo(-headR * 0.45, headR * 0.92, -headR * 0.82, headR * 0.48);
    ctx.quadraticCurveTo(-headR * 0.96, headR * 0.25, -headR * 0.96, -headR * 0.08);
    ctx.closePath();
  };

  buildFacePath();
  ctx.fillStyle = pal.skin;
  ctx.fill();

  // Crisp cel shadow on back temple, cheek, and lower chin
  ctx.save();
  buildFacePath();
  ctx.clip();
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.ellipse(-headR * 0.72, headR * 0.34, headR * 0.46, headR * 0.74, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-headR * 0.12, headR * 0.92, headR * 0.65, headR * 0.22, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  buildFacePath();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // 4. Oni half-mask for Akuma
  if (fighter.accessory === 'oni_mask') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.88, headR * 0.14);
    ctx.lineTo(headR * 0.16, headR * 0.42);
    ctx.lineTo(headR * 0.08, headR * 0.95);
    ctx.quadraticCurveTo(-headR * 0.76, headR * 0.82, -headR * 0.88, headR * 0.14);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.32, headR * 0.66);
    ctx.lineTo(-headR * 0.2, headR * 0.42);
    ctx.lineTo(-headR * 0.08, headR * 0.68);
    ctx.closePath();
    ctx.fill();
  }

  // 5. Large Expressive Tall-Oval Toriyama Anime Eyes (3/4 View)
  const eyeY = headR * 0.06;
  const eyePositions = [
    { x: -headR * 0.08, sx: 0.98 },
    { x: headR * 0.56, sx: 0.86 },
  ];

  for (let idx = 0; idx < eyePositions.length; idx++) {
    const ep = eyePositions[idx];
    ctx.save();
    ctx.translate(ep.x, eyeY);
    ctx.scale(ep.sx, 1);

    if (pose.expression === 'ko') {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw * 0.85;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.12, -headR * 0.1);
      ctx.lineTo(headR * 0.12, headR * 0.1);
      ctx.moveTo(headR * 0.12, -headR * 0.1);
      ctx.lineTo(-headR * 0.12, headR * 0.1);
      ctx.stroke();
    } else if (pose.expression === 'pain') {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw * 0.95;
      ctx.beginPath();
      if (idx === 0) {
        ctx.moveTo(-headR * 0.13, -headR * 0.1);
        ctx.lineTo(headR * 0.11, 0);
        ctx.lineTo(-headR * 0.13, headR * 0.1);
      } else {
        ctx.moveTo(headR * 0.13, -headR * 0.1);
        ctx.lineTo(-headR * 0.11, 0);
        ctx.lineTo(headR * 0.13, headR * 0.1);
      }
      ctx.stroke();
    } else {
      const ew = headR * 0.175;
      const eh = headR * 0.255;

      // Crisp white sclera oval
      ctx.beginPath();
      ctx.ellipse(0, 0, ew, eh, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = lw * 0.65;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      // Colored anime iris + pupil
      ctx.beginPath();
      ctx.ellipse(ew * 0.16, eh * 0.04, ew * 0.64, eh * 0.68, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.eye;
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(ew * 0.18, eh * 0.06, ew * 0.36, eh * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0e0a16';
      ctx.fill();

      // Crisp white highlight dot
      ctx.beginPath();
      ctx.arc(-ew * 0.1, -eh * 0.24, ew * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Bold upper eyelid curve
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = lw * 1.25;
      ctx.beginPath();
      ctx.moveTo(-ew * 1.08, -eh * 0.56);
      ctx.quadraticCurveTo(0, -eh * 1.12, ew * 1.08, -eh * 0.48);
      ctx.stroke();

      // Expressive angled eyebrows
      ctx.lineWidth = lw * 0.92;
      ctx.beginPath();
      if (pose.expression === 'fierce' || pose.expression === 'shout') {
        const innerDrop = idx === 0 ? -eh * 0.95 : -eh * 1.25;
        const outerLift = idx === 0 ? -eh * 1.32 : -eh * 0.92;
        ctx.moveTo(-ew * 1.05, outerLift);
        ctx.lineTo(ew * 0.95, innerDrop);
      } else if (pose.expression === 'smirk') {
        ctx.moveTo(-ew * 0.95, -eh * 1.25);
        ctx.quadraticCurveTo(0, -eh * 1.52, ew * 0.95, -eh * 1.2);
      } else {
        ctx.moveTo(-ew * 0.95, -eh * 1.22);
        ctx.lineTo(ew * 0.9, -eh * 1.12);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Tactical visor for Tekko
  if (fighter.hairStyle === 'visor') {
    ctx.beginPath();
    ctx.roundRect(-headR * 0.32, eyeY - headR * 0.2, headR * 1.18, headR * 0.38, headR * 0.12);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    // Visor sheen line
    ctx.beginPath();
    ctx.moveTo(-headR * 0.18, eyeY - headR * 0.1);
    ctx.lineTo(headR * 0.2, eyeY + headR * 0.08);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = lw * 0.55;
    ctx.stroke();
  }

  // 7. Tiny cel-shaded anime nose
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.moveTo(headR * 0.25, headR * 0.24);
  ctx.lineTo(headR * 0.32, headR * 0.36);
  ctx.lineTo(headR * 0.22, headR * 0.39);
  ctx.stroke();

  // 8. Expressive Mouth + Chin Crease
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw * 0.75;
  if (pose.expression === 'shout') {
    // Classic wide battle grin with teeth & pink tongue!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-headR * 0.06, headR * 0.52);
    ctx.quadraticCurveTo(headR * 0.24, headR * 0.46, headR * 0.48, headR * 0.52);
    ctx.quadraticCurveTo(headR * 0.32, headR * 0.82, -headR * 0.06, headR * 0.52);
    ctx.closePath();
    ctx.fillStyle = '#7f1d1d';
    ctx.fill();
    ctx.clip();
    // Top teeth row
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-headR * 0.08, headR * 0.45, headR * 0.6, headR * 0.14);
    // Pink tongue
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(headR * 0.24, headR * 0.74, headR * 0.22, headR * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-headR * 0.06, headR * 0.52);
    ctx.quadraticCurveTo(headR * 0.24, headR * 0.46, headR * 0.48, headR * 0.52);
    ctx.quadraticCurveTo(headR * 0.32, headR * 0.82, -headR * 0.06, headR * 0.52);
    ctx.closePath();
    ctx.stroke();
  } else if (pose.expression === 'smirk') {
    // Cheerful confident martial-arts grin
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-headR * 0.02, headR * 0.52);
    ctx.quadraticCurveTo(headR * 0.22, headR * 0.58, headR * 0.46, headR * 0.46);
    ctx.quadraticCurveTo(headR * 0.24, headR * 0.76, -headR * 0.02, headR * 0.52);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (pose.expression === 'pain' || pose.expression === 'ko') {
    ctx.beginPath();
    ctx.moveTo(0, headR * 0.64);
    ctx.quadraticCurveTo(headR * 0.18, headR * 0.48, headR * 0.36, headR * 0.66);
    ctx.stroke();
  } else {
    // Fierce / Determined frown + signature Toriyama chin crease!
    ctx.beginPath();
    ctx.moveTo(headR * 0.04, headR * 0.58);
    ctx.quadraticCurveTo(headR * 0.22, headR * 0.52, headR * 0.36, headR * 0.6);
    ctx.stroke();
    // Chin crease tick
    ctx.beginPath();
    ctx.moveTo(headR * 0.14, headR * 0.68);
    ctx.lineTo(headR * 0.26, headR * 0.68);
    ctx.lineWidth = lw * 0.55;
    ctx.stroke();
  }

  // 9. Front Hair Crown & Forehead Bangs (overlapping top of brows!)
  ctx.fillStyle = pal.hair;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw;

  if (fighter.hairStyle === 'spiky' || fighter.hairStyle === 'wild' || fighter.hairStyle === 'swept') {
    // Sharp framing bangs dropping onto forehead
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.05);
    ctx.quadraticCurveTo(-headR * 0.92, -headR * 1.02, 0, -headR * 1.02);
    ctx.quadraticCurveTo(headR * 0.88, -headR * 1.0, headR * 0.92, -headR * 0.15);
    // Framing temple lock
    ctx.lineTo(headR * 0.75, -headR * 0.32);
    // Pointed bang #3
    ctx.lineTo(headR * 0.55, -headR * 0.16);
    ctx.lineTo(headR * 0.34, -headR * 0.48);
    // Pointed bang #2 (between eyes)
    ctx.lineTo(headR * 0.16, -headR * 0.14);
    ctx.lineTo(-headR * 0.08, -headR * 0.52);
    // Pointed bang #1
    ctx.lineTo(-headR * 0.36, -headR * 0.16);
    ctx.lineTo(-headR * 0.62, -headR * 0.48);
    ctx.lineTo(-headR * 0.85, headR * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle cel highlight sheen across crown
    ctx.beginPath();
    ctx.moveTo(-headR * 0.5, -headR * 0.78);
    ctx.quadraticCurveTo(0, -headR * 0.92, headR * 0.5, -headR * 0.74);
    ctx.strokeStyle = hairSheen;
    ctx.lineWidth = lw * 0.9;
    ctx.stroke();

    // Colored tip accent for spiky/wild/swept
    ctx.fillStyle = pal.hairTip;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.18, -headR * 1.02);
    ctx.lineTo(headR * 0.12, -headR * 1.5);
    ctx.lineTo(headR * 0.35, -headR * 0.95);
    ctx.closePath();
    ctx.fill();
  } else if (fighter.hairStyle === 'ronin_hat') {
    // Hair + iconic bamboo kasa hat
    ctx.beginPath();
    ctx.arc(0, -headR * 0.16, headR * 1.0, Math.PI, 0);
    ctx.lineTo(headR * 0.78, headR * 0.18);
    ctx.lineTo(headR * 0.5, -headR * 0.2);
    ctx.lineTo(-headR * 0.68, -headR * 0.12);
    ctx.lineTo(-headR * 0.92, headR * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-headR * 1.65, -headR * 0.24);
    ctx.lineTo(0, -headR * 1.15);
    ctx.lineTo(headR * 1.65, -headR * 0.24);
    ctx.quadraticCurveTo(0, -headR * 0.42, -headR * 1.65, -headR * 0.24);
    ctx.closePath();
    ctx.fillStyle = '#d9b97c';
    ctx.fill();
    ctx.stroke();

    // Hat shadow underside
    ctx.beginPath();
    ctx.moveTo(-headR * 1.48, -headR * 0.25);
    ctx.quadraticCurveTo(0, -headR * 0.4, headR * 1.48, -headR * 0.25);
    ctx.strokeStyle = '#926c34';
    ctx.lineWidth = lw * 0.85;
    ctx.stroke();
  } else if (fighter.hairStyle === 'bob' || fighter.hairStyle === 'twintails' || fighter.hairStyle === 'ribbons') {
    ctx.beginPath();
    ctx.moveTo(-headR * 1.04, headR * 0.36);
    ctx.quadraticCurveTo(-headR * 1.12, -headR * 1.12, 0, -headR * 1.12);
    ctx.quadraticCurveTo(headR * 1.08, -headR * 1.06, headR * 1.0, headR * 0.16);
    ctx.lineTo(headR * 0.65, -headR * 0.28);
    ctx.lineTo(headR * 0.32, -headR * 0.1);
    ctx.lineTo(headR * 0.08, -headR * 0.38);
    ctx.lineTo(-headR * 0.22, -headR * 0.1);
    ctx.lineTo(-headR * 0.56, -headR * 0.36);
    ctx.lineTo(-headR * 0.78, headR * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hair highlight ribbon sheen
    ctx.beginPath();
    ctx.moveTo(-headR * 0.55, -headR * 0.74);
    ctx.quadraticCurveTo(0, -headR * 0.9, headR * 0.55, -headR * 0.72);
    ctx.strokeStyle = hairSheen;
    ctx.lineWidth = lw * 0.9;
    ctx.stroke();
  } else if (fighter.hairStyle === 'bald') {
    // Clean bald shine highlight on dome
    ctx.beginPath();
    ctx.arc(-headR * 0.32, -headR * 0.54, headR * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fill();
  } else if (fighter.hairStyle === 'slicked') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.96, -headR * 0.12);
    ctx.quadraticCurveTo(-headR * 0.95, -headR * 1.08, 0, -headR * 1.06);
    ctx.quadraticCurveTo(headR * 0.92, -headR * 1.02, headR * 0.92, -headR * 0.18);
    ctx.lineTo(headR * 0.44, -headR * 0.46);
    ctx.lineTo(headR * 0.36, -headR * 0.06);
    ctx.lineTo(headR * 0.18, -headR * 0.44);
    ctx.lineTo(-headR * 0.84, -headR * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'dual_tone') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.08);
    ctx.quadraticCurveTo(-headR * 0.95, -headR * 1.05, 0, -headR * 1.04);
    ctx.lineTo(0, -headR * 0.35);
    ctx.lineTo(-headR * 0.55, -headR * 0.14);
    ctx.closePath();
    ctx.fillStyle = pal.hair;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -headR * 1.04);
    ctx.quadraticCurveTo(headR * 0.95, -headR * 1.02, headR * 0.96, -headR * 0.12);
    ctx.lineTo(headR * 0.46, -headR * 0.14);
    ctx.lineTo(0, -headR * 0.35);
    ctx.closePath();
    ctx.fillStyle = pal.hairTip;
    ctx.fill();
    ctx.stroke();
  } else if (fighter.hairStyle === 'long' || fighter.hairStyle === 'ponytail' || fighter.hairStyle === 'flame') {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.08);
    ctx.quadraticCurveTo(-headR * 0.92, -headR * 1.04, 0, -headR * 1.04);
    ctx.quadraticCurveTo(headR * 0.92, -headR * 1.02, headR * 0.94, -headR * 0.15);
    ctx.lineTo(headR * 0.45, -headR * 0.25);
    ctx.lineTo(headR * 0.15, -headR * 0.08);
    ctx.lineTo(-headR * 0.25, -headR * 0.3);
    ctx.lineTo(-headR * 0.84, headR * 0.16);
    ctx.closePath();
    ctx.fillStyle = pal.hair;
    ctx.fill();
    ctx.stroke();
  } else {
    // Visor / armored cropped spiky top
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.1);
    ctx.lineTo(-headR * 1.25, -headR * 0.68);
    ctx.lineTo(-headR * 0.65, -headR * 0.85);
    ctx.lineTo(0, -headR * 1.25);
    ctx.lineTo(headR * 0.48, -headR * 0.85);
    ctx.lineTo(headR * 0.98, -headR * 0.75);
    ctx.lineTo(headR * 0.94, -headR * 0.14);
    ctx.lineTo(headR * 0.4, -headR * 0.34);
    ctx.lineTo(-headR * 0.2, -headR * 0.28);
    ctx.closePath();
    ctx.fillStyle = hairShadow;
    ctx.fill();
    ctx.fillStyle = pal.hair;
    ctx.fill();
    ctx.stroke();
  }

  // 10. Head accessories (Headband, Crystal, Straw Hat, Blindfold, Horns, Goggles)
  if (fighter.accessory === 'headband') {
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.85;
    ctx.fillRect(-headR * 0.98, -headR * 0.58, headR * 1.9, headR * 0.2);
    ctx.strokeRect(-headR * 0.98, -headR * 0.58, headR * 1.9, headR * 0.2);
    // Flowing headband tails
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.5);
    ctx.quadraticCurveTo(
      -headR * 1.56,
      -headR * (0.48 - pose.scarfWave * 0.32),
      -headR * 1.85,
      -headR * (0.22 - pose.scarfWave * 0.36)
    );
    ctx.lineTo(-headR * 1.66, -headR * (0.06 - pose.scarfWave * 0.36));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.accessory === 'crystal') {
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.52, -headR * 0.86);
    ctx.lineTo(-headR * 0.32, -headR * 1.24);
    ctx.lineTo(-headR * 0.12, -headR * 0.86);
    ctx.lineTo(-headR * 0.32, -headR * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighter.accessory === 'straw_hat') {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.9;
    ctx.beginPath();
    ctx.ellipse(0, -headR * 0.62, headR * 1.48, headR * 0.28, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -headR * 0.62, headR * 0.88, Math.PI, 0);
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-headR * 0.86, -headR * 0.78, headR * 1.72, headR * 0.16);
  } else if (fighter.accessory === 'blindfold') {
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.roundRect(-headR * 0.42, eyeY - headR * 0.24, headR * 1.32, headR * 0.42, headR * 0.14);
    ctx.fill();
    ctx.stroke();
  } else if (fighter.accessory === 'horns') {
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.85;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * headR * 0.45, -headR * 0.82);
      ctx.quadraticCurveTo(side * headR * 0.98, -headR * 1.35, side * headR * 0.72, -headR * 1.56);
      ctx.quadraticCurveTo(side * headR * 0.56, -headR * 1.15, side * headR * 0.24, -headR * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (fighter.accessory === 'goggles') {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = lw * 0.8;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.roundRect(-headR * 0.45, -headR * 0.78, headR * 0.52, headR * 0.34, headR * 0.08);
    ctx.roundRect(headR * 0.14, -headR * 0.78, headR * 0.52, headR * 0.34, headR * 0.08);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawChibiCharacter(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  pose: ChibiPose,
  cellSize: number
): void {
  const pal = fighter.palette;
  const u = cellSize;
  const lw = Math.max(2, u * 0.021);

  const groundY = u * 0.91;
  const cx = u * 0.5 + pose.bodyX * u;
  const cy = groundY - pose.bodyY * u;

  ctx.save();

  // Dynamic anime aura glow behind fighter during specials/ultimates/victory
  if (pose.auraIntensity > 0.05) {
    const auraR = u * (0.34 + pose.auraIntensity * 0.14);
    const auraGrad = ctx.createRadialGradient(cx, cy - u * 0.36, auraR * 0.15, cx, cy - u * 0.36, auraR);
    auraGrad.addColorStop(0, pal.weaponGlow + 'cc');
    auraGrad.addColorStop(0.55, pal.primary + '66');
    auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - u * 0.36, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow & squash/stretch anchor
  ctx.translate(cx, cy);
  ctx.scale(pose.squashX, pose.squashY);

  const hipY = -u * 0.215;
  const shoulderY = -u * 0.41;
  const torsoLen = hipY - shoulderY; // 0.195 * u
  const torsoTopX = Math.sin(pose.torsoTilt) * torsoLen;
  const torsoTopY = hipY - Math.cos(pose.torsoTilt) * torsoLen;

  const thighLen = u * 0.118;
  const shinLen = u * 0.112;
  const upperArmLen = u * 0.105;
  const forearmLen = u * 0.102;

  const openHands = pose.auraIntensity > 0.72 || pose.expression === 'pain';
  const isHeavy = fighter.weight >= 1.15 || fighter.id === 'tekko' || fighter.id === 'akuma';
  const giColor = pal.primary;
  const pantColor =
    fighter.id === 'kaito' || fighter.id === 'hikari' || fighter.id === 'goku' || fighter.id === 'naruto' || fighter.id === 'saitama'
      ? pal.primary
      : pal.outfitDark;
  const beltColor = fighter.id === 'kaito' ? pal.outfitDark : pal.secondary;
  const shoeColor = '#161224';

  // 1. Flowing scarf / cape / cloak / wings / aura ring / tails behind torso
  ctx.save();
  ctx.translate(torsoTopX, torsoTopY);
  ctx.rotate(pose.torsoTilt * 0.7);
  if (fighter.accessory === 'scarf' || fighter.accessory === 'headband') {
    ctx.beginPath();
    ctx.moveTo(-u * 0.03, 0);
    ctx.quadraticCurveTo(
      -u * 0.22,
      u * (0.04 + pose.scarfWave * 0.08),
      -u * 0.34,
      u * (0.08 - pose.scarfWave * 0.12)
    );
    ctx.lineTo(-u * 0.28, u * (0.16 - pose.scarfWave * 0.12));
    ctx.quadraticCurveTo(-u * 0.14, u * 0.09, -u * 0.02, u * 0.05);
    ctx.closePath();
    ctx.fillStyle = pal.primary;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else if (fighter.accessory === 'cape' || fighter.accessory === 'cloak') {
    ctx.beginPath();
    ctx.moveTo(-u * 0.04, -u * 0.01);
    ctx.quadraticCurveTo(
      -u * 0.24,
      u * (0.14 + pose.scarfWave * 0.08),
      -u * 0.29,
      u * (0.31 - pose.scarfWave * 0.1)
    );
    ctx.lineTo(-u * 0.08, u * 0.26);
    ctx.closePath();
    ctx.fillStyle = fighter.accessory === 'cape' ? pal.secondary : pal.outfitDark;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else if (fighter.accessory === 'wings') {
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = lw * 0.85;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * u * 0.25, -u * 0.18, side * u * 0.32, -u * 0.02);
      ctx.lineTo(side * u * 0.18, u * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (fighter.accessory === 'aura_ring') {
    ctx.strokeStyle = pal.weaponGlow;
    ctx.lineWidth = lw * 1.1;
    ctx.beginPath();
    ctx.arc(0, -u * 0.04, u * 0.22, -Math.PI * 0.9, Math.PI * 0.1);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ang = -Math.PI * 0.8 + i * 0.65;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * u * 0.22, -u * 0.04 + Math.sin(ang) * u * 0.22, u * 0.026, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
    }
  } else if (fighter.accessory === 'tails') {
    ctx.beginPath();
    ctx.moveTo(-u * 0.04, u * 0.15);
    ctx.quadraticCurveTo(
      -u * 0.25,
      u * (0.2 + pose.scarfWave * 0.1),
      -u * 0.32,
      u * (0.04 - pose.scarfWave * 0.12)
    );
    ctx.lineWidth = lw * 1.65;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.lineWidth = lw * 0.95;
    ctx.strokeStyle = fighter.id === 'naruto' ? '#f97316' : '#78350f';
    ctx.stroke();
  }
  ctx.restore();

  // 2. Back Leg (Baggy martial arts trouser + kung fu shoe)
  const bHipX = -u * 0.035;
  const bKneeX = bHipX + Math.sin(pose.backLegAngle) * thighLen;
  const bKneeY = hipY + Math.cos(pose.backLegAngle) * thighLen;
  const bFootX = bKneeX + Math.sin(pose.backLegAngle + pose.backKneeAngle) * shinLen;
  const bFootY = bKneeY + Math.cos(pose.backLegAngle + pose.backKneeAngle) * shinLen;
  drawBaggyLeg(
    ctx,
    bHipX,
    hipY,
    bKneeX,
    bKneeY,
    bFootX,
    bFootY,
    u,
    shadeColor(pantColor, 0.14),
    pal.secondary,
    shoeColor,
    lw,
    Math.abs(pose.backKneeAngle) > 0.9
  );

  // 3. Back Arm
  const bShX = torsoTopX - u * 0.065;
  const bShY = torsoTopY + u * 0.025;
  const bElbX = bShX + Math.sin(pose.backArmAngle) * upperArmLen;
  const bElbY = bShY + Math.cos(pose.backArmAngle) * upperArmLen;
  const bHandX = bElbX + Math.sin(pose.backArmAngle + pose.backForearmAngle) * forearmLen;
  const bHandY = bElbY + Math.cos(pose.backArmAngle + pose.backForearmAngle) * forearmLen;
  drawMuscularArm(
    ctx,
    bShX,
    bShY,
    bElbX,
    bElbY,
    bHandX,
    bHandY,
    u,
    pal.skin,
    pal.skinShadow,
    shadeColor(giColor, 0.15),
    beltColor,
    lw,
    openHands,
    isHeavy
  );

  if (fighter.weaponType === 'dual_blades' || fighter.weaponType === 'fans' || fighter.weaponType === 'sickles') {
    const bWeaponAngle = Math.atan2(bHandY - bElbY, bHandX - bElbX);
    drawWeapon(ctx, fighter, bHandX, bHandY, bWeaponAngle, u, 0);
  }

  // 4. Front Leg (Baggy martial arts trouser + kung fu shoe)
  const fHipX = u * 0.035;
  const fKneeX = fHipX + Math.sin(pose.frontLegAngle) * thighLen;
  const fKneeY = hipY + Math.cos(pose.frontLegAngle) * thighLen;
  const fFootX = fKneeX + Math.sin(pose.frontLegAngle + pose.frontKneeAngle) * shinLen;
  const fFootY = fKneeY + Math.cos(pose.frontLegAngle + pose.frontKneeAngle) * shinLen;
  drawBaggyLeg(
    ctx,
    fHipX,
    hipY,
    fKneeX,
    fKneeY,
    fFootX,
    fFootY,
    u,
    pantColor,
    pal.secondary,
    shoeColor,
    lw,
    Math.abs(pose.frontKneeAngle) > 1.25 || pose.frontLegAngle > 1.4
  );

  // 5. Torso (Contoured Martial-Arts V-Neck Gi + Obi Sash + Fluttering Belt Tails + Dojo Crest)
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoTilt);

  const shoulderW = u * (isHeavy ? 0.125 : 0.105);
  const waistW = u * (isHeavy ? 0.095 : 0.078);
  const torsoH = torsoLen;

  // Neck connecting torso to head with under-chin cel shadow
  ctx.fillStyle = pal.skin;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lw * 0.85;
  ctx.beginPath();
  ctx.roundRect(-u * 0.032, -torsoH - u * 0.045, u * 0.064, u * 0.065, u * 0.015);
  ctx.fill();
  ctx.stroke();

  // Contoured gi torso shape
  const buildTorsoPath = () => {
    ctx.beginPath();
    ctx.moveTo(-shoulderW, -torsoH);
    ctx.quadraticCurveTo(0, -torsoH - u * 0.02, shoulderW, -torsoH);
    ctx.lineTo(waistW, 0);
    ctx.quadraticCurveTo(0, u * 0.025, -waistW, 0);
    ctx.closePath();
  };

  buildTorsoPath();
  ctx.fillStyle = giColor;
  ctx.fill();

  // 2-tone cel shadow along back side of torso
  ctx.save();
  buildTorsoPath();
  ctx.clip();
  ctx.fillStyle = shadeColor(giColor, 0.26);
  ctx.beginPath();
  ctx.moveTo(-shoulderW * 1.1, -torsoH);
  ctx.lineTo(-shoulderW * 0.1, -torsoH);
  ctx.lineTo(-waistW * 0.25, 0);
  ctx.lineTo(-waistW * 1.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  buildTorsoPath();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // V-neck collar opening & overlapping lapels
  ctx.beginPath();
  ctx.moveTo(-u * 0.044, -torsoH - u * 0.004);
  ctx.lineTo(u * 0.012, -torsoH * 0.48);
  ctx.lineTo(u * 0.048, -torsoH - u * 0.004);
  ctx.closePath();
  ctx.fillStyle = fighter.id === 'akuma' || fighter.id === 'tekko' ? pal.outfitDark : pal.skin;
  ctx.fill();
  ctx.lineWidth = lw * 0.85;
  ctx.stroke();

  // Lapel overlap crease
  ctx.beginPath();
  ctx.moveTo(u * 0.012, -torsoH * 0.48);
  ctx.lineTo(-u * 0.018, -torsoH * 0.24);
  ctx.moveTo(-shoulderW * 0.55, -torsoH * 0.35);
  ctx.lineTo(-waistW * 0.2, -torsoH * 0.18);
  ctx.lineWidth = lw * 0.65;
  ctx.stroke();

  // Original Circular Dojo Crest on chest
  drawDojoCrest(ctx, fighter, u * 0.052, -torsoH * 0.64, u * 0.028, lw);

  // Armor / Pauldrons / Bells accessory
  if (fighter.accessory === 'pauldrons' || fighter.accessory === 'armor') {
    ctx.fillStyle = pal.secondary;
    ctx.beginPath();
    ctx.roundRect(-shoulderW * 1.15, -torsoH * 1.05, shoulderW * 2.3, torsoH * 0.26, u * 0.025);
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.stroke();
  } else if (fighter.accessory === 'bells') {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(u * 0.012, -torsoH * 0.48, u * 0.022, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }

  // Wrapped Obi Cloth Sash + Two Fluttering Belt Tails!
  const sashY = -torsoH * 0.22;
  const sashH = torsoH * 0.21;
  ctx.fillStyle = beltColor;
  ctx.lineWidth = lw * 0.9;
  ctx.strokeStyle = OUTLINE;
  ctx.beginPath();
  ctx.roundRect(-waistW * 1.08, sashY, waistW * 2.16, sashH, u * 0.014);
  ctx.fill();
  ctx.stroke();

  // Belt knot + dynamic fluttering tails
  const tailSwing = pose.scarfWave * u * 0.035;
  ctx.beginPath();
  ctx.moveTo(u * 0.01, sashY + sashH * 0.7);
  ctx.quadraticCurveTo(u * 0.06 + tailSwing * 0.5, sashY + u * 0.09, u * 0.08 + tailSwing, sashY + u * 0.16);
  ctx.lineTo(u * 0.035 + tailSwing, sashY + u * 0.175);
  ctx.quadraticCurveTo(u * 0.015 + tailSwing * 0.4, sashY + u * 0.1, -u * 0.01, sashY + sashH * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-u * 0.015, sashY + sashH * 0.75);
  ctx.quadraticCurveTo(-u * 0.04 + tailSwing * 0.5, sashY + u * 0.1, -u * 0.045 + tailSwing * 0.8, sashY + u * 0.18);
  ctx.lineTo(-u * 0.082 + tailSwing * 0.8, sashY + u * 0.165);
  ctx.quadraticCurveTo(-u * 0.065 + tailSwing * 0.4, sashY + u * 0.09, -u * 0.03, sashY + sashH * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center obi knot
  ctx.beginPath();
  ctx.ellipse(u * 0.005, sashY + sashH * 0.52, u * 0.02, u * 0.018, 0, 0, Math.PI * 2);
  ctx.fillStyle = tintColor(beltColor, 0.12);
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // 6. Head (Drawn smoothly above neck)
  const headCenterX = Math.sin(pose.torsoTilt) * (torsoLen + u * 0.13);
  const headCenterY = hipY - Math.cos(pose.torsoTilt) * (torsoLen + u * 0.13);
  drawHead(ctx, fighter, headCenterX, headCenterY, u, pose);

  // 7. Front Arm + Articulated Fist/Hand + Primary Weapon
  const fShX = torsoTopX + u * 0.062;
  const fShY = torsoTopY + u * 0.025;
  const fElbX = fShX + Math.sin(pose.frontArmAngle) * upperArmLen;
  const fElbY = fShY + Math.cos(pose.frontArmAngle) * upperArmLen;
  const fHandX = fElbX + Math.sin(pose.frontArmAngle + pose.frontForearmAngle) * forearmLen;
  const fHandY = fElbY + Math.cos(pose.frontArmAngle + pose.frontForearmAngle) * forearmLen;
  drawMuscularArm(
    ctx,
    fShX,
    fShY,
    fElbX,
    fElbY,
    fHandX,
    fHandY,
    u,
    pal.skin,
    pal.skinShadow,
    giColor,
    beltColor,
    lw,
    openHands,
    isHeavy
  );

  const weaponAngle = Math.atan2(fHandY - fElbY, fHandX - fElbX);
  drawWeapon(ctx, fighter, fHandX, fHandY, weaponAngle, u, pose.weaponSwing);

  // 8. Guard Energy Barrier
  if (pose.guardShield) {
    ctx.save();
    const gGrad = ctx.createRadialGradient(u * 0.14, -u * 0.38, u * 0.04, u * 0.14, -u * 0.38, u * 0.3);
    gGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
    gGrad.addColorStop(0.75, pal.weaponGlow + '55');
    gGrad.addColorStop(1, '#ffffffaa');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.arc(u * 0.12, -u * 0.38, u * 0.3, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.lineTo(u * 0.12, -u * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = lw * 1.1;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(u * 0.12, -u * 0.38, u * 0.3, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export interface GeneratedSpritesheet {
  texture: THREE.Texture;
  canvas?: HTMLCanvasElement;
  cellSize: number;
  portraitUrl: string;
  isExternal: boolean;
}

export class SpritesheetBank {
  private cache = new Map<string, GeneratedSpritesheet>();
  private portraitCache = new Map<string, string>();
  private readonly maxSheets: number;

  constructor(maxSheets = 16) {
    this.maxSheets = Math.max(4, maxSheets);
  }

  public getCachedSheetCount(): number {
    return this.cache.size;
  }

  private touchLru(key: string, entry: GeneratedSpritesheet): void {
    this.cache.delete(key);
    this.cache.set(key, entry);
    while (this.cache.size > this.maxSheets) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.cache.get(oldestKey);
      oldest?.texture.dispose();
      this.cache.delete(oldestKey);
    }
  }

  public getPortraitUrl(fighter: FighterConfig): string {
    const existing = this.portraitCache.get(fighter.id);
    if (existing) return existing;

    if (fighter.spriteSource?.portraitUrl) {
      this.portraitCache.set(fighter.id, fighter.spriteSource.portraitUrl);
      return fighter.spriteSource.portraitUrl;
    }

    const size = 224;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Dramatic anime action portrait backdrop
    const bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, fighter.palette.outfitDark);
    bg.addColorStop(1, fighter.palette.primary + '77');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle radial anime burst behind character
    const rad = ctx.createRadialGradient(size * 0.5, size * 0.45, size * 0.08, size * 0.5, size * 0.45, size * 0.62);
    rad.addColorStop(0, fighter.palette.weaponGlow + '55');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // Diagonal speed stripes
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = -2; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 46, 0);
      ctx.lineTo(i * 46 + 18, 0);
      ctx.lineTo(i * 46 - 62, size);
      ctx.lineTo(i * 46 - 80, size);
      ctx.closePath();
      ctx.fill();
    }

    const pose = getPoseForFrame('victory', 0, 4);
    ctx.save();
    ctx.translate(size * 0.5, size * 0.54);
    ctx.scale(1.36, 1.36);
    ctx.translate(-size * 0.5, -size * 0.42);
    drawChibiCharacter(ctx, fighter, { ...pose, auraIntensity: 0.78, expression: 'fierce' }, size);
    ctx.restore();

    const url = canvas.toDataURL('image/png');
    this.portraitCache.set(fighter.id, url);
    return url;
  }

  public clearPortraitCache(): void {
    this.portraitCache.clear();
  }

  public async preloadFighterAsync(fighter: FighterConfig, cellSize: number): Promise<GeneratedSpritesheet> {
    const key = `${fighter.id}_${cellSize}`;
    const existing = this.cache.get(key);
    if (existing) {
      this.touchLru(key, existing);
      return existing;
    }

    if (fighter.spriteSource?.sheetUrl && typeof Image !== 'undefined') {
      const externalTex = await new Promise<THREE.Texture | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.repeat.set(1 / GRID_COLS, 1 / GRID_ROWS);
          tex.needsUpdate = true;
          resolve(tex);
        };
        img.onerror = () => resolve(null);
        img.src = fighter.spriteSource!.sheetUrl!;
      });

      if (externalTex) {
        const entry: GeneratedSpritesheet = {
          texture: externalTex,
          cellSize: fighter.spriteSource.cellSize ?? cellSize,
          portraitUrl: this.getPortraitUrl(fighter),
          isExternal: true,
        };
        this.touchLru(key, entry);
        return entry;
      }
    }

    return this.getSpritesheet(fighter, cellSize);
  }

  public async preloadBatch(fighters: FighterConfig[], cellSize: number): Promise<void> {
    for (const fighter of fighters) {
      await this.preloadFighterAsync(fighter, cellSize);
      // Yield between sheet generations to keep UI responsive on mobile
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  public getSpritesheet(fighter: FighterConfig, cellSize: number): GeneratedSpritesheet {
    const key = `${fighter.id}_${cellSize}`;
    const cached = this.cache.get(key);
    if (cached) {
      this.touchLru(key, cached);
      return cached;
    }

    const canvas = document.createElement('canvas');
    canvas.width = GRID_COLS * cellSize;
    canvas.height = GRID_ROWS * cellSize;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let slot = 0;
    for (const item of ANIM_ORDER) {
      for (let f = 0; f < item.frames; f++) {
        const col = slot % GRID_COLS;
        const row = Math.floor(slot / GRID_COLS);
        const pose = getPoseForFrame(item.state, f, item.frames);

        ctx.save();
        ctx.translate(col * cellSize, row * cellSize);
        ctx.beginPath();
        ctx.rect(0, 0, cellSize, cellSize);
        ctx.clip();
        drawChibiCharacter(ctx, fighter, pose, cellSize);
        ctx.restore();

        slot++;
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.repeat.set(1 / GRID_COLS, 1 / GRID_ROWS);
    texture.needsUpdate = true;

    const portraitUrl = this.getPortraitUrl(fighter);
    const entry: GeneratedSpritesheet = {
      texture,
      canvas,
      cellSize,
      portraitUrl,
      isExternal: false,
    };
    this.touchLru(key, entry);
    return entry;
  }

  public disposeAll(): void {
    this.cache.forEach((entry) => entry.texture.dispose());
    this.cache.clear();
  }
}

export class SpriteAnimator {
  private currentState: AnimationState = 'idle';
  private elapsed = 0;
  private currentFrame = 0;
  private finished = false;
  private transformTintColor: THREE.Color | null = null;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly texture: THREE.Texture;

  constructor(texture: THREE.Texture) {
    this.texture = texture.clone();
    this.texture.needsUpdate = true;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.applyFrameUV();
  }

  public getMaterial(): THREE.MeshBasicMaterial {
    return this.material;
  }

  public setState(state: AnimationState, forceReset = false): void {
    if (this.currentState === state && !forceReset) return;
    this.currentState = state;
    this.elapsed = 0;
    this.currentFrame = 0;
    this.finished = false;
    this.applyFrameUV();
  }

  public getState(): AnimationState {
    return this.currentState;
  }

  public getCurrentFrame(): number {
    return this.currentFrame;
  }

  public isFinished(): boolean {
    return this.finished;
  }

  public setTransformTint(hexColor: number | null): void {
    this.transformTintColor = hexColor !== null ? new THREE.Color(hexColor) : null;
  }

  public setHitFlash(flash: number): void {
    if (flash > 0) {
      this.material.color.setRGB(1.85, 1.32, 1.32);
    } else if (this.transformTintColor) {
      // Subtle luminous aura tint without washing out artwork
      this.material.color.setRGB(
        1 + this.transformTintColor.r * 0.28,
        1 + this.transformTintColor.g * 0.28,
        1 + this.transformTintColor.b * 0.28
      );
    } else {
      this.material.color.setRGB(1, 1, 1);
    }
  }

  /**
   * Synchronizes an attack animation strictly to combat move progress so startup/active/recovery
   * match frame data 1:1 and pause cleanly during hitstop.
   */
  public syncToProgress(progress01: number): void {
    const meta = ANIM_TRACKS[this.currentState];
    const clamped = Math.max(0, Math.min(0.9999, progress01));
    this.currentFrame = Math.min(meta.frameCount - 1, Math.floor(clamped * meta.frameCount));
    this.finished = progress01 >= 1;
    this.applyFrameUV();
  }

  public update(dt: number, frozen = false): void {
    if (frozen) return;
    const meta = ANIM_TRACKS[this.currentState];
    this.elapsed += dt;
    const rawFrame = Math.floor(this.elapsed * meta.fps);

    if (meta.loop) {
      this.currentFrame = rawFrame % meta.frameCount;
    } else if (rawFrame >= meta.frameCount - 1) {
      this.currentFrame = meta.frameCount - 1;
      this.finished = true;
    } else {
      this.currentFrame = rawFrame;
    }

    this.applyFrameUV();
  }

  private applyFrameUV(): void {
    const meta = ANIM_TRACKS[this.currentState];
    const slot = meta.startSlot + this.currentFrame;
    const col = slot % GRID_COLS;
    const row = Math.floor(slot / GRID_COLS);

    this.texture.offset.set(col / GRID_COLS, 1 - (row + 1) / GRID_ROWS);
    this.texture.repeat.set(1 / GRID_COLS, 1 / GRID_ROWS);
  }

  public dispose(): void {
    this.texture.dispose();
    this.material.dispose();
  }
}
