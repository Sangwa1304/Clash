import { characterRegistry } from '../characters/roster';
import {
  AIDifficulty,
  FighterId,
  GameSettings,
  PersistedTournamentMatch,
  QualityPreset,
  SaveData,
  StageId,
  TournamentBracketSlot,
  TournamentBracketState,
} from './types';

export const SAVE_STORAGE_KEY = 'anime_clash_save_v4';
export const LEGACY_STORAGE_KEYS = ['anime_clash_save_v3', 'anime_clash_save_v2', 'anime_clash_save_v1'];
export const CURRENT_SCHEMA_VERSION = 4;

const VALID_STAGE_IDS: StageId[] = [
  'ninja_temple',
  'futuristic_city',
  'burning_volcano',
  'mystic_forest',
  'celestial_arena',
  'shadow_palace',
];

const VALID_DIFFICULTIES: AIDifficulty[] = ['easy', 'normal', 'hard'];
const VALID_QUALITIES: QualityPreset[] = ['auto', 'low', 'medium', 'high'];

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
  onlinePlayerName: 'Shinobi',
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
    special: 4,   // L1 is a secondary special shortcut
    ultimate: 7,  // R2 is a secondary ultimate shortcut
    guard: 1,     // DualShock Circle (normalized face-button layout)
    throw: 5,     // DualShock R1
    transform: 6, // DualShock L2
    pause: 9,     // DualShock Options
  },
};

export const INITIAL_UNLOCKED: FighterId[] = [
  'kaito',
  'ryuzen',
  'akuma',
  'hikari',
  'naruto',
  'luffy',
  'goku',
  'deku',
  'ichigo',
  'gojo',
  'tanjiro',
  'saitama',
];

export function createDefaultSave(): SaveData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    unlockedFighters: INITIAL_UNLOCKED.filter((id) => characterRegistry.has(id)),
    tournamentWins: 0,
    tournamentCurrentStage: 0,
    tournamentActiveFighter: null,
    tournamentRoster: [],
    tournamentBracket: null,
    storyCompletedFighters: [],
    survivalBestStreak: 0,
    totalWins: 0,
    totalMatches: 0,
    totalKos: 0,
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeStageId(id: unknown): StageId {
  return typeof id === 'string' && VALID_STAGE_IDS.includes(id as StageId)
    ? (id as StageId)
    : 'ninja_temple';
}

function sanitizeTournamentRoster(raw: unknown): PersistedTournamentMatch[] {
  if (!Array.isArray(raw)) return [];
  const clean: PersistedTournamentMatch[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<PersistedTournamentMatch> | null;
    if (!item || typeof item.opponentId !== 'string' || !characterRegistry.has(item.opponentId)) {
      continue;
    }
    clean.push({
      stageIndex: typeof item.stageIndex === 'number' ? item.stageIndex : i,
      opponentId: item.opponentId,
      arenaId: sanitizeStageId(item.arenaId),
      rewardUnlock:
        typeof item.rewardUnlock === 'string' && characterRegistry.has(item.rewardUnlock)
          ? item.rewardUnlock
          : undefined,
      roundName: typeof item.roundName === 'string' ? item.roundName : undefined,
      p1Id:
        typeof item.p1Id === 'string' && characterRegistry.has(item.p1Id) ? item.p1Id : undefined,
      winnerId:
        typeof item.winnerId === 'string' && characterRegistry.has(item.winnerId)
          ? item.winnerId
          : null,
    });
  }
  return clean;
}

