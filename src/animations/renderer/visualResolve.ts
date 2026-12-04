import {
  BodyBuild,
  FaceMarkType,
  FigurineFinish,
  FighterConfig,
  FighterPalette,
  FighterVisualProfile,
  HairSilhouette,
  OutfitArchetype,
  WeaponVisualVariant,
} from '../../core/types';

export const OUTLINE = '#0e0a16';

export function hexToRgb(hex: string): [number, number, number] {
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

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function shadeColor(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = 1 - amount;
  return rgbToHex(r * f, g * f, b * f);
}

export function tintColor(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
}

export interface BuildDimensions {
  shoulderScale: number;
  waistScale: number;
  limbScale: number;
  torsoLenScale: number;
  headScale: number;
  isHeavy: boolean;
  isCyborg: boolean;
}

export function getBuildDimensions(build: BodyBuild, weight: number): BuildDimensions {
  switch (build) {
    case 'petite':
      return {
        shoulderScale: 0.86,
        waistScale: 0.85,
        limbScale: 0.88,
        torsoLenScale: 0.94,
        headScale: 1.05,
        isHeavy: false,
        isCyborg: false,
      };
    case 'slim':
      return {
        shoulderScale: 0.94,
        waistScale: 0.88,
        limbScale: 0.92,
        torsoLenScale: 0.99,
        headScale: 1.02,
        isHeavy: false,
        isCyborg: false,
      };
    case 'muscular':
      return {
        shoulderScale: 1.15,
        waistScale: 0.98,
        limbScale: 1.12,
        torsoLenScale: 1.02,
        headScale: 0.99,
        isHeavy: true,
        isCyborg: false,
      };
    case 'hulking':
      return {
        shoulderScale: 1.3,
        waistScale: 1.15,
        limbScale: 1.24,
        torsoLenScale: 1.06,
        headScale: 0.97,
        isHeavy: true,
        isCyborg: false,
      };
    case 'cyborg':
      return {
        shoulderScale: 1.08,
        waistScale: 0.94,
        limbScale: 1.04,
        torsoLenScale: 1.01,
        headScale: 1.0,
        isHeavy: false,
        isCyborg: true,
      };
    case 'armored':
      return {
        shoulderScale: 1.16,
        waistScale: 1.02,
        limbScale: 1.08,
        torsoLenScale: 1.02,
        headScale: 0.99,
        isHeavy: true,
        isCyborg: false,
      };
    case 'athletic':
    default:
      return {
        shoulderScale: weight >= 1.15 ? 1.12 : 1.0,
        waistScale: weight >= 1.15 ? 1.04 : 0.96,
        limbScale: weight >= 1.15 ? 1.08 : 1.0,
        torsoLenScale: 1.0,
        headScale: 1.01,
        isHeavy: weight >= 1.15,
        isCyborg: false,
      };
  }
}

export interface EffectiveVisual {
  palette: FighterPalette;
  bodyBuild: BodyBuild;
  build: BuildDimensions;
  outfitStyle: OutfitArchetype;
  hairVariant: HairSilhouette;
  faceMark: FaceMarkType;
  weaponVariant: WeaponVisualVariant;
  eyeStyle: NonNullable<FighterVisualProfile['eyeStyle']>;
  chestPattern: NonNullable<FighterVisualProfile['chestPattern']>;
  headgear: NonNullable<FighterVisualProfile['headgear']>;
  figurineFinish: FigurineFinish;
  auraRing: boolean;
  hollowMaskHalf: boolean;
  chakraCloak: boolean;
  hakiArms: boolean;
  dragonScales: boolean;
  auraHexString: string;
}

function numHexToCss(hexNum: number): string {
  return '#' + hexNum.toString(16).padStart(6, '0');
}

export function resolveEffectiveVisual(fighter: FighterConfig, isTransformed = false): EffectiveVisual {
  const vp = fighter.visualProfile;
  const tf = isTransformed ? vp?.transformed : undefined;

  const basePal = fighter.palette;
  const palette: FighterPalette = tf
    ? {
        ...basePal,
        primary: tf.outfitPrimary ?? basePal.primary,
        secondary: tf.outfitSecondary ?? basePal.secondary,
        outfitDark: tf.outfitDark ?? basePal.outfitDark,
        hair: tf.hairColor ?? basePal.hair,
        hairTip: tf.hairTip ?? tf.hairColor ?? basePal.hairTip,
        eye: tf.eyeColor ?? basePal.eye,
        weaponGlow: tf.weaponGlow ?? basePal.weaponGlow,
      }
    : basePal;

  const bodyBuild: BodyBuild = vp?.bodyBuild ?? (fighter.weight >= 1.15 ? 'muscular' : 'athletic');
  const build = getBuildDimensions(bodyBuild, fighter.weight);
  const outfitStyle = tf?.outfitStyle ?? vp?.outfitStyle ?? 'gi_sash';
  const defaultFinish: FigurineFinish =
    bodyBuild === 'armored' || bodyBuild === 'cyborg'
      ? 'metallic_armor'
      : outfitStyle === 'shinobi_jacket' || outfitStyle === 'hero_jumpsuit' || outfitStyle === 'cyber_suit'
      ? 'satin_action'
      : bodyBuild === 'petite'
      ? 'porcelain_gloss'
      : 'vinyl_matte';

  const auraColorNum = tf?.auraColorHex ?? fighter.transformation?.auraColorHex ?? vp?.vfx.primaryHex ?? palette.hexPrimary;

  return {
    palette,
    bodyBuild,
    build,
    outfitStyle,
    hairVariant: tf?.hairVariant ?? vp?.hairVariant ?? fighter.hairStyle,
    faceMark: tf?.faceMark ?? vp?.faceMark ?? 'none',
    weaponVariant: vp?.weaponVariant ?? 'default',
    eyeStyle: vp?.eyeStyle ?? 'normal',
    chestPattern: vp?.chestPattern ?? 'none',
    headgear: tf?.headgear ?? vp?.headgear ?? 'none',
    figurineFinish: tf?.figurineFinish ?? vp?.figurineFinish ?? defaultFinish,
    auraRing: Boolean(tf?.auraRing) || fighter.accessory === 'aura_ring',
    hollowMaskHalf: Boolean(tf?.hollowMaskHalf),
    chakraCloak: Boolean(tf?.chakraCloak),
    hakiArms: Boolean(tf?.hakiArms),
    dragonScales: Boolean(tf?.dragonScales),
    auraHexString: numHexToCss(auraColorNum),
  };
}
