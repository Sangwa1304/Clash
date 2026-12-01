import { FIGHTERS, characterRegistry } from '../characters/roster';
import { SaveSystem } from '../core/SaveSystem';
import {
  FighterConfig, FighterId, PersistedTournamentMatch, StageId, TournamentBracketSlot, TournamentBracketState,
} from '../core/types';
import { STAGES } from '../stages/stages';

export type TournamentMatch = PersistedTournamentMatch;
export const TOURNAMENT_ROUND_NAMES = [
  'Tour préliminaire', '32èmes de finale', '16èmes de finale', 'Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Grande Finale',
];

export class GameModesManager {
  private readonly saveSystem: SaveSystem;
  public tournamentRoster: TournamentMatch[] = [];
  public tournamentBracket: TournamentBracketState | null = null;
  public tournamentIndex = 0;
  public tournamentActiveFighter: FighterId | null = null;
  public storyChapterIndex = 0;
  public storyFighters: FighterId[] = [];
  public survivalStreak = 0;
  public survivalCarryHpRatio = 1;

  constructor(saveSystem: SaveSystem) { this.saveSystem = saveSystem; this.restoreTournamentFromSave(); }

  private restoreTournamentFromSave(): void {
    const data = this.saveSystem.getData();
    if (data.tournamentActiveFighter && characterRegistry.has(data.tournamentActiveFighter) && Array.isArray(data.tournamentRoster) && data.tournamentRoster.length > 0) {
      this.tournamentActiveFighter = data.tournamentActiveFighter;
      this.tournamentRoster = data.tournamentRoster;
      this.tournamentBracket = data.tournamentBracket ?? null;
      this.tournamentIndex = Math.max(0, Math.min(data.tournamentCurrentStage ?? 0, data.tournamentRoster.length - 1));
    }
  }

  private pickDiverseEntrants(playerId: FighterId, totalOthers = characterRegistry.count() - 1): FighterConfig[] {
    const all = characterRegistry.getAll().filter((fighter) => fighter.id !== playerId);
    const byUniverse = new Map<string, FighterConfig[]>();
    for (const fighter of all) {
      const universe = fighter.universe ?? 'original';
      if (!byUniverse.has(universe)) byUniverse.set(universe, []);
      byUniverse.get(universe)!.push(fighter);
    }
    const picked: FighterConfig[] = [];
    const queues = Array.from(byUniverse.values());
    for (let round = 0; picked.length < totalOthers && queues.some((queue) => round < queue.length); round++) {
      for (const queue of queues) if (round < queue.length && picked.length < totalOthers) picked.push(queue[round]);
    }
    return picked;
  }

  private simulateCpuMatchWinner(p1Id: FighterId, p2Id: FighterId, seed: number): FighterId {
    if (p1Id === p2Id) return p1Id; // A pre-awarded bye.
    const f1 = characterRegistry.findById(p1Id);
    const f2 = characterRegistry.findById(p2Id);
    if (!f1) return p2Id;
    if (!f2) return p1Id;
    const score1 = f1.powerRating * 2 + f1.speedRating + f1.techniqueRating + (seed % 3);
    const score2 = f2.powerRating * 2 + f2.speedRating + f2.techniqueRating + ((seed + 1) % 3);
    return score1 >= score2 ? p1Id : p2Id;
  }

