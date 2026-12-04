import { FighterConfig } from '../../core/types';
import { fill3DVolumePath, hexWithAlpha } from './toy3d';
import { EffectiveVisual, shadeColor } from './visualResolve';

export function drawWeapon(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  x: number,
  y: number,
  angle: number,
  u: number,
  swing: number
): void {
  const pal = vis.palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const lw = Math.max(1.5, u * 0.019);

  if (swing > 0) {
    ctx.save();
    const arcRadius = u * (swing === 2 ? 0.46 : 0.35);
    const grad = ctx.createRadialGradient(0, 0, arcRadius * 0.35, 0, 0, arcRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.62, hexWithAlpha(pal.weaponGlow, 0.72));
    grad.addColorStop(1, '#ffffff');
    ctx.beginPath();
    ctx.arc(0, 0, arcRadius, -1.15, 0.65);
    ctx.arc(0, 0, arcRadius * 0.55, 0.65, -1.15, true);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  switch (vis.weaponVariant) {
    case 'zangetsu_cleaver': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.06, 0);
          ctx.quadraticCurveTo(-u * 0.14, u * 0.05, -u * 0.22, u * 0.02);
          ctx.lineTo(-u * 0.17, -u * 0.02);
          ctx.closePath();
        },
        { cx: -u * 0.14, cy: u * 0.01, rx: u * 0.08, ry: u * 0.04 },
        '#f8fafc',
        'matte_cloth',
        lw,
        0.48
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(-u * 0.02, -u * 0.025);
          ctx.lineTo(u * 0.42, -u * 0.045);
          ctx.lineTo(u * 0.54, 0.01 * u);
          ctx.lineTo(u * 0.44, u * 0.068);
          ctx.lineTo(-u * 0.02, u * 0.055);
          ctx.closePath();
        },
        { cx: u * 0.26, cy: u * 0.01, rx: u * 0.28, ry: u * 0.06 },
        '#1e293b',
        'brushed_metal',
        lw,
        0.55
      );
      ctx.beginPath();
      ctx.moveTo(u * 0.02, u * 0.032);
      ctx.lineTo(u * 0.43, u * 0.056);
      ctx.lineTo(u * 0.52, u * 0.01);
      ctx.lineTo(u * 0.4, u * 0.025);
      ctx.closePath();
      ctx.fillStyle = pal.weaponGlow;
      ctx.fill();
      break;
    }

    case 'nozarashi_jagged': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.08, -u * 0.018, u * 0.11, u * 0.036, u * 0.008);
        },
        { cx: -u * 0.025, cy: 0, rx: u * 0.055, ry: u * 0.018 },
        '#57534e',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.03, -u * 0.05);
          ctx.lineTo(u * 0.2, -u * 0.045);
          ctx.lineTo(u * 0.24, -u * 0.025);
          ctx.lineTo(u * 0.3, -u * 0.055);
          ctx.lineTo(u * 0.48, -u * 0.035);
          ctx.lineTo(u * 0.56, u * 0.018);
          ctx.lineTo(u * 0.4, u * 0.064);
          ctx.lineTo(u * 0.03, u * 0.045);
          ctx.closePath();
        },
        { cx: u * 0.3, cy: u * 0.01, rx: u * 0.27, ry: u * 0.06 },
        '#cbd5e1',
        'brushed_metal',
        lw,
        0.55
      );
      ctx.fillStyle = pal.weaponGlow;
      ctx.fillRect(u * 0.06, -u * 0.014, u * 0.34, u * 0.018);
      break;
    }

    case 'senbonzakura_blade': {
      drawKatanaShape(ctx, u, lw, '#a855f7', pal.weaponGlow, '#fbcfe8');
      for (const p of [
        { x: 0.18, y: -0.06 },
        { x: 0.32, y: 0.065 },
        { x: 0.43, y: -0.04 },
      ]) {
        ctx.beginPath();
        ctx.ellipse(u * p.x, u * p.y, u * 0.02, u * 0.011, 0.5, 0, Math.PI * 2);
        ctx.fillStyle = '#f9a8d4';
        ctx.fill();
      }
      break;
    }

    case 'gunbai_fan': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.12, -u * 0.016, u * 0.18, u * 0.032, u * 0.008);
        },
        { cx: -u * 0.03, cy: 0, rx: u * 0.09, ry: u * 0.016 },
        '#292524',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(u * 0.18, 0, u * 0.14, u * 0.13, 0, 0, Math.PI * 2);
        },
        { cx: u * 0.18, cy: 0, rx: u * 0.14, ry: u * 0.13 },
        '#b45309',
        'satin_jacket',
        lw,
        0.52
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(u * 0.15, 0, u * 0.1, u * 0.09, 0, 0, Math.PI * 2);
        },
        { cx: u * 0.15, cy: 0, rx: u * 0.1, ry: u * 0.09 },
        '#fef3c7',
        'matte_cloth',
        lw * 0.7,
        0.42
      );
      ctx.fillStyle = '#dc2626';
      for (const a of [0, 2.09, 4.18]) {
        ctx.beginPath();
        ctx.arc(u * 0.15 + Math.cos(a) * u * 0.045, Math.sin(a) * u * 0.045, u * 0.014, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'kikoku_odachi': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.08, -u * 0.015, u * 0.12, u * 0.03, u * 0.007);
        },
        { cx: -u * 0.02, cy: 0, rx: u * 0.06, ry: u * 0.015 },
        '#18181b',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.ellipse(u * 0.045, 0, u * 0.025, u * 0.046, 0, 0, Math.PI * 2);
        },
        { cx: u * 0.045, cy: 0, rx: u * 0.025, ry: u * 0.046 },
        '#f8fafc',
        'matte_cloth',
        lw * 0.75,
        0.48
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.06, -u * 0.014);
          ctx.quadraticCurveTo(u * 0.3, -u * 0.038, u * 0.48, -u * 0.008);
          ctx.lineTo(u * 0.43, u * 0.016);
          ctx.quadraticCurveTo(u * 0.25, u * 0.004, u * 0.06, u * 0.014);
          ctx.closePath();
        },
        { cx: u * 0.27, cy: 0, rx: u * 0.21, ry: u * 0.03 },
        '#cbd5e1',
        'brushed_metal',
        lw,
        0.55
      );
      break;
    }

    case 'odm_twin_blades': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.06, -u * 0.016, u * 0.1, u * 0.032, u * 0.007);
        },
        { cx: -u * 0.01, cy: 0, rx: u * 0.05, ry: u * 0.016 },
        '#334155',
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.04, -u * 0.02);
          ctx.lineTo(u * 0.36, -u * 0.024);
          ctx.lineTo(u * 0.39, 0);
          ctx.lineTo(u * 0.33, u * 0.018);
          ctx.lineTo(u * 0.04, u * 0.016);
          ctx.closePath();
        },
        { cx: u * 0.21, cy: 0, rx: u * 0.18, ry: u * 0.024 },
        '#e2e8f0',
        'brushed_metal',
        lw,
        0.55
      );
      ctx.strokeStyle = 'rgba(30,41,59,0.5)';
      ctx.lineWidth = lw * 0.45;
      for (const sx of [0.12, 0.2, 0.28]) {
        ctx.beginPath();
        ctx.moveTo(u * sx, -u * 0.018);
        ctx.lineTo(u * (sx - 0.015), u * 0.015);
        ctx.stroke();
      }
      break;
    }

    case 'casull_jackal': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.04, 0, u * 0.052, u * 0.075, u * 0.01);
        },
        { cx: -u * 0.014, cy: u * 0.038, rx: u * 0.028, ry: u * 0.038 },
        '#1e293b',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.04, -u * 0.038, u * 0.24, u * 0.048, u * 0.012);
        },
        { cx: u * 0.08, cy: -u * 0.014, rx: u * 0.12, ry: u * 0.024 },
        '#cbd5e1',
        'brushed_metal',
        lw,
        0.55
      );
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(u * 0.16, -u * 0.028, u * 0.04, u * 0.024);
      break;
    }

    case 'rhitta_axe': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.1, -u * 0.018, u * 0.36, u * 0.036, u * 0.008);
        },
        { cx: u * 0.08, cy: 0, rx: u * 0.18, ry: u * 0.018 },
        '#78350f',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.18, -u * 0.025);
          ctx.quadraticCurveTo(u * 0.32, -u * 0.16, u * 0.38, -u * 0.12);
          ctx.quadraticCurveTo(u * 0.44, 0, u * 0.38, u * 0.14);
          ctx.quadraticCurveTo(u * 0.28, u * 0.15, u * 0.18, u * 0.025);
          ctx.closePath();
        },
        { cx: u * 0.3, cy: 0, rx: u * 0.14, ry: u * 0.15 },
        '#facc15',
        'brushed_metal',
        lw,
        0.55
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(u * 0.27, 0, u * 0.032, 0, Math.PI * 2);
        },
        { cx: u * 0.27, cy: 0, rx: u * 0.032, ry: u * 0.032 },
        '#fef08a',
        'crystal_energy',
        lw * 0.7,
        0.5
      );
      break;
    }

    case 'lostvayne': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.05, -u * 0.014, u * 0.09, u * 0.028, u * 0.006);
        },
        { cx: -u * 0.005, cy: 0, rx: u * 0.045, ry: u * 0.014 },
        '#15803d',
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.04, -u * 0.024);
          ctx.quadraticCurveTo(u * 0.24, -u * 0.05, u * 0.36, -u * 0.008);
          ctx.lineTo(u * 0.32, u * 0.026);
          ctx.quadraticCurveTo(u * 0.18, u * 0.018, u * 0.04, u * 0.02);
          ctx.closePath();
        },
        { cx: u * 0.2, cy: -u * 0.006, rx: u * 0.16, ry: u * 0.034 },
        '#94a3b8',
        'brushed_metal',
        lw,
        0.52
      );
      ctx.fillStyle = '#1e293b';
      for (const hx of [0.11, 0.16, 0.21, 0.26]) {
        ctx.beginPath();
        ctx.arc(u * hx, -u * 0.008, u * 0.008, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'dragon_claws': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.03, -u * 0.042, u * 0.095, u * 0.084, u * 0.022);
        },
        { cx: u * 0.018, cy: 0, rx: u * 0.048, ry: u * 0.042 },
        pal.outfitDark,
        'brushed_metal',
        lw,
        0.5
      );
      for (const offset of [-0.028, 0, 0.028]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(u * 0.055, u * offset - u * 0.01);
            ctx.lineTo(u * 0.21, u * offset * 1.45);
            ctx.lineTo(u * 0.055, u * offset + u * 0.01);
            ctx.closePath();
          },
          { cx: u * 0.13, cy: u * offset * 1.15, rx: u * 0.08, ry: u * 0.016 },
          pal.weaponGlow,
          'crystal_energy',
          lw * 0.7,
          0.5
        );
      }
      break;
    }

    case 'nichirin_black':
      drawKatanaShape(ctx, u, lw, '#18181b', '#334155', '#e2e8f0');
      break;
    case 'nichirin_lightning':
      drawKatanaShape(ctx, u, lw, '#facc15', '#fef08a', '#f59e0b');
      break;
    case 'nichirin_blue':
      drawKatanaShape(ctx, u, lw, '#1d4ed8', '#38bdf8', '#bae6fd');
      break;
    case 'kusanagi':
      drawKatanaShape(ctx, u, lw, '#1e1b4b', '#60a5fa', '#e0f2fe');
      break;

    case 'prismatic_lance': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.22, -u * 0.012, u * 0.54, u * 0.024, u * 0.008);
        },
        { cx: u * 0.05, cy: 0, rx: u * 0.27, ry: u * 0.012 },
        '#f8fafc',
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.28, -u * 0.036);
          ctx.lineTo(u * 0.48, 0);
          ctx.lineTo(u * 0.28, u * 0.036);
          ctx.closePath();
        },
        { cx: u * 0.38, cy: 0, rx: u * 0.1, ry: u * 0.036 },
        pal.weaponGlow,
        'crystal_energy',
        lw,
        0.5
      );
      break;
    }

    case 'talisman_fan': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, u * 0.185, -0.78, 0.78);
          ctx.closePath();
        },
        { cx: u * 0.1, cy: 0, rx: u * 0.1, ry: u * 0.13 },
        pal.primary,
        'satin_jacket',
        lw,
        0.5
      );
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, u * 0.115, -0.7, 0.7);
      ctx.closePath();
      ctx.fillStyle = '#fdf4ff';
      ctx.fill();
      break;
    }

    case 'cyborg_incinerator': {
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.04, -u * 0.056, u * 0.19, u * 0.112, u * 0.026);
        },
        { cx: u * 0.055, cy: 0, rx: u * 0.095, ry: u * 0.056 },
        '#334155',
        'brushed_metal',
        lw,
        0.55
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(u * 0.13, 0, u * 0.032, 0, Math.PI * 2);
        },
        { cx: u * 0.13, cy: 0, rx: u * 0.032, ry: u * 0.032 },
        '#f97316',
        'crystal_energy',
        lw * 0.7,
        0.5
      );
      break;
    }

    case 'cursed_fists': {
      const orbX = u * 0.04;
      const orbR = u * 0.072;
      const grad = ctx.createRadialGradient(orbX, 0, orbR * 0.18, orbX, 0, orbR * 1.45);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, hexWithAlpha(pal.weaponGlow, 0.8));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(orbX, 0, orbR * 1.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'santoryu':
      drawKatanaShape(ctx, u, lw, pal.secondary, pal.weaponGlow, '#ffffff');
      break;

    case 'default':
    default:
      drawBaseWeapon(ctx, fighter, vis, u, lw);
      break;
  }

  ctx.restore();
}

