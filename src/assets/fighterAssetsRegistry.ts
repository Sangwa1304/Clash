import { ANIM_ORDER, ANIM_TRACKS, GRID_COLS, GRID_ROWS } from '../animations/chibiPose';
import { FIGHTERS as AUTHORED_FIGHTERS } from '../characters/fighter-roster';
import { getFighterById } from '../characters/roster';
import { AnimationState, FighterConfig, FighterVisualProfile } from '../core/types';

export interface FighterAssetPaths {
  rootDir: string;
  metadataFile: string;
  spriteSpecFile: string;
  animationsFile: string;
  vfxProfileFile: string;
}

export interface FighterSpriteAssetSpec {
  id: string;
  cellSizes: {
    low: number;
    medium: number;
    high: number;
  };
  atlasGrid: {
    cols: number;
    rows: number;
    totalSlots: number;
  };
  anchorNormalized: [number, number];
  hasTransformedVariant: boolean;
  palette: FighterConfig['palette'];
  visualProfile: FighterVisualProfile;
}

export interface FighterAnimationEntry {
  state: AnimationState;
  startSlot: number;
  frameCount: number;
  fps: number;
  durationMs: number;
  loop: boolean;
}

export interface FighterAnimationManifest {
  id: string;
  stanceStyle: FighterVisualProfile['stanceStyle'];
  totalStates: number;
  totalFrames: number;
  tracks: FighterAnimationEntry[];
  combatHurtbox: { width: number; standingHeight: number; crouchingHeight: number };
  moveTiming: Record<string, { startup: number; active: number; recovery: number; rangeX: number; rangeY: number; offsetY: number }>;
}

export interface FighterVfxManifest {
  id: string;
  vfx: FighterVisualProfile['vfx'];
  transformation?: {
    name: string;
    auraColorHex: number;
    durationFrames: number;
  };
  pooledResources: {
    usesObjectPool: true;
    slashStyle: FighterVisualProfile['vfx']['slashStyle'];
    projectileStyle: FighterVisualProfile['vfx']['projectileStyle'];
    theme: FighterVisualProfile['vfx']['theme'];
  };
}

export interface FighterAssetRegistryEntry {
  id: string;
  name: string;
  universe: string;
  paths: FighterAssetPaths;
  spriteSpec: FighterSpriteAssetSpec;
  animations: FighterAnimationManifest;
  vfx: FighterVfxManifest;
  status: {
    sprites: 'complete';
    animations: 'complete';
    vfx: 'complete';
    integrated: true;
  };
}

export function buildFighterAssetPaths(id: string): FighterAssetPaths {
  const rootDir = `assets/fighters/${id}`;
  return {
    rootDir,
    metadataFile: `${rootDir}/metadata/fighter.meta.json`,
    spriteSpecFile: `${rootDir}/sprites/sprite-spec.json`,
    animationsFile: `${rootDir}/animations/animations.json`,
    vfxProfileFile: `${rootDir}/vfx/vfx-profile.json`,
  };
}

export function buildFighterAssetEntry(config: FighterConfig): FighterAssetRegistryEntry {
  const vp = config.visualProfile!;
  const paths = buildFighterAssetPaths(config.id);

  const tracks: FighterAnimationEntry[] = ANIM_ORDER.map((item) => {
    const meta = ANIM_TRACKS[item.state];
    return {
      state: item.state,
      startSlot: meta.startSlot,
      frameCount: meta.frameCount,
      fps: meta.fps,
      durationMs: Math.round((meta.frameCount / meta.fps) * 1000),
      loop: meta.loop,
    };
  });

  const totalFrames = tracks.reduce((sum, t) => sum + t.frameCount, 0);

  const moveTiming: FighterAnimationManifest['moveTiming'] = {};
  for (const [k, m] of Object.entries(config.moves)) {
    if (!m) continue;
    moveTiming[k] = {
      startup: m.startup,
      active: m.active,
      recovery: m.recovery,
      rangeX: m.rangeX,
      rangeY: m.rangeY,
      offsetY: m.offsetY,
    };
  }

  return {
    id: config.id,
    name: config.name,
    universe: config.universe ?? 'original',
    paths,
    spriteSpec: {
      id: config.id,
      cellSizes: { low: 128, medium: 160, high: 168 },
      atlasGrid: { cols: GRID_COLS, rows: GRID_ROWS, totalSlots: totalFrames },
      anchorNormalized: [0.5, 0.91],
      hasTransformedVariant: Boolean(config.transformation && vp.transformed),
      palette: config.palette,
      visualProfile: vp,
    },
    animations: {
      id: config.id,
      stanceStyle: vp.stanceStyle,
      totalStates: tracks.length,
      totalFrames,
      tracks,
      combatHurtbox: { width: 1.05, standingHeight: 1.9, crouchingHeight: 1.2 },
      moveTiming,
    },
    vfx: {
      id: config.id,
      vfx: vp.vfx,
      transformation: config.transformation
        ? {
            name: config.transformation.name,
            auraColorHex: config.transformation.auraColorHex,
            durationFrames: config.transformation.durationFrames,
          }
        : undefined,
      pooledResources: {
        usesObjectPool: true,
        slashStyle: vp.vfx.slashStyle,
        projectileStyle: vp.vfx.projectileStyle,
        theme: vp.vfx.theme,
      },
    },
    status: {
      sprites: 'complete',
      animations: 'complete',
      vfx: 'complete',
      integrated: true,
    },
  };
}

export const FIGHTER_ASSET_REGISTRY: Record<string, FighterAssetRegistryEntry> = Object.fromEntries(
  AUTHORED_FIGHTERS.map((def) => {
    const config = getFighterById(def.id);
    return [def.id, buildFighterAssetEntry(config)];
  })
);

export const FIGHTER_ASSET_LIST: FighterAssetRegistryEntry[] = Object.values(FIGHTER_ASSET_REGISTRY);

export function getFighterAssetEntry(id: string): FighterAssetRegistryEntry | undefined {
  return FIGHTER_ASSET_REGISTRY[id];
}
