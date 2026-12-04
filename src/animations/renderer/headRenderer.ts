import { FighterConfig } from '../../core/types';
import { ChibiPose } from '../chibiPose';
import {
  drawCreviceAO,
  drawGlossySpecularHighlight,
  fill3DVolumePath,
  hexWithAlpha,
  MaterialFinish,
  mixHex,
  softEdgeColor,
} from './toy3d';
import { EffectiveVisual, shadeColor, tintColor } from './visualResolve';

function hairFinishFor(vis: EffectiveVisual): MaterialFinish {
  return vis.figurineFinish === 'metallic_armor' ? 'gloss_hair' : 'gloss_hair';
}

function drawSculptedHairLockSheen(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  hairColor: string,
  lw: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, lw * 0.95);
  ctx.strokeStyle = hexWithAlpha(tintColor(hairColor, 0.58), 0.55);
  ctx.stroke();
  ctx.restore();
}

export function drawHead(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  cx: number,
  cy: number,
  u: number,
  pose: ChibiPose
): void {
  const pal = vis.palette;
  const lw = Math.max(1.6, u * 0.019);
  const headR = u * 0.194 * vis.build.headScale;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(pose.headTilt);

  const hairShadow = shadeColor(pal.hair, 0.34);
  const hairSheen = tintColor(pal.hair, 0.42);

  // 1. Sculpted 3D Back Hair Silhouette
  drawBackHair(ctx, vis, pose, headR, lw);

  // 2. Soft 3D Vinyl Side Ear (+ Hanafuda Earrings)
  ctx.save();
  const earX = -headR * 0.93;
  const earY = headR * 0.14;
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(earX, earY, headR * 0.19, headR * 0.25, -0.18, 0, Math.PI * 2);
    },
    { cx: earX, cy: earY, rx: headR * 0.19, ry: headR * 0.25 },
    pal.skin,
    'vinyl_skin',
    lw,
    0.45
  );
  drawCreviceAO(ctx, earX + headR * 0.03, earY + headR * 0.03, headR * 0.1, headR * 0.15, -0.18, 0.3, shadeColor(pal.skinShadow, 0.25));

  if (vis.faceMark === 'hanafuda') {
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.roundRect(earX - headR * 0.08, earY + headR * 0.22, headR * 0.17, headR * 0.27, headR * 0.03);
      },
      { cx: earX, cy: earY + headR * 0.35, rx: headR * 0.09, ry: headR * 0.14 },
      '#f8fafc',
      'satin_jacket',
      lw * 0.7,
      0.45
    );
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(earX + headR * 0.005, earY + headR * 0.34, headR * 0.052, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Cute Chibi 3D Vinyl Face Volume
  const buildFacePath = () => {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.95, -headR * 0.08);
    ctx.bezierCurveTo(-headR * 0.95, -headR * 1.04, headR * 0.96, -headR * 1.04, headR * 0.95, -headR * 0.02);
    ctx.bezierCurveTo(headR * 0.97, headR * 0.64, headR * 0.48, headR * 0.94, headR * 0.12, headR * 0.98);
    ctx.quadraticCurveTo(-headR * 0.46, headR * 0.94, -headR * 0.82, headR * 0.5);
    ctx.quadraticCurveTo(-headR * 0.95, headR * 0.26, -headR * 0.95, -headR * 0.08);
    ctx.closePath();
  };

  fill3DVolumePath(
    ctx,
    buildFacePath,
    { cx: 0, cy: 0, rx: headR, ry: headR },
    pal.skin,
    'vinyl_skin',
    lw,
    0.42
  );

  // Subsurface cheek blush, jaw bounce, and hair-root cast AO clipped inside face
  ctx.save();
  buildFacePath();
  ctx.clip();

  // Soft cast shadow from bangs along top forehead
  drawCreviceAO(ctx, 0, -headR * 0.62, headR * 0.95, headR * 0.42, 0, 0.22, shadeColor(pal.skinShadow, 0.35));

  // Cute figurine rosy vinyl cheeks
  const blushTint = mixHex('#ff7b72', pal.skinShadow, 0.22);
  drawCreviceAO(ctx, -headR * 0.28, headR * 0.36, headR * 0.2, headR * 0.12, 0.1, 0.26, blushTint);
  drawCreviceAO(ctx, headR * 0.68, headR * 0.34, headR * 0.16, headR * 0.11, -0.1, 0.26, blushTint);

  // Subtle nose-bridge / cheek vinyl bounce sheen
  drawGlossySpecularHighlight(ctx, headR * 0.26, headR * 0.26, headR * 0.14, headR * 0.09, -0.2, 0.2);

  // Lower jaw soft AO curvature
  drawCreviceAO(ctx, -headR * 0.14, headR * 0.94, headR * 0.68, headR * 0.22, 0.06, 0.22, shadeColor(pal.skinShadow, 0.3));
  ctx.restore();

  // 4. Oni / Hollow Half-Mask (3D sculpted bone/porcelain)
  if (vis.faceMark === 'oni_mask' || fighter.accessory === 'oni_mask') {
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.88, headR * 0.14);
        ctx.lineTo(headR * 0.18, headR * 0.42);
        ctx.lineTo(headR * 0.08, headR * 0.95);
        ctx.quadraticCurveTo(-headR * 0.76, headR * 0.82, -headR * 0.88, headR * 0.14);
        ctx.closePath();
      },
      { cx: -headR * 0.35, cy: headR * 0.54, rx: headR * 0.55, ry: headR * 0.44 },
      '#f8fafc',
      'satin_jacket',
      lw,
      0.52
    );
  }

  if (vis.hollowMaskHalf) {
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.94, -headR * 0.35);
        ctx.quadraticCurveTo(-headR * 0.2, -headR * 0.85, headR * 0.12, -headR * 0.1);
        ctx.lineTo(-headR * 0.08, headR * 0.75);
        ctx.quadraticCurveTo(-headR * 0.82, headR * 0.62, -headR * 0.94, -headR * 0.35);
        ctx.closePath();
      },
      { cx: -headR * 0.42, cy: headR * 0.15, rx: headR * 0.55, ry: headR * 0.6 },
      '#f8fafc',
      'satin_jacket',
      lw,
      0.55
    );
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = lw * 0.78;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-headR * 0.62, -headR * 0.42);
    ctx.lineTo(-headR * 0.2, headR * 0.48);
    ctx.stroke();
  }

  // 5. Glossy 3D Figurine Eyes
  const eyeY = headR * 0.06;
  drawEyes(ctx, vis, pose, headR, eyeY, lw);

  // 6. Sculpted Face Marks (Whiskers, Scars, Cursed Tattoos, Glasses, Mustache)
  drawFaceMarks(ctx, vis, headR, eyeY, lw);

  // 7. Cute 3D Nose Button & Mouth
  drawNoseAndMouth(ctx, vis, pose, headR, lw);

  // 8. Sculpted 3D Front Hair Crown & Bangs
  drawFrontHair(ctx, vis, headR, lw, hairShadow, hairSheen, fighter.id);

  // 9. 3D Headgear (Brushed Metal Headbands, Woven Straw Hat, Plush Cap, Visor, Ronin Hat)
  drawHeadgear(ctx, fighter, vis, pose, headR, eyeY, lw);

  ctx.restore();
}