  public buildTournamentBracket(playerId: FighterId): TournamentMatch[] {
    const safePlayerId = characterRegistry.has(playerId) ? playerId : characterRegistry.getAll()[0].id;
    const seeds: FighterId[] = [safePlayerId, ...this.pickDiverseEntrants(safePlayerId).map((fighter) => fighter.id)];
    const capacity = 2 ** Math.ceil(Math.log2(Math.max(2, seeds.length)));
    const totalRounds = Math.log2(capacity);
    const firstRoundMatches = Math.max(1, seeds.length - capacity / 2);
    const round0: TournamentBracketSlot[] = [];

    // The player is deliberately seeded into a real preliminary match. Remaining empty slots become byes.
    for (let i = 0; i < firstRoundMatches; i++) {
      const p1Id = seeds[i * 2];
      const p2Id = seeds[i * 2 + 1];
      round0.push({ matchId: `r0_m${i}`, roundIndex: 0, slotIndex: i, p1Id, p2Id, winnerId: null, arenaId: STAGES[(i + 1) % STAGES.length].id, isPlayerMatch: i === 0 });
    }
    for (let i = firstRoundMatches * 2; i < seeds.length; i++) {
      const fighterId = seeds[i];
      const slotIndex = round0.length;
      round0.push({ matchId: `r0_bye_${slotIndex}`, roundIndex: 0, slotIndex, p1Id: fighterId, p2Id: fighterId, winnerId: fighterId, arenaId: STAGES[(slotIndex + 1) % STAGES.length].id, isPlayerMatch: false });
    }

    const lockedIds = characterRegistry.getAll().filter((fighter) => fighter.id !== safePlayerId && !this.saveSystem.isFighterUnlocked(fighter.id)).map((fighter) => fighter.id);
    this.tournamentActiveFighter = safePlayerId;
    this.tournamentBracket = { playerId: safePlayerId, currentRound: 0, rounds: [round0], championId: null };
    this.tournamentRoster = Array.from({ length: totalRounds }, (_, roundIdx) => ({
      stageIndex: roundIdx,
      roundName: TOURNAMENT_ROUND_NAMES[roundIdx] ?? `Tour ${roundIdx + 1}`,
      p1Id: safePlayerId,
      opponentId: roundIdx === 0 ? round0[0].p2Id : seeds[(roundIdx + 1) % seeds.length],
      arenaId: STAGES[(roundIdx + 1) % STAGES.length].id,
      rewardUnlock: lockedIds[roundIdx],
      winnerId: null,
    }));
    this.tournamentIndex = 0;

    const data = this.saveSystem.getData();
    data.tournamentActiveFighter = safePlayerId;
    data.tournamentCurrentStage = 0;
    data.tournamentRoster = [...this.tournamentRoster];
    data.tournamentBracket = this.tournamentBracket;
    this.saveSystem.save();
    return this.tournamentRoster;
  }

  public getCurrentTournamentMatch(): TournamentMatch | null { return this.tournamentRoster[this.tournamentIndex] ?? null; }

  public advanceTournamentWin(): { unlocked: FighterId | null; completed: boolean } {
    const current = this.getCurrentTournamentMatch();
    const playerId = this.tournamentActiveFighter ?? characterRegistry.getAll()[0].id;
    let unlocked: FighterId | null = null;
    if (current?.rewardUnlock) {
      if (this.saveSystem.unlockFighter(current.rewardUnlock)) unlocked = current.rewardUnlock;
    } else {
      const nextLocked = characterRegistry.getAll().find((fighter) => !this.saveSystem.isFighterUnlocked(fighter.id));
      if (nextLocked && this.saveSystem.unlockFighter(nextLocked.id)) unlocked = nextLocked.id;
    }
    if (current) current.winnerId = playerId;

    if (this.tournamentBracket) {
      const roundIdx = this.tournamentBracket.currentRound;
      const currentSlots = this.tournamentBracket.rounds[roundIdx] ?? [];
      const winners = currentSlots.map((slot, idx) => {
        if (slot.isPlayerMatch) slot.winnerId = playerId;
        else if (!slot.winnerId) slot.winnerId = this.simulateCpuMatchWinner(slot.p1Id, slot.p2Id, roundIdx * 101 + idx);
        return slot.winnerId!;
      });

      if (roundIdx >= this.tournamentRoster.length - 1 || winners.length <= 1) {
        this.tournamentBracket.championId = playerId;
      } else {
        const nextRoundIdx = roundIdx + 1;
        const nextSlots: TournamentBracketSlot[] = [];
        for (let i = 0; i < winners.length; i += 2) {
          const p1Id = winners[i];
          const p2Id = winners[i + 1];
          if (!p2Id) continue;
          nextSlots.push({ matchId: `r${nextRoundIdx}_m${nextSlots.length}`, roundIndex: nextRoundIdx, slotIndex: nextSlots.length, p1Id, p2Id, winnerId: null, arenaId: STAGES[(nextRoundIdx + i) % STAGES.length].id, isPlayerMatch: p1Id === playerId || p2Id === playerId });
        }
        this.tournamentBracket.rounds.push(nextSlots);
        this.tournamentBracket.currentRound = nextRoundIdx;
        const playerNextSlot = nextSlots.find((slot) => slot.isPlayerMatch);
        if (playerNextSlot && this.tournamentRoster[nextRoundIdx]) {
          this.tournamentRoster[nextRoundIdx].opponentId = playerNextSlot.p1Id === playerId ? playerNextSlot.p2Id : playerNextSlot.p1Id;
          this.tournamentRoster[nextRoundIdx].arenaId = playerNextSlot.arenaId;
        }
      }
    }

    const data = this.saveSystem.getData();
    this.tournamentIndex++;
    if (this.tournamentIndex >= this.tournamentRoster.length) {
      data.tournamentWins++;
      data.tournamentCurrentStage = 0;
      data.tournamentActiveFighter = null;
      data.tournamentRoster = [];
      data.tournamentBracket = null;
      this.tournamentActiveFighter = null;
      this.tournamentRoster = [];
      this.tournamentBracket = null;
      this.tournamentIndex = 0;
      this.saveSystem.save();
      return { unlocked, completed: true };
    }
    data.tournamentCurrentStage = this.tournamentIndex;
    data.tournamentRoster = [...this.tournamentRoster];
    data.tournamentBracket = this.tournamentBracket;
    this.saveSystem.save();
    return { unlocked, completed: false };
  }

