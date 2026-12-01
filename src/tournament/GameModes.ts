import { FIGHTERS } from '../characters/roster';
import { SaveSystem } from '../core/SaveSystem';
import { FighterConfig, FighterId, StageId } from '../core/types';
import { STAGES } from '../stages/stages';

export interface TournamentMatch {
  stageIndex: number;
  opponentId: FighterId;
  arenaId: StageId;
  rewardUnlock?: FighterId;
}

const TOURNAMENT_UNLOCK_ORDER: FighterId[] = ['kaze', 'yuki', 'tekko', 'shiori'];

export class GameModesManager {
  private readonly saveSystem: SaveSystem;

  // Tournament state
  public tournamentRoster: TournamentMatch[] = [];
  public tournamentIndex = 0;

  // Story state
  public storyChapterIndex = 0;
  public storyFighters: FighterId[] = [];

  // Survival state
  public survivalStreak = 0;
  public survivalCarryHpRatio = 1;

  constructor(saveSystem: SaveSystem) {
    this.saveSystem = saveSystem;
  }

  public buildTournamentBracket(playerId: FighterId): TournamentMatch[] {
    const opponents = FIGHTERS.filter((f) => f.id !== playerId).slice(0, 4);
    this.tournamentRoster = opponents.map((opp, idx) => ({
      stageIndex: idx,
      opponentId: opp.id,
      arenaId: STAGES[(idx + 1) % STAGES.length].id,
      rewardUnlock: TOURNAMENT_UNLOCK_ORDER[idx],
    }));
    this.tournamentIndex = 0;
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
    }

    this.tournamentIndex++;
    if (this.tournamentIndex >= this.tournamentRoster.length) {
      const data = this.saveSystem.getData();
      data.tournamentWins++;
      this.saveSystem.save();
      return { unlocked, completed: true };
    }
    return { unlocked, completed: false };
  }

  public buildStoryArc(hero: FighterConfig): FighterId[] {
    const others = FIGHTERS.filter((f) => f.id !== hero.id && f.id !== hero.story.rivalId)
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
      // Completing story with any fighter unlocks the next locked fighter if any remain
      const locked = FIGHTERS.find((f) => !this.saveSystem.isFighterUnlocked(f.id));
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
    const pool = FIGHTERS.filter((f) => f.id !== playerId);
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