function sanitizeTournamentBracket(raw: unknown): TournamentBracketState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<TournamentBracketState>;
  if (
    typeof candidate.playerId !== 'string' ||
    !characterRegistry.has(candidate.playerId) ||
    !Array.isArray(candidate.rounds) ||
    candidate.rounds.length === 0
  ) {
    return null;
  }

  const rounds: TournamentBracketSlot[][] = [];
  for (const round of candidate.rounds) {
    if (!Array.isArray(round) || round.length === 0) return null;
    const cleanRound: TournamentBracketSlot[] = [];
    for (const slot of round) {
      if (
        !slot ||
        typeof slot.p1Id !== 'string' ||
        typeof slot.p2Id !== 'string' ||
        !characterRegistry.has(slot.p1Id) ||
        !characterRegistry.has(slot.p2Id)
      ) {
        return null;
      }
      cleanRound.push({
        matchId: typeof slot.matchId === 'string' ? slot.matchId : `m_${rounds.length}_${cleanRound.length}`,
        roundIndex: typeof slot.roundIndex === 'number' ? slot.roundIndex : rounds.length,
        slotIndex: typeof slot.slotIndex === 'number' ? slot.slotIndex : cleanRound.length,
        p1Id: slot.p1Id,
        p2Id: slot.p2Id,
        winnerId:
          typeof slot.winnerId === 'string' && characterRegistry.has(slot.winnerId) && (slot.winnerId === slot.p1Id || slot.winnerId === slot.p2Id)
            ? slot.winnerId
            : null,
        arenaId: sanitizeStageId(slot.arenaId),
        isPlayerMatch: Boolean(slot.isPlayerMatch) && (slot.p1Id === candidate.playerId || slot.p2Id === candidate.playerId),
      });
    }
    rounds.push(cleanRound);
  }

  return {
    playerId: candidate.playerId,
    currentRound: Math.max(0, Math.min(rounds.length - 1, Math.floor(candidate.currentRound ?? 0))),
    rounds,
    championId:
      typeof candidate.championId === 'string' && characterRegistry.has(candidate.championId)
        ? candidate.championId
        : null,
  };
}

