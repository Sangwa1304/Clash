import { FighterConfig } from '../../core/types';
import { ChibiPose } from '../chibiPose';
import {
  drawCreviceAO,
  drawGlossySpecularHighlight,
  fill3DVolumePath,
  hexWithAlpha,
  MaterialFinish,
  softEdgeColor,
} from './toy3d';
import { EffectiveVisual, shadeColor, tintColor } from './visualResolve';

function outfitFinishFor(vis: EffectiveVisual): MaterialFinish {
  switch (vis.figurineFinish) {
    case 'metallic_armor':
      return 'brushed_metal';
    case 'satin_action':
    case 'porcelain_gloss':
      return 'satin_jacket';
    case 'vinyl_matte':
    default:
      return 'matte_cloth';
  }
}

export function drawDojoCrest(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  cx: number,
  cy: number,
  r: number,
  lw: number
): void {
  const pal = vis.palette;
  ctx.save();
  ctx.translate(cx, cy);

  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    },
    { cx: 0, cy: 0, rx: r, ry: r },
    '#fffbeb',
    'satin_jacket',
    lw * 0.72,
    0.45
  );

  ctx.strokeStyle = softEdgeColor(pal.primary, 0.55, 0.75);
  ctx.lineWidth = lw * 0.52;

  if (fighter.id === 'kaito' || fighter.id === 'shinra') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.65);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.1, 0, r * 0.62);
    ctx.quadraticCurveTo(-r * 0.52, -r * 0.1, 0, -r * 0.65);
    ctx.fillStyle = pal.primary;
    ctx.fill();
  } else if (fighter.id === 'ryuzen' || fighter.id === 'raizen') {
    ctx.beginPath();
    ctx.moveTo(r * 0.18, -r * 0.64);
    ctx.lineTo(-r * 0.34, r * 0.04);
    ctx.lineTo(r * 0.04, r * 0.04);
    ctx.lineTo(-r * 0.18, r * 0.64);
    ctx.lineTo(r * 0.36, -r * 0.06);
    ctx.lineTo(-r * 0.04, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = pal.secondary;
    ctx.fill();
  } else if (fighter.universe === 'dragon_ball') {
    ctx.fillStyle = pal.secondary;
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
  } else if (fighter.universe === 'naruto') {
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = lw * 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = pal.accent;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.5, 0);
    ctx.lineTo(0, r * 0.62);
    ctx.lineTo(-r * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = pal.primary;
    ctx.fill();
  }

  ctx.restore();
}

