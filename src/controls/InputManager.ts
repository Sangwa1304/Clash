import { GamepadBindings, InputAction, InputState, KeyBindings } from '../core/types';

export interface ControllerStatus {
  connected: boolean;
  name: string;
  isDualSenseOrDS4: boolean;
  hasVibration: boolean;
}

export class InputManager {
  private keyDown = new Set<string>();
  private keyJustPressed = new Set<string>();
  private lastDirTapTime = 0;
  private lastDirTap: 'left' | 'right' | null = null;
  private dashLeftQueued = false;
  private dashRightQueued = false;

  private keyBindings: KeyBindings;
  private gamepadBindings: GamepadBindings;

  // Gamepad previous frame state for edge detection
  private prevGpButtons: boolean[] = [];
  private prevGpAxisJump = false;
  private activeGamepadIndex: number | null = null;
  private vibrationEnabled = true;

  // Multi-touch virtual state
  private touchMoveX = 0;
  private touchCrouch = false;
  private touchJump = false;
  private touchGuard = false;
  private touchLight = false;
  private touchHeavy = false;
  private touchSpecial = false;
  private touchUltimate = false;

  private prevTouchJump = false;
  private prevTouchLight = false;
  private prevTouchHeavy = false;
  private prevTouchSpecial = false;
  private prevTouchUltimate = false;

  // Joystick pointer tracking
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private onJoyVisualUpdate: ((dx: number, dy: number, active: boolean) => void) | null = null;
  private onControllerChange: ((status: ControllerStatus) => void) | null = null;
  private onRumbleVisual: (() => void) | null = null;
  private listeningForKey: ((key: string) => void) | null = null;
  private listeningForGpBtn: ((btnIndex: number) => void) | null = null;

  constructor(keyBindings: KeyBindings, gamepadBindings: GamepadBindings) {
    this.keyBindings = { ...keyBindings };
    this.gamepadBindings = { ...gamepadBindings };
    this.attachListeners();
  }

  public setBindings(keys: KeyBindings, gp: GamepadBindings): void {
    this.keyBindings = { ...keys };
    this.gamepadBindings = { ...gp };
  }

  public setVibrationEnabled(enabled: boolean): void {
    this.vibrationEnabled = enabled;
  }

  public setCallbacks(opts: {
    onJoyVisual?: (dx: number, dy: number, active: boolean) => void;
    onControllerChange?: (status: ControllerStatus) => void;
    onRumbleVisual?: () => void;
  }): void {
    this.onJoyVisualUpdate = opts.onJoyVisual ?? null;
    this.onControllerChange = opts.onControllerChange ?? null;
    this.onRumbleVisual = opts.onRumbleVisual ?? null;
    this.notifyControllerStatus();
  }

  public captureNextKey(cb: (key: string) => void): void {
    this.listeningForKey = cb;
  }

  public captureNextGamepadButton(cb: (btnIndex: number) => void): void {
    this.listeningForGpBtn = cb;
  }

