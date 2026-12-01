import { FighterComboDefinition, InputState } from '../core/types';

export interface ComboResolution {
  matched: boolean;
  action: FighterComboDefinition['action'] | null;
  combo: FighterComboDefinition | null;
  energyCost: number;
  ultCost: number;
  blocked: boolean;
  pending: boolean;
}
interface BufferedToken { token: string; frame: number }
const TOKEN_ORDER = ['forward', 'back', 'down', 'square', 'circle', 'triangle', 'cross'];

/** Converts keyboard, touch and gamepad edge inputs into one shared command vocabulary. */
export class ComboSystem {
  private frame = 0;
  private history: BufferedToken[] = [];
  public reset(): void { this.frame = 0; this.history = []; }

  public update(definitions: FighterComboDefinition[], input: InputState, facing: 1 | -1, energy: number, ultimate: number): ComboResolution {
    this.frame++;
    const neutral: ComboResolution = { matched: false, action: null, combo: null, energyCost: 0, ultCost: 0, blocked: false, pending: false };
    if (!definitions.length) return neutral;
    const buttons: string[] = [];
    if (input.justLight) buttons.push('square');
    if (input.justHeavy) buttons.push('triangle');
    if (input.justGuard) buttons.push('circle');
    if (input.justJump) buttons.push('cross');
    const relativeX = input.moveX * facing;
    const directions: string[] = [];
    if (relativeX > 0.45) directions.push('forward');
    else if (relativeX < -0.45) directions.push('back');
    if (input.crouch) directions.push('down');
    const tokens = [...directions, ...buttons].sort((a, b) => TOKEN_ORDER.indexOf(a) - TOKEN_ORDER.indexOf(b));
    if (!tokens.length) { this.expire(definitions); return neutral; }

    const token = tokens.join('+');
    this.history.push({ token, frame: this.frame });
    const ordered = [...definitions].sort((a, b) => b.sequence.length - a.sequence.length);
    const maxLength = Math.max(...definitions.map((combo) => combo.sequence.length));
    if (this.history.length > maxLength) this.history.shift();
    for (const combo of ordered) {
      const sequence = combo.sequence;
      if (sequence.length > this.history.length) continue;
      const suffix = this.history.slice(-sequence.length);
      if (!suffix.every((entry, index) => entry.token === sequence[index])) continue;
      const withinWindow = suffix.every((entry, index) => index === 0 || entry.frame - suffix[index - 1].frame <= combo.windowFrames);
      if (!withinWindow) continue;
      this.history = [];
      const energyCost = combo.energyCost ?? 0;
      const ultCost = combo.ultCost ?? 0;
      const blocked = energy < energyCost || ultimate < ultCost;
      return { matched: true, action: blocked ? null : combo.action, combo, energyCost, ultCost, blocked, pending: false };
    }
    const viable = this.history.some((_entry, index) => ordered.some((combo) => {
      const remaining = this.history.length - index;
      return combo.sequence.length > remaining && combo.sequence.slice(0, remaining).every((step, offset) => step === this.history[index + offset].token);
    }));
    if (!viable) this.history = ordered.some((combo) => combo.sequence[0] === token) ? [{ token, frame: this.frame }] : [];
    const pending = this.history.length > 0 && ordered.some((combo) =>
      combo.sequence.length > this.history.length &&
      combo.sequence.slice(0, this.history.length).every((step, offset) => step === this.history[offset].token)
    );
    return { ...neutral, pending };
  }

  private expire(definitions: FighterComboDefinition[]): void {
    const maxWindow = Math.max(0, ...definitions.map((combo) => combo.windowFrames));
    this.history = this.history.filter((entry) => this.frame - entry.frame <= maxWindow);
  }
}
