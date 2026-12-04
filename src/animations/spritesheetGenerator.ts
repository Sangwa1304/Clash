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
import { drawHead } from './renderer/headRenderer';
import { drawBackOutfitLayer, drawTorsoAndOutfit } from './renderer/outfitRenderer';
import {
  drawCreviceAO,
  fill3DCapsuleLimb,
  fill3DVolumePath,
  hexWithAlpha,
  MaterialFinish,
} from './renderer/toy3d';
import { resolveEffectiveVisual, shadeColor, tintColor } from './renderer/visualResolve';
import { drawWeapon } from './renderer/weaponRenderer';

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
    ctx.rotate(shinAngle * 0.45 + 0.12);
    const rx = u * 0.046;
    const ry = u * 0.07;

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.08, rx * 1.05, ry * 0.96, 0, 0, Math.PI * 2);
      },
      { cx: 0, cy: -ry * 0.08, rx: rx * 1.05, ry: ry * 0.96 },
      shoeColor,
      'leather',
      lw,
      0.52
    );

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.08, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2);
      },
      { cx: 0, cy: ry * 0.08, rx: rx * 0.88, ry: ry * 0.86 },
      '#f8fafc',
      'matte_cloth',
      lw * 0.72,
      0.45
    );
  } else {
    const tilt = Math.max(-0.35, Math.min(0.35, shinAngle * 0.28));
    ctx.rotate(tilt);

    const heelX = -u * 0.038;
    const toeX = u * 0.075;
    const topY = -u * 0.024;
    const soleTopY = u * 0.016;
    const soleBotY = u * 0.035;

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(heelX, soleTopY);
        ctx.quadraticCurveTo(heelX - u * 0.008, topY, u * 0.005, topY - u * 0.008);
        ctx.quadraticCurveTo(toeX * 0.82, topY - u * 0.005, toeX, soleTopY - u * 0.003);
        ctx.closePath();
      },
      { cx: u * 0.018, cy: -u * 0.006, rx: u * 0.058, ry: u * 0.025 },
      shoeColor,
      'leather',
      lw,
      0.52
    );

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(heelX - u * 0.004, soleTopY);
        ctx.lineTo(toeX + u * 0.004, soleTopY);
        ctx.quadraticCurveTo(toeX + u * 0.008, soleBotY, toeX - u * 0.008, soleBotY);
        ctx.lineTo(heelX, soleBotY);
        ctx.quadraticCurveTo(heelX - u * 0.01, soleBotY, heelX - u * 0.004, soleTopY);
        ctx.closePath();
      },
      { cx: u * 0.018, cy: (soleTopY + soleBotY) * 0.5, rx: u * 0.06, ry: u * 0.012 },
      '#f1f5f9',
      'satin_jacket',
      lw * 0.78,
      0.48
    );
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
  isTuckedJump: boolean,
  limbScale: number,
  finish: MaterialFinish
): void {
  const thighR = u * 0.056 * limbScale;
  const kneeR = u * 0.06 * limbScale;
  const ankleR = u * 0.032 * limbScale;

  fill3DCapsuleLimb(ctx, hipX, hipY, kneeX, kneeY, thighR, kneeR, baseColor, finish, lw, 1.1);
  fill3DCapsuleLimb(ctx, kneeX, kneeY, footX, footY, kneeR * 0.94, ankleR, baseColor, finish, lw, 1.12);

  // Soft fold AO at knee bend
  drawCreviceAO(ctx, kneeX, kneeY, kneeR * 0.65, kneeR * 0.42, 0, 0.22);

  const dx2 = footX - kneeX;
  const dy2 = footY - kneeY;
  const shinAngle = Math.atan2(dx2, dy2);
  ctx.save();
  ctx.translate(footX, footY);
  ctx.rotate(-shinAngle);
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(-ankleR * 1.15, -u * 0.03, ankleR * 2.3, u * 0.032, u * 0.012);
    },
    { cx: 0, cy: -u * 0.014, rx: ankleR * 1.15, ry: u * 0.016 },
    cuffColor,
    'matte_cloth',
    lw * 0.75,
    0.48
  );
  ctx.restore();

  drawKungFuShoe(ctx, footX, footY, shinAngle, u, lw, shoeColor, isTuckedJump);
}

function drawArticulatedHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  forearmAngle: number,
  u: number,
  skin: string,
  _skinShadow: string,
  lw: number,
  openHand: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-forearmAngle);

  if (openHand) {
    const r = u * 0.035;
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.ellipse(0, r * 0.25, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
      },
      { cx: 0, cy: r * 0.25, rx: r * 0.92, ry: r * 0.78 },
      skin,
      'vinyl_skin',
      lw * 0.75,
      0.46
    );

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
      fill3DVolumePath(
        ctx,
        () => {
          ctx.beginPath();
          ctx.roundRect(-r * 0.22, -r * 0.1, r * 0.44, f.len, r * 0.22);
        },
        { cx: 0, cy: f.len * 0.45, rx: r * 0.22, ry: f.len * 0.5 },
        skin,
        'vinyl_skin',
        lw * 0.68,
        0.44
      );
      ctx.restore();
    }
  } else {
    const fw = u * 0.045;
    const fh = u * 0.039;
    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.roundRect(-fw, -fh * 0.35, fw * 2, fh * 1.45, fh * 0.48);
      },
      { cx: 0, cy: fh * 0.38, rx: fw, ry: fh * 0.74 },
      skin,
      'vinyl_skin',
      lw * 0.75,
      0.48
    );

    fill3DVolumePath(
      ctx,
      () => {
        ctx.beginPath();
        ctx.roundRect(-fw * 0.92, -fh * 0.42, fw * 1.08, fh * 0.68, fh * 0.32);
      },
      { cx: -fw * 0.38, cy: -fh * 0.08, rx: fw * 0.54, ry: fh * 0.34 },
      tintColor(skin, 0.08),
      'vinyl_skin',
      lw * 0.65,
      0.44
    );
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
  limbScale: number,
  hakiArms: boolean,
  isCyborg: boolean,
  outfitFinish: MaterialFinish
): void {
  const upperW = u * 0.043 * limbScale;
  const foreW = u * 0.037 * limbScale;

  const armBase = isCyborg ? '#334155' : skin;
  const armFinish: MaterialFinish = isCyborg ? 'brushed_metal' : 'vinyl_skin';
  const forearmFill = hakiArms ? '#18181b' : isCyborg ? '#475569' : skin;
  const forearmFinish: MaterialFinish = hakiArms ? 'satin_jacket' : isCyborg ? 'brushed_metal' : 'vinyl_skin';

  // Upper arm capsule
  fill3DCapsuleLimb(ctx, shX, shY, elbX, elbY, upperW * 0.95, upperW * 0.8, armBase, armFinish, lw, 1.12);

  // Puffy sleeve over upper shoulder
  const dx1 = elbX - shX;
  const dy1 = elbY - shY;
  const slEnd = 0.4;
  const sEndX = shX + dx1 * slEnd;
  const sEndY = shY + dy1 * slEnd;
  fill3DCapsuleLimb(ctx, shX, shY, sEndX, sEndY, upperW * 1.24, upperW * 1.28, sleeveColor, outfitFinish, lw * 0.9, 1.08);

  // Soft sleeve-to-arm crevice AO
  drawCreviceAO(ctx, sEndX, sEndY, upperW * 0.95, upperW * 0.45, Math.atan2(dy1, dx1), 0.22);

  // Forearm capsule
  fill3DCapsuleLimb(ctx, elbX, elbY, handX, handY, foreW * 0.92, foreW * 0.68, forearmFill, forearmFinish, lw, 1.06);

  const dx2 = handX - elbX;
  const dy2 = handY - elbY;
  const l2 = Math.hypot(dx2, dy2) || 1;
  const foreAngle = Math.atan2(dx2, dy2);

  ctx.save();
  ctx.translate(handX - (dx2 / l2) * u * 0.018, handY - (dy2 / l2) * u * 0.018);
  ctx.rotate(-foreAngle);
  fill3DVolumePath(
    ctx,
    () => {
      ctx.beginPath();
      ctx.roundRect(-foreW * 0.88, -u * 0.022, foreW * 1.76, u * 0.032, u * 0.01);
    },
    { cx: 0, cy: -u * 0.006, rx: foreW * 0.88, ry: u * 0.016 },
    isCyborg ? '#f97316' : wristColor,
    isCyborg ? 'brushed_metal' : 'matte_cloth',
    lw * 0.72,
    0.48
  );
  ctx.restore();

  drawArticulatedHand(
    ctx,
    handX,
    handY,
    foreAngle,
    u,
    hakiArms ? '#18181b' : isCyborg ? '#475569' : skin,
    hakiArms ? '#991b1b' : skinShadow,
    lw,
    openHand
  );
}

