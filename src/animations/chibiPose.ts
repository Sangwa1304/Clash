import { AnimationState } from '../core/types';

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

export const GRID_COLS = 8;
export const GRID_ROWS = 10;

export const ANIM_ORDER: Array<{ state: AnimationState; frames: number; fps: number; loop: boolean }> = [
  { state: 'idle', frames: 4, fps: 7, loop: true },
  { state: 'walk', frames: 6, fps: 12, loop: true },
  { state: 'run', frames: 4, fps: 14, loop: true },
  { state: 'jump', frames: 3, fps: 12, loop: false },
  { state: 'fall', frames: 2, fps: 10, loop: true },
  { state: 'landing', frames: 2, fps: 14, loop: false },
  { state: 'crouch', frames: 2, fps: 8, loop: true },
  { state: 'guard', frames: 2, fps: 10, loop: true },
  { state: 'light', frames: 4, fps: 18, loop: false },
  { state: 'heavy', frames: 5, fps: 15, loop: false },
  { state: 'combo', frames: 6, fps: 18, loop: false },
  { state: 'special', frames: 5, fps: 15, loop: false },
  { state: 'ultimate', frames: 6, fps: 14, loop: false },
  { state: 'transform', frames: 4, fps: 12, loop: false },
  { state: 'hit', frames: 3, fps: 14, loop: false },
  { state: 'knockback', frames: 3, fps: 12, loop: true },
  { state: 'knockdown', frames: 3, fps: 10, loop: false },
  { state: 'getup', frames: 3, fps: 11, loop: false },
  { state: 'victory', frames: 4, fps: 8, loop: true },
  { state: 'defeat', frames: 3, fps: 6, loop: false },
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
    // Front arm bent forward-up in classic martial-arts guard
    frontArmAngle: 0.78,
    frontForearmAngle: 1.42,
    // Back arm cocked near waist/guard
    backArmAngle: -0.45,
    backForearmAngle: 1.65,
    // Wide braced martial-arts stance: front thigh forward (+X), knee bent back (-); back thigh back (-X)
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

export function getPoseForFrame(state: AnimationState, frameIdx: number, totalFrames: number): ChibiPose {
  const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
  const sin = Math.sin(t * Math.PI * 2);

  switch (state) {
    case 'idle':
      return basePose({
        bodyY: Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.012,
        squashY: 1 + Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.022,
        squashX: 1 - Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.015,
        frontArmAngle: 0.78 + sin * 0.08,
        frontForearmAngle: 1.42 - sin * 0.06,
        backArmAngle: -0.45 - sin * 0.06,
        scarfWave: Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.75,
        expression: 'fierce',
      });

    case 'walk': {
      const ph = (frameIdx / totalFrames) * Math.PI * 2;
      const leg = Math.sin(ph) * 0.52;
      return basePose({
        bodyY: Math.abs(Math.sin(ph)) * 0.024,
        torsoTilt: 0.16,
        frontLegAngle: leg + 0.14,
        frontKneeAngle: -Math.max(0.18, leg * 0.45 + 0.32),
        backLegAngle: -leg - 0.08,
        backKneeAngle: -Math.max(0.18, -leg * 0.45 + 0.32),
        frontArmAngle: 0.75 - leg * 0.42,
        frontForearmAngle: 1.35,
        backArmAngle: -0.4 + leg * 0.42,
        backForearmAngle: 1.45,
        scarfWave: Math.cos(ph) * 0.85,
      });
    }

    case 'run': {
      const ph = (frameIdx / totalFrames) * Math.PI * 2;
      const stride = Math.sin(ph) * 0.78;
      return basePose({
        bodyX: 0.04,
        bodyY: Math.abs(Math.sin(ph)) * 0.04,
        torsoTilt: 0.46,
        headTilt: -0.28,
        squashX: 1.04,
        squashY: 0.96,
        frontLegAngle: stride + 0.18,
        frontKneeAngle: -0.62,
        backLegAngle: -stride - 0.12,
        backKneeAngle: -0.52,
        // Shinobi sprint arms trailing behind (-X)
        frontArmAngle: -0.95 + stride * 0.2,
        frontForearmAngle: -0.25,
        backArmAngle: -1.1 - stride * 0.2,
        backForearmAngle: -0.2,
        scarfWave: 1.0,
        expression: 'fierce',
      });
    }

    case 'jump': {
      if (frameIdx === 0) {
        return basePose({
          bodyY: -0.02,
          squashX: 1.1,
          squashY: 0.88,
          torsoTilt: 0.22,
          frontLegAngle: 0.85,
          frontKneeAngle: -1.05,
          backLegAngle: -0.55,
          backKneeAngle: -0.85,
          frontArmAngle: -0.45,
          frontForearmAngle: 1.2,
          backArmAngle: -0.75,
          expression: 'fierce',
        });
      }
      // Classic energetic mid-air fist-pump + tucked knees (matching reference)
      return basePose({
        bodyY: 0.07 + t * 0.035,
        torsoTilt: -0.1,
        headTilt: 0.05,
        squashX: 0.97,
        squashY: 1.04,
        frontLegAngle: 1.28,
        frontKneeAngle: -1.55,
        backLegAngle: -0.55,
        backKneeAngle: -1.05,
        frontArmAngle: 2.55,
        frontForearmAngle: 0.2,
        backArmAngle: -0.92,
        backForearmAngle: 0.55,
        scarfWave: -0.85,
        expression: 'smirk',
      });
    }

    case 'fall':
      return basePose({
        bodyY: 0.04 + frameIdx * 0.014,
        torsoTilt: 0.12,
        frontLegAngle: 0.65,
        frontKneeAngle: -0.78,
        backLegAngle: -0.48,
        backKneeAngle: -0.65,
        frontArmAngle: 2.05 - frameIdx * 0.15,
        frontForearmAngle: 0.35,
        backArmAngle: -1.45 + frameIdx * 0.15,
        backForearmAngle: -0.25,
        scarfWave: -1.0,
        expression: 'determined',
      });

    case 'landing':
      return basePose({
        bodyY: -0.02,
        squashX: 1.14 - frameIdx * 0.07,
        squashY: 0.84 + frameIdx * 0.07,
        torsoTilt: 0.26,
        frontLegAngle: 0.88,
        frontKneeAngle: -1.15,
        backLegAngle: -0.62,
        backKneeAngle: -0.88,
        frontArmAngle: 0.55,
        frontForearmAngle: 1.1,
        backArmAngle: -0.65,
        scarfWave: 0.5,
      });

    case 'crouch':
      return basePose({
        bodyY: -0.04,
        squashX: 1.08,
        squashY: 0.8,
        torsoTilt: 0.32,
        headTilt: -0.18,
        frontLegAngle: 1.02,
        frontKneeAngle: -1.45,
        backLegAngle: -0.68,
        backKneeAngle: -1.15,
        frontArmAngle: 0.62,
        frontForearmAngle: 1.45,
        backArmAngle: -0.55,
        backForearmAngle: 1.35,
        scarfWave: 0.25 + frameIdx * 0.15,
      });

    case 'guard':
      return basePose({
        bodyX: -0.03,
        torsoTilt: -0.08,
        squashX: 1.04,
        squashY: 0.96,
        frontArmAngle: 0.95,
        frontForearmAngle: 1.55,
        backArmAngle: 0.72,
        backForearmAngle: 1.45,
        frontLegAngle: 0.62,
        frontKneeAngle: -0.68,
        backLegAngle: -0.58,
        backKneeAngle: -0.2,
        guardShield: true,
        scarfWave: -0.4,
        expression: 'fierce',
      });

    case 'light': {
      const phases: ChibiPose[] = [
        basePose({
          torsoTilt: -0.12,
          frontArmAngle: -0.42,
          frontForearmAngle: 1.55,
          expression: 'fierce',
        }),
        basePose({
          bodyX: 0.09,
          torsoTilt: 0.3,
          squashX: 1.07,
          squashY: 0.96,
          frontArmAngle: 1.62,
          frontForearmAngle: -0.05,
          backArmAngle: -0.75,
          backForearmAngle: 1.35,
          frontLegAngle: 0.78,
          frontKneeAngle: -0.72,
          weaponSwing: 1,
          scarfWave: 0.9,
          expression: 'shout',
        }),
        basePose({
          bodyX: 0.07,
          torsoTilt: 0.22,
          frontArmAngle: 1.38,
          frontForearmAngle: 0.15,
          weaponSwing: 1,
          scarfWave: 0.6,
          expression: 'fierce',
        }),
        basePose({ bodyX: 0.02, torsoTilt: 0.14, frontArmAngle: 0.85, frontForearmAngle: 1.3, expression: 'determined' }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'heavy': {
      const phases: ChibiPose[] = [
        basePose({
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
        basePose({
          bodyX: -0.04,
          torsoTilt: -0.18,
          frontArmAngle: 2.95,
          frontForearmAngle: -0.2,
          auraIntensity: 0.5,
          expression: 'shout',
        }),
        basePose({
          bodyX: 0.13,
          torsoTilt: 0.44,
          headTilt: -0.2,
          squashX: 1.12,
          squashY: 0.91,
          frontArmAngle: 1.25,
          frontForearmAngle: 0.08,
          backArmAngle: -0.95,
          frontLegAngle: 0.88,
          frontKneeAngle: -0.82,
          backLegAngle: -0.72,
          backKneeAngle: -0.1,
          weaponSwing: 2,
          auraIntensity: 0.85,
          scarfWave: 1.0,
          expression: 'shout',
        }),
        basePose({
          bodyX: 0.09,
          torsoTilt: 0.32,
          frontArmAngle: 0.85,
          frontForearmAngle: 0.25,
          weaponSwing: 1,
          scarfWave: 0.8,
          expression: 'fierce',
        }),
        basePose({ bodyX: 0.03, torsoTilt: 0.15, frontArmAngle: 0.78, frontForearmAngle: 1.35 }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'combo': {
      const phases: ChibiPose[] = [
        basePose({
          bodyX: 0.06,
          torsoTilt: 0.25,
          frontArmAngle: 1.56,
          frontForearmAngle: 0.05,
          weaponSwing: 1,
          expression: 'fierce',
        }),
        basePose({
          bodyX: 0.1,
          torsoTilt: 0.18,
          frontArmAngle: -0.5,
          frontForearmAngle: 1.4,
          backArmAngle: 1.62,
          backForearmAngle: 0.05,
          weaponSwing: 1,
          scarfWave: 0.8,
          expression: 'shout',
        }),
        // High flying martial-arts kick!
        basePose({
          bodyX: 0.12,
          bodyY: 0.06,
          torsoTilt: -0.26,
          frontLegAngle: 1.82,
          frontKneeAngle: -0.08,
          backLegAngle: -0.45,
          backKneeAngle: -0.9,
          frontArmAngle: -0.7,
          frontForearmAngle: 1.2,
          backArmAngle: 1.1,
          weaponSwing: 1,
          auraIntensity: 0.55,
          expression: 'shout',
        }),
        basePose({
          bodyX: 0.14,
          bodyY: 0.03,
          torsoTilt: 0.38,
          frontArmAngle: 1.72,
          frontForearmAngle: 0,
          backArmAngle: 1.35,
          backForearmAngle: 0.1,
          weaponSwing: 2,
          auraIntensity: 0.85,
          scarfWave: 1.0,
          expression: 'shout',
        }),
        basePose({ bodyX: 0.1, torsoTilt: 0.28, frontArmAngle: 1.25, frontForearmAngle: 0.25, weaponSwing: 1, expression: 'fierce' }),
        basePose({ bodyX: 0.03, torsoTilt: 0.14 }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'special': {
      const phases: ChibiPose[] = [
        // Charge ki at waist
        basePose({
          bodyX: -0.05,
          squashX: 0.95,
          squashY: 0.92,
          torsoTilt: -0.14,
          frontArmAngle: -0.38,
          frontForearmAngle: 1.55,
          backArmAngle: -0.52,
          backForearmAngle: 1.65,
          auraIntensity: 0.7,
          expression: 'fierce',
        }),
        basePose({
          bodyX: -0.02,
          torsoTilt: -0.05,
          frontArmAngle: -0.2,
          frontForearmAngle: 1.45,
          backArmAngle: -0.35,
          backForearmAngle: 1.55,
          auraIntensity: 0.95,
          expression: 'shout',
        }),
        // Thrust forward!
        basePose({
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
        basePose({
          bodyX: 0.09,
          torsoTilt: 0.24,
          frontArmAngle: 1.48,
          frontForearmAngle: 0.05,
          backArmAngle: 1.32,
          backForearmAngle: 0.08,
          weaponSwing: 2,
          auraIntensity: 0.6,
          scarfWave: 0.8,
          expression: 'fierce',
        }),
        basePose({ bodyX: 0.02, torsoTilt: 0.12, auraIntensity: 0.2 }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'ultimate': {
      const phases: ChibiPose[] = [
        basePose({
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
        basePose({
          bodyY: 0.07,
          torsoTilt: -0.14,
          squashX: 0.94,
          squashY: 1.08,
          frontArmAngle: 2.9,
          frontForearmAngle: 0.1,
          backArmAngle: -2.8,
          backForearmAngle: -0.1,
          auraIntensity: 1.0,
          scarfWave: -1.0,
          expression: 'shout',
        }),
        basePose({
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
        basePose({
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
        basePose({
          bodyX: 0.1,
          torsoTilt: 0.28,
          frontArmAngle: 1.32,
          frontForearmAngle: 0.15,
          weaponSwing: 2,
          auraIntensity: 0.7,
          expression: 'fierce',
        }),
        basePose({ bodyX: 0.04, torsoTilt: 0.14, auraIntensity: 0.3, expression: 'fierce' }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'transform': {
      const phases: ChibiPose[] = [
        basePose({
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
        basePose({
          bodyY: 0.02,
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
        basePose({
          bodyY: 0.06,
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
        basePose({
          bodyY: 0.02,
          torsoTilt: 0.08,
          frontArmAngle: 1.15,
          frontForearmAngle: 1.05,
          backArmAngle: -0.65,
          auraIntensity: 0.78,
          scarfWave: 0.75,
          expression: 'fierce',
        }),
      ];
      return phases[Math.min(frameIdx, phases.length - 1)];
    }

    case 'hit':
      return basePose({
        bodyX: -0.08 + frameIdx * 0.02,
        torsoTilt: -0.34 + frameIdx * 0.08,
        headTilt: -0.24,
        squashX: 0.93,
        squashY: 1.05,
        frontArmAngle: -0.4,
        frontForearmAngle: 0.7,
        backArmAngle: -0.95,
        backForearmAngle: 0.4,
        frontLegAngle: 0.45,
        frontKneeAngle: -0.45,
        backLegAngle: -0.55,
        backKneeAngle: -0.2,
        scarfWave: -0.7,
        expression: 'pain',
      });

    case 'knockback':
      return basePose({
        bodyX: -0.06,
        bodyY: 0.08,
        torsoTilt: -0.85 - frameIdx * 0.18,
        headTilt: -0.35,
        frontArmAngle: 1.1,
        frontForearmAngle: 0.3,
        backArmAngle: -1.7,
        backForearmAngle: -0.2,
        frontLegAngle: 0.9,
        frontKneeAngle: -0.6,
        backLegAngle: -0.3,
        backKneeAngle: -0.4,
        scarfWave: -1.0,
        expression: 'pain',
      });

    case 'knockdown': {
      const k = Math.min(1, frameIdx / 2);
      return basePose({
        bodyY: -0.08 * k,
        torsoTilt: -1.25 - 0.25 * k,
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
      });
    }

    case 'getup': {
      const g = frameIdx / Math.max(1, totalFrames - 1);
      return basePose({
        bodyY: -0.04 * (1 - g),
        torsoTilt: -0.75 * (1 - g) + 0.14 * g,
        frontArmAngle: -0.6 * (1 - g) + 0.78 * g,
        frontForearmAngle: 0.8 * (1 - g) + 1.42 * g,
        frontLegAngle: 0.85 * (1 - g) + 0.68 * g,
        frontKneeAngle: -1.1 * (1 - g) - 0.68 * g,
        expression: 'fierce',
      });
    }

    case 'victory': {
      const b = Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.025;
      return basePose({
        bodyY: b,
        torsoTilt: -0.04,
        headTilt: 0.04,
        // Heroic fist raised triumphantly to the sky!
        frontArmAngle: 2.62 + b * 2,
        frontForearmAngle: 0.18,
        backArmAngle: -0.52,
        backForearmAngle: 1.45,
        frontLegAngle: 0.56,
        frontKneeAngle: -0.55,
        backLegAngle: -0.48,
        backKneeAngle: -0.12,
        auraIntensity: 0.48,
        scarfWave: Math.sin((frameIdx / totalFrames) * Math.PI * 2) * 0.6,
        expression: 'smirk',
      });
    }

    case 'defeat':
      return basePose({
        bodyY: -0.06,
        torsoTilt: 0.52 + frameIdx * 0.05,
        headTilt: 0.34,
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
      });
  }
}
