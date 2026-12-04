import { AnimationState, StanceStyle } from '../core/types';

export type FaceExpression = 'determined' | 'fierce' | 'shout' | 'pain' | 'ko' | 'smirk';

export interface ChibiPose {
  bodyX: number;       // normalized offset in cell (-0.3..0.3)
  bodyY: number;       // vertical lift from ground (0 = grounded)
  torsoTilt: number;   // radians
  headTilt: number;    // radians
  squashX: number;     // 1 = normal
  squashY: number;     // 1 = normal
  frontArmAngle: number;
  frontForearmAngle: number;
  backArmAngle: number;
  backForearmAngle: number;
  frontLegAngle: number;
  frontKneeAngle: number;
  backLegAngle: number;
  backKneeAngle: number;
  scarfWave: number;   // -1..1
  weaponSwing: number; // 0 = idle, 1 = slash arc, 2 = energy burst
  guardShield: boolean;
  auraIntensity: number; // 0..1
  expression: FaceExpression;
}

export interface AnimTrackMeta {
  state: AnimationState;
  frameCount: number;
  fps: number;
  loop: boolean;
  startSlot: number;
}

export const GRID_COLS = 12;
export const GRID_ROWS = 12;

export const ANIM_ORDER: Array<{ state: AnimationState; frames: number; fps: number; loop: boolean }> = [
  { state: 'idle', frames: 8, fps: 16, loop: true },
  { state: 'walk', frames: 8, fps: 18, loop: true },
  { state: 'walk_back', frames: 8, fps: 16, loop: true },
  { state: 'run', frames: 8, fps: 22, loop: true },
  { state: 'jump', frames: 5, fps: 18, loop: false },
  { state: 'fall', frames: 4, fps: 14, loop: true },
  { state: 'landing', frames: 4, fps: 20, loop: false },
  { state: 'crouch', frames: 4, fps: 12, loop: true },
  { state: 'guard', frames: 4, fps: 14, loop: true },
  { state: 'light', frames: 6, fps: 24, loop: false },
  { state: 'medium', frames: 6, fps: 22, loop: false },
  { state: 'heavy', frames: 8, fps: 22, loop: false },
  { state: 'combo', frames: 10, fps: 24, loop: false },
  { state: 'special', frames: 8, fps: 20, loop: false },
  { state: 'ultimate', frames: 10, fps: 20, loop: false },
  { state: 'transform', frames: 8, fps: 18, loop: false },
  { state: 'transform_end', frames: 4, fps: 14, loop: false },
  { state: 'hit', frames: 5, fps: 18, loop: false },
  { state: 'knockback', frames: 4, fps: 16, loop: true },
  { state: 'knockdown', frames: 5, fps: 14, loop: false },
  { state: 'getup', frames: 5, fps: 16, loop: false },
  { state: 'victory', frames: 8, fps: 14, loop: true },
  { state: 'defeat', frames: 4, fps: 10, loop: false },
];

export const ANIM_TRACKS: Record<AnimationState, AnimTrackMeta> = (() => {
  const map = {} as Record<AnimationState, AnimTrackMeta>;
  let slot = 0;
  for (const item of ANIM_ORDER) {
    map[item.state] = {
      state: item.state,
      frameCount: item.frames,
      fps: item.fps,
      loop: item.loop,
      startSlot: slot,
    };
    slot += item.frames;
  }
  return map;
})();