export class SaveSystem {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private readRawPayload(): { raw: string | null; migrated: boolean } {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    if (!storage) return { raw: null, migrated: false };
    const current = storage.getItem(SAVE_STORAGE_KEY);
    if (current) return { raw: current, migrated: false };

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = storage.getItem(legacyKey);
      if (legacy) return { raw: legacy, migrated: true };
    }
    return { raw: null, migrated: false };
  }

  private sanitizeParsedSave(parsed: Partial<SaveData>): SaveData {
    const def = createDefaultSave();
    const validUnlockedRaw = Array.isArray(parsed.unlockedFighters)
      ? parsed.unlockedFighters.filter((id): id is FighterId => typeof id === 'string' && characterRegistry.has(id))
      : [];
    const unlockedFighters = Array.from(new Set([...def.unlockedFighters, ...validUnlockedRaw]));

    const storyCompletedFighters = Array.isArray(parsed.storyCompletedFighters)
      ? Array.from(
          new Set(
            parsed.storyCompletedFighters.filter(
              (id): id is FighterId => typeof id === 'string' && characterRegistry.has(id)
            )
          )
        )
      : [];

    const tournamentRoster = sanitizeTournamentRoster(parsed.tournamentRoster);
    const tournamentBracket = sanitizeTournamentBracket(parsed.tournamentBracket);
    const rawActive =
      typeof parsed.tournamentActiveFighter === 'string' &&
      characterRegistry.has(parsed.tournamentActiveFighter)
        ? parsed.tournamentActiveFighter
        : null;
    const tournamentActiveFighter = rawActive && tournamentRoster.length > 0 ? rawActive : null;

    const sIn: Partial<GameSettings> = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    const rawKeys = (sIn.keyBindings && typeof sIn.keyBindings === 'object' ? sIn.keyBindings : {}) as Partial<GameSettings['keyBindings']>;
    const rawPads = (sIn.gamepadBindings && typeof sIn.gamepadBindings === 'object' ? sIn.gamepadBindings : {}) as Partial<GameSettings['gamepadBindings']>;
    // v3 used Circle=Special and L1=Guard. Migrate only that untouched default mapping.
    const legacyFaceLayout = (parsed.schemaVersion ?? 0) < CURRENT_SCHEMA_VERSION && rawPads.guard === 4 && rawPads.special === 1;
    const normalizedPads = legacyFaceLayout ? { ...rawPads, guard: 1, special: 4 } : rawPads;
    const validKey = (value: unknown, fallback: string): string =>
      typeof value === 'string' && value.trim().length > 0 && value.length <= 24 ? value.toLowerCase() : fallback;
    const validButton = (value: unknown, fallback: number): number =>
      typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 31 ? value : fallback;
    const settings: GameSettings = {
      ...def.settings,
      ...sIn,
      masterVolume: clampNum(sIn.masterVolume, 0, 1, def.settings.masterVolume),
      musicVolume: clampNum(sIn.musicVolume, 0, 1, def.settings.musicVolume),
      sfxVolume: clampNum(sIn.sfxVolume, 0, 1, def.settings.sfxVolume),
      roundTime: Math.round(clampNum(sIn.roundTime, 30, 180, def.settings.roundTime)),
      roundsToWin: Math.round(clampNum(sIn.roundsToWin, 1, 5, def.settings.roundsToWin)),
      aiDifficulty: VALID_DIFFICULTIES.includes(sIn.aiDifficulty as AIDifficulty)
        ? (sIn.aiDifficulty as AIDifficulty)
        : def.settings.aiDifficulty,
      quality: VALID_QUALITIES.includes(sIn.quality as QualityPreset)
        ? (sIn.quality as QualityPreset)
        : def.settings.quality,
      showHitboxes: typeof sIn.showHitboxes === 'boolean' ? sIn.showHitboxes : def.settings.showHitboxes,
      forceTouchControls: typeof sIn.forceTouchControls === 'boolean' ? sIn.forceTouchControls : def.settings.forceTouchControls,
      portraitPreview: typeof sIn.portraitPreview === 'boolean' ? sIn.portraitPreview : def.settings.portraitPreview,
      vibrationEnabled: typeof sIn.vibrationEnabled === 'boolean' ? sIn.vibrationEnabled : def.settings.vibrationEnabled,
      onlinePlayerName:
        typeof sIn.onlinePlayerName === 'string' && sIn.onlinePlayerName.trim().length > 0
          ? sIn.onlinePlayerName.trim().slice(0, 24)
          : def.settings.onlinePlayerName,
      keyBindings: {
        left: validKey(rawKeys.left, def.settings.keyBindings.left),
        right: validKey(rawKeys.right, def.settings.keyBindings.right),
        jump: validKey(rawKeys.jump, def.settings.keyBindings.jump),
        crouch: validKey(rawKeys.crouch, def.settings.keyBindings.crouch),
        light: validKey(rawKeys.light, def.settings.keyBindings.light),
        heavy: validKey(rawKeys.heavy, def.settings.keyBindings.heavy),
        special: validKey(rawKeys.special, def.settings.keyBindings.special),
        ultimate: validKey(rawKeys.ultimate, def.settings.keyBindings.ultimate),
        guard: validKey(rawKeys.guard, def.settings.keyBindings.guard),
        throw: validKey(rawKeys.throw, def.settings.keyBindings.throw),
        transform: validKey(rawKeys.transform, def.settings.keyBindings.transform),
        pause: validKey(rawKeys.pause, def.settings.keyBindings.pause),
      },
      gamepadBindings: {
        jump: validButton(rawPads.jump, def.settings.gamepadBindings.jump),
        light: validButton(rawPads.light, def.settings.gamepadBindings.light),
        heavy: validButton(rawPads.heavy, def.settings.gamepadBindings.heavy),
        special: validButton(normalizedPads.special, def.settings.gamepadBindings.special),
        ultimate: validButton(rawPads.ultimate, def.settings.gamepadBindings.ultimate),
        guard: validButton(normalizedPads.guard, def.settings.gamepadBindings.guard),
        throw: validButton(rawPads.throw, def.settings.gamepadBindings.throw),
        transform: validButton(rawPads.transform, def.settings.gamepadBindings.transform),
        pause: validButton(rawPads.pause, def.settings.gamepadBindings.pause),
      },
    };

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      unlockedFighters,
      tournamentWins: Math.max(0, Math.floor(clampNum(parsed.tournamentWins, 0, 99999, 0))),
      tournamentCurrentStage: tournamentActiveFighter
        ? Math.max(
            0,
            Math.min(
              tournamentRoster.length - 1,
              Math.floor(clampNum(parsed.tournamentCurrentStage, 0, 32, 0))
            )
          )
        : 0,
      tournamentActiveFighter,
      tournamentRoster: tournamentActiveFighter ? tournamentRoster : [],
      tournamentBracket: tournamentActiveFighter ? tournamentBracket : null,
      storyCompletedFighters,
      survivalBestStreak: Math.max(0, Math.floor(clampNum(parsed.survivalBestStreak, 0, 99999, 0))),
      totalWins: Math.max(0, Math.floor(clampNum(parsed.totalWins, 0, 999999, 0))),
      totalMatches: Math.max(0, Math.floor(clampNum(parsed.totalMatches, 0, 999999, 0))),
      totalKos: Math.max(0, Math.floor(clampNum(parsed.totalKos, 0, 999999, 0))),
      settings,
    };
  }

  private load(): SaveData {
    try {
      const { raw, migrated } = this.readRawPayload();
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return createDefaultSave();
      const clean = this.sanitizeParsedSave(parsed);
      if (migrated) {
        this.data = clean;
        this.save();
      }
      return clean;
    } catch {
      return createDefaultSave();
    }
  }

  public save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        this.data.schemaVersion = CURRENT_SCHEMA_VERSION;
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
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
    if (!characterRegistry.has(id)) return false;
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