export function drawChibiCharacter(
  ctx: CanvasRenderingContext2D,
  fighter: FighterConfig,
  pose: ChibiPose,
  cellSize: number,
  isTransformed = false
): void {
  const vis = resolveEffectiveVisual(fighter, isTransformed);
  const pal = vis.palette;
  const u = cellSize;
  const lw = Math.max(1.6, u * 0.019);

  const groundY = u * 0.91;
  const cx = u * 0.5 + pose.bodyX * u;
  const cy = groundY - pose.bodyY * u;

  ctx.save();

  // Soft 3D figurine studio glow behind character when charging / transformed
  const auraStrength = isTransformed ? Math.max(pose.auraIntensity, 0.52) : pose.auraIntensity;
  if (auraStrength > 0.05) {
    const auraR = u * (0.34 + auraStrength * 0.15);
    const auraGrad = ctx.createRadialGradient(cx, cy - u * 0.36, auraR * 0.15, cx, cy - u * 0.36, auraR);
    auraGrad.addColorStop(0, hexWithAlpha(vis.auraHexString, 0.78));
    auraGrad.addColorStop(0.55, hexWithAlpha(pal.primary, 0.38));
    auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - u * 0.36, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(cx, cy);
  ctx.scale(pose.squashX, pose.squashY);

  // Cute Nendoroid / 3D Vinyl Collectible Chibi Proportions
  const hipY = -u * 0.195;
  const torsoLen = u * 0.178 * vis.build.torsoLenScale;
  const torsoTopX = Math.sin(pose.torsoTilt) * torsoLen;
  const torsoTopY = hipY - Math.cos(pose.torsoTilt) * torsoLen;

  const thighLen = u * 0.106;
  const shinLen = u * 0.104;
  const upperArmLen = u * 0.096;
  const forearmLen = u * 0.094;

  const limbFinish: MaterialFinish =
    vis.figurineFinish === 'metallic_armor'
      ? 'brushed_metal'
      : vis.figurineFinish === 'satin_action'
      ? 'satin_jacket'
      : 'matte_cloth';

  const openHands = pose.auraIntensity > 0.72 || pose.expression === 'pain';
  const giColor = pal.primary;
  const pantColor =
    fighter.id === 'kaito' ||
    fighter.id === 'hikari' ||
    fighter.id === 'goku' ||
    fighter.id === 'naruto' ||
    fighter.id === 'saitama' ||
    fighter.id === 'luffy'
      ? vis.outfitStyle === 'pirate_vest'
        ? '#1d4ed8'
        : pal.primary
      : pal.outfitDark;
  const beltColor = fighter.id === 'kaito' ? pal.outfitDark : pal.secondary;
  const shoeColor = '#1e1b2e';

  // 1. Back Accessories / Capes / Chakra Cloak / Aura Ring
  drawBackOutfitLayer(ctx, fighter, vis, pose, torsoTopX, torsoTopY, u, lw);

  // 2. Back Leg
  const bHipX = -u * 0.034;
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
    Math.abs(pose.backKneeAngle) > 0.9,
    vis.build.limbScale,
    limbFinish
  );

  // 3. Back Arm (+ Dual-Wield Off-Hand Weapon)
  const bShX = torsoTopX - u * 0.064 * vis.build.shoulderScale;
  const bShY = torsoTopY + u * 0.024;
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
    shadeColor(giColor, 0.14),
    beltColor,
    lw,
    openHands,
    vis.build.limbScale,
    vis.hakiArms,
    vis.build.isCyborg,
    limbFinish
  );

  if (
    fighter.weaponType === 'dual_blades' ||
    fighter.weaponType === 'fans' ||
    fighter.weaponType === 'sickles' ||
    vis.weaponVariant === 'casull_jackal'
  ) {
    const bWeaponAngle = Math.atan2(bHandY - bElbY, bHandX - bElbX);
    drawWeapon(ctx, fighter, vis, bHandX, bHandY, bWeaponAngle, u, 0);
  }

  // 4. Front Leg
  const fHipX = u * 0.034;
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
    Math.abs(pose.frontKneeAngle) > 1.25 || pose.frontLegAngle > 1.4,
    vis.build.limbScale,
    limbFinish
  );

  // 5. Sculpted 3D Torso & Outfit Archetype
  drawTorsoAndOutfit(ctx, fighter, vis, pose, hipY, torsoLen, u, lw);

  // 6. Big Cute 3D Head & Sculpted Hair & Shiny Eyes
  const headCenterX = Math.sin(pose.torsoTilt) * (torsoLen + u * 0.138);
  const headCenterY = hipY - Math.cos(pose.torsoTilt) * (torsoLen + u * 0.138);
  drawHead(ctx, fighter, vis, headCenterX, headCenterY, u, pose);

  // Zoro's 3rd katana held in mouth (Santoryu)
  if (vis.weaponVariant === 'santoryu') {
    drawWeapon(ctx, fighter, vis, headCenterX + u * 0.04, headCenterY + u * 0.075, pose.headTilt - 0.18, u * 0.85, 0);
  }

  // 7. Front Arm & Primary Weapon
  const fShX = torsoTopX + u * 0.06 * vis.build.shoulderScale;
  const fShY = torsoTopY + u * 0.024;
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
    vis.build.limbScale,
    vis.hakiArms,
    vis.build.isCyborg,
    limbFinish
  );

  const weaponAngle = Math.atan2(fHandY - fElbY, fHandX - fElbX);
  drawWeapon(ctx, fighter, vis, fHandX, fHandY, weaponAngle, u, pose.weaponSwing);

  // 8. Guard Energy Barrier
  if (pose.guardShield) {
    ctx.save();
    const gGrad = ctx.createRadialGradient(u * 0.14, -u * 0.38, u * 0.04, u * 0.14, -u * 0.38, u * 0.3);
    gGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
    gGrad.addColorStop(0.75, hexWithAlpha(pal.weaponGlow, 0.36));
    gGrad.addColorStop(1, 'rgba(255,255,255,0.7)');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.arc(u * 0.12, -u * 0.38, u * 0.3, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.lineTo(u * 0.12, -u * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = lw * 1.05;
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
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

    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Studio collectible display backdrop with warm/cool rim gradient
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.38, size * 0.08, size * 0.5, size * 0.5, size * 0.78);
    bg.addColorStop(0, tintColor(fighter.palette.primary, 0.12));
    bg.addColorStop(0.45, fighter.palette.outfitDark);
    bg.addColorStop(1, '#090714');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Soft studio rim backlight halo behind figurine head
    const rim = ctx.createRadialGradient(size * 0.5, size * 0.44, size * 0.06, size * 0.5, size * 0.44, size * 0.56);
    rim.addColorStop(0, hexWithAlpha(fighter.palette.weaponGlow, 0.44));
    rim.addColorStop(0.55, hexWithAlpha(fighter.palette.accent, 0.16));
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, size, size);

    const stance = fighter.visualProfile?.stanceStyle ?? 'martial';
    const pose = getPoseForFrame('victory', 0, Math.max(4, ANIM_TRACKS.victory.frameCount), stance);
    ctx.save();
    ctx.translate(size * 0.5, size * 0.62);
    ctx.scale(1.5, 1.5);
    ctx.translate(-size * 0.5, -size * 0.43);
    drawChibiCharacter(ctx, fighter, { ...pose, auraIntensity: 0.62, expression: 'fierce' }, size, false);
    ctx.restore();

    const url = canvas.toDataURL('image/png');
    this.portraitCache.set(fighter.id, url);
    return url;
  }

  public clearPortraitCache(): void {
    this.portraitCache.clear();
  }

  public async preloadFighterAsync(fighter: FighterConfig, cellSize: number): Promise<GeneratedSpritesheet> {
    const key = `${fighter.id}_${cellSize}_base`;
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

    return this.getSpritesheet(fighter, cellSize, false);
  }

  public async preloadBatch(fighters: FighterConfig[], cellSize: number): Promise<void> {
    for (const fighter of fighters) {
      await this.preloadFighterAsync(fighter, cellSize);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  public getSpritesheet(
    fighter: FighterConfig,
    cellSize: number,
    transformed = false
  ): GeneratedSpritesheet {
    const key = `${fighter.id}_${cellSize}_${transformed ? 'tf' : 'base'}`;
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

    const stance = fighter.visualProfile?.stanceStyle ?? 'martial';
    let slot = 0;
    for (const item of ANIM_ORDER) {
      for (let f = 0; f < item.frames; f++) {
        const col = slot % GRID_COLS;
        const row = Math.floor(slot / GRID_COLS);
        const pose = getPoseForFrame(item.state, f, item.frames, stance);

        ctx.save();
        ctx.translate(col * cellSize, row * cellSize);
        ctx.beginPath();
        ctx.rect(0, 0, cellSize, cellSize);
        ctx.clip();
        drawChibiCharacter(ctx, fighter, pose, cellSize, transformed);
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
  private texture: THREE.Texture;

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

  public setTexture(texture: THREE.Texture): void {
    const oldTex = this.texture;
    this.texture = texture.clone();
    this.texture.needsUpdate = true;
    this.material.map = this.texture;
    this.material.needsUpdate = true;
    this.applyFrameUV();
    oldTex.dispose();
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
      this.material.color.setRGB(
        1 + this.transformTintColor.r * 0.28,
        1 + this.transformTintColor.g * 0.28,
        1 + this.transformTintColor.b * 0.28
      );
    } else {
      this.material.color.setRGB(1, 1, 1);
    }
  }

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
