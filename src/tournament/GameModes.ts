import { FIGHTERS, characterRegistry } from '../characters/roster';
import { SaveSystem } from '../core/SaveSystem';
import {
  FighterConfig,
  FighterId,
  PersistedTournamentMatch,
  StageId,
  TournamentBracketSlot,
  TournamentBracketState,
} from '../core/types';
import { STAGES } from '../stages/stages';

export type TournamentMatch = PersistedTournamentMatch;

export const TOURNAMENT_ROUND_NAMES = [
  'Huitièmes de finale',
  'Quarts de finale',
  'Demi-finales',
  'Grande Finale',
];

export class GameModesManager {
  private readonly saveSystem: SaveSystem;

  // Tournament state (synced with SaveSystem)
  public tournamentRoster: TournamentMatch[] = [];
  public tournamentBracket: TournamentBracketState | null = null;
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
      characterRegistry.has(data.tournamentActiveFighter) &&
      Array.isArray(data.tournamentRoster) &&
      data.tournamentRoster.length > 0
    ) {
      this.tournamentActiveFighter = data.tournamentActiveFighter;
      this.tournamentRoster = data.tournamentRoster;
      this.tournamentBracket = data.tournamentBracket ?? null;
      this.tournamentIndex = Math.max(
        0,
        Math.min(data.tournamentCurrentStage ?? 0, data.tournamentRoster.length - 1)
      );
    }
  }

  private pickDiverseEntrants(playerId: FighterId, totalOthers = 15): FighterConfig[] {
    const all = characterRegistry.getAll().filter((f) => f.id !== playerId);
    // Interleave across universes so every tournament mixes Naruto, One Piece, DBZ, MHA, Originals & Others
    const byUniverse = new Map<string, FighterConfig[]>();
    for (const f of all) {
      const uni = f.universe ?? 'original';
      if (!byUniverse.has(uni)) byUniverse.set(uni, []);
      byUniverse.get(uni)!.push(f);
    }

    const picked: FighterConfig[] = [];
    const queues = Array.from(byUniverse.values());
    let round = 0;
    while (picked.length < totalOthers && queues.some((q) => round < q.length)) {
      for (const q of queues) {
        if (round < q.length && picked.length < totalOthers) {
          picked.push(q[round]);
        }
      }
      round++;
    }
    return picked;
  }

  private simulateCpuMatchWinner(p1Id: FighterId, p2Id: FighterId, seed: number): FighterId {
    const f1 = characterRegistry.findById(p1Id);
    const f2 = characterRegistry.findById(p2Id);
    if (!f1) return p2Id;
    if (!f2) return p1Id;
    const score1 = f1.powerRating * 2 + f1.speedRating + f1.techniqueRating + (seed % 3);
    const score2 = f2.powerRating * 2 + f2.speedRating + f2.techniqueRating + ((seed + 1) % 3);
    return score1 >= score2 ? p1Id : p2Id;
  }

  public buildTournamentBracket(playerId: FighterId): TournamentMatch[] {
    const safePlayerId = characterRegistry.has(playerId)
      ? playerId
      : characterRegistry.getAll()[0].id;
    const entrants = this.pickDiverseEntrants(safePlayerId, 15);
    const seeds: FighterId[] = [safePlayerId, ...entrants.map((f) => f.id)];

    const lockedIds = characterRegistry
      .getAll()
      .filter((f) => f.id !== safePlayerId && !this.saveSystem.isFighterUnlocked(f.id))
      .map((f) => f.id);

    // Round 0 (8 matches = 16 entrants). Player is always slot 0 (seeds[0] vs seeds[1]).
    const round0: TournamentBracketSlot[] = [];
    for (let i = 0; i < 8; i++) {
      round0.push({
        matchId: `r0_m${i}`,
        roundIndex: 0,
        slotIndex: i,
        p1Id: seeds[i * 2],
        p2Id: seeds[i * 2 + 1],
        winnerId: null,
        arenaId: STAGES[(i + 1) % STAGES.length].id,
        isPlayerMatch: i === 0,
      });
    }

    // Build 4-step player path aligned with bracket rounds
    this.tournamentActiveFighter = safePlayerId;
    this.tournamentBracket = {
      playerId: safePlayerId,
      currentRound: 0,
      rounds: [round0],
      championId: null,
    };

    this.tournamentRoster = [0, 1, 2, 3].map((roundIdx) => {
      const oppPreview =
        roundIdx === 0
          ? round0[1 - 1].p2Id
          : round0[Math.min(round0.length - 1, roundIdx * 2)].p1Id;
      return {
        stageIndex: roundIdx,
        roundName: TOURNAMENT_ROUND_NAMES[roundIdx],
        p1Id: safePlayerId,
        opponentId: oppPreview,
        arenaId: STAGES[(roundIdx + 1) % STAGES.length].id,
        rewardUnlock: lockedIds[roundIdx],
        winnerId: null,
      };
    });
    this.tournamentRoster[0].opponentId = round0[0].p2Id;
    this.tournamentIndex = 0;

    const data = this.saveSystem.getData();
    data.tournamentActiveFighter = safePlayerId;
    data.tournamentCurrentStage = 0;
    data.tournamentRoster = [...this.tournamentRoster];
    data.tournamentBracket = this.tournamentBracket;
    this.saveSystem.save();

    return this.tournamentRoster;
  }

  public getCurrentTournamentMatch(): TournamentMatch | null {
    return this.tournamentRoster[this.tournamentIndex] ?? null;
  }

  public advanceTournamentWin(): { unlocked: FighterId | null; completed: boolean } {
    const current = this.getCurrentTournamentMatch();
    const playerId = this.tournamentActiveFighter ?? characterRegistry.getAll()[0].id;
    let unlocked: FighterId | null = null;

    if (current?.rewardUnlock) {
      if (this.saveSystem.unlockFighter(current.rewardUnlock)) {
        unlocked = current.rewardUnlock;
      }
    } else {
      const nextLocked = characterRegistry
        .getAll()
        .find((f) => !this.saveSystem.isFighterUnlocked(f.id));
      if (nextLocked && this.saveSystem.unlockFighter(nextLocked.id)) {
        unlocked = nextLocked.id;
      }
    }

    if (current) {
      current.winnerId = playerId;
    }

    // Advance full 16-entrant bracket round
    if (this.tournamentBracket) {
      const roundIdx = this.tournamentBracket.currentRound;
      const curSlots = this.tournamentBracket.rounds[roundIdx] ?? [];
      const winners: FighterId[] = [];
      curSlots.forEach((slot, idx) => {
        if (slot.isPlayerMatch) {
          slot.winnerId = playerId;
        } else if (!slot.winnerId) {
          slot.winnerId = this.simulateCpuMatchWinner(slot.p1Id, slot.p2Id, roundIdx * 17 + idx);
        }
        winners.push(slot.winnerId);
      });

      if (winners.length >= 2) {
        const nextRoundIdx = roundIdx + 1;
        const nextSlots: TournamentBracketSlot[] = [];
        for (let i = 0; i < Math.floor(winners.length / 2); i++) {
          const p1 = winners[i * 2];
          const p2 = winners[i * 2 + 1];
          nextSlots.push({
            matchId: `r${nextRoundIdx}_m${i}`,
            roundIndex: nextRoundIdx,
            slotIndex: i,
            p1Id: p1,
            p2Id: p2,
            winnerId: null,
            arenaId: STAGES[(nextRoundIdx + i + 1) % STAGES.length].id,
            isPlayerMatch: p1 === playerId || p2 === playerId,
          });
        }
        this.tournamentBracket.rounds.push(nextSlots);
        this.tournamentBracket.currentRound = nextRoundIdx;

        const playerNextSlot = nextSlots.find((s) => s.isPlayerMatch);
        if (playerNextSlot && this.tournamentRoster[nextRoundIdx]) {
          this.tournamentRoster[nextRoundIdx].opponentId =
            playerNextSlot.p1Id === playerId ? playerNextSlot.p2Id : playerNextSlot.p1Id;
          this.tournamentRoster[nextRoundIdx].arenaId = playerNextSlot.arenaId;
        }
      } else {
        this.tournamentBracket.championId = playerId;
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
    const sameUniverseOthers = allFighters.filter(
      (f) => f.id !== hero.id && f.id !== hero.story.rivalId && f.universe === hero.universe
    );
    const crossUniverseOthers = allFighters.filter(
      (f) => f.id !== hero.id && f.id !== hero.story.rivalId && f.universe !== hero.universe
    );
    const candidates = [...sameUniverseOthers, ...crossUniverseOthers].slice(0, 2).map((f) => f.id);
    const rival = characterRegistry.has(hero.story.rivalId)
      ? hero.story.rivalId
      : allFighters.find((f) => f.id !== hero.id)?.id ?? hero.id;
    this.storyFighters = [...candidates, rival];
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
