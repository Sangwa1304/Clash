import { FIGHTERS, characterRegistry } from '../characters/roster';
import { SaveSystem } from '../core/SaveSystem';
import { FighterConfig, FighterId, PersistedTournamentMatch, StageId } from '../core/types';
import { STAGES } from '../stages/stages';

export type TournamentMatch = PersistedTournamentMatch;

export class GameModesManager {
  private readonly saveSystem: SaveSystem;

  // Tournament state (synced with SaveSystem)
  public tournamentRoster: TournamentMatch[] = [];
  public tournamentIndex = 0;
  public tournamentActiveFighter: FighterId | null = null;

  // Story state
  public storyChapterIndex = 0;
  public storyFighters: FighterId[] = [];

  // Survival state
  public survivalStreak = 0;
  public survivalCarryHpRatio = 1;

  constructor(saveSystem: SaveSystem) {
    this.saveSystem = saveSystem;
    this.restoreTournamentFromSave();
  }

  private restoreTournamentFromSave(): void {
    const data = this.saveSystem.getData();
    if (
      data.tournamentActiveFighter &&
      Array.isArray(data.tournamentRoster) &&
      data.tournamentRoster.length > 0
    ) {
      this.tournamentActiveFighter = data.tournamentActiveFighter;
      this.tournamentRoster = data.tournamentRoster;
      this.tournamentIndex = Math.max(
        0,
        Math.min(data.tournamentCurrentStage ?? 0, data.tournamentRoster.length - 1)
      );
    }
  }

  public buildTournamentBracket(playerId: FighterId): TournamentMatch[] {
    const allFighters = characterRegistry.getAll();
    const opponents = allFighters.filter((f) => f.id !== playerId).slice(0, 4);
    const lockedIds = allFighters
      .filter((f) => f.id !== playerId && !this.saveSystem.isFighterUnlocked(f.id))
      .map((f) => f.id);

    this.tournamentActiveFighter = playerId;
    this.tournamentRoster = opponents.map((opp, idx) => ({
      stageIndex: idx,
      opponentId: opp.id,
      arenaId: STAGES[(idx + 1) % STAGES.length].id,
      rewardUnlock: lockedIds[idx],
    }));
    this.tournamentIndex = 0;

    const data = this.saveSystem.getData();
    data.tournamentActiveFighter = playerId;
    data.tournamentCurrentStage = 0;
    data.tournamentRoster = [...this.tournamentRoster];
    this.saveSystem.save();

    return this.tournamentRoster;
  }

  public getCurrentTournamentMatch(): TournamentMatch | null {
    return this.tournamentRoster[this.tournamentIndex] ?? null;
  }

  public advanceTournamentWin(): { unlocked: FighterId | null; completed: boolean } {
    const current = this.getCurrentTournamentMatch();
    let unlocked: FighterId | null = null;
    if (current?.rewardUnlock) {
      if (this.saveSystem.unlockFighter(current.rewardUnlock)) {
        unlocked = current.rewardUnlock;
      }
    } else {
      // Fallback: unlock next locked fighter if any remain
      const nextLocked = characterRegistry
        .getAll()
        .find((f) => !this.saveSystem.isFighterUnlocked(f.id));
      if (nextLocked && this.saveSystem.unlockFighter(nextLocked.id)) {
        unlocked = nextLocked.id;
      }
    }

    const data = this.saveSystem.getData();
    this.tournamentIndex++;
    if (this.tournamentIndex >= this.tournamentRoster.length) {
      data.tournamentWins++;
      data.tournamentCurrentStage = 0;
      data.tournamentActiveFighter = null;
      data.tournamentRoster = [];
      this.saveSystem.save();
      return { unlocked, completed: true };
    }

    data.tournamentCurrentStage = this.tournamentIndex;
    this.saveSystem.save();
    return { unlocked, completed: false };
  }

  public buildStoryArc(hero: FighterConfig): FighterId[] {
    const allFighters = characterRegistry.getAll();
    const others = allFighters
      .filter((f) => f.id !== hero.id && f.id !== hero.story.rivalId)
      .slice(0, 2)
      .map((f) => f.id);
    this.storyFighters = [...others, hero.story.rivalId];
    this.storyChapterIndex = 0;
    return this.storyFighters;
  }

  public advanceStoryChapter(heroId: FighterId): { completed: boolean; unlocked: FighterId | null } {
    this.storyChapterIndex++;
    if (this.storyChapterIndex >= this.storyFighters.length) {
      const data = this.saveSystem.getData();
      if (!data.storyCompletedFighters.includes(heroId)) {
        data.storyCompletedFighters.push(heroId);
      }
      const locked = characterRegistry
        .getAll()
        .find((f) => !this.saveSystem.isFighterUnlocked(f.id));
      let unlocked: FighterId | null = null;
      if (locked && this.saveSystem.unlockFighter(locked.id)) {
        unlocked = locked.id;
      }
      this.saveSystem.save();
      return { completed: true, unlocked };
    }
    return { completed: false, unlocked: null };
  }

  public resetSurvival(): void {
    this.survivalStreak = 0;
    this.survivalCarryHpRatio = 1;
  }

  public nextSurvivalOpponent(playerId: FighterId): { opponentId: FighterId; stageId: StageId } {
    const allFighters = characterRegistry.getAll().length > 0 ? characterRegistry.getAll() : FIGHTERS;
    const pool = allFighters.filter((f) => f.id !== playerId);
    const opp = pool[this.survivalStreak % pool.length];
    const stage = STAGES[this.survivalStreak % STAGES.length];
    return { opponentId: opp.id, stageId: stage.id };
  }

  public recordSurvivalWin(remainingHpRatio: number): boolean {
    this.survivalStreak++;
    this.survivalCarryHpRatio = Math.min(1, remainingHpRatio + 0.22);
    const data = this.saveSystem.getData();
    let newBest = false;
    if (this.survivalStreak > data.survivalBestStreak) {
      data.survivalBestStreak = this.survivalStreak;
      newBest = true;
    }
    this.saveSystem.save();
    return newBest;
  }
}