export function drawBackOutfitLayer(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  pose: ChibiPose,
  torsoTopX: number,
  torsoTopY: number,
  u: number,
  lw: number
): void {
  const pal = vis.palette;
  ctx.save();
  ctx.translate(torsoTopX, torsoTopY);
  ctx.rotate(pose.torsoTilt * 0.7);

  if (vis.chakraCloak) {
    const grad = ctx.createRadialGradient(0, u * 0.05, u * 0.05, 0, u * 0.05, u * 0.34);
    grad.addColorStop(0, '#fef08acc');
    grad.addColorStop(0.55, '#f59e0b88');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, u * 0.05, u * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  if (vis.auraRing) {
    ctx.strokeStyle = vis.auraHexString;
    ctx.lineWidth = lw * 1.05;
    ctx.beginPath();
    ctx.arc(0, -u * 0.04, u * 0.24, -Math.PI * 0.92, Math.PI * 0.12);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.85 + i * 0.52;
      const ox = Math.cos(ang) * u * 0.24;
      const oy = -u * 0.04 + Math.sin(ang) * u * 0.24;
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(ox, oy, u * 0.024, 0, Math.PI * 2);
        },
        { cx: ox, cy: oy, rx: u * 0.024, ry: u * 0.024 },
        pal.accent,
        'crystal_energy',
        lw * 0.5,
        0.48
      );
    }
  }

  if (
    vis.outfitStyle === 'akatsuki_cloak' ||
    vis.outfitStyle === 'trenchcoat_hunter' ||
    vis.outfitStyle === 'hoodie_coat' ||
    vis.outfitStyle === 'captain_haori' ||
    vis.outfitStyle === 'espada_coat' ||
    vis.outfitStyle === 'uchiha_robe' ||
    vis.outfitStyle === 'survey_corps' ||
    fighter.accessory === 'cape' ||
    fighter.accessory === 'cloak'
  ) {
    const coatColor =
      vis.outfitStyle === 'survey_corps'
        ? '#15803d'
        : vis.outfitStyle === 'trenchcoat_hunter'
        ? pal.primary
        : vis.outfitStyle === 'captain_haori' || vis.outfitStyle === 'espada_coat'
        ? '#f8fafc'
        : fighter.id === 'saitama'
        ? '#ffffff'
        : fighter.accessory === 'cape'
        ? pal.secondary
        : pal.outfitDark;

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-u * 0.04, -u * 0.01);
        ctx.quadraticCurveTo(
          -u * 0.23,
          u * (0.14 + pose.scarfWave * 0.08),
          -u * 0.29,
          u * (0.31 - pose.scarfWave * 0.1)
        );
        ctx.lineTo(-u * 0.07, u * 0.26);
        ctx.closePath();
      },
      { cx: -u * 0.16, cy: u * 0.14, rx: u * 0.15, ry: u * 0.18 },
      coatColor,
      outfitFinishFor(vis),
      lw,
      0.5
    );
  }

  if (fighter.accessory === 'scarf' || fighter.accessory === 'headband') {
    const scarfCol = fighter.id === 'mikasa' ? '#dc2626' : fighter.id === 'natsu' ? '#f8fafc' : pal.primary;
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-u * 0.03, 0);
        ctx.quadraticCurveTo(
          -u * 0.21,
          u * (0.04 + pose.scarfWave * 0.08),
          -u * 0.33,
          u * (0.08 - pose.scarfWave * 0.12)
        );
        ctx.lineTo(-u * 0.27, u * (0.15 - pose.scarfWave * 0.12));
        ctx.quadraticCurveTo(-u * 0.14, u * 0.09, -u * 0.02, u * 0.05);
        ctx.closePath();
      },
      { cx: -u * 0.18, cy: u * 0.07, rx: u * 0.16, ry: u * 0.09 },
      scarfCol,
      'matte_cloth',
      lw,
      0.48
    );
  } else if (fighter.accessory === 'wings') {
    for (const side of [-1, 1]) {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(side * u * 0.25, -u * 0.18, side * u * 0.31, -u * 0.02);
          ctx.lineTo(side * u * 0.18, u * 0.12);
          ctx.closePath();
        },
        { cx: side * u * 0.16, cy: -u * 0.03, rx: u * 0.16, ry: u * 0.14 },
        pal.secondary,
        'crystal_energy',
        lw * 0.85,
        0.48
      );
    }
  } else if (fighter.accessory === 'tails') {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-u * 0.04, u * 0.15);
    ctx.quadraticCurveTo(
      -u * 0.25,
      u * (0.2 + pose.scarfWave * 0.1),
      -u * 0.31,
      u * (0.04 - pose.scarfWave * 0.12)
    );
    const tailCol = fighter.id === 'naruto' ? '#f97316' : '#78350f';
    ctx.lineWidth = lw * 1.45;
    ctx.strokeStyle = softEdgeColor(tailCol, 0.5, 0.65);
    ctx.stroke();
    ctx.lineWidth = lw * 0.95;
    ctx.strokeStyle = tailCol;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTorsoAndOutfit(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  pose: ChibiPose,
  hipY: number,
  torsoLen: number,
  u: number,
  lw: number
): void {
  const pal = vis.palette;
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoTilt);

  const shoulderW = u * 0.106 * vis.build.shoulderScale;
  const waistW = u * 0.082 * vis.build.waistScale;
  const torsoH = torsoLen;
  const finish = outfitFinishFor(vis);

  // 3D Vinyl Neck
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(-u * 0.032, -torsoH - u * 0.045, u * 0.064, u * 0.065, u * 0.015);
    },
    { cx: 0, cy: -torsoH - u * 0.012, rx: u * 0.032, ry: u * 0.032 },
    pal.skin,
    'vinyl_skin',
    lw * 0.8,
    0.4
  );

  // Base padded 3D torso silhouette
  const buildTorsoPath = () => {
    ctx.beginPath();
    ctx.moveTo(-shoulderW, -torsoH);
    ctx.quadraticCurveTo(0, -torsoH - u * 0.022, shoulderW, -torsoH);
    ctx.lineTo(waistW, 0);
    ctx.quadraticCurveTo(0, u * 0.025, -waistW, 0);
    ctx.closePath();
  };

  const baseFill = resolveTorsoBaseColor(vis);
  fill3DVolumePath(
    ctx,
    buildTorsoPath,
    { cx: 0, cy: -torsoH * 0.5, rx: shoulderW, ry: torsoH * 0.58 },
    baseFill,
    finish,
    lw,
    0.52
  );

  // Cast ambient occlusion shadow from head onto upper chest/collar
  ctx.save();
  buildTorsoPath();
  ctx.clip();
  drawCreviceAO(ctx, 0, -torsoH * 0.96, shoulderW * 0.88, torsoH * 0.24, 0, 0.26);
  ctx.restore();

  // Archetype-specific 3D sculpted garments, collars, zippers, armor plates, & emblems
  drawOutfitDetails(ctx, fighter, vis, shoulderW, waistW, torsoH, u, lw, finish);

  // Sculpted 3D waist belt / Obi sash
  drawWaistBelt(ctx, fighter, vis, pose, waistW, torsoH, u, lw);

  ctx.restore();
}