function drawKatanaShape(
  ctx: CanvasRenderingContext2D,
  u: number,
  lw: number,
  guardColor: string,
  bladeColor: string,
  edgeColor: string
): void {
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(-u * 0.06, -u * 0.015, u * 0.1, u * 0.03, u * 0.006);
    },
    { cx: -u * 0.01, cy: 0, rx: u * 0.05, ry: u * 0.015 },
    '#2a1f3d',
    'leather',
    lw,
    0.5
  );
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(u * 0.03, -u * 0.036, u * 0.022, u * 0.072, u * 0.006);
    },
    { cx: u * 0.041, cy: 0, rx: u * 0.012, ry: u * 0.036 },
    guardColor,
    'brushed_metal',
    lw * 0.8,
    0.55
  );
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(u * 0.05, -u * 0.014);
      ctx.quadraticCurveTo(u * 0.25, -u * 0.036, u * 0.41, -u * 0.006);
      ctx.lineTo(u * 0.36, u * 0.018);
      ctx.quadraticCurveTo(u * 0.21, u * 0.005, u * 0.05, u * 0.014);
      ctx.closePath();
    },
    { cx: u * 0.23, cy: 0, rx: u * 0.18, ry: u * 0.028 },
    bladeColor,
    'brushed_metal',
    lw,
    0.55
  );

  ctx.beginPath();
  ctx.moveTo(u * 0.06, -u * 0.008);
  ctx.quadraticCurveTo(u * 0.24, -u * 0.024, u * 0.37, -u * 0.006);
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = lw * 0.55;
  ctx.stroke();
}