  public buildStoryArc(hero: FighterConfig): FighterId[] {
    const allFighters = characterRegistry.getAll();
    const sameUniverseOthers = allFighters.filter((fighter) => fighter.id !== hero.id && fighter.id !== hero.story.rivalId && fighter.universe === hero.universe);
    const crossUniverseOthers = allFighters.filter((fighter) => fighter.id !== hero.id && fighter.id !== hero.story.rivalId && fighter.universe !== hero.universe);
    const candidates = [...sameUniverseOthers, ...crossUniverseOthers].slice(0, 2).map((fighter) => fighter.id);
    const rival = characterRegistry.has(hero.story.rivalId) ? hero.story.rivalId : allFighters.find((fighter) => fighter.id !== hero.id)?.id ?? hero.id;
    this.storyFighters = [...candidates, rival];
    this.storyChapterIndex = 0;
    return this.storyFighters;
  }

  public advanceStoryChapter(heroId: FighterId): { completed: boolean; unlocked: FighterId | null } {
    this.storyChapterIndex++;
    if (this.storyChapterIndex >= this.storyFighters.length) {
      const data = this.saveSystem.getData();
      if (!data.storyCompletedFighters.includes(heroId)) data.storyCompletedFighters.push(heroId);
      const locked = characterRegistry.getAll().find((fighter) => !this.saveSystem.isFighterUnlocked(fighter.id));
      let unlocked: FighterId | null = null;
      if (locked && this.saveSystem.unlockFighter(locked.id)) unlocked = locked.id;
      this.saveSystem.save();
      return { completed: true, unlocked };
    }
    return { completed: false, unlocked: null };
  }

  public resetSurvival(): void { this.survivalStreak = 0; this.survivalCarryHpRatio = 1; }
  public nextSurvivalOpponent(playerId: FighterId): { opponentId: FighterId; stageId: StageId } {
    const allFighters = characterRegistry.getAll().length > 0 ? characterRegistry.getAll() : FIGHTERS;
    const pool = allFighters.filter((fighter) => fighter.id !== playerId);
    const opponent = pool[this.survivalStreak % pool.length];
    const stage = STAGES[this.survivalStreak % STAGES.length];
    return { opponentId: opponent.id, stageId: stage.id };
  }
  public recordSurvivalWin(remainingHpRatio: number): boolean {
    this.survivalStreak++;
    this.survivalCarryHpRatio = Math.min(1, remainingHpRatio + 0.22);
    const data = this.saveSystem.getData();
    const newBest = this.survivalStreak > data.survivalBestStreak;
    if (newBest) data.survivalBestStreak = this.survivalStreak;
    this.saveSystem.save();
    return newBest;
  }
}