function basePose(overrides: Partial<ChibiPose> = {}): ChibiPose {
  return {
    bodyX: 0,
    bodyY: 0,
    torsoTilt: 0.14,
    headTilt: -0.06,
    squashX: 1,
    squashY: 1,
    frontArmAngle: 0.78,
    frontForearmAngle: 1.42,
    backArmAngle: -0.45,
    backForearmAngle: 1.65,
    frontLegAngle: 0.68,
    frontKneeAngle: -0.68,
    backLegAngle: -0.58,
    backKneeAngle: -0.14,
    scarfWave: 0,
    weaponSwing: 0,
    guardShield: false,
    auraIntensity: 0,
    expression: 'fierce',
    ...overrides,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpPose(a: ChibiPose, b: ChibiPose, t: number): ChibiPose {
  return {
    bodyX: lerp(a.bodyX, b.bodyX, t),
    bodyY: lerp(a.bodyY, b.bodyY, t),
    torsoTilt: lerp(a.torsoTilt, b.torsoTilt, t),
    headTilt: lerp(a.headTilt, b.headTilt, t),
    squashX: lerp(a.squashX, b.squashX, t),
    squashY: lerp(a.squashY, b.squashY, t),
    frontArmAngle: lerp(a.frontArmAngle, b.frontArmAngle, t),
    frontForearmAngle: lerp(a.frontForearmAngle, b.frontForearmAngle, t),
    backArmAngle: lerp(a.backArmAngle, b.backArmAngle, t),
    backForearmAngle: lerp(a.backForearmAngle, b.backForearmAngle, t),
    frontLegAngle: lerp(a.frontLegAngle, b.frontLegAngle, t),
    frontKneeAngle: lerp(a.frontKneeAngle, b.frontKneeAngle, t),
    backLegAngle: lerp(a.backLegAngle, b.backLegAngle, t),
    backKneeAngle: lerp(a.backKneeAngle, b.backKneeAngle, t),
    scarfWave: lerp(a.scarfWave, b.scarfWave, t),
    weaponSwing: t < 0.45 ? a.weaponSwing : b.weaponSwing,
    guardShield: t < 0.5 ? a.guardShield : b.guardShield,
    auraIntensity: lerp(a.auraIntensity, b.auraIntensity, t),
    expression: t < 0.45 ? a.expression : b.expression,
  };
}

interface PoseKeyframe {
  at: number;
  pose: ChibiPose;
}

function sampleKeyframes(keyframes: PoseKeyframe[], t01: number): ChibiPose {
  if (keyframes.length === 0) return basePose();
  if (keyframes.length === 1 || t01 <= keyframes[0].at) return keyframes[0].pose;
  const last = keyframes[keyframes.length - 1];
  if (t01 >= last.at) return last.pose;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    if (t01 >= k0.at && t01 <= k1.at) {
      const span = Math.max(1e-5, k1.at - k0.at);
      const localT = smoothstep((t01 - k0.at) / span);
      return lerpPose(k0.pose, k1.pose, localT);
    }
  }
  return last.pose;
}

function applyStanceModifiers(pose: ChibiPose, state: AnimationState, stance: StanceStyle, phaseSin: number, phaseCos: number): ChibiPose {
  if (state === 'hit' || state === 'knockback' || state === 'knockdown' || state === 'defeat') {
    return pose;
  }

  switch (stance) {
    case 'swordsman':
      if (state === 'idle') {
        return {
          ...pose,
          torsoTilt: 0.08 + phaseCos * 0.02,
          frontArmAngle: 1.12 + phaseSin * 0.06,
          frontForearmAngle: 0.52 - phaseSin * 0.04,
          backArmAngle: 0.42 + phaseCos * 0.04,
          backForearmAngle: 0.95,
          expression: 'determined',
        };
      }
      if (state === 'victory') {
        return {
          ...pose,
          frontArmAngle: 2.35 + phaseSin * 0.06,
          frontForearmAngle: 0.12,
          backArmAngle: -0.65,
          weaponSwing: 1,
          expression: 'smirk',
        };
      }
      break;

    case 'iaijutsu':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: -0.024 + phaseSin * 0.01,
          torsoTilt: 0.34 + phaseCos * 0.025,
          frontArmAngle: -0.18 + phaseSin * 0.03,
          frontForearmAngle: 1.55,
          backArmAngle: -0.58,
          backForearmAngle: 1.65,
          frontLegAngle: 0.88,
          frontKneeAngle: -1.15,
          backLegAngle: -0.68,
        };
      }
      if (state === 'run') {
        return {
          ...pose,
          torsoTilt: 0.56,
          frontArmAngle: -1.15,
          backArmAngle: -1.25,
          weaponSwing: 1,
        };
      }
      break;

    case 'assassin':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: -0.02 + phaseSin * 0.012,
          torsoTilt: 0.3 + phaseCos * 0.02,
          frontArmAngle: 0.48 + phaseSin * 0.06,
          frontForearmAngle: 1.58,
          backArmAngle: -0.92 - phaseSin * 0.04,
          backForearmAngle: 0.45,
          frontLegAngle: 0.84,
          frontKneeAngle: -0.95,
        };
      }
      if (state === 'walk' || state === 'walk_back') {
        return { ...pose, torsoTilt: 0.36, backArmAngle: -1.05 };
      }
      break;

    case 'brawler':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: Math.abs(phaseSin) * 0.022,
          torsoTilt: 0.18 + phaseCos * 0.025,
          frontArmAngle: 0.96 + phaseSin * 0.14,
          frontForearmAngle: 1.72,
          backArmAngle: 0.52 - phaseSin * 0.14,
          backForearmAngle: 1.78,
          expression: 'smirk',
        };
      }
      break;

    case 'odm_aerial':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: phaseSin * 0.014,
          torsoTilt: 0.28 + phaseCos * 0.025,
          frontArmAngle: 0.92 + phaseSin * 0.05,
          frontForearmAngle: 0.68,
          backArmAngle: -0.82 - phaseSin * 0.05,
          backForearmAngle: 0.52,
          frontLegAngle: 0.8,
          frontKneeAngle: -0.82,
          scarfWave: phaseSin * 0.9,
        };
      }
      if (state === 'combo' || state === 'special') {
        return {
          ...pose,
          bodyY: pose.bodyY + 0.04,
          frontArmAngle: 1.85,
          backArmAngle: -1.65,
          weaponSwing: 2,
        };
      }
      break;

    case 'telekinetic':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: 0.068 + phaseSin * 0.028,
          torsoTilt: -0.05 + phaseCos * 0.02,
          headTilt: 0.04 - phaseSin * 0.02,
          frontArmAngle: 1.25 + phaseSin * 0.08,
          frontForearmAngle: 0.45 + phaseCos * 0.05,
          backArmAngle: -0.68 - phaseSin * 0.06,
          backForearmAngle: 1.2,
          frontLegAngle: 0.25 + phaseSin * 0.04,
          frontKneeAngle: -0.35,
          backLegAngle: -0.22 - phaseSin * 0.04,
          backKneeAngle: -0.25,
          auraIntensity: 0.4 + Math.abs(phaseSin) * 0.08,
          expression: 'smirk',
        };
      }
      if (state === 'walk' || state === 'walk_back' || state === 'run') {
        return {
          ...pose,
          bodyY: 0.08 + phaseSin * 0.016,
          torsoTilt: state === 'walk_back' ? -0.14 : 0.22,
          frontLegAngle: 0.18,
          frontKneeAngle: -0.28,
          backLegAngle: -0.35,
          backKneeAngle: -0.25,
          auraIntensity: 0.45,
        };
      }
      break;

    case 'gunslinger':
      if (state === 'idle') {
        return {
          ...pose,
          torsoTilt: -0.04 + phaseCos * 0.02,
          frontArmAngle: 1.38 + phaseSin * 0.06,
          frontForearmAngle: 0.18,
          backArmAngle: -0.68,
          backForearmAngle: 1.45,
          frontLegAngle: 0.52,
          frontKneeAngle: -0.45,
          backLegAngle: -0.48,
          expression: 'smirk',
        };
      }
      if (state === 'light' || state === 'medium' || state === 'special') {
        return {
          ...pose,
          frontArmAngle: lerp(pose.frontArmAngle, 1.56, 0.55),
          frontForearmAngle: lerp(pose.frontForearmAngle, 0.02, 0.55),
          backArmAngle: lerp(pose.backArmAngle, 1.32, 0.45),
          backForearmAngle: lerp(pose.backForearmAngle, 0.06, 0.45),
        };
      }
      break;

    case 'heavy_colossus':
      if (state === 'idle') {
        return {
          ...pose,
          torsoTilt: 0.06 + phaseCos * 0.015,
          squashX: 1.04 - phaseSin * 0.015,
          squashY: 0.98 + phaseSin * 0.018,
          frontArmAngle: 0.65 + phaseSin * 0.06,
          frontForearmAngle: 1.05,
          backArmAngle: -0.78 - phaseSin * 0.04,
          backForearmAngle: 0.72,
          frontLegAngle: 0.76,
          frontKneeAngle: -0.58,
          backLegAngle: -0.66,
        };
      }
      if (state === 'heavy' || state === 'ultimate') {
        return {
          ...pose,
          squashX: Math.max(pose.squashX, 1.08),
          squashY: Math.min(pose.squashY, 0.94),
          auraIntensity: Math.max(pose.auraIntensity, 0.72),
        };
      }
      break;

    case 'mystic_seal':
      if (state === 'idle') {
        return {
          ...pose,
          bodyY: 0.032 + phaseSin * 0.018,
          torsoTilt: 0.02 + phaseCos * 0.018,
          frontArmAngle: 1.08 + phaseSin * 0.05,
          frontForearmAngle: 1.32,
          backArmAngle: -0.42 - phaseSin * 0.05,
          backForearmAngle: 1.38,
          auraIntensity: 0.28 + Math.abs(phaseSin) * 0.08,
          expression: 'determined',
        };
      }
      break;

    case 'martial':
    default:
      break;
  }

  return pose;
}

