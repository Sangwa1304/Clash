import type { FighterDefinition, MoveDefinition } from './combat-schema';

export interface RuntimeMoveState {
  moveId: string;
  frame: number;
  totalFrames: number;
}

export interface FighterCombatSnapshot {
  fighterId: string;
  resource: number;
  transformed: boolean;
  transformationFrames: number;
  activeMove: RuntimeMoveState | null;
  cooldowns: Record<string, number>;
}

/** Deterministic 60 Hz combat state for the expanded roster; rendering stays in CombatEngine. */
export class RosterCombatRuntime {
  private resource: number;
  private transformed = false;
  private transformationFrames = 0;
  private activeMove: RuntimeMoveState | null = null;
  private readonly cooldowns = new Map<string, number>();

  public constructor(public readonly fighter: FighterDefinition) {
    this.resource = Math.max(0, Math.min(fighter.resource.max, fighter.resource.initial));
  }

  public getSnapshot(): FighterCombatSnapshot {
    return {
      fighterId: this.fighter.id,
      resource: this.resource,
      transformed: this.transformed,
      transformationFrames: this.transformationFrames,
      activeMove: this.activeMove ? { ...this.activeMove } : null,
      cooldowns: Object.fromEntries(this.cooldowns),
    };
  }

  public gainResource(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return this.resource;
    this.resource = Math.min(this.fighter.resource.max, this.resource + amount);
    return this.resource;
  }

  public onConfirmedHit(): number {
    return this.gainResource(this.fighter.resource.onHit);
  }

  public onGuardedHit(): number {
    return this.gainResource(this.fighter.resource.onGuard);
  }

  /** Starts a move only when the fighter is free, the move exists and its cost/cooldown are affordable. */
  public tryStartMove(moveId: string): { ok: boolean; reason?: 'unknown-move' | 'busy' | 'cooldown' | 'insufficient-resource'; move?: MoveDefinition } {
    const move = this.fighter.moves.find((candidate) => candidate.id === moveId);
    if (!move) return { ok: false, reason: 'unknown-move' };
    if (this.activeMove) return { ok: false, reason: 'busy' };
    if ((this.cooldowns.get(moveId) ?? 0) > 0) return { ok: false, reason: 'cooldown' };
    if (this.resource < move.resourceCost) return { ok: false, reason: 'insufficient-resource' };

    this.resource -= move.resourceCost;
    const totalFrames = move.frames.startup + move.frames.active + move.frames.recovery;
    this.activeMove = { moveId, frame: 0, totalFrames };
    if (move.cooldown) this.cooldowns.set(moveId, move.cooldown);
    return { ok: true, move };
  }

  public activateTransformation(): boolean {
    const form = this.fighter.transformation;
    if (!form || this.transformed || this.activeMove || this.resource < form.cost) return false;
    this.resource -= form.cost;
    this.transformed = true;
    this.transformationFrames = form.durationFrames;
    return true;
  }

  /** Advances exactly one simulation frame. Call once per fixed 1/60 s engine tick. */
  public advanceFrame(): void {
    for (const [id, remaining] of this.cooldowns) {
      if (remaining <= 1) this.cooldowns.delete(id);
      else this.cooldowns.set(id, remaining - 1);
    }

    if (this.activeMove) {
      this.activeMove.frame += 1;
      if (this.activeMove.frame >= this.activeMove.totalFrames) this.activeMove = null;
    }

    if (this.transformed) {
      this.transformationFrames -= 1;
      if (this.transformationFrames <= 0) {
        this.transformed = false;
        this.transformationFrames = 0;
      }
    }

    this.gainResource(this.fighter.resource.regenPerSecond / 60);
  }
}