function drawBackHair(
  ctx: CanvasRenderingContext2D,
  vis: EffectiveVisual,
  pose: ChibiPose,
  headR: number,
  lw: number
): void {
  const pal = vis.palette;
  const finish = hairFinishFor(vis);

  const paintBackHairPath = (build: () => void, cx: number, cy: number, rx: number, ry: number) => {
    fill3DVolumePath(ctx, build, { cx, cy, rx, ry }, pal.hair, finish, lw, 0.56);
    if (pal.hairTip && pal.hairTip !== pal.hair) {
      ctx.save();
      build();
      ctx.clip();
      const tipGrad = ctx.createRadialGradient(cx, cy - ry * 0.45, ry * 0.1, cx, cy, ry * 1.1);
      tipGrad.addColorStop(0, hexWithAlpha(pal.hairTip, 0.48));
      tipGrad.addColorStop(0.55, hexWithAlpha(pal.hairTip, 0.15));
      tipGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tipGrad;
      ctx.fillRect(cx - rx * 1.3, cy - ry * 1.3, rx * 2.6, ry * 2.6);
      ctx.restore();
    }
  };

  switch (vis.hairVariant) {
    case 'goku_palm':
    case 'gohan_beast': {
      const boost = vis.hairVariant === 'gohan_beast' ? 1.24 : 1.04;
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.85, headR * 0.15);
        ctx.lineTo(-headR * 1.54 * boost, -headR * 0.08);
        ctx.lineTo(-headR * 1.02, -headR * 0.28);
        ctx.lineTo(-headR * 1.58 * boost, -headR * 0.62);
        ctx.lineTo(-headR * 0.92, -headR * 0.72);
        ctx.lineTo(-headR * 1.15 * boost, -headR * 1.48 * boost);
        ctx.lineTo(-headR * 0.34, -headR * 1.02);
        ctx.lineTo(headR * 0.18, -headR * 1.52 * boost);
        ctx.lineTo(headR * 0.46, -headR * 1.02);
        ctx.lineTo(headR * 1.38 * boost, -headR * 1.12);
        ctx.lineTo(headR * 0.88, -headR * 0.62);
        ctx.lineTo(headR * 1.34 * boost, -headR * 0.28);
        ctx.lineTo(headR * 0.85, -headR * 0.06);
        ctx.closePath();
      };
      paintBackHairPath(build, 0, -headR * 0.52, headR * 1.65, headR * 1.18);
      drawSculptedHairLockSheen(ctx, -headR * 0.7, -headR * 0.92, -headR * 0.95, -headR * 1.18, -headR * 1.1 * boost, -headR * 1.36 * boost, pal.hair, lw);
      drawSculptedHairLockSheen(ctx, headR * 0.1, -headR * 1.02, headR * 0.14, -headR * 1.24, headR * 0.16, -headR * 1.42 * boost, pal.hair, lw);
      break;
    }

    case 'vegeta_flame':
    case 'flame':
    case 'gojo_fluff':
    case 'garou_horns': {
      const twinHorns = vis.hairVariant === 'garou_horns';
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.86, headR * 0.12);
        ctx.lineTo(-headR * (twinHorns ? 1.52 : 1.18), -headR * 0.88);
        ctx.lineTo(-headR * 0.55, -headR * (twinHorns ? 0.95 : 1.42));
        ctx.lineTo(0, -headR * (twinHorns ? 1.04 : 1.62));
        ctx.lineTo(headR * 0.58, -headR * (twinHorns ? 1.0 : 1.42));
        ctx.lineTo(headR * (twinHorns ? 1.48 : 1.15), -headR * 0.84);
        ctx.lineTo(headR * 0.88, -headR * 0.12);
        ctx.closePath();
      };
      paintBackHairPath(build, 0, -headR * 0.65, headR * 1.5, headR * 1.1);
      drawSculptedHairLockSheen(ctx, -headR * 0.45, -headR * 1.0, 0, -headR * 1.44, headR * 0.45, -headR * 1.0, pal.hair, lw);
      break;
    }

    case 'madara_mane':
    case 'broly_wild':
    case 'wild': {
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.88, headR * 0.55);
        ctx.lineTo(-headR * 1.58, headR * 0.18);
        ctx.lineTo(-headR * 1.22, -headR * 0.2);
        ctx.lineTo(-headR * 1.6, -headR * 0.68);
        ctx.lineTo(-headR * 1.02, -headR * 0.86);
        ctx.lineTo(-headR * 1.12, -headR * 1.48);
        ctx.lineTo(-headR * 0.22, -headR * 1.1);
        ctx.lineTo(headR * 0.25, -headR * 1.5);
        ctx.lineTo(headR * 0.72, -headR * 0.96);
        ctx.lineTo(headR * 1.42, -headR * 1.02);
        ctx.lineTo(headR * 1.04, -headR * 0.35);
        ctx.lineTo(headR * 1.3, headR * 0.12);
        ctx.closePath();
      };
      paintBackHairPath(build, -headR * 0.1, -headR * 0.5, headR * 1.65, headR * 1.25);
      break;
    }

    case 'kenpachi_bells': {
      const tips: Array<[number, number]> = [
        [-1.38, -0.45],
        [-1.2, -1.2],
        [-0.4, -1.52],
        [0.42, -1.5],
        [1.15, -1.14],
      ];
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.9, headR * 0.12);
        for (let i = 0; i < tips.length; i++) {
          ctx.lineTo(headR * tips[i][0], headR * tips[i][1]);
          ctx.lineTo(headR * (tips[i][0] * 0.65 + 0.18), headR * -0.92);
        }
        ctx.lineTo(headR * 0.9, -headR * 0.12);
        ctx.closePath();
      };
      paintBackHairPath(build, 0, -headR * 0.65, headR * 1.45, headR * 1.05);
      for (const [bx, by] of tips) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(headR * bx, headR * by, headR * 0.11, 0, Math.PI * 2);
          },
          { cx: headR * bx, cy: headR * by, rx: headR * 0.11, ry: headR * 0.11 },
          '#facc15',
          'brushed_metal',
          lw * 0.7,
          0.55
        );
      }
      break;
    }

    case 'twintails':
    case 'tatsumaki_curls': {
      for (const side of [-1, 1]) {
        const build = () => {
          ctx.beginPath();
          ctx.moveTo(side * headR * 0.72, -headR * 0.35);
          ctx.quadraticCurveTo(
            side * headR * 1.52,
            headR * (0.08 + pose.scarfWave * 0.16),
            side * headR * 1.22,
            headR * (vis.hairVariant === 'tatsumaki_curls' ? 0.68 : 1.15)
          );
          ctx.quadraticCurveTo(side * headR * 0.82, headR * 0.62, side * headR * 0.68, -headR * 0.04);
          ctx.closePath();
        };
        paintBackHairPath(build, side * headR * 1.08, headR * 0.35, headR * 0.5, headR * 0.8);
      }
      break;
    }

    case 'ribbons': {
      for (const side of [-1, 1]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(side * headR * 0.58, -headR * 0.56);
            ctx.quadraticCurveTo(
              side * headR * 1.38,
              -headR * 0.18,
              side * headR * 1.22,
              headR * (0.86 - pose.scarfWave * 0.22)
            );
            ctx.lineTo(side * headR * 0.86, headR * 0.66);
            ctx.closePath();
          },
          { cx: side * headR * 0.98, cy: headR * 0.12, rx: headR * 0.45, ry: headR * 0.75 },
          pal.primary,
          'satin_jacket',
          lw,
          0.5
        );
      }
      break;
    }

    case 'long':
    case 'nezuko_waves':
    case 'erza_scarlet':
    case 'byakuya_kenseikan': {
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.88, -headR * 0.3);
        ctx.quadraticCurveTo(-headR * 1.38, headR * 0.35, -headR * 1.12, headR * (1.26 + pose.scarfWave * 0.14));
        ctx.lineTo(-headR * 0.48, headR * 1.12);
        ctx.quadraticCurveTo(0, -headR * 0.9, headR * 0.84, -headR * 0.2);
        ctx.closePath();
      };
      paintBackHairPath(build, -headR * 0.2, headR * 0.35, headR * 1.2, headR * 1.0);
      if (vis.hairVariant === 'nezuko_waves') {
        ctx.save();
        build();
        ctx.clip();
        ctx.fillStyle = pal.hairTip;
        ctx.fillRect(-headR * 1.2, headR * 0.9, headR * 0.75, headR * 0.4);
        ctx.restore();
      }
      break;
    }

    case 'ponytail':
    case 'itachi_low_tail':
    case 'giyu_tied':
    case 'eren_tied': {
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.78, -headR * 0.42);
        ctx.quadraticCurveTo(-headR * 1.52, -headR * 0.3, -headR * 1.58, headR * (0.5 - pose.scarfWave * 0.16));
        ctx.lineTo(-headR * 1.18, headR * 0.56);
        ctx.quadraticCurveTo(-headR * 0.94, -headR * 0.08, -headR * 0.68, -headR * 0.25);
        ctx.closePath();
      };
      paintBackHairPath(build, -headR * 1.15, headR * 0.05, headR * 0.52, headR * 0.58);
      break;
    }

    case 'sasuke_duckbutt':
    case 'naruto_spiky':
    case 'ichigo_spiky':
    case 'megumi_urchin':
    case 'natsu_pink':
    case 'spiky':
    case 'swept':
    case 'dual_tone': {
      const build = () => {
        ctx.beginPath();
        ctx.moveTo(-headR * 0.85, headR * 0.15);
        ctx.lineTo(-headR * 1.44, -headR * 0.12);
        ctx.lineTo(-headR * 1.04, -headR * 0.35);
        ctx.lineTo(-headR * 1.46, -headR * 0.72);
        ctx.lineTo(-headR * 0.88, -headR * 0.78);
        ctx.lineTo(-headR * 0.94, -headR * 1.42);
        ctx.lineTo(-headR * 0.28, -headR * 1.02);
        ctx.lineTo(headR * 0.18, -headR * 1.46);
        ctx.lineTo(headR * 0.52, -headR * 0.98);
        ctx.lineTo(headR * 1.3, -headR * 1.04);
        ctx.lineTo(headR * 0.86, -headR * 0.48);
        ctx.lineTo(headR * 1.16, -headR * 0.2);
        ctx.lineTo(headR * 0.82, -headR * 0.08);
        ctx.closePath();
      };
      paintBackHairPath(build, 0, -headR * 0.55, headR * 1.48, headR * 1.08);
      if (vis.hairVariant === 'dual_tone' && pal.hairTip && pal.hairTip !== pal.hair) {
        ctx.save();
        build();
        ctx.clip();
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.rect(0, -headR * 1.7, headR * 1.6, headR * 2.1);
          },
          { cx: headR * 0.65, cy: -headR * 0.55, rx: headR * 0.85, ry: headR * 0.95 },
          pal.hairTip,
          finish,
          0,
          0
        );
        ctx.restore();
      }
      // Sculpted volumetric ridge speculars along top spikes
      drawSculptedHairLockSheen(ctx, -headR * 0.72, -headR * 0.92, -headR * 0.84, -headR * 1.16, -headR * 0.92, -headR * 1.35, pal.hair, lw);
      drawSculptedHairLockSheen(ctx, headR * 0.02, -headR * 0.98, headR * 0.12, -headR * 1.22, headR * 0.17, -headR * 1.39, pal.hair, lw);
      drawSculptedHairLockSheen(ctx, headR * 0.65, -headR * 0.88, headR * 0.95, -headR * 0.96, headR * 1.2, -headR * 1.0, pal.hairTip || pal.hair, lw);
      break;
    }

    default:
      break;
  }
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  vis: EffectiveVisual,
  pose: ChibiPose,
  headR: number,
  eyeY: number,
  lw: number
): void {
  const pal = vis.palette;
  const eyePositions = [
    { x: -headR * 0.07, sx: 0.98 },
    { x: headR * 0.56, sx: 0.88 },
  ];

  for (let idx = 0; idx < eyePositions.length; idx++) {
    const ep = eyePositions[idx];
    ctx.save();
    ctx.translate(ep.x, eyeY);
    ctx.scale(ep.sx, 1);

    if (pose.expression === 'ko') {
      ctx.strokeStyle = softEdgeColor(pal.skinShadow, 0.65, 0.92);
      ctx.lineWidth = lw * 0.95;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-headR * 0.12, -headR * 0.1);
      ctx.lineTo(headR * 0.12, headR * 0.1);
      ctx.moveTo(headR * 0.12, -headR * 0.1);
      ctx.lineTo(-headR * 0.12, headR * 0.1);
      ctx.stroke();
    } else if (pose.expression === 'pain') {
      ctx.strokeStyle = softEdgeColor(pal.skinShadow, 0.68, 0.94);
      ctx.lineWidth = lw * 1.0;
      ctx.lineCap = 'round';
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
      const ew = headR * 0.19;
      const eh = headR * 0.265;

      // Soft orbital socket AO shadow around eye
      drawCreviceAO(ctx, 0, -eh * 0.12, ew * 1.25, eh * 1.18, 0, 0.16, shadeColor(pal.skinShadow, 0.3));

      // 3D Curved Sclera with top lid shadow gradient
      ctx.beginPath();
      ctx.ellipse(0, 0, ew, eh, 0, 0, Math.PI * 2);
      if (vis.eyeStyle === 'cyborg' || vis.eyeStyle === 'demon') {
        const darkGrad = ctx.createRadialGradient(0, eh * 0.15, ew * 0.1, 0, 0, eh);
        darkGrad.addColorStop(0, '#27272a');
        darkGrad.addColorStop(1, '#09090b');
        ctx.fillStyle = darkGrad;
      } else {
        const scleraGrad = ctx.createLinearGradient(0, -eh, 0, eh);
        scleraGrad.addColorStop(0, '#cbd5e1');
        scleraGrad.addColorStop(0.28, '#f8fafc');
        scleraGrad.addColorStop(0.85, '#ffffff');
        scleraGrad.addColorStop(1, '#e2e8f0');
        ctx.fillStyle = scleraGrad;
      }
      ctx.fill();
      ctx.lineWidth = lw * 0.45;
      ctx.strokeStyle = softEdgeColor(pal.skinShadow, 0.52, 0.65);
      ctx.stroke();

      // Glossy 3D multi-stop iris
      const irisCx = ew * 0.14;
      const irisCy = eh * 0.04;
      const irisRx = ew * 0.68;
      const irisRy = eh * 0.72;
      ctx.beginPath();
      ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
      const irisGrad = ctx.createRadialGradient(
        irisCx,
        irisCy + irisRy * 0.36,
        irisRx * 0.08,
        irisCx,
        irisCy - irisRy * 0.1,
        irisRy
      );
      irisGrad.addColorStop(0, tintColor(pal.eye, 0.56));
      irisGrad.addColorStop(0.45, pal.eye);
      irisGrad.addColorStop(0.86, shadeColor(pal.eye, 0.48));
      irisGrad.addColorStop(1, shadeColor(pal.eye, 0.66));
      ctx.fillStyle = irisGrad;
      ctx.fill();

      // Lower glowing bounce crescent inside iris
      ctx.beginPath();
      ctx.ellipse(irisCx, irisCy + irisRy * 0.42, irisRx * 0.55, irisRy * 0.25, 0, 0, Math.PI * 2);
      ctx.fillStyle = hexWithAlpha(tintColor(pal.eye, 0.72), 0.55);
      ctx.fill();

      if (vis.eyeStyle === 'rinnegan') {
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = lw * 0.42;
        for (const rMult of [0.35, 0.62]) {
          ctx.beginPath();
          ctx.ellipse(irisCx, irisCy, irisRx * rMult, irisRy * rMult, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (vis.eyeStyle === 'sharingan') {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = lw * 0.42;
        ctx.beginPath();
        ctx.ellipse(irisCx, irisCy, irisRx * 0.62, irisRy * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (vis.eyeStyle === 'sage') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(irisCx - irisRx * 0.48, irisCy - irisRy * 0.14, irisRx * 0.96, irisRy * 0.28);
      }

      // Pupil
      if (vis.eyeStyle !== 'sage') {
        ctx.beginPath();
        ctx.ellipse(
          irisCx + ew * 0.02,
          irisCy + eh * 0.02,
          ew * 0.3,
          vis.eyeStyle === 'slit' ? eh * 0.56 : eh * 0.36,
          0,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = vis.eyeStyle === 'six_eyes' ? '#e0f2fe' : '#0b0914';
        ctx.fill();
      }

      // Dual glossy 3D figurine catchlights
      ctx.beginPath();
      ctx.ellipse(irisCx - ew * 0.22, irisCy - eh * 0.26, ew * 0.23, eh * 0.19, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(irisCx + ew * 0.24, irisCy + eh * 0.26, ew * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      ctx.fill();

      // Sculpted upper eyelash rim (deep dark tint matching hair/skin instead of raw black)
      ctx.strokeStyle = shadeColor(pal.skinShadow, 0.72);
      ctx.lineWidth = lw * 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-ew * 1.04, -eh * 0.46);
      ctx.quadraticCurveTo(0, -eh * 1.12, ew * 1.04, -eh * 0.42);
      ctx.stroke();

      // Sculpted volumetric eyebrow tinted toward hair pigment
      const browColor = mixHex(pal.hair, shadeColor(pal.skinShadow, 0.55), 0.35);
      ctx.strokeStyle = browColor;
      ctx.lineWidth = lw * 0.92;
      ctx.beginPath();
      if (pose.expression === 'fierce' || pose.expression === 'shout') {
        const innerDrop = idx === 0 ? -eh * 0.96 : -eh * 1.24;
        const outerLift = idx === 0 ? -eh * 1.3 : -eh * 0.94;
        ctx.moveTo(-ew * 1.02, outerLift);
        ctx.lineTo(ew * 0.94, innerDrop);
      } else {
        ctx.moveTo(-ew * 0.94, -eh * 1.2);
        ctx.lineTo(ew * 0.9, -eh * 1.12);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawFaceMarks(
  ctx: CanvasRenderingContext2D,
  vis: EffectiveVisual,
  headR: number,
  eyeY: number,
  lw: number
): void {
  const lineTint = softEdgeColor(vis.palette.skinShadow, 0.65, 0.75);
  ctx.strokeStyle = lineTint;
  ctx.lineCap = 'round';
  switch (vis.faceMark) {
    case 'whiskers': {
      ctx.lineWidth = lw * 0.56;
      for (const side of [-1, 1]) {
        const bx = side === -1 ? -headR * 0.56 : headR * 0.62;
        for (const dy of [0.22, 0.33, 0.44]) {
          ctx.beginPath();
          ctx.moveTo(bx, headR * dy);
          ctx.lineTo(bx + side * headR * 0.21, headR * (dy + 0.02));
          ctx.stroke();
        }
      }
      break;
    }
    case 'cheek_scar':
    case 'eye_scar': {
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = lw * 0.68;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.2, eyeY - headR * 0.22);
      ctx.lineTo(-headR * 0.04, eyeY + headR * 0.38);
      ctx.stroke();
      break;
    }
    case 'forehead_scar': {
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = lw * 0.78;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.32, -headR * 0.62);
      ctx.lineTo(-headR * 0.14, -headR * 0.42);
      ctx.lineTo(-headR * 0.26, -headR * 0.26);
      ctx.stroke();
      break;
    }
    case 'eyepatch': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(-headR * 0.07, eyeY, headR * 0.22, headR * 0.28, 0, 0, Math.PI * 2);
        },
        { cx: -headR * 0.07, cy: eyeY, rx: headR * 0.22, ry: headR * 0.28 },
        '#18181b',
        'leather',
        lw * 0.75,
        0.5
      );
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = lw * 0.7;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.92, eyeY - headR * 0.25);
      ctx.lineTo(headR * 0.82, eyeY - headR * 0.45);
      ctx.stroke();
      break;
    }
    case 'cursed_tattoos':
    case 'titan_marks': {
      ctx.strokeStyle = vis.faceMark === 'titan_marks' ? '#881337' : '#18181b';
      ctx.lineWidth = lw * 0.68;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.18, eyeY + headR * 0.26);
      ctx.lineTo(-headR * 0.3, eyeY + headR * 0.56);
      ctx.moveTo(headR * 0.52, eyeY + headR * 0.26);
      ctx.lineTo(headR * 0.62, eyeY + headR * 0.54);
      ctx.stroke();
      break;
    }
    case 'bamboo_muzzle': {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-headR * 0.9, headR * 0.48, headR * 0.66, headR * 0.11);
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.26, headR * 0.42, headR * 0.88, headR * 0.28, headR * 0.1);
        },
        { cx: headR * 0.18, cy: headR * 0.56, rx: headR * 0.45, ry: headR * 0.15 },
        '#16a34a',
        'satin_jacket',
        lw * 0.8,
        0.48
      );
      break;
    }
    case 'swirly_brow': {
      ctx.strokeStyle = softEdgeColor(vis.palette.hair, 0.55, 0.88);
      ctx.lineWidth = lw * 0.62;
      ctx.beginPath();
      ctx.arc(headR * 0.56, eyeY - headR * 0.34, headR * 0.09, 0, Math.PI * 1.7);
      ctx.stroke();
      break;
    }
    case 'mustache': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-headR * 0.22, headR * 0.46);
          ctx.quadraticCurveTo(headR * 0.22, headR * 0.34, headR * 0.68, headR * 0.48);
          ctx.quadraticCurveTo(headR * 0.22, headR * 0.62, -headR * 0.22, headR * 0.46);
          ctx.closePath();
        },
        { cx: headR * 0.23, cy: headR * 0.48, rx: headR * 0.45, ry: headR * 0.14 },
        vis.palette.hair,
        'gloss_hair',
        lw * 0.72,
        0.45
      );
      break;
    }
    case 'red_glasses': {
      for (const gx of [-headR * 0.07, headR * 0.56]) {
        const gr = gx < 0 ? headR * 0.19 : headR * 0.17;
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(gx, eyeY, gr, 0, Math.PI * 2);
          },
          { cx: gx, cy: eyeY, rx: gr, ry: gr },
          '#f59e0b',
          'crystal_energy',
          lw * 0.68,
          0.55
        );
      }
      break;
    }
    case 'cheek_paint': {
      ctx.fillStyle = hexWithAlpha(vis.palette.accent, 0.88);
      ctx.beginPath();
      ctx.roundRect(-headR * 0.52, eyeY + headR * 0.22, headR * 0.24, headR * 0.09, headR * 0.04);
      ctx.fill();
      break;
    }
    case 'ninja_mask': {
      // Lower-face sculpted shinobi cloth mask (Kakashi)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-headR * 0.88, eyeY + headR * 0.08);
          ctx.quadraticCurveTo(headR * 0.18, eyeY + headR * 0.02, headR * 0.93, eyeY + headR * 0.12);
          ctx.bezierCurveTo(headR * 0.92, headR * 0.68, headR * 0.45, headR * 0.95, headR * 0.12, headR * 0.98);
          ctx.quadraticCurveTo(-headR * 0.52, headR * 0.94, -headR * 0.86, headR * 0.45);
          ctx.closePath();
        },
        { cx: headR * 0.05, cy: headR * 0.56, rx: headR * 0.85, ry: headR * 0.44 },
        '#1e293b',
        'matte_cloth',
        lw * 0.72,
        0.5
      );
      break;
    }
    case 'chakra_rods': {
      // Metallic Akatsuki Rinnegan piercings along nose bridge & cheeks (Pain)
      for (const [px, py] of [
        [0.14, 0.22],
        [0.34, 0.22],
        [-0.3, 0.34],
        [-0.26, 0.46],
        [0.62, 0.34],
      ]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(headR * px, headR * py, headR * 0.032, 0, Math.PI * 2);
          },
          { cx: headR * px, cy: headR * py, rx: headR * 0.032, ry: headR * 0.032 },
          '#94a3b8',
          'brushed_metal',
          lw * 0.4,
          0.5
        );
      }
      break;
    }
    case 'freckles': {
      ctx.fillStyle = softEdgeColor(vis.palette.skinShadow, 0.62, 0.72);
      for (const [fx, fy] of [
        [-0.36, 0.3],
        [-0.25, 0.36],
        [-0.38, 0.4],
        [0.58, 0.3],
        [0.69, 0.35],
      ]) {
        ctx.beginPath();
        ctx.arc(headR * fx, headR * fy, headR * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default:
      break;
  }
}

function drawNoseAndMouth(
  ctx: CanvasRenderingContext2D,
  vis: EffectiveVisual,
  pose: ChibiPose,
  headR: number,
  lw: number
): void {
  if (vis.faceMark === 'bamboo_muzzle' || vis.faceMark === 'ninja_mask') return;

  const pal = vis.palette;
  // Cute sculpted 3D figurine button nose with tiny underside AO + warm specular pinpoint
  drawCreviceAO(ctx, headR * 0.26, headR * 0.37, headR * 0.085, headR * 0.055, 0, 0.25, shadeColor(pal.skinShadow, 0.35));
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(headR * 0.27, headR * 0.32, headR * 0.068, headR * 0.052, 0, 0, Math.PI * 2);
    },
    { cx: headR * 0.27, cy: headR * 0.32, rx: headR * 0.068, ry: headR * 0.052 },
    tintColor(pal.skin, 0.12),
    'vinyl_skin',
    lw * 0.45,
    0.22
  );

  ctx.lineWidth = lw * 0.68;
  ctx.lineCap = 'round';
  const lipColor = softEdgeColor(pal.skinShadow, 0.58, 0.85);
  ctx.strokeStyle = lipColor;

  if (pose.expression === 'shout') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-headR * 0.04, headR * 0.53);
    ctx.quadraticCurveTo(headR * 0.24, headR * 0.47, headR * 0.46, headR * 0.53);
    ctx.quadraticCurveTo(headR * 0.3, headR * 0.81, -headR * 0.04, headR * 0.53);
    ctx.closePath();
    const mGrad = ctx.createLinearGradient(0, headR * 0.5, 0, headR * 0.8);
    mGrad.addColorStop(0, '#581224');
    mGrad.addColorStop(1, '#9f1239');
    ctx.fillStyle = mGrad;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-headR * 0.06, headR * 0.46, headR * 0.58, headR * 0.12);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(headR * 0.24, headR * 0.74, headR * 0.21, headR * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (pose.expression === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(0, headR * 0.54);
    ctx.quadraticCurveTo(headR * 0.22, headR * 0.6, headR * 0.44, headR * 0.48);
    ctx.quadraticCurveTo(headR * 0.24, headR * 0.74, 0, headR * 0.54);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
  } else if (pose.expression === 'pain' || pose.expression === 'ko') {
    ctx.beginPath();
    ctx.moveTo(headR * 0.02, headR * 0.64);
    ctx.quadraticCurveTo(headR * 0.19, headR * 0.5, headR * 0.36, headR * 0.65);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(headR * 0.05, headR * 0.59);
    ctx.quadraticCurveTo(headR * 0.22, headR * 0.54, headR * 0.36, headR * 0.61);
    ctx.stroke();
  }
}