export function getPoseForFrame(
  state: AnimationState,
  frameIdx: number,
  totalFrames: number,
  stance: StanceStyle = 'martial'
): ChibiPose {
  const safeTotal = Math.max(1, totalFrames);
  const clampedIdx = Math.max(0, Math.min(safeTotal - 1, frameIdx));
  const t = safeTotal > 1 ? clampedIdx / (safeTotal - 1) : 0;
  const loopPh = (clampedIdx / safeTotal) * Math.PI * 2;
  const sinLoop = Math.sin(loopPh);
  const cosLoop = Math.cos(loopPh);

  let rawPose: ChibiPose;
  switch (state) {
    case 'idle':
      rawPose = basePose({
        bodyY: sinLoop * 0.016,
        headTilt: -0.06 + cosLoop * 0.035,
        torsoTilt: 0.14 + sinLoop * 0.022,
        squashY: 1 + sinLoop * 0.026,
        squashX: 1 - sinLoop * 0.018,
        frontArmAngle: 0.78 + sinLoop * 0.1,
        frontForearmAngle: 1.42 - cosLoop * 0.08,
        backArmAngle: -0.45 - sinLoop * 0.08,
        backForearmAngle: 1.65 + cosLoop * 0.06,
        scarfWave: sinLoop * 0.85,
        expression: 'fierce',
      });
      break;

    case 'walk': {
      const leg = Math.sin(loopPh) * 0.56;
      const bounce = Math.abs(Math.sin(loopPh)) * 0.028;
      rawPose = basePose({
        bodyY: bounce,
        torsoTilt: 0.16 + Math.cos(loopPh) * 0.035,
        headTilt: -0.06 - Math.cos(loopPh) * 0.025,
        squashY: 1 + (bounce - 0.014) * 1.1,
        squashX: 1 - (bounce - 0.014) * 0.7,
        frontLegAngle: leg + 0.14,
        frontKneeAngle: -Math.max(0.16, leg * 0.52 + 0.34),
        backLegAngle: -leg - 0.08,
        backKneeAngle: -Math.max(0.16, -leg * 0.52 + 0.34),
        frontArmAngle: 0.75 - leg * 0.46,
        frontForearmAngle: 1.35 + Math.cos(loopPh) * 0.12,
        backArmAngle: -0.4 + leg * 0.46,
        backForearmAngle: 1.45 - Math.cos(loopPh) * 0.12,
        scarfWave: Math.cos(loopPh) * 0.9,
      });
      break;
    }

    case 'walk_back': {
      const leg = Math.sin(loopPh) * 0.48;
      const bounce = Math.abs(Math.sin(loopPh)) * 0.02;
      rawPose = basePose({
        bodyX: -0.02,
        bodyY: bounce,
        torsoTilt: -0.06 + Math.cos(loopPh) * 0.03,
        headTilt: 0.04,
        frontLegAngle: -leg + 0.24,
        frontKneeAngle: -Math.max(0.24, 0.42 - leg * 0.3),
        backLegAngle: leg - 0.22,
        backKneeAngle: -Math.max(0.2, 0.32 + leg * 0.3),
        frontArmAngle: 0.92 + Math.sin(loopPh) * 0.08,
        frontForearmAngle: 1.52,
        backArmAngle: -0.22 - Math.sin(loopPh) * 0.08,
        backForearmAngle: 1.55,
        scarfWave: -0.68 + Math.cos(loopPh) * 0.35,
        expression: 'determined',
      });
      break;
    }

    case 'run': {
      const stride = Math.sin(loopPh) * 0.82;
      const bounce = Math.abs(Math.sin(loopPh)) * 0.045;
      rawPose = basePose({
        bodyX: 0.04,
        bodyY: bounce,
        torsoTilt: 0.46 + Math.cos(loopPh) * 0.045,
        headTilt: -0.28 - Math.cos(loopPh) * 0.03,
        squashX: 1.05 - bounce * 0.5,
        squashY: 0.95 + bounce * 0.8,
        frontLegAngle: stride + 0.18,
        frontKneeAngle: -0.58 - Math.max(0, -Math.sin(loopPh)) * 0.35,
        backLegAngle: -stride - 0.12,
        backKneeAngle: -0.52 - Math.max(0, Math.sin(loopPh)) * 0.35,
        frontArmAngle: -0.95 + stride * 0.24,
        frontForearmAngle: -0.25,
        backArmAngle: -1.1 - stride * 0.24,
        backForearmAngle: -0.2,
        scarfWave: 0.92 + Math.cos(loopPh) * 0.12,
        expression: 'fierce',
      });
      break;
    }

    case 'jump':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: -0.025,
              squashX: 1.12,
              squashY: 0.86,
              torsoTilt: 0.24,
              frontLegAngle: 0.88,
              frontKneeAngle: -1.12,
              backLegAngle: -0.58,
              backKneeAngle: -0.9,
              frontArmAngle: -0.48,
              frontForearmAngle: 1.25,
              backArmAngle: -0.78,
              scarfWave: 0.35,
              expression: 'fierce',
            }),
          },
          {
            at: 0.32,
            pose: basePose({
              bodyY: 0.065,
              squashX: 0.93,
              squashY: 1.09,
              torsoTilt: -0.05,
              headTilt: 0.04,
              frontLegAngle: 1.18,
              frontKneeAngle: -1.42,
              backLegAngle: -0.45,
              backKneeAngle: -0.95,
              frontArmAngle: 2.25,
              frontForearmAngle: 0.35,
              backArmAngle: -0.88,
              backForearmAngle: 0.65,
              scarfWave: -0.75,
              expression: 'smirk',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: 0.115,
              squashX: 0.97,
              squashY: 1.04,
              torsoTilt: -0.1,
              headTilt: 0.05,
              frontLegAngle: 1.28,
              frontKneeAngle: -1.55,
              backLegAngle: -0.55,
              backKneeAngle: -1.05,
              frontArmAngle: 2.55,
              frontForearmAngle: 0.2,
              backArmAngle: -0.92,
              backForearmAngle: 0.55,
              scarfWave: -0.9,
              expression: 'smirk',
            }),
          },
        ],
        t
      );
      break;

    case 'fall':
      rawPose = basePose({
        bodyY: 0.048 + sinLoop * 0.015,
        torsoTilt: 0.12 + cosLoop * 0.03,
        frontLegAngle: 0.65 + sinLoop * 0.06,
        frontKneeAngle: -0.78,
        backLegAngle: -0.48 - sinLoop * 0.06,
        backKneeAngle: -0.65,
        frontArmAngle: 2.02 - sinLoop * 0.18,
        frontForearmAngle: 0.35,
        backArmAngle: -1.42 + sinLoop * 0.18,
        backForearmAngle: -0.25,
        scarfWave: -0.95 + cosLoop * 0.1,
        expression: 'determined',
      });
      break;

    case 'landing':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: -0.026,
              squashX: 1.15,
              squashY: 0.82,
              torsoTilt: 0.28,
              frontLegAngle: 0.92,
              frontKneeAngle: -1.24,
              backLegAngle: -0.66,
              backKneeAngle: -0.95,
              frontArmAngle: 0.42,
              frontForearmAngle: 1.05,
              backArmAngle: -0.72,
              scarfWave: 0.65,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: 0,
              squashX: 1.0,
              squashY: 1.0,
              torsoTilt: 0.15,
              frontLegAngle: 0.72,
              frontKneeAngle: -0.74,
              backLegAngle: -0.58,
              backKneeAngle: -0.24,
              frontArmAngle: 0.76,
              frontForearmAngle: 1.38,
              backArmAngle: -0.48,
              scarfWave: 0.15,
              expression: 'determined',
            }),
          },
        ],
        t
      );
      break;

    case 'crouch':
      rawPose = basePose({
        bodyY: -0.04 + sinLoop * 0.008,
        squashX: 1.08 - sinLoop * 0.015,
        squashY: 0.8 + sinLoop * 0.02,
        torsoTilt: 0.32 + cosLoop * 0.02,
        headTilt: -0.18,
        frontLegAngle: 1.02,
        frontKneeAngle: -1.45,
        backLegAngle: -0.68,
        backKneeAngle: -1.15,
        frontArmAngle: 0.62 + sinLoop * 0.04,
        frontForearmAngle: 1.45,
        backArmAngle: -0.55 - sinLoop * 0.04,
        backForearmAngle: 1.35,
        scarfWave: 0.3 + sinLoop * 0.2,
      });
      break;

    case 'guard':
      rawPose = basePose({
        bodyX: -0.03,
        bodyY: sinLoop * 0.006,
        torsoTilt: -0.08 + cosLoop * 0.015,
        squashX: 1.04,
        squashY: 0.96,
        frontArmAngle: 0.95 + sinLoop * 0.04,
        frontForearmAngle: 1.55,
        backArmAngle: 0.72,
        backForearmAngle: 1.45,
        frontLegAngle: 0.62,
        frontKneeAngle: -0.68,
        backLegAngle: -0.58,
        backKneeAngle: -0.2,
        guardShield: true,
        scarfWave: -0.4 + sinLoop * 0.12,
        expression: 'fierce',
      });
      break;

    case 'light':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: -0.03,
              torsoTilt: -0.14,
              frontArmAngle: -0.48,
              frontForearmAngle: 1.58,
              scarfWave: -0.3,
              expression: 'fierce',
            }),
          },
          {
            at: 0.32,
            pose: basePose({
              bodyX: 0.1,
              torsoTilt: 0.32,
              squashX: 1.08,
              squashY: 0.95,
              frontArmAngle: 1.66,
              frontForearmAngle: -0.05,
              backArmAngle: -0.78,
              backForearmAngle: 1.35,
              frontLegAngle: 0.8,
              frontKneeAngle: -0.72,
              weaponSwing: 1,
              scarfWave: 0.95,
              expression: 'shout',
            }),
          },
          {
            at: 0.65,
            pose: basePose({
              bodyX: 0.07,
              torsoTilt: 0.22,
              frontArmAngle: 1.38,
              frontForearmAngle: 0.15,
              weaponSwing: 1,
              scarfWave: 0.62,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyX: 0.02,
              torsoTilt: 0.14,
              frontArmAngle: 0.84,
              frontForearmAngle: 1.32,
              scarfWave: 0.15,
              expression: 'determined',
            }),
          },
        ],
        t
      );
      break;

    case 'medium':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: -0.04,
              torsoTilt: 0.04,
              frontArmAngle: 0.38,
              frontForearmAngle: 1.38,
              backArmAngle: -0.68,
              frontLegAngle: 0.88,
              frontKneeAngle: -0.95,
              scarfWave: -0.25,
              expression: 'fierce',
            }),
          },
          {
            at: 0.34,
            pose: basePose({
              bodyX: 0.11,
              bodyY: 0.024,
              torsoTilt: 0.3,
              squashX: 1.09,
              squashY: 0.94,
              frontArmAngle: 1.5,
              frontForearmAngle: 0.1,
              backArmAngle: 1.24,
              backForearmAngle: 0.2,
              frontLegAngle: 1.18,
              frontKneeAngle: -0.24,
              weaponSwing: 1,
              auraIntensity: 0.38,
              scarfWave: 0.92,
              expression: 'shout',
            }),
          },
          {
            at: 0.68,
            pose: basePose({
              bodyX: 0.08,
              torsoTilt: 0.22,
              frontArmAngle: 1.18,
              frontForearmAngle: 0.28,
              weaponSwing: 1,
              auraIntensity: 0.2,
              scarfWave: 0.55,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyX: 0.02,
              torsoTilt: 0.14,
              scarfWave: 0.12,
              expression: 'determined',
            }),
          },
        ],
        t
      );
      break;

    case 'heavy':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: -0.06,
              torsoTilt: -0.28,
              squashX: 0.96,
              squashY: 1.04,
              frontArmAngle: 2.85,
              frontForearmAngle: -0.45,
              backArmAngle: -1.1,
              backForearmAngle: 0.9,
              scarfWave: -0.7,
              expression: 'fierce',
            }),
          },
          {
            at: 0.24,
            pose: basePose({
              bodyX: -0.04,
              torsoTilt: -0.18,
              frontArmAngle: 2.98,
              frontForearmAngle: -0.2,
              auraIntensity: 0.55,
              scarfWave: -0.85,
              expression: 'shout',
            }),
          },
          {
            at: 0.48,
            pose: basePose({
              bodyX: 0.14,
              torsoTilt: 0.45,
              headTilt: -0.22,
              squashX: 1.13,
              squashY: 0.9,
              frontArmAngle: 1.24,
              frontForearmAngle: 0.08,
              backArmAngle: -0.95,
              frontLegAngle: 0.9,
              frontKneeAngle: -0.82,
              backLegAngle: -0.72,
              backKneeAngle: -0.1,
              weaponSwing: 2,
              auraIntensity: 0.88,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.74,
            pose: basePose({
              bodyX: 0.09,
              torsoTilt: 0.3,
              frontArmAngle: 0.85,
              frontForearmAngle: 0.25,
              weaponSwing: 1,
              auraIntensity: 0.4,
              scarfWave: 0.75,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyX: 0.03,
              torsoTilt: 0.15,
              frontArmAngle: 0.78,
              frontForearmAngle: 1.35,
              scarfWave: 0.2,
              expression: 'determined',
            }),
          },
        ],
        t
      );
      break;

    case 'combo':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: 0.06,
              torsoTilt: 0.25,
              frontArmAngle: 1.56,
              frontForearmAngle: 0.05,
              weaponSwing: 1,
              scarfWave: 0.5,
              expression: 'fierce',
            }),
          },
          {
            at: 0.24,
            pose: basePose({
              bodyX: 0.1,
              torsoTilt: 0.18,
              frontArmAngle: -0.5,
              frontForearmAngle: 1.4,
              backArmAngle: 1.62,
              backForearmAngle: 0.05,
              weaponSwing: 1,
              scarfWave: 0.82,
              expression: 'shout',
            }),
          },
          {
            at: 0.48,
            pose: basePose({
              bodyX: 0.12,
              bodyY: 0.065,
              torsoTilt: -0.26,
              frontLegAngle: 1.84,
              frontKneeAngle: -0.08,
              backLegAngle: -0.45,
              backKneeAngle: -0.9,
              frontArmAngle: -0.7,
              frontForearmAngle: 1.2,
              backArmAngle: 1.1,
              weaponSwing: 1,
              auraIntensity: 0.58,
              scarfWave: 0.9,
              expression: 'shout',
            }),
          },
          {
            at: 0.7,
            pose: basePose({
              bodyX: 0.14,
              bodyY: 0.03,
              torsoTilt: 0.38,
              frontArmAngle: 1.72,
              frontForearmAngle: 0,
              backArmAngle: 1.35,
              backForearmAngle: 0.1,
              weaponSwing: 2,
              auraIntensity: 0.88,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.86,
            pose: basePose({
              bodyX: 0.09,
              torsoTilt: 0.26,
              frontArmAngle: 1.25,
              frontForearmAngle: 0.25,
              weaponSwing: 1,
              auraIntensity: 0.35,
              scarfWave: 0.55,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({ bodyX: 0.03, torsoTilt: 0.14, scarfWave: 0.15 }),
          },
        ],
        t
      );
      break;

    case 'special':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: -0.05,
              squashX: 0.95,
              squashY: 0.92,
              torsoTilt: -0.14,
              frontArmAngle: -0.38,
              frontForearmAngle: 1.55,
              backArmAngle: -0.52,
              backForearmAngle: 1.65,
              auraIntensity: 0.7,
              scarfWave: -0.5,
              expression: 'fierce',
            }),
          },
          {
            at: 0.25,
            pose: basePose({
              bodyX: -0.02,
              torsoTilt: -0.05,
              frontArmAngle: -0.2,
              frontForearmAngle: 1.45,
              backArmAngle: -0.35,
              backForearmAngle: 1.55,
              auraIntensity: 0.95,
              scarfWave: -0.75,
              expression: 'shout',
            }),
          },
          {
            at: 0.5,
            pose: basePose({
              bodyX: 0.12,
              torsoTilt: 0.32,
              squashX: 1.1,
              squashY: 0.94,
              frontArmAngle: 1.58,
              frontForearmAngle: 0,
              backArmAngle: 1.42,
              backForearmAngle: 0.05,
              frontLegAngle: 0.82,
              frontKneeAngle: -0.78,
              weaponSwing: 2,
              auraIntensity: 1.0,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.76,
            pose: basePose({
              bodyX: 0.09,
              torsoTilt: 0.24,
              frontArmAngle: 1.48,
              frontForearmAngle: 0.05,
              backArmAngle: 1.32,
              backForearmAngle: 0.08,
              weaponSwing: 2,
              auraIntensity: 0.6,
              scarfWave: 0.78,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({ bodyX: 0.02, torsoTilt: 0.12, auraIntensity: 0.2, scarfWave: 0.2 }),
          },
        ],
        t
      );
      break;

    case 'ultimate':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: 0.03,
              torsoTilt: -0.2,
              frontArmAngle: 2.75,
              frontForearmAngle: 0.15,
              backArmAngle: -2.65,
              backForearmAngle: -0.15,
              auraIntensity: 0.9,
              scarfWave: -0.8,
              expression: 'shout',
            }),
          },
          {
            at: 0.24,
            pose: basePose({
              bodyY: 0.075,
              torsoTilt: -0.14,
              squashX: 0.94,
              squashY: 1.08,
              frontArmAngle: 2.92,
              frontForearmAngle: 0.1,
              backArmAngle: -2.82,
              backForearmAngle: -0.1,
              auraIntensity: 1.0,
              scarfWave: -1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.48,
            pose: basePose({
              bodyX: 0.14,
              bodyY: 0.04,
              torsoTilt: 0.44,
              squashX: 1.14,
              squashY: 0.92,
              frontArmAngle: 1.56,
              frontForearmAngle: 0,
              backArmAngle: -0.95,
              backForearmAngle: 0.35,
              frontLegAngle: 0.9,
              frontKneeAngle: -0.82,
              weaponSwing: 2,
              auraIntensity: 1.0,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.68,
            pose: basePose({
              bodyX: 0.15,
              bodyY: 0.02,
              torsoTilt: 0.48,
              frontArmAngle: 1.48,
              frontForearmAngle: 0,
              weaponSwing: 2,
              auraIntensity: 1.0,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 0.85,
            pose: basePose({
              bodyX: 0.1,
              torsoTilt: 0.28,
              frontArmAngle: 1.32,
              frontForearmAngle: 0.15,
              weaponSwing: 2,
              auraIntensity: 0.7,
              scarfWave: 0.65,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({ bodyX: 0.04, torsoTilt: 0.14, auraIntensity: 0.3, scarfWave: 0.2, expression: 'fierce' }),
          },
        ],
        t
      );
      break;

    case 'transform':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: -0.02,
              torsoTilt: 0.22,
              squashX: 1.08,
              squashY: 0.9,
              frontArmAngle: -0.32,
              frontForearmAngle: 1.5,
              backArmAngle: -0.58,
              backForearmAngle: 1.6,
              auraIntensity: 0.55,
              scarfWave: -0.4,
              expression: 'fierce',
            }),
          },
          {
            at: 0.32,
            pose: basePose({
              bodyY: 0.025,
              torsoTilt: -0.1,
              squashX: 0.95,
              squashY: 1.04,
              frontArmAngle: 0.3,
              frontForearmAngle: 1.15,
              backArmAngle: -0.35,
              backForearmAngle: 1.2,
              auraIntensity: 0.85,
              scarfWave: -0.9,
              expression: 'shout',
            }),
          },
          {
            at: 0.66,
            pose: basePose({
              bodyY: 0.065,
              torsoTilt: -0.22,
              squashX: 0.96,
              squashY: 1.08,
              frontArmAngle: 2.35,
              frontForearmAngle: 0.45,
              backArmAngle: -2.2,
              backForearmAngle: -0.45,
              weaponSwing: 2,
              auraIntensity: 1.0,
              scarfWave: 1.0,
              expression: 'shout',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: 0.02,
              torsoTilt: 0.08,
              frontArmAngle: 1.15,
              frontForearmAngle: 1.05,
              backArmAngle: -0.65,
              auraIntensity: 0.78,
              scarfWave: 0.75,
              expression: 'fierce',
            }),
          },
        ],
        t
      );
      break;

    case 'transform_end':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: 0.01,
              torsoTilt: 0.26,
              squashX: 1.06,
              squashY: 0.92,
              frontArmAngle: 0.4,
              frontForearmAngle: 1.2,
              auraIntensity: 0.45,
              expression: 'pain',
            }),
          },
          {
            at: 0.5,
            pose: basePose({
              bodyY: -0.01,
              torsoTilt: 0.22,
              squashX: 1.02,
              squashY: 0.97,
              auraIntensity: 0.15,
              expression: 'determined',
            }),
          },
          {
            at: 1,
            pose: basePose({ expression: 'fierce' }),
          },
        ],
        t
      );
      break;

    case 'hit':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyX: -0.09,
              torsoTilt: -0.38,
              headTilt: -0.26,
              squashX: 0.91,
              squashY: 1.06,
              frontArmAngle: -0.45,
              frontForearmAngle: 0.65,
              backArmAngle: -1.0,
              backForearmAngle: 0.35,
              frontLegAngle: 0.42,
              frontKneeAngle: -0.45,
              backLegAngle: -0.58,
              backKneeAngle: -0.22,
              scarfWave: -0.8,
              expression: 'pain',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyX: -0.03,
              torsoTilt: -0.14,
              headTilt: -0.12,
              squashX: 0.97,
              squashY: 1.02,
              frontArmAngle: -0.1,
              frontForearmAngle: 0.95,
              backArmAngle: -0.72,
              backForearmAngle: 0.65,
              scarfWave: -0.4,
              expression: 'pain',
            }),
          },
        ],
        t
      );
      break;

    case 'knockback':
      rawPose = basePose({
        bodyX: -0.06,
        bodyY: 0.08 + sinLoop * 0.014,
        torsoTilt: -0.92 - sinLoop * 0.18,
        headTilt: -0.35,
        frontArmAngle: 1.1 + cosLoop * 0.15,
        frontForearmAngle: 0.3,
        backArmAngle: -1.7 - cosLoop * 0.15,
        backForearmAngle: -0.2,
        frontLegAngle: 0.9,
        frontKneeAngle: -0.6,
        backLegAngle: -0.3,
        backKneeAngle: -0.4,
        scarfWave: -1.0,
        expression: 'pain',
      });
      break;

    case 'knockdown':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: 0.02,
              torsoTilt: -0.95,
              headTilt: -0.25,
              squashX: 1.02,
              squashY: 0.95,
              frontArmAngle: 1.1,
              frontForearmAngle: 0.35,
              backArmAngle: -1.3,
              backForearmAngle: -0.15,
              expression: 'pain',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: -0.08,
              torsoTilt: -1.5,
              headTilt: -0.2,
              squashX: 1.1,
              squashY: 0.86,
              frontArmAngle: 1.25,
              frontForearmAngle: 0.2,
              backArmAngle: -1.2,
              backForearmAngle: -0.1,
              frontLegAngle: 0.2,
              frontKneeAngle: -0.1,
              backLegAngle: -0.2,
              backKneeAngle: -0.1,
              expression: 'ko',
            }),
          },
        ],
        t
      );
      break;

    case 'getup':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: -0.04,
              torsoTilt: -0.75,
              frontArmAngle: -0.6,
              frontForearmAngle: 0.8,
              frontLegAngle: 0.85,
              frontKneeAngle: -1.1,
              expression: 'fierce',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: 0,
              torsoTilt: 0.14,
              frontArmAngle: 0.78,
              frontForearmAngle: 1.42,
              frontLegAngle: 0.68,
              frontKneeAngle: -0.68,
              expression: 'fierce',
            }),
          },
        ],
        t
      );
      break;

    case 'victory': {
      const b = sinLoop * 0.026;
      rawPose = basePose({
        bodyY: b,
        torsoTilt: -0.04 + cosLoop * 0.02,
        headTilt: 0.04 - cosLoop * 0.02,
        squashY: 1 + sinLoop * 0.02,
        frontArmAngle: 2.62 + sinLoop * 0.08,
        frontForearmAngle: 0.18,
        backArmAngle: -0.52,
        backForearmAngle: 1.45,
        frontLegAngle: 0.56,
        frontKneeAngle: -0.55,
        backLegAngle: -0.48,
        backKneeAngle: -0.12,
        auraIntensity: 0.48 + Math.abs(sinLoop) * 0.12,
        scarfWave: sinLoop * 0.7,
        expression: 'smirk',
      });
      break;
    }

    case 'defeat':
      rawPose = sampleKeyframes(
        [
          {
            at: 0,
            pose: basePose({
              bodyY: -0.03,
              torsoTilt: 0.42,
              headTilt: 0.25,
              squashY: 0.88,
              frontArmAngle: 0.42,
              frontForearmAngle: 0.25,
              backArmAngle: -0.48,
              backForearmAngle: 0.35,
              frontLegAngle: 0.82,
              frontKneeAngle: -1.35,
              backLegAngle: -0.45,
              backKneeAngle: -1.15,
              scarfWave: 0.2,
              expression: 'pain',
            }),
          },
          {
            at: 1,
            pose: basePose({
              bodyY: -0.06,
              torsoTilt: 0.64,
              headTilt: 0.36,
              squashY: 0.84,
              frontArmAngle: 0.35,
              frontForearmAngle: 0.2,
              backArmAngle: -0.45,
              backForearmAngle: 0.3,
              frontLegAngle: 0.85,
              frontKneeAngle: -1.45,
              backLegAngle: -0.45,
              backKneeAngle: -1.25,
              scarfWave: 0.1,
              expression: 'ko',
            }),
          },
        ],
        t
      );
      break;
  }

  return applyStanceModifiers(rawPose, state, stance, sinLoop, cosLoop);
}