  private attachListeners(): void {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (this.listeningForKey) {
        e.preventDefault();
        const cb = this.listeningForKey;
        this.listeningForKey = null;
        cb(k);
        return;
      }
      if (!this.keyDown.has(k)) {
        this.keyJustPressed.add(k);
        const now = performance.now();
        if (k === this.keyBindings.left || k === 'arrowleft') {
          if (this.lastDirTap === 'left' && now - this.lastDirTapTime < 240) {
            this.dashLeftQueued = true;
          }
          this.lastDirTap = 'left';
          this.lastDirTapTime = now;
        } else if (k === this.keyBindings.right || k === 'arrowright') {
          if (this.lastDirTap === 'right' && now - this.lastDirTapTime < 240) {
            this.dashRightQueued = true;
          }
          this.lastDirTap = 'right';
          this.lastDirTapTime = now;
        }
      }
      this.keyDown.add(k);
    });

    window.addEventListener('keyup', (e) => {
      this.keyDown.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.clearAllInputs();
    });

    window.addEventListener('gamepadconnected', (e) => {
      this.activeGamepadIndex = e.gamepad.index;
      this.notifyControllerStatus();
    });

    window.addEventListener('gamepaddisconnected', (e) => {
      if (this.activeGamepadIndex === e.gamepad.index) {
        this.activeGamepadIndex = null;
      }
      this.notifyControllerStatus();
    });
  }

  public clearAllInputs(): void {
    this.keyDown.clear();
    this.keyJustPressed.clear();
    this.touchMoveX = 0;
    this.touchCrouch = false;
    this.touchJump = false;
    this.touchGuard = false;
    this.touchLight = false;
    this.touchHeavy = false;
    this.touchSpecial = false;
    this.touchUltimate = false;
    this.joyPointerId = null;
    this.onJoyVisualUpdate?.(0, 0, false);
  }

  public bindVirtualJoystick(zoneEl: HTMLElement): void {
    const maxRadius = 46;

    const updateFromPointer = (clientX: number, clientY: number) => {
      const dx = clientX - this.joyOriginX;
      const dy = clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const ang = Math.atan2(dy, dx);
      const cx = Math.cos(ang) * clamped;
      const cy = Math.sin(ang) * clamped;

      const normX = cx / maxRadius;
      const normY = cy / maxRadius;
      this.touchMoveX = Math.abs(normX) < 0.18 ? 0 : normX;
      this.touchCrouch = normY > 0.52;
      if (normY < -0.68) {
        this.touchJump = true;
      }
      this.onJoyVisualUpdate?.(cx, cy, true);
    };

    zoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      zoneEl.setPointerCapture(e.pointerId);
      const rect = zoneEl.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width * 0.5;
      this.joyOriginY = rect.top + rect.height * 0.5;
      updateFromPointer(e.clientX, e.clientY);
    });

    zoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateFromPointer(e.clientX, e.clientY);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.joyPointerId = null;
      this.touchMoveX = 0;
      this.touchCrouch = false;
      this.touchJump = false;
      this.onJoyVisualUpdate?.(0, 0, false);
    };

    zoneEl.addEventListener('pointerup', release);
    zoneEl.addEventListener('pointercancel', release);
  }

  public bindTouchButton(btnEl: HTMLElement, action: InputAction, onPauseTap?: () => void): void {
    const activePointers = new Set<number>();

    const setPressed = (pressed: boolean) => {
      btnEl.classList.toggle('pressed', pressed);
      switch (action) {
        case 'jump':
          this.touchJump = pressed;
          break;
        case 'guard':
          this.touchGuard = pressed;
          break;
        case 'light':
          this.touchLight = pressed;
          break;
        case 'heavy':
          this.touchHeavy = pressed;
          break;
        case 'special':
          this.touchSpecial = pressed;
          break;
        case 'ultimate':
          this.touchUltimate = pressed;
          break;
        case 'pause':
          if (pressed) onPauseTap?.();
          break;
      }
    };

    btnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      btnEl.setPointerCapture(e.pointerId);
      setPressed(true);
    });

    const up = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      e.preventDefault();
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) setPressed(false);
    };

    btnEl.addEventListener('pointerup', up);
    btnEl.addEventListener('pointercancel', up);
  }

  public getControllerStatus(): ControllerStatus {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad =
      (this.activeGamepadIndex !== null ? pads[this.activeGamepadIndex] : null) ??
      Array.from(pads).find((p) => p && p.connected) ??
      null;

    if (!pad) {
      return {
        connected: false,
        name: 'Aucune manette',
        isDualSenseOrDS4: false,
        hasVibration: false,
      };
    }

    const idLower = pad.id.toLowerCase();
    const isDS =
      idLower.includes('dualshock') ||
      idLower.includes('dualsense') ||
      idLower.includes('054c') ||
      idLower.includes('wireless controller') ||
      idLower.includes('sony');

    return {
      connected: true,
      name: isDS ? (idLower.includes('dualsense') ? 'Sony DualSense' : 'Sony DualShock 4') : pad.id.slice(0, 26),
      isDualSenseOrDS4: isDS,
      hasVibration: Boolean((pad as Gamepad & { vibrationActuator?: unknown }).vibrationActuator),
    };
  }

  private notifyControllerStatus(): void {
    this.onControllerChange?.(this.getControllerStatus());
  }

  public triggerRumble(intensity: number, durationMs: number): void {
    if (!this.vibrationEnabled) return;
    this.onRumbleVisual?.();

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad =
      (this.activeGamepadIndex !== null ? pads[this.activeGamepadIndex] : null) ??
      Array.from(pads).find((p) => p && p.connected);

    const actuator = (
      pad as (Gamepad & {
        vibrationActuator?: { playEffect?: (type: string, opts: Record<string, number>) => Promise<void> };
      }) | null
    )?.vibrationActuator;

    if (actuator?.playEffect) {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, intensity * 0.7),
          strongMagnitude: Math.min(1, intensity),
        })
        .catch(() => {});
    }
  }

  public poll(): InputState {
    const kb = this.keyBindings;
    const gb = this.gamepadBindings;

    // Keyboard
    const kbLeft = this.keyDown.has(kb.left) || this.keyDown.has('arrowleft');
    const kbRight = this.keyDown.has(kb.right) || this.keyDown.has('arrowright');
    const kbJump = this.keyDown.has(kb.jump) || this.keyDown.has('arrowup');
    const kbCrouch = this.keyDown.has(kb.crouch) || this.keyDown.has('arrowdown');
    const kbGuard = this.keyDown.has(kb.guard);
    const kbLight = this.keyDown.has(kb.light);
    const kbHeavy = this.keyDown.has(kb.heavy);
    const kbSpecial = this.keyDown.has(kb.special);
    const kbUltimate = this.keyDown.has(kb.ultimate);
    const kbPause = this.keyDown.has(kb.pause);

    const kbJustJump = this.keyJustPressed.has(kb.jump) || this.keyJustPressed.has('arrowup');
    const kbJustLight = this.keyJustPressed.has(kb.light);
    const kbJustHeavy = this.keyJustPressed.has(kb.heavy);
    const kbJustSpecial = this.keyJustPressed.has(kb.special);
    const kbJustUltimate = this.keyJustPressed.has(kb.ultimate);
    const kbJustPause = this.keyJustPressed.has(kb.pause);

    // Gamepad (DualShock / DualSense)
    let gpMoveX = 0;
    let gpJump = false;
    let gpCrouch = false;
    let gpGuard = false;
    let gpLight = false;
    let gpHeavy = false;
    let gpSpecial = false;
    let gpUltimate = false;
    let gpPause = false;

    let gpJustJump = false;
    let gpJustLight = false;
    let gpJustHeavy = false;
    let gpJustSpecial = false;
    let gpJustUltimate = false;
    let gpJustPause = false;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad =
      (this.activeGamepadIndex !== null ? pads[this.activeGamepadIndex] : null) ??
      Array.from(pads).find((p) => p && p.connected) ??
      null;

    if (pad) {
      const btn = (idx: number) => Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > 0.35);

      if (this.listeningForGpBtn) {
        for (let i = 0; i < pad.buttons.length; i++) {
          if (btn(i) && !this.prevGpButtons[i]) {
            const cb = this.listeningForGpBtn;
            this.listeningForGpBtn = null;
            cb(i);
            break;
          }
        }
      }

      const axisX = Math.abs(pad.axes[0] ?? 0) > 0.24 ? pad.axes[0] : 0;
      const axisY = pad.axes[1] ?? 0;
      const dpadLeft = btn(14);
      const dpadRight = btn(15);
      const dpadUp = btn(12);
      const dpadDown = btn(13);

      gpMoveX = dpadLeft ? -1 : dpadRight ? 1 : axisX;
      gpCrouch = dpadDown || axisY > 0.58;
      const axisJumpNow = axisY < -0.65;

      gpJump = btn(gb.jump) || dpadUp || axisJumpNow;
      gpLight = btn(gb.light);
      gpHeavy = btn(gb.heavy);
      gpSpecial = btn(gb.special);
      gpUltimate = btn(gb.ultimate);
      gpGuard = btn(gb.guard);
      gpPause = btn(gb.pause);

      const justBtn = (idx: number) => btn(idx) && !this.prevGpButtons[idx];
      gpJustJump = justBtn(gb.jump) || justBtn(12) || (axisJumpNow && !this.prevGpAxisJump);
      gpJustLight = justBtn(gb.light);
      gpJustHeavy = justBtn(gb.heavy);
      gpJustSpecial = justBtn(gb.special);
      gpJustUltimate = justBtn(gb.ultimate);
      gpJustPause = justBtn(gb.pause);

      this.prevGpButtons = pad.buttons.map((_, i) => btn(i));
      this.prevGpAxisJump = axisJumpNow;
    }

    // Touch edges
    const tJustJump = this.touchJump && !this.prevTouchJump;
    const tJustLight = this.touchLight && !this.prevTouchLight;
    const tJustHeavy = this.touchHeavy && !this.prevTouchHeavy;
    const tJustSpecial = this.touchSpecial && !this.prevTouchSpecial;
    const tJustUltimate = this.touchUltimate && !this.prevTouchUltimate;

    this.prevTouchJump = this.touchJump;
    this.prevTouchLight = this.touchLight;
    this.prevTouchHeavy = this.touchHeavy;
    this.prevTouchSpecial = this.touchSpecial;
    this.prevTouchUltimate = this.touchUltimate;

    let moveX = 0;
    if (kbRight) moveX += 1;
    if (kbLeft) moveX -= 1;
    if (Math.abs(gpMoveX) > Math.abs(moveX)) moveX = gpMoveX;
    if (Math.abs(this.touchMoveX) > Math.abs(moveX)) moveX = this.touchMoveX;

    const state: InputState = {
      moveX: Math.max(-1, Math.min(1, moveX)),
      left: moveX < -0.15,
      right: moveX > 0.15,
      jump: kbJump || gpJump || this.touchJump,
      crouch: kbCrouch || gpCrouch || this.touchCrouch,
      guard: kbGuard || gpGuard || this.touchGuard,
      light: kbLight || gpLight || this.touchLight,
      heavy: kbHeavy || gpHeavy || this.touchHeavy,
      special: kbSpecial || gpSpecial || this.touchSpecial,
      ultimate: kbUltimate || gpUltimate || this.touchUltimate,
      pause: kbPause || gpPause,
      justJump: kbJustJump || gpJustJump || tJustJump,
      justLight: kbJustLight || gpJustLight || tJustLight,
      justHeavy: kbJustHeavy || gpJustHeavy || tJustHeavy,
      justSpecial: kbJustSpecial || gpJustSpecial || tJustSpecial,
      justUltimate: kbJustUltimate || gpJustUltimate || tJustUltimate,
      justPause: kbJustPause || gpJustPause,
      justDashLeft: this.dashLeftQueued,
      justDashRight: this.dashRightQueued,
    };

    this.keyJustPressed.clear();
    this.dashLeftQueued = false;
    this.dashRightQueued = false;
    return state;
  }
}