function drawFrontHair(
  ctx: CanvasRenderingContext2D,
  vis: EffectiveVisual,
  headR: number,
  lw: number,
  _hairShadow: string,
  _hairSheen: string,
  fighterId: string
): void {
  const pal = vis.palette;

  if (vis.hairVariant === 'saitama_bald' || vis.hairVariant === 'bald') {
    if (fighterId === 'freezer') {
      // Glossy purple dome carapace on Freezer's crown
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(0, -headR * 0.58, headR * 0.64, headR * 0.36, 0, 0, Math.PI * 2);
        },
        { cx: 0, cy: -headR * 0.58, rx: headR * 0.64, ry: headR * 0.36 },
        pal.primary,
        'crystal_energy',
        lw * 0.72,
        0.55
      );
      drawGlossySpecularHighlight(ctx, -headR * 0.16, -headR * 0.7, headR * 0.22, headR * 0.1, -0.25, 0.55);
    } else {
      drawGlossySpecularHighlight(ctx, -headR * 0.28, -headR * 0.56, headR * 0.22, headR * 0.14, -0.4, 0.58);
    }
    return;
  }

  const paintCrown = (build: () => void, cx = 0, cy = -headR * 0.55, rx = headR * 1.05, ry = headR * 0.75) => {
    fill3DVolumePath(ctx, build, { cx, cy, rx, ry }, pal.hair, 'gloss_hair', lw, 0.52);
    // Volumetric gloss arch across crown
    ctx.save();
    build();
    ctx.clip();
    drawGlossySpecularHighlight(ctx, headR * 0.1, -headR * 0.72, headR * 0.65, headR * 0.2, 0.08, 0.36);
    ctx.restore();
  };

  if (vis.hairVariant === 'sanji_swoop') {
    paintCrown(() => {
      ctx.beginPath();
      ctx.moveTo(-headR * 0.98, -headR * 0.05);
      ctx.quadraticCurveTo(-headR * 0.94, -headR * 1.06, 0, -headR * 1.04);
      ctx.quadraticCurveTo(headR * 0.92, -headR * 1.0, headR * 0.96, -headR * 0.15);
      ctx.lineTo(headR * 0.22, headR * 0.32);
      ctx.lineTo(-headR * 0.26, -headR * 0.24);
      ctx.lineTo(-headR * 0.85, headR * 0.18);
      ctx.closePath();
    });
    return;
  }

  if (
    vis.hairVariant === 'bob' ||
    vis.hairVariant === 'mikasa_bob' ||
    vis.hairVariant === 'zenitsu_bob' ||
    vis.hairVariant === 'twintails' ||
    vis.hairVariant === 'ribbons'
  ) {
    paintCrown(() => {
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
    });
    return;
  }

  if (
    vis.hairVariant === 'aizen_slick' ||
    vis.hairVariant === 'slicked' ||
    vis.hairVariant === 'escanor_noble' ||
    vis.hairVariant === 'levi_undercut'
  ) {
    paintCrown(() => {
      ctx.beginPath();
      ctx.moveTo(-headR * 0.96, -headR * 0.12);
      ctx.quadraticCurveTo(-headR * 0.95, -headR * 1.08, 0, -headR * 1.06);
      ctx.quadraticCurveTo(headR * 0.92, -headR * 1.02, headR * 0.92, -headR * 0.18);
      ctx.lineTo(headR * 0.44, -headR * 0.46);
      ctx.lineTo(headR * 0.34, vis.hairVariant === 'aizen_slick' ? headR * 0.12 : -headR * 0.08);
      ctx.lineTo(headR * 0.18, -headR * 0.44);
      ctx.lineTo(-headR * 0.84, -headR * 0.12);
      ctx.closePath();
    });
    return;
  }

  const buildStandardBangs = () => {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.98, -headR * 0.05);
    ctx.quadraticCurveTo(-headR * 0.92, -headR * 1.04, 0, -headR * 1.04);
    ctx.quadraticCurveTo(headR * 0.88, -headR * 1.02, headR * 0.92, -headR * 0.15);
    ctx.lineTo(headR * 0.75, -headR * 0.32);
    ctx.lineTo(headR * 0.55, -headR * 0.16);
    ctx.lineTo(headR * 0.34, -headR * 0.48);
    ctx.lineTo(headR * 0.16, -headR * 0.14);
    ctx.lineTo(-headR * 0.08, -headR * 0.52);
    ctx.lineTo(-headR * 0.36, -headR * 0.16);
    ctx.lineTo(-headR * 0.62, -headR * 0.48);
    ctx.lineTo(-headR * 0.85, headR * 0.18);
    ctx.closePath();
  };
  paintCrown(buildStandardBangs);

  if (vis.hairVariant === 'dual_tone' && pal.hairTip && pal.hairTip !== pal.hair) {
    ctx.save();
    buildStandardBangs();
    ctx.clip();
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.rect(0, -headR * 1.12, headR * 1.1, headR * 1.3);
      },
      { cx: headR * 0.5, cy: -headR * 0.55, rx: headR * 0.55, ry: headR * 0.58 },
      pal.hairTip,
      'gloss_hair',
      0,
      0
    );
    drawGlossySpecularHighlight(ctx, headR * 0.42, -headR * 0.72, headR * 0.36, headR * 0.15, 0.12, 0.36);
    ctx.restore();
  }

  if (fighterId === 'all_might') {
    for (const side of [-1, 1]) {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(side * headR * 0.08, -headR * 0.95);
          ctx.quadraticCurveTo(side * headR * 0.48, -headR * 1.56, side * headR * 0.62, -headR * 1.38);
          ctx.quadraticCurveTo(side * headR * 0.34, -headR * 1.02, side * headR * 0.24, -headR * 0.88);
          ctx.closePath();
        },
        { cx: side * headR * 0.35, cy: -headR * 1.2, rx: headR * 0.28, ry: headR * 0.3 },
        pal.hair,
        'gloss_hair',
        lw * 0.75,
        0.5
      );
    }
  } else if (fighterId === 'cell') {
    for (const side of [-1, 1]) {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(side * headR * 0.52, -headR * 0.78);
          ctx.lineTo(side * headR * 0.96, -headR * 1.48);
          ctx.lineTo(side * headR * 0.88, -headR * 0.62);
          ctx.closePath();
        },
        { cx: side * headR * 0.76, cy: -headR * 1.04, rx: headR * 0.25, ry: headR * 0.44 },
        '#09090b',
        'brushed_metal',
        lw * 0.75,
        0.55
      );
    }
  } else if (vis.hairVariant === 'meliodas_cowlick') {
    drawSculptedHairLockSheen(ctx, 0, -headR * 1.02, headR * 0.25, -headR * 1.48, headR * 0.42, -headR * 1.24, pal.hair, lw * 1.3);
  }
}

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  pose: ChibiPose,
  headR: number,
  eyeY: number,
  lw: number
): void {
  const pal = vis.palette;

  switch (vis.headgear) {
    case 'leaf_headband': {
      // Soft padded headband wrap + brushed steel curved plate + 3D rivets + swirl emblem
      const bandY = -headR * 0.59;
      const bandH = headR * 0.22;
      const bandColor = fighter.id === 'naruto' || fighter.id === 'itachi' ? '#1e293b' : pal.primary;

      // Trailing ribbon tails
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-headR * 0.96, bandY + bandH * 0.45);
          ctx.quadraticCurveTo(-headR * 1.54, bandY + bandH * 0.55 + pose.scarfWave * headR * 0.28, -headR * 1.78, bandY + headR * 0.32 + pose.scarfWave * headR * 0.32);
          ctx.lineTo(-headR * 1.58, bandY + headR * 0.45 + pose.scarfWave * headR * 0.32);
          ctx.closePath();
        },
        { cx: -headR * 1.38, cy: bandY + headR * 0.22, rx: headR * 0.42, ry: headR * 0.28 },
        bandColor,
        'satin_jacket',
        lw * 0.8,
        0.5
      );

      // Padded band
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.98, bandY, headR * 1.92, bandH, headR * 0.06);
        },
        { cx: 0, cy: bandY + bandH * 0.5, rx: headR * 0.96, ry: bandH * 0.5 },
        bandColor,
        'satin_jacket',
        lw * 0.8,
        0.5
      );

      // Brushed steel plate
      const plateX = -headR * 0.28;
      const plateW = headR * 0.82;
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(plateX, bandY + headR * 0.015, plateW, bandH - headR * 0.03, headR * 0.045);
        },
        { cx: plateX + plateW * 0.5, cy: bandY + bandH * 0.5, rx: plateW * 0.5, ry: bandH * 0.45 },
        '#cbd5e1',
        'brushed_metal',
        lw * 0.72,
        0.55
      );

      // Shiny metallic rivets on plate edges
      for (const rx of [plateX + headR * 0.075, plateX + plateW - headR * 0.075]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(rx, bandY + bandH * 0.5, headR * 0.028, 0, Math.PI * 2);
          },
          { cx: rx, cy: bandY + bandH * 0.5, rx: headR * 0.028, ry: headR * 0.028 },
          '#94a3b8',
          'brushed_metal',
          lw * 0.45,
          0.55
        );
      }

      // Engraved emblem swirl
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = lw * 0.52;
      ctx.beginPath();
      ctx.arc(plateX + plateW * 0.5, bandY + bandH * 0.5, headR * 0.055, 0, Math.PI * 1.75);
      ctx.stroke();
      break;
    }

    case 'straw_hat': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(0, -headR * 0.62, headR * 1.46, headR * 0.27, -0.06, 0, Math.PI * 2);
        },
        { cx: 0, cy: -headR * 0.62, rx: headR * 1.46, ry: headR * 0.27 },
        '#facc15',
        'satin_jacket',
        lw * 0.85,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(0, -headR * 0.62, headR * 0.88, Math.PI, 0);
          ctx.closePath();
        },
        { cx: 0, cy: -headR * 0.9, rx: headR * 0.88, ry: headR * 0.5 },
        '#fde047',
        'satin_jacket',
        lw * 0.85,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.86, -headR * 0.78, headR * 1.72, headR * 0.16, headR * 0.03);
        },
        { cx: 0, cy: -headR * 0.7, rx: headR * 0.86, ry: headR * 0.08 },
        '#dc2626',
        'matte_cloth',
        lw * 0.6,
        0.45
      );
      break;
    }

    case 'spotted_cap': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(0, -headR * 0.72, headR * 1.14, headR * 0.48, 0, 0, Math.PI * 2);
        },
        { cx: 0, cy: -headR * 0.72, rx: headR * 1.14, ry: headR * 0.48 },
        '#f8fafc',
        'satin_jacket',
        lw * 0.8,
        0.45
      );
      ctx.fillStyle = '#0f172a';
      for (const sx of [-0.6, -0.1, 0.45]) {
        ctx.beginPath();
        ctx.arc(headR * sx, -headR * 0.72, headR * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'fedora': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(0, -headR * 0.58, headR * 1.54, headR * 0.25, -0.05, 0, Math.PI * 2);
        },
        { cx: 0, cy: -headR * 0.58, rx: headR * 1.54, ry: headR * 0.25 },
        '#7f1d1d',
        'leather',
        lw * 0.8,
        0.52
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.76, -headR * 1.24, headR * 1.52, headR * 0.66, headR * 0.18);
        },
        { cx: 0, cy: -headR * 0.91, rx: headR * 0.76, ry: headR * 0.33 },
        '#991b1b',
        'leather',
        lw * 0.8,
        0.52
      );
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-headR * 0.74, -headR * 0.78, headR * 1.48, headR * 0.14);
      break;
    }

    case 'blindfold': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.42, eyeY - headR * 0.24, headR * 1.32, headR * 0.42, headR * 0.14);
        },
        { cx: headR * 0.24, cy: eyeY, rx: headR * 0.68, ry: headR * 0.22 },
        '#18181b',
        'matte_cloth',
        lw * 0.75,
        0.5
      );
      break;
    }

    case 'hairpins': {
      for (const hx of [-0.55, 0.45]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.roundRect(headR * hx, -headR * 0.96, headR * 0.18, headR * 0.34, headR * 0.04);
          },
          { cx: headR * (hx + 0.09), cy: -headR * 0.79, rx: headR * 0.09, ry: headR * 0.17 },
          '#f8fafc',
          'brushed_metal',
          lw * 0.65,
          0.5
        );
      }
      break;
    }

    case 'crown_band': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-headR * 0.52, -headR * 0.86);
          ctx.lineTo(-headR * 0.32, -headR * 1.24);
          ctx.lineTo(-headR * 0.12, -headR * 0.86);
          ctx.lineTo(-headR * 0.32, -headR * 0.66);
          ctx.closePath();
        },
        { cx: -headR * 0.32, cy: -headR * 0.95, rx: headR * 0.2, ry: headR * 0.29 },
        '#38bdf8',
        'crystal_energy',
        lw * 0.7,
        0.48
      );
      break;
    }

    case 'oni_horn_mask': {
      for (const side of [-1, 1]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(side * headR * 0.45, -headR * 0.82);
            ctx.quadraticCurveTo(side * headR * 0.98, -headR * 1.35, side * headR * 0.72, -headR * 1.54);
            ctx.quadraticCurveTo(side * headR * 0.56, -headR * 1.15, side * headR * 0.24, -headR * 0.86);
            ctx.closePath();
          },
          { cx: side * headR * 0.62, cy: -headR * 1.18, rx: headR * 0.32, ry: headR * 0.38 },
          pal.secondary,
          'brushed_metal',
          lw * 0.75,
          0.5
        );
      }
      break;
    }

    case 'tactical_visor': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-headR * 0.32, eyeY - headR * 0.2, headR * 1.18, headR * 0.38, headR * 0.12);
        },
        { cx: headR * 0.27, cy: eyeY, rx: headR * 0.59, ry: headR * 0.19 },
        pal.accent,
        'crystal_energy',
        lw * 0.72,
        0.52
      );
      break;
    }

    case 'goggles': {
      for (const gx of [-headR * 0.19, headR * 0.4]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.roundRect(gx - headR * 0.25, -headR * 0.78, headR * 0.5, headR * 0.33, headR * 0.09);
          },
          { cx: gx, cy: -headR * 0.61, rx: headR * 0.25, ry: headR * 0.17 },
          pal.accent,
          'crystal_energy',
          lw * 0.72,
          0.55
        );
      }
      break;
    }

    case 'ronin_hat': {
      // Sculpted conical 3D bamboo kasa hat
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-headR * 1.62, -headR * 0.42);
          ctx.quadraticCurveTo(0, -headR * 1.62, headR * 1.62, -headR * 0.42);
          ctx.quadraticCurveTo(0, -headR * 0.2, -headR * 1.62, -headR * 0.42);
          ctx.closePath();
        },
        { cx: 0, cy: -headR * 0.82, rx: headR * 1.62, ry: headR * 0.52 },
        '#d97706',
        'satin_jacket',
        lw * 0.85,
        0.52
      );
      ctx.strokeStyle = softEdgeColor('#78350f', 0.45, 0.5);
      ctx.lineWidth = lw * 0.5;
      for (const rx of [-0.9, -0.45, 0.45, 0.9]) {
        ctx.beginPath();
        ctx.moveTo(0, -headR * 1.06);
        ctx.lineTo(headR * rx, -headR * 0.42);
        ctx.stroke();
      }
      break;
    }

    case 'none':
    default:
      if (vis.hairVariant === 'ronin_hat') {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(-headR * 1.62, -headR * 0.42);
            ctx.quadraticCurveTo(0, -headR * 1.62, headR * 1.62, -headR * 0.42);
            ctx.quadraticCurveTo(0, -headR * 0.2, -headR * 1.62, -headR * 0.42);
            ctx.closePath();
          },
          { cx: 0, cy: -headR * 0.82, rx: headR * 1.62, ry: headR * 0.52 },
          '#d97706',
          'satin_jacket',
          lw * 0.85,
          0.52
        );
      } else if (fighter.accessory === 'horns') {
        for (const side of [-1, 1]) {
          fill3DVolumePath(
            ctx,
            () => {
              ctx.beginPath();
              ctx.moveTo(side * headR * 0.45, -headR * 0.82);
              ctx.quadraticCurveTo(side * headR * 0.98, -headR * 1.35, side * headR * 0.72, -headR * 1.54);
              ctx.quadraticCurveTo(side * headR * 0.56, -headR * 1.15, side * headR * 0.24, -headR * 0.86);
              ctx.closePath();
            },
            { cx: side * headR * 0.62, cy: -headR * 1.18, rx: headR * 0.32, ry: headR * 0.38 },
            pal.secondary,
            'brushed_metal',
            lw * 0.75,
            0.5
          );
        }
      }
      break;
  }
}