function resolveTorsoBaseColor(vis: EffectiveVisual): string {
  const pal = vis.palette;
  switch (vis.outfitStyle) {
    case 'pirate_vest':
    case 'martial_tight':
    case 'draconic_vest':
      return pal.skin;
    case 'saiyan_armor':
      return pal.secondary;
    case 'akatsuki_cloak':
      return '#111827';
    case 'captain_haori':
    case 'espada_coat':
    case 'tavern_vest':
      return '#f8fafc';
    case 'survey_corps':
      return '#78350f';
    default:
      return pal.primary;
  }
}

function drawOutfitDetails(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  shoulderW: number,
  waistW: number,
  torsoH: number,
  u: number,
  lw: number,
  finish: MaterialFinish
): void {
  const pal = vis.palette;

  switch (vis.outfitStyle) {
    case 'saiyan_armor': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.044, -torsoH, u * 0.088, torsoH * 0.26, u * 0.01);
        },
        { cx: 0, cy: -torsoH * 0.87, rx: u * 0.044, ry: torsoH * 0.13 },
        pal.primary,
        'satin_jacket',
        lw * 0.75,
        0.5
      );

      for (const sx of [-shoulderW * 0.85, shoulderW * 0.85]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.roundRect(sx - shoulderW * 0.22, -torsoH * 0.98, shoulderW * 0.44, torsoH * 0.3, u * 0.016);
          },
          { cx: sx, cy: -torsoH * 0.83, rx: shoulderW * 0.22, ry: torsoH * 0.15 },
          pal.accent,
          'brushed_metal',
          lw * 0.82,
          0.55
        );
      }

      ctx.strokeStyle = softEdgeColor(pal.secondary, 0.45, 0.52);
      ctx.lineWidth = lw * 0.5;
      for (const ry of [0.42, 0.56, 0.7]) {
        ctx.beginPath();
        ctx.moveTo(-waistW * 0.72, -torsoH * ry);
        ctx.lineTo(waistW * 0.72, -torsoH * ry);
        ctx.stroke();
      }
      break;
    }

    case 'shinobi_jacket': {
      // Sculpted padded dark shoulder yoke + puffy ribbed collar + 3D metallic zipper (just like Naruto figurine!)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.98, -torsoH, shoulderW * 1.96, torsoH * 0.36, u * 0.018);
        },
        { cx: 0, cy: -torsoH * 0.82, rx: shoulderW, ry: torsoH * 0.18 },
        pal.secondary,
        'satin_jacket',
        lw * 0.8,
        0.5
      );

      // Puffy ribbed turtleneck collar (white for Naruto, accent for others)
      const collarCol = fighter.id === 'naruto' ? '#f8fafc' : tintColor(pal.secondary, 0.22);
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.58, -torsoH * 1.15, shoulderW * 1.16, torsoH * 0.24, u * 0.022);
        },
        { cx: 0, cy: -torsoH * 1.03, rx: shoulderW * 0.58, ry: torsoH * 0.12 },
        collarCol,
        'matte_cloth',
        lw * 0.72,
        0.45
      );
      // Soft vertical ribbed collar pleats
      ctx.strokeStyle = softEdgeColor(collarCol, 0.32, 0.48);
      ctx.lineWidth = lw * 0.42;
      for (const px of [-0.36, -0.18, 0.18, 0.36]) {
        ctx.beginPath();
        ctx.moveTo(shoulderW * px, -torsoH * 1.13);
        ctx.lineTo(shoulderW * px, -torsoH * 0.93);
        ctx.stroke();
      }

      // 3D Central black zipper band + silver pull-tab
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-u * 0.014, -torsoH * 0.92, u * 0.028, torsoH * 0.88);
      drawGlossySpecularHighlight(ctx, u * 0.004, -torsoH * 0.5, u * 0.007, torsoH * 0.35, 0, 0.25);
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.012, -torsoH * 0.96, u * 0.024, u * 0.022, u * 0.006);
        },
        { cx: 0, cy: -torsoH * 0.96 + u * 0.011, rx: u * 0.012, ry: u * 0.011 },
        '#cbd5e1',
        'brushed_metal',
        lw * 0.5,
        0.5
      );
      break;
    }

    case 'akatsuki_cloak': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.78, -torsoH * 1.18, shoulderW * 1.56, torsoH * 0.3, u * 0.02);
        },
        { cx: 0, cy: -torsoH * 1.03, rx: shoulderW * 0.78, ry: torsoH * 0.15 },
        '#18181b',
        'satin_jacket',
        lw * 0.85,
        0.5
      );

      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-shoulderW * 0.58, -torsoH * 1.12, shoulderW * 1.16, torsoH * 0.14);

      for (const c of [
        { x: -waistW * 0.45, y: -torsoH * 0.52 },
        { x: waistW * 0.42, y: -torsoH * 0.28 },
      ]) {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = lw * 0.45;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, u * 0.032, u * 0.017, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'pirate_vest':
    case 'draconic_vest': {
      for (const side of [-1, 1]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(side * shoulderW, -torsoH);
            ctx.lineTo(side * u * 0.034, -torsoH);
            ctx.lineTo(side * u * 0.038, 0);
            ctx.lineTo(side * waistW, 0);
            ctx.closePath();
          },
          { cx: side * shoulderW * 0.58, cy: -torsoH * 0.5, rx: shoulderW * 0.45, ry: torsoH * 0.5 },
          pal.primary,
          finish,
          lw * 0.85,
          0.5
        );
      }
      if (vis.outfitStyle === 'pirate_vest') {
        for (const by of [0.68, 0.46]) {
          fill3DVolumePath(
            ctx,
            () => {
              ctx.beginPath();
              ctx.arc(u * 0.048, -torsoH * by, u * 0.012, 0, Math.PI * 2);
            },
            { cx: u * 0.048, cy: -torsoH * by, rx: u * 0.012, ry: u * 0.012 },
            '#facc15',
            'brushed_metal',
            lw * 0.45,
            0.48
          );
        }
      }
      break;
    }

    case 'haramaki_kimono': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.044, -torsoH);
          ctx.lineTo(u * 0.02, -torsoH * 0.48);
          ctx.lineTo(u * 0.044, -torsoH);
          ctx.closePath();
        },
        { cx: 0, cy: -torsoH * 0.74, rx: u * 0.044, ry: torsoH * 0.26 },
        pal.skin,
        'vinyl_skin',
        lw * 0.75,
        0.42
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-waistW * 1.04, -torsoH * 0.36, waistW * 2.08, torsoH * 0.32, u * 0.012);
        },
        { cx: 0, cy: -torsoH * 0.2, rx: waistW * 1.04, ry: torsoH * 0.16 },
        '#16a34a',
        'matte_cloth',
        lw * 0.75,
        0.48
      );
      break;
    }

    case 'double_suit':
    case 'trenchcoat_hunter': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.036, -torsoH);
          ctx.lineTo(u * 0.008, -torsoH * 0.45);
          ctx.lineTo(u * 0.042, -torsoH);
          ctx.closePath();
        },
        { cx: 0, cy: -torsoH * 0.72, rx: u * 0.04, ry: torsoH * 0.28 },
        '#ffffff',
        'matte_cloth',
        lw * 0.7,
        0.42
      );

      ctx.fillStyle = vis.outfitStyle === 'trenchcoat_hunter' ? '#dc2626' : pal.secondary;
      ctx.fillRect(-u * 0.01, -torsoH * 0.96, u * 0.022, torsoH * 0.42);

      for (const bx of [-u * 0.025, u * 0.032]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(bx, -torsoH * 0.35, u * 0.01, 0, Math.PI * 2);
          },
          { cx: bx, cy: -torsoH * 0.35, rx: u * 0.01, ry: u * 0.01 },
          '#facc15',
          'brushed_metal',
          lw * 0.4,
          0.45
        );
      }
      break;
    }

    case 'shihakusho':
    case 'captain_haori': {
      if (vis.outfitStyle === 'captain_haori') {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.roundRect(-u * 0.04, -torsoH, u * 0.085, torsoH, u * 0.006);
          },
          { cx: 0, cy: -torsoH * 0.5, rx: u * 0.042, ry: torsoH * 0.5 },
          '#0f172a',
          'matte_cloth',
          lw * 0.8,
          0.48
        );
      }
      ctx.beginPath();
      ctx.moveTo(-shoulderW * 0.78, -torsoH * 0.96);
      ctx.lineTo(waistW * 0.72, -torsoH * 0.16);
      ctx.lineWidth = lw * 1.45;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f8fafc';
      ctx.stroke();
      ctx.lineWidth = lw * 0.45;
      ctx.strokeStyle = softEdgeColor('#cbd5e1', 0.45, 0.55);
      ctx.stroke();
      break;
    }

    case 'haori_slayer': {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-u * 0.034, -torsoH, u * 0.068, torsoH);

      if (vis.chestPattern === 'haori_checker') {
        ctx.fillStyle = '#09090b';
        for (const [cx, cy] of [
          [-0.07, -0.78],
          [0.045, -0.78],
          [-0.04, -0.52],
          [0.06, -0.32],
          [-0.06, -0.25],
        ]) {
          ctx.fillRect(u * cx, torsoH * cy, u * 0.03, torsoH * 0.2);
        }
      } else if (vis.chestPattern === 'haori_triangles') {
        ctx.fillStyle = '#ffffff';
        for (const [tx, ty] of [
          [-0.065, -0.7],
          [0.055, -0.65],
          [-0.05, -0.35],
          [0.055, -0.32],
        ]) {
          ctx.beginPath();
          ctx.moveTo(u * tx, torsoH * ty);
          ctx.lineTo(u * (tx + 0.025), torsoH * (ty + 0.16));
          ctx.lineTo(u * (tx - 0.02), torsoH * (ty + 0.16));
          ctx.closePath();
          ctx.fill();
        }
      } else if (vis.chestPattern === 'haori_half') {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(u * 0.01, -torsoH, waistW, torsoH);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(u * 0.03, -torsoH * 0.65, u * 0.025, torsoH * 0.25);
      }
      break;
    }

    case 'survey_corps': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.032, -torsoH, u * 0.068, torsoH * 0.72, u * 0.008);
        },
        { cx: 0, cy: -torsoH * 0.64, rx: u * 0.034, ry: torsoH * 0.36 },
        '#f8fafc',
        'matte_cloth',
        lw * 0.65,
        0.42
      );

      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = lw * 1.1;
      ctx.beginPath();
      ctx.moveTo(-shoulderW * 0.65, -torsoH);
      ctx.lineTo(waistW * 0.65, 0);
      ctx.moveTo(shoulderW * 0.65, -torsoH);
      ctx.lineTo(-waistW * 0.65, 0);
      ctx.stroke();

      drawDojoCrest(ctx, fighter, vis, u * 0.048, -torsoH * 0.62, u * 0.026, lw);
      break;
    }

    case 'jujutsu_uniform':
    case 'uchiha_robe': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.6, -torsoH * 1.12, shoulderW * 1.2, torsoH * 0.2, u * 0.014);
        },
        { cx: 0, cy: -torsoH * 1.02, rx: shoulderW * 0.6, ry: torsoH * 0.1 },
        pal.primary,
        finish,
        lw * 0.8,
        0.5
      );

      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(u * 0.03, -torsoH * 0.76, u * 0.015, 0, Math.PI * 2);
        },
        { cx: u * 0.03, cy: -torsoH * 0.76, rx: u * 0.015, ry: u * 0.015 },
        '#facc15',
        'brushed_metal',
        lw * 0.55,
        0.5
      );
      break;
    }

    case 'valkyrie_armor':
    case 'solar_plate':
    case 'cyborg_armor': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.92, -torsoH * 0.96, shoulderW * 1.84, torsoH * 0.45, u * 0.024);
        },
        { cx: 0, cy: -torsoH * 0.74, rx: shoulderW * 0.92, ry: torsoH * 0.22 },
        pal.secondary,
        'brushed_metal',
        lw * 0.85,
        0.55
      );

      if (vis.chestPattern === 'core_glow') {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.arc(0, -torsoH * 0.68, u * 0.028, 0, Math.PI * 2);
          },
          { cx: 0, cy: -torsoH * 0.68, rx: u * 0.028, ry: u * 0.028 },
          pal.weaponGlow,
          'crystal_energy',
          lw * 0.7,
          0.5
        );
      }
      break;
    }

    case 'ninja_vest': {
      // Tactical jonin flak vest with padded chest pockets & ribbed collar (Kakashi / Minato / Raizen / Kuro)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.94, -torsoH * 0.98, shoulderW * 1.88, torsoH * 0.86, u * 0.018);
        },
        { cx: 0, cy: -torsoH * 0.55, rx: shoulderW * 0.94, ry: torsoH * 0.43 },
        pal.primary,
        'satin_jacket',
        lw * 0.82,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.54, -torsoH * 1.14, shoulderW * 1.08, torsoH * 0.22, u * 0.018);
        },
        { cx: 0, cy: -torsoH * 1.03, rx: shoulderW * 0.54, ry: torsoH * 0.11 },
        pal.primary,
        'satin_jacket',
        lw * 0.72,
        0.48
      );
      for (const px of [-shoulderW * 0.48, shoulderW * 0.48]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.roundRect(px - u * 0.022, -torsoH * 0.72, u * 0.044, torsoH * 0.28, u * 0.008);
          },
          { cx: px, cy: -torsoH * 0.58, rx: u * 0.022, ry: torsoH * 0.14 },
          tintColor(pal.primary, 0.14),
          'matte_cloth',
          lw * 0.65,
          0.46
        );
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-u * 0.009, -torsoH * 0.94, u * 0.018, torsoH * 0.82);
      break;
    }

    case 'hero_jumpsuit': {
      // Sculpted hero belt, collar zipper & chest emblem (Saitama / All Might / Deku)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.48, -torsoH * 1.1, shoulderW * 0.96, torsoH * 0.2, u * 0.016);
        },
        { cx: 0, cy: -torsoH, rx: shoulderW * 0.48, ry: torsoH * 0.1 },
        pal.secondary,
        'satin_jacket',
        lw * 0.72,
        0.48
      );
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-u * 0.01, -torsoH * 0.92, u * 0.02, torsoH * 0.76);
      drawDojoCrest(ctx, fighter, vis, u * 0.012, -torsoH * 0.62, u * 0.028, lw);
      break;
    }

    case 'espada_coat':
    case 'hoodie_coat': {
      // High sleek standing collar + accent trim sash (Aizen / Law)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.64, -torsoH * 1.16, shoulderW * 1.28, torsoH * 0.28, u * 0.02);
        },
        { cx: 0, cy: -torsoH * 1.02, rx: shoulderW * 0.64, ry: torsoH * 0.14 },
        pal.primary,
        'satin_jacket',
        lw * 0.8,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.022, -torsoH * 0.94, u * 0.044, torsoH * 0.88, u * 0.008);
        },
        { cx: 0, cy: -torsoH * 0.5, rx: u * 0.022, ry: torsoH * 0.44 },
        pal.secondary,
        'satin_jacket',
        lw * 0.6,
        0.46
      );
      break;
    }

    case 'tavern_vest': {
      // Crisp white shirt front + dark vest trim + crimson tie (Meliodas)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.04, -torsoH);
          ctx.lineTo(u * 0.008, -torsoH * 0.34);
          ctx.lineTo(u * 0.044, -torsoH);
          ctx.closePath();
        },
        { cx: 0, cy: -torsoH * 0.67, rx: u * 0.042, ry: torsoH * 0.33 },
        '#f8fafc',
        'matte_cloth',
        lw * 0.72,
        0.44
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.012, -torsoH * 0.96, u * 0.024, torsoH * 0.46, u * 0.006);
        },
        { cx: 0, cy: -torsoH * 0.73, rx: u * 0.012, ry: torsoH * 0.23 },
        '#dc2626',
        'satin_jacket',
        lw * 0.55,
        0.45
      );
      break;
    }

    case 'esper_dress': {
      // Sleek high-slit dress + luminous psychic hem trim (Tatsumaki)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-waistW * 0.92, -torsoH * 0.14);
          ctx.lineTo(waistW * 0.92, -torsoH * 0.14);
          ctx.lineTo(waistW * 1.18, torsoH * 0.24);
          ctx.lineTo(-waistW * 1.18, torsoH * 0.24);
          ctx.closePath();
        },
        { cx: 0, cy: torsoH * 0.05, rx: waistW * 1.15, ry: torsoH * 0.2 },
        pal.primary,
        'satin_jacket',
        lw * 0.78,
        0.5
      );
      break;
    }

    case 'cursed_kimono':
    case 'demon_kimono':
    case 'mystic_hakama': {
      // Sculpted crossed kimono lapel + contrasting obi band (Sukuna / Nezuko / Yuna)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.046, -torsoH);
          ctx.lineTo(u * 0.012, -torsoH * 0.42);
          ctx.lineTo(u * 0.048, -torsoH);
          ctx.closePath();
        },
        { cx: 0, cy: -torsoH * 0.7, rx: u * 0.046, ry: torsoH * 0.28 },
        vis.outfitStyle === 'demon_kimono' ? '#f8fafc' : pal.skin,
        vis.outfitStyle === 'demon_kimono' ? 'matte_cloth' : 'vinyl_skin',
        lw * 0.72,
        0.42
      );
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = lw * 1.15;
      ctx.beginPath();
      ctx.moveTo(-shoulderW * 0.44, -torsoH);
      ctx.lineTo(waistW * 0.28, -torsoH * 0.34);
      ctx.stroke();
      break;
    }

    case 'cyber_suit': {
      // Segmented sleek tech plates + glowing energy core (Zero)
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 0.86, -torsoH * 0.94, shoulderW * 1.72, torsoH * 0.42, u * 0.02);
        },
        { cx: 0, cy: -torsoH * 0.73, rx: shoulderW * 0.86, ry: torsoH * 0.21 },
        pal.outfitDark,
        'brushed_metal',
        lw * 0.78,
        0.52
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(0, -torsoH * 0.72, u * 0.026, 0, Math.PI * 2);
        },
        { cx: 0, cy: -torsoH * 0.72, rx: u * 0.026, ry: u * 0.026 },
        pal.weaponGlow,
        'crystal_energy',
        lw * 0.65,
        0.5
      );
      break;
    }

    default: {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.044, -torsoH - u * 0.004);
          ctx.lineTo(u * 0.012, -torsoH * 0.48);
          ctx.lineTo(u * 0.048, -torsoH - u * 0.004);
          ctx.closePath();
        },
        { cx: 0, cy: -torsoH * 0.74, rx: u * 0.048, ry: torsoH * 0.26 },
        vis.chestPattern === 'undershirt' ? pal.secondary : pal.skin,
        vis.chestPattern === 'undershirt' ? 'matte_cloth' : 'vinyl_skin',
        lw * 0.75,
        0.42
      );

      ctx.strokeStyle = softEdgeColor(baseColorForDefaultLapel(vis), 0.55, 0.65);
      ctx.beginPath();
      ctx.moveTo(u * 0.012, -torsoH * 0.48);
      ctx.lineTo(-u * 0.018, -torsoH * 0.24);
      ctx.lineWidth = lw * 0.65;
      ctx.stroke();

      drawDojoCrest(ctx, fighter, vis, u * 0.052, -torsoH * 0.64, u * 0.026, lw);
      break;
    }
  }

  if (vis.chestPattern === 'x_scar') {
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = lw * 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-u * 0.028, -torsoH * 0.78);
    ctx.lineTo(u * 0.036, -torsoH * 0.46);
    ctx.moveTo(u * 0.036, -torsoH * 0.78);
    ctx.lineTo(-u * 0.028, -torsoH * 0.46);
    ctx.stroke();
  } else if (vis.chestPattern === 'cursed_marks') {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = lw * 1.0;
    ctx.beginPath();
    ctx.moveTo(-shoulderW * 0.72, -torsoH * 0.72);
    ctx.lineTo(shoulderW * 0.65, -torsoH * 0.72);
    ctx.moveTo(-waistW * 0.55, -torsoH * 0.42);
    ctx.lineTo(waistW * 0.55, -torsoH * 0.42);
    ctx.stroke();
  } else if (vis.chestPattern === 'uzumaki_swirl') {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = lw * 0.68;
    ctx.beginPath();
    ctx.arc(u * 0.044, -torsoH * 0.56, u * 0.022, 0, Math.PI * 1.75);
    ctx.stroke();
  } else if (vis.chestPattern === 'uchiha_crest') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(u * 0.044, -torsoH * 0.58, u * 0.022, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(u * 0.044, -torsoH * 0.58, u * 0.022, 0, Math.PI);
    ctx.fill();
  }

  if (fighter.accessory === 'pauldrons' || fighter.accessory === 'armor') {
    if (vis.outfitStyle !== 'saiyan_armor') {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-shoulderW * 1.12, -torsoH * 1.04, shoulderW * 2.24, torsoH * 0.24, u * 0.024);
        },
        { cx: 0, cy: -torsoH * 0.92, rx: shoulderW * 1.12, ry: torsoH * 0.12 },
        pal.secondary,
        'brushed_metal',
        lw * 0.85,
        0.55
      );
    }
  } else if (fighter.accessory === 'bells') {
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.arc(u * 0.012, -torsoH * 0.48, u * 0.022, 0, Math.PI * 2);
      },
      { cx: u * 0.012, cy: -torsoH * 0.48, rx: u * 0.022, ry: u * 0.022 },
      '#fde047',
      'brushed_metal',
      lw * 0.75,
      0.52
    );
  }
}

