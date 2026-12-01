import { characterRegistry } from '../characters/roster';
import { FighterId, GameSettings, SaveData } from './types';

const STORAGE_KEY = 'anime_clash_save_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.55,
  sfxVolume: 0.85,
  aiDifficulty: 'normal',
  quality: 'auto',
  showHitboxes: false,
  forceTouchControls: false,
  portraitPreview: false,
  vibrationEnabled: true,
  roundTime: 99,
  roundsToWin: 2,
  keyBindings: {
    left: 'a',
    right: 'd',
    jump: 'w',
    crouch: 's',
    light: 'j',
    heavy: 'k',
    special: 'u',
    ultimate: 'l',
    guard: 'i',
    throw: 'e',
    transform: 'q',
    pause: 'escape',
  },
  gamepadBindings: {
    jump: 0,      // DualShock Cross
    light: 2,     // DualShock Square
    heavy: 3,     // DualShock Triangle
    special: 1,   // DualShock Circle
    ultimate: 7,  // DualShock R2
    guard: 4,     // DualShock L1
    throw: 5,     // DualShock R1
    transform: 6, // DualShock L2
    pause: 9,     // DualShock Options
  },
};

export const INITIAL_UNLOCKED: FighterId[] = ['kaito', 'ryuzen', 'akuma', 'hikari'];

export function createDefaultSave(): SaveData {
  return {
    unlockedFighters: [...INITIAL_UNLOCKED],
    tournamentWins: 0,
    tournamentCurrentStage: 0,
    tournamentActiveFighter: null,
    tournamentRoster: [],
    storyCompletedFighters: [],
    survivalBestStreak: 0,
    totalWins: 0,
    totalMatches: 0,
    totalKos: 0,
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

export class SaveSystem {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const storage = typeof localStorage !== 'undefined' ? localStorage : null;
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const def = createDefaultSave();
      return {
        ...def,
        ...parsed,
        unlockedFighters: Array.from(
          new Set([...INITIAL_UNLOCKED, ...(parsed.unlockedFighters ?? [])])
        ),
        tournamentRoster: Array.isArray(parsed.tournamentRoster) ? parsed.tournamentRoster : [],
        storyCompletedFighters: Array.isArray(parsed.storyCompletedFighters)
          ? parsed.storyCompletedFighters
          : [],
        settings: {
          ...def.settings,
          ...(parsed.settings ?? {}),
          keyBindings: {
            ...def.settings.keyBindings,
            ...(parsed.settings?.keyBindings ?? {}),
          },
          gamepadBindings: {
            ...def.settings.gamepadBindings,
            ...(parsed.settings?.gamepadBindings ?? {}),
          },
        },
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  public getData(): SaveData {
    return this.data;
  }

  public getSettings(): GameSettings {
    return this.data.settings;
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }

  public isFighterUnlocked(id: FighterId): boolean {
    return this.data.unlockedFighters.includes(id);
  }

  public unlockFighter(id: FighterId): boolean {
    if (this.data.unlockedFighters.includes(id)) return false;
    this.data.unlockedFighters.push(id);
    this.save();
    return true;
  }

  public unlockAllFighters(): void {
    this.data.unlockedFighters = characterRegistry.getAll().map((f) => f.id);
    this.save();
  }

  public resetProgress(): void {
    const preservedSettings = structuredClone(this.data.settings);
    this.data = createDefaultSave();
    this.data.settings = preservedSettings;
    this.save();
  }
}
