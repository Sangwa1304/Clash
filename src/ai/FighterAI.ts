import { FighterActor } from '../combat/CombatEngine';
import { AIDifficulty, InputState } from '../core/types';

export class FighterAI {
  private difficulty: AIDifficulty = 'normal';
  private decisionCooldown = 0;
  private desiredMoveX = 0;
  private guardHold = 0;
  private comboStep = 0;

  public setDifficulty(diff: AIDifficulty): void {
    this.difficulty = diff;
  }

  public computeInput(self: FighterActor, target: FighterActor, dt: number): InputState {
    const input: InputState = {
      moveX: 0,
      left: false,
      right: false,
      jump: false,
      crouch: false,
      guard: false,
      light: false,
      heavy: false,
      special: false,
      ultimate: false,
      pause: false,
      justJump: false,
      justLight: false,
      justHeavy: false,
      justSpecial: false,
      justUltimate: false,
      justThrow: false,
      justTransform: false,
      justPause: false,
      justDashLeft: false,
      justDashRight: false,
    };

    if (self.stunFrames > 0 || self.state === 'knockdown' || self.state === 'getup') {
      return input;
    }

    const dx = target.x - self.x;
    const absDx = Math.abs(dx);
    const dirToTarget = dx >= 0 ? 1 : -1;

    const reactionMult = this.difficulty === 'easy' ? 1.8 : this.difficulty === 'normal' ? 1.0 : 0.45;
    const aggression = this.difficulty === 'easy' ? 0.35 : this.difficulty === 'normal' ? 0.65 : 0.88;
    const blockChance = this.difficulty === 'easy' ? 0.18 : this.difficulty === 'normal' ? 0.52 : 0.82;

    if (this.guardHold > 0) {
      this.guardHold -= dt;
      input.guard = true;
      return input;
    }

    // Reactive guard when opponent attacks in range
    if (target.activeMove && absDx < 2.8 && Math.random() < blockChance * 0.25) {
      this.guardHold = this.difficulty === 'hard' ? 0.26 : 0.38;
      input.guard = true;
      return input;
    }

    // Combo follow-up when currently in light attack
    if (self.activeMove === 'light' && self.stateFrames >= 4 && this.comboStep > 0) {
      input.justLight = true;
      this.comboStep = 0;
      return input;
    }

    this.decisionCooldown -= dt;
    if (this.decisionCooldown <= 0) {
      this.decisionCooldown = (0.14 + Math.random() * 0.16) * reactionMult;

      // Activate transformation on Hard/Normal when energy allows
      if (
        !self.transformed &&
        self.config.transformation &&
        self.energy >= self.config.transformation.energyCost &&
        self.hp < self.config.maxHp * 0.7 &&
        Math.random() < (this.difficulty === 'hard' ? 0.45 : 0.18)
      ) {
        input.justTransform = true;
        return input;
      }

      // Throw opponent if guarding at close range!
      if (target.state === 'guard' && absDx < 1.35 && Math.random() < aggression * 0.55) {
        input.justThrow = true;
        return input;
      }

      // Ultimate when charged and in effective range
      if (self.ult >= 100 && absDx < 5.5 && Math.random() < aggression * 0.7) {
        input.justUltimate = true;
        return input;
      }

      // Whiff punish or close-range offense
      if (absDx < 1.75) {
        this.desiredMoveX = 0;
        const roll = Math.random();
        if (roll < aggression * 0.48) {
          input.justLight = true;
          this.comboStep = Math.random() < aggression ? 1 : 0;
        } else if (roll < aggression * 0.78) {
          input.justHeavy = true;
        } else if (self.energy >= 25 && roll < aggression * 0.94) {
          input.justSpecial = true;
        } else {
          this.desiredMoveX = -dirToTarget * 0.6;
        }
      } else if (absDx < 4.5) {
        if (self.energy >= 25 && Math.random() < aggression * 0.32) {
          input.justSpecial = true;
          return input;
        }
        if (Math.random() < 0.18 * aggression && self.grounded) {
          input.justJump = true;
          this.desiredMoveX = dirToTarget;
        } else {
          this.desiredMoveX = dirToTarget * (this.difficulty === 'hard' ? 1 : 0.75);
          if (this.difficulty === 'hard' && absDx > 3.2) {
            if (dirToTarget === 1) input.justDashRight = true;
            else input.justDashLeft = true;
          }
        }
      } else {
        if (self.energy >= 25 && self.config.moves.special.isProjectile && Math.random() < aggression * 0.45) {
          input.justSpecial = true;
          return input;
        }
        this.desiredMoveX = dirToTarget;
      }
    }

    input.moveX = this.desiredMoveX;
    input.left = this.desiredMoveX < -0.1;
    input.right = this.desiredMoveX > 0.1;
    return input;
  }
}