function baseColorForDefaultLapel(vis: EffectiveVisual): string {
  return vis.palette.primary;
}

function drawWaistBelt(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  pose: ChibiPose,
  waistW: number,
  torsoH: number,
  u: number,
  lw: number
): void {
  const pal = vis.palette;
  const beltColor = fighter.id === 'kaito' ? pal.outfitDark : pal.secondary;
  const sashY = -torsoH * 0.22;
  const sashH = torsoH * 0.22;

  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(-waistW * 1.08, sashY, waistW * 2.16, sashH, u * 0.016);
    },
    { cx: 0, cy: sashY + sashH * 0.5, rx: waistW * 1.08, ry: sashH * 0.5 },
    beltColor,
    vis.figurineFinish === 'metallic_armor' ? 'brushed_metal' : 'leather',
    lw * 0.85,
    0.52
  );

  const tailSwing = pose.scarfWave * u * 0.035;
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(u * 0.01, sashY + sashH * 0.7);
      ctx.quadraticCurveTo(u * 0.06 + tailSwing * 0.5, sashY + u * 0.09, u * 0.08 + tailSwing, sashY + u * 0.16);
      ctx.lineTo(u * 0.035 + tailSwing, sashY + u * 0.175);
      ctx.quadraticCurveTo(u * 0.015 + tailSwing * 0.4, sashY + u * 0.1, -u * 0.01, sashY + sashH * 0.8);
      ctx.closePath();
    },
    { cx: u * 0.035 + tailSwing * 0.5, cy: sashY + u * 0.12, rx: u * 0.05, ry: u * 0.06 },
    beltColor,
    'matte_cloth',
    lw * 0.75,
    0.48
  );

  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.ellipse(u * 0.005, sashY + sashH * 0.52, u * 0.022, u * 0.019, 0, 0, Math.PI * 2);
    },
    { cx: u * 0.005, cy: sashY + sashH * 0.52, rx: u * 0.022, ry: u * 0.019 },
    tintColor(beltColor, 0.2),
    'brushed_metal',
    lw * 0.72,
    0.5
  );
  void hexWithAlpha;
  void shadeColor;
}