function drawBaseWeapon(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  vis: EffectiveVisual,
  u: number,
  lw: number
): void {
  const pal = vis.palette;
  switch (fighter.weaponType) {
    case 'katana':
      drawKatanaShape(ctx, u, lw, pal.secondary, pal.weaponGlow, '#ffffff');
      break;
    case 'gauntlets':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.03, -u * 0.036, u * 0.085, u * 0.072, u * 0.022);
        },
        { cx: u * 0.012, cy: 0, rx: u * 0.044, ry: u * 0.036 },
        vis.hakiArms ? '#18181b' : pal.primary,
        'satin_jacket',
        lw * 0.85,
        0.5
      );
      break;
    case 'claws':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.03, -u * 0.04, u * 0.085, u * 0.08, u * 0.02);
        },
        { cx: u * 0.012, cy: 0, rx: u * 0.042, ry: u * 0.04 },
        shadeColor(pal.outfitDark, 0.1),
        'brushed_metal',
        lw,
        0.5
      );
      for (const offset of [-0.024, 0, 0.024]) {
        fill3DVolumePath(
          ctx,
          () => {
            ctx.beginPath();
            ctx.moveTo(u * 0.05, u * offset - u * 0.007);
            ctx.lineTo(u * 0.2, u * offset * 1.3);
            ctx.lineTo(u * 0.05, u * offset + u * 0.007);
            ctx.closePath();
          },
          { cx: u * 0.125, cy: u * offset * 1.15, rx: u * 0.075, ry: u * 0.014 },
          pal.weaponGlow,
          'crystal_energy',
          lw * 0.7,
          0.5
        );
      }
      break;
    case 'halberd':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.22, -u * 0.012, u * 0.56, u * 0.024, u * 0.008);
        },
        { cx: u * 0.06, cy: 0, rx: u * 0.28, ry: u * 0.012 },
        '#fef3c7',
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.3, -u * 0.015);
          ctx.lineTo(u * 0.45, 0);
          ctx.lineTo(u * 0.3, u * 0.065);
          ctx.quadraticCurveTo(u * 0.24, u * 0.02, u * 0.3, -u * 0.015);
          ctx.closePath();
        },
        { cx: u * 0.35, cy: u * 0.02, rx: u * 0.09, ry: u * 0.045 },
        pal.weaponGlow,
        'crystal_energy',
        lw,
        0.52
      );
      break;
    case 'dual_blades':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.05, -u * 0.012, u * 0.08, u * 0.024, u * 0.006);
        },
        { cx: -u * 0.01, cy: 0, rx: u * 0.04, ry: u * 0.012 },
        pal.outfitDark,
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.03, -u * 0.014);
          ctx.lineTo(u * 0.31, -u * 0.02);
          ctx.lineTo(u * 0.25, u * 0.016);
          ctx.lineTo(u * 0.03, u * 0.014);
          ctx.closePath();
        },
        { cx: u * 0.17, cy: 0, rx: u * 0.14, ry: u * 0.02 },
        pal.weaponGlow,
        'brushed_metal',
        lw,
        0.52
      );
      break;
    case 'fans':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, u * 0.175, -0.7, 0.7);
          ctx.closePath();
        },
        { cx: u * 0.09, cy: 0, rx: u * 0.09, ry: u * 0.12 },
        pal.primary,
        'satin_jacket',
        lw,
        0.5
      );
      break;
    case 'hammer':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.08, -u * 0.017, u * 0.31, u * 0.034, u * 0.008);
        },
        { cx: u * 0.075, cy: 0, rx: u * 0.155, ry: u * 0.017 },
        '#64748b',
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(u * 0.18, -u * 0.092, u * 0.125, u * 0.184, u * 0.024);
        },
        { cx: u * 0.242, cy: 0, rx: u * 0.062, ry: u * 0.092 },
        pal.primary,
        'brushed_metal',
        lw,
        0.55
      );
      break;
    case 'sickles':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.04, -u * 0.012, u * 0.135, u * 0.024, u * 0.006);
        },
        { cx: u * 0.028, cy: 0, rx: u * 0.068, ry: u * 0.012 },
        pal.outfitDark,
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.08, -u * 0.015);
          ctx.quadraticCurveTo(u * 0.2, -u * 0.015, u * 0.16, u * 0.13);
          ctx.quadraticCurveTo(u * 0.13, u * 0.04, u * 0.07, u * 0.015);
          ctx.closePath();
        },
        { cx: u * 0.14, cy: u * 0.055, rx: u * 0.06, ry: u * 0.075 },
        pal.weaponGlow,
        'brushed_metal',
        lw,
        0.52
      );
      break;
    case 'kunai':
      ctx.strokeStyle = pal.outfitDark;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(-u * 0.05, 0, u * 0.025, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.outfitDark;
      ctx.fillRect(-u * 0.025, -u * 0.01, u * 0.08, u * 0.02);
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.055, -u * 0.032);
          ctx.lineTo(u * 0.23, 0);
          ctx.lineTo(u * 0.055, u * 0.032);
          ctx.closePath();
        },
        { cx: u * 0.14, cy: 0, rx: u * 0.09, ry: u * 0.032 },
        pal.weaponGlow,
        'brushed_metal',
        lw,
        0.52
      );
      break;
    case 'staff':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.24, -u * 0.016, u * 0.68, u * 0.032, u * 0.014);
        },
        { cx: u * 0.1, cy: 0, rx: u * 0.34, ry: u * 0.016 },
        pal.secondary,
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(u * 0.44, 0, u * 0.028, 0, Math.PI * 2);
        },
        { cx: u * 0.44, cy: 0, rx: u * 0.028, ry: u * 0.028 },
        pal.weaponGlow,
        'crystal_energy',
        lw * 0.8,
        0.5
      );
      break;
    case 'greatsword':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.07, -u * 0.018, u * 0.11, u * 0.036, u * 0.008);
        },
        { cx: -u * 0.015, cy: 0, rx: u * 0.055, ry: u * 0.018 },
        pal.outfitDark,
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.04, -u * 0.045);
          ctx.lineTo(u * 0.43, -u * 0.034);
          ctx.lineTo(u * 0.5, 0);
          ctx.lineTo(u * 0.42, u * 0.042);
          ctx.lineTo(u * 0.04, u * 0.045);
          ctx.closePath();
        },
        { cx: u * 0.27, cy: 0, rx: u * 0.23, ry: u * 0.045 },
        pal.secondary,
        'brushed_metal',
        lw,
        0.55
      );
      break;
    case 'orb': {
      const orbX = u * 0.08;
      const orbR = u * 0.068;
      const grad = ctx.createRadialGradient(orbX, 0, orbR * 0.15, orbX, 0, orbR * 1.4);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, hexWithAlpha(pal.weaponGlow, 0.72));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(orbX, 0, orbR * 1.4, 0, Math.PI * 2);
      ctx.fill();
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(orbX, 0, orbR * 0.72, 0, Math.PI * 2);
        },
        { cx: orbX, cy: 0, rx: orbR * 0.72, ry: orbR * 0.72 },
        pal.weaponGlow,
        'crystal_energy',
        lw * 0.75,
        0.48
      );
      break;
    }
    case 'scythe':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.18, -u * 0.014, u * 0.56, u * 0.028, u * 0.008);
        },
        { cx: u * 0.1, cy: 0, rx: u * 0.28, ry: u * 0.014 },
        pal.outfitDark,
        'leather',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.34, -u * 0.02);
          ctx.quadraticCurveTo(u * 0.48, u * 0.02, u * 0.34, u * 0.24);
          ctx.quadraticCurveTo(u * 0.35, u * 0.08, u * 0.22, u * 0.02);
          ctx.closePath();
        },
        { cx: u * 0.36, cy: u * 0.1, rx: u * 0.12, ry: u * 0.13 },
        pal.weaponGlow,
        'brushed_metal',
        lw,
        0.54
      );
      break;
    case 'energy_blade':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.05, -u * 0.016, u * 0.09, u * 0.032, u * 0.007);
        },
        { cx: -u * 0.005, cy: 0, rx: u * 0.045, ry: u * 0.016 },
        pal.outfitDark,
        'brushed_metal',
        lw,
        0.5
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(u * 0.04, -u * 0.028);
          ctx.lineTo(u * 0.42, -u * 0.008);
          ctx.lineTo(u * 0.36, u * 0.034);
          ctx.lineTo(u * 0.04, u * 0.024);
          ctx.closePath();
        },
        { cx: u * 0.23, cy: 0, rx: u * 0.19, ry: u * 0.03 },
        pal.weaponGlow,
        'crystal_energy',
        lw,
        0.48
      );
      break;
    case 'cannon':
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-u * 0.04, -u * 0.068, u * 0.185, u * 0.136, u * 0.032);
        },
        { cx: u * 0.052, cy: 0, rx: u * 0.092, ry: u * 0.068 },
        pal.outfitDark,
        'brushed_metal',
        lw,
        0.54
      );
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(u * 0.15, 0, u * 0.036, 0, Math.PI * 2);
        },
        { cx: u * 0.15, cy: 0, rx: u * 0.036, ry: u * 0.036 },
        pal.weaponGlow,
        'crystal_energy',
        lw * 0.75,
        0.5
      );
      break;
  }
}
