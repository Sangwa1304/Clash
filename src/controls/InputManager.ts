import { GamepadBindings, InputAction, InputState, KeyBindings } from '../core/types';

export interface ControllerStatus {
  connected: boolean;
  name: string;
  isDualSenseOrDS4: boolean;
  hasVibration: boolean;
}

export interface MenuNavInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  tabPrev: boolean;
  tabNext: boolean;
  start: boolean;
  fromGamepad: boolean;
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

  // Gamepad previous frame state for edge & double-tap dash detection
  private prevGpButtons: boolean[] = [];
  private prevGpAxisJump = false;
  private prevGpDpadUp = false;
  private prevGpDir: 'left' | 'right' | null = null;
  private lastGpTapDir: 'left' | 'right' | null = null;
  private lastGpTapTime = 0;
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
  private touchThrow = false;
  private touchTransform = false;

  private prevTouchJump = false;
  private prevTouchGuard = false;
  private prevTouchLight = false;
  private prevTouchHeavy = false;
  private prevTouchSpecial = false;
  private prevTouchUltimate = false;
  private prevTouchThrow = false;
  private prevTouchTransform = false;
  private prevTouchDir: 'left' | 'right' | null = null;
  private lastTouchTapDir: 'left' | 'right' | null = null;
  private lastTouchTapTime = 0;

  // Chord latches to avoid duplicate throws/transforms in a single press
  private prevThrowChord = false;
  private prevTransformChord = false;

  // Joystick pointer tracking
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private onJoyVisualUpdate: ((dx: number, dy: number, active: boolean) => void) | null = null;
  private onControllerChange: ((status: ControllerStatus) => void) | null = null;
  private onRumbleVisual: (() => void) | null = null;
  private listeningForKey: ((key: string) => void) | null = null;
  private listeningForGpBtn: ((btnIndex: number) => void) | null = null;

  // Gamepad menu navigation repeat state
  private lastMenuDir: 'up' | 'down' | 'left' | 'right' | null = null;
  private menuDirHeldSince = 0;
  private menuDirLastRepeat = 0;
  private lastKnownGpConnected = false;
  private cssRotated90 = false;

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

  public setCssLandscapeRotated(rotated: boolean): void {
    this.cssRotated90 = rotated;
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

  public isCapturingBinding(): boolean {
    return Boolean(this.listeningForKey || this.listeningForGpBtn);
  }

  public syncGamepadEdgeBaseline(): void {
    const pad = this.resolveActiveGamepad();
    if (!pad) {
      this.prevGpButtons = [];
      this.prevGpAxisJump = false;
      this.prevGpDpadUp = false;
      return;
    }
    this.prevGpButtons = pad.buttons.map((b) => Boolean(b?.pressed || (b?.value ?? 0) > 0.35));
    const dirs = this.readGamepadDirections(pad, 0.35);
    this.prevGpAxisJump = dirs.axisY < -0.65;
    this.prevGpDpadUp = dirs.up;
  }

  public handleKeyDown(rawKey: string): boolean {
    const k = rawKey.toLowerCase();
    if (this.listeningForKey) {
      const cb = this.listeningForKey;
      this.listeningForKey = null;
      cb(k);
      return true;
    }
    if (!this.keyDown.has(k)) {
      this.keyJustPressed.add(k);
      const now = performance.now();
      if (k === this.keyBindings.left || k === 'arrowleft') {
        if (this.lastDirTap === 'left' && now - this.lastDirTapTime < 250) {
          this.dashLeftQueued = true;
        }
        this.lastDirTap = 'left';
        this.lastDirTapTime = now;
      } else if (k === this.keyBindings.right || k === 'arrowright') {
        if (this.lastDirTap === 'right' && now - this.lastDirTapTime < 250) {
          this.dashRightQueued = true;
        }
        this.lastDirTap = 'right';
        this.lastDirTapTime = now;
      }
    }
    this.keyDown.add(k);
    return false;
  }

  public handleKeyUp(rawKey: string): void {
    this.keyDown.delete(rawKey.toLowerCase());
  }

  public setVirtualTouchState(partial: {
    moveX?: number;
    crouch?: boolean;
    jump?: boolean;
    guard?: boolean;
    light?: boolean;
    heavy?: boolean;
    special?: boolean;
    ultimate?: boolean;
    throwBtn?: boolean;
    transformBtn?: boolean;
  }): void {
    if (partial.moveX !== undefined) {
      this.touchMoveX = Math.max(-1, Math.min(1, partial.moveX));
      this.detectTouchFlickDash(this.touchMoveX);
    }
    if (partial.crouch !== undefined) this.touchCrouch = partial.crouch;
    if (partial.jump !== undefined) this.touchJump = partial.jump;
    if (partial.guard !== undefined) this.touchGuard = partial.guard;
    if (partial.light !== undefined) this.touchLight = partial.light;
    if (partial.heavy !== undefined) this.touchHeavy = partial.heavy;
    if (partial.special !== undefined) this.touchSpecial = partial.special;
    if (partial.ultimate !== undefined) this.touchUltimate = partial.ultimate;
    if (partial.throwBtn !== undefined) this.touchThrow = partial.throwBtn;
    if (partial.transformBtn !== undefined) this.touchTransform = partial.transformBtn;
  }

  private detectTouchFlickDash(normX: number): void {
    const dir: 'left' | 'right' | null =
      normX < -0.62 ? 'left' : normX > 0.62 ? 'right' : Math.abs(normX) < 0.32 ? null : this.prevTouchDir;

    if (dir && dir !== this.prevTouchDir) {
      const now = performance.now();
      if (this.lastTouchTapDir === dir && now - this.lastTouchTapTime < 280) {
        if (dir === 'left') this.dashLeftQueued = true;
        else this.dashRightQueued = true;
      }
      this.lastTouchTapDir = dir;
      this.lastTouchTapTime = now;
    }
    this.prevTouchDir = dir;
  }

  private attachListeners(): void {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (this.listeningForKey) {
        e.preventDefault();
      }
      this.handleKeyDown(k);
    });

    window.addEventListener('keyup', (e) => {
      this.handleKeyUp(e.key);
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
    this.touchThrow = false;
    this.touchTransform = false;
    this.joyPointerId = null;
    this.prevTouchDir = null;
    this.onJoyVisualUpdate?.(0, 0, false);
  }

  public bindVirtualJoystick(zoneEl: HTMLElement): void {
    const maxRadius = 46;

    const updateFromPointer = (clientX: number, clientY: number) => {
      const rawDx = clientX - this.joyOriginX;
      const rawDy = clientY - this.joyOriginY;
      // Compensate when mobile viewport is CSS-rotated 90deg clockwise into horizontal landscape
      const dx = this.cssRotated90 ? rawDy : rawDx;
      const dy = this.cssRotated90 ? -rawDx : rawDy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const ang = Math.atan2(dy, dx);
      const cx = Math.cos(ang) * clamped;
      const cy = Math.sin(ang) * clamped;

      const normX = cx / maxRadius;
      const normY = cy / maxRadius;
      this.touchMoveX = Math.abs(normX) < 0.18 ? 0 : normX;
      this.detectTouchFlickDash(this.touchMoveX);
      this.touchCrouch = normY > 0.52;
      this.touchJump = normY < -0.68;
      this.onJoyVisualUpdate?.(cx, cy, true);
    };

    zoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      zoneEl.setPointerCapture?.(e.pointerId);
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
      this.prevTouchDir = null;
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
        case 'throw':
          this.touchThrow = pressed;
          break;
        case 'transform':
          this.touchTransform = pressed;
          break;
        case 'pause':
          if (pressed) onPauseTap?.();
          break;
      }
    };

    btnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      btnEl.setPointerCapture?.(e.pointerId);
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

  private resolveActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (this.activeGamepadIndex !== null) {
      const candidate = pads[this.activeGamepadIndex];
      if (candidate && candidate.connected) return candidate;
      this.activeGamepadIndex = null;
    }
    const found = Array.from(pads).find((p) => p && p.connected) ?? null;
    if (found) this.activeGamepadIndex = found.index;
    return found;
  }

  public getControllerStatus(): ControllerStatus {
    const pad = this.resolveActiveGamepad();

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
      name: isDS
        ? idLower.includes('dualsense') || idLower.includes('0ce6')
          ? 'Sony DualSense'
          : 'Sony DualShock 4'
        : pad.id.slice(0, 26),
      isDualSenseOrDS4: isDS,
      hasVibration: Boolean((pad as Gamepad & { vibrationActuator?: unknown }).vibrationActuator),
    };
  }

  private readGamepadDirections(
    pad: Gamepad,
    threshold = 0.38
  ): {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    axisX: number;
    axisY: number;
  } {
    const btn = (idx: number) =>
      Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > threshold);

    const axisX = pad.axes[0] ?? 0;
    const axisY = pad.axes[1] ?? 0;

    let up = btn(12);
    let down = btn(13);
    let left = btn(14);
    let right = btn(15);

    // Fallback for non-standard DualShock/HID drivers where D-Pad uses hat switch (axes[9]) or axes[6..7]
    if (pad.mapping !== 'standard') {
      if (pad.axes.length >= 10) {
        const hat = pad.axes[9];
        if (Math.abs(hat) > 0.05 && Math.abs(hat) <= 1.05) {
          if (hat <= -0.6 || (hat >= 0.9 && hat <= 1.05)) up = true;
          if (hat >= -0.82 && hat <= -0.05) right = true;
          if ((hat >= -0.25 && hat <= -0.05) || (hat >= 0.05 && hat <= 0.54)) down = true;
          if (hat >= 0.32 && hat <= 1.05) left = true;
        }
      }
      if (!up && !down && !left && !right && pad.axes.length >= 8 && pad.buttons.length < 16) {
        const dAxX = pad.axes[6] ?? 0;
        const dAxY = pad.axes[7] ?? 0;
        if (dAxX < -0.5) left = true;
        else if (dAxX > 0.5) right = true;
        if (dAxY < -0.5) up = true;
        else if (dAxY > 0.5) down = true;
      }
    }

    return { up, down, left, right, axisX, axisY };
  }

  private notifyControllerStatus(): void {
    const status = this.getControllerStatus();
    this.lastKnownGpConnected = status.connected;
    this.onControllerChange?.(status);
  }

  private syncConnectionState(pad: Gamepad | null): void {
    const connected = Boolean(pad);
    if (connected !== this.lastKnownGpConnected) {
      this.notifyControllerStatus();
    }
  }

  public triggerRumble(intensity: number, durationMs: number): void {
    if (!this.vibrationEnabled) return;
    this.onRumbleVisual?.();

    const pad = this.resolveActiveGamepad();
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
    const kbThrow = this.keyDown.has(kb.throw);
    const kbTransform = this.keyDown.has(kb.transform);
    const kbPause = this.keyDown.has(kb.pause);

    const kbJustJump = this.keyJustPressed.has(kb.jump) || this.keyJustPressed.has('arrowup');
    const kbJustGuard = this.keyJustPressed.has(kb.guard);
    const kbJustLight = this.keyJustPressed.has(kb.light);
    const kbJustHeavy = this.keyJustPressed.has(kb.heavy);
    const kbJustSpecial = this.keyJustPressed.has(kb.special);
    const kbJustUltimate = this.keyJustPressed.has(kb.ultimate);
    const kbJustThrow = this.keyJustPressed.has(kb.throw);
    const kbJustTransform = this.keyJustPressed.has(kb.transform);
    const kbJustPause = this.keyJustPressed.has(kb.pause);

    // Gamepad (DualShock 4 / DualSense / Standard Gamepad)
    let gpMoveX = 0;
    let gpJump = false;
    let gpCrouch = false;
    let gpGuard = false;
    let gpLight = false;
    let gpHeavy = false;
    let gpSpecial = false;
    let gpUltimate = false;
    let gpThrow = false;
    let gpTransform = false;
    let gpPause = false;

    let gpJustJump = false;
    let gpJustGuard = false;
    let gpJustLight = false;
    let gpJustHeavy = false;
    let gpJustSpecial = false;
    let gpJustUltimate = false;
    let gpJustThrow = false;
    let gpJustTransform = false;
    let gpJustPause = false;
    let gpJustDashLeft = false;
    let gpJustDashRight = false;

    const pad = this.resolveActiveGamepad();
    this.syncConnectionState(pad);

    if (pad) {
      const btn = (idx: number) =>
        Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > 0.35);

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

      const dirs = this.readGamepadDirections(pad, 0.35);
      const axisX = Math.abs(dirs.axisX) > 0.22 ? dirs.axisX : 0;
      const axisY = dirs.axisY;
      const dpadLeft = dirs.left;
      const dpadRight = dirs.right;
      const dpadUp = dirs.up;
      const dpadDown = dirs.down;

      gpMoveX = dpadLeft ? -1 : dpadRight ? 1 : axisX;
      gpCrouch = dpadDown || axisY > 0.58;
      const axisJumpNow = axisY < -0.65;

      // Gamepad double-tap dash (D-Pad or stick flick)
      const curGpDir: 'left' | 'right' | null =
        gpMoveX < -0.65 ? 'left' : gpMoveX > 0.65 ? 'right' : Math.abs(gpMoveX) < 0.3 ? null : this.prevGpDir;
      if (curGpDir && curGpDir !== this.prevGpDir) {
        const now = performance.now();
        if (this.lastGpTapDir === curGpDir && now - this.lastGpTapTime < 260) {
          if (curGpDir === 'left') gpJustDashLeft = true;
          else gpJustDashRight = true;
        }
        this.lastGpTapDir = curGpDir;
        this.lastGpTapTime = now;
      }
      this.prevGpDir = curGpDir;

      gpJump = btn(gb.jump) || dpadUp || axisJumpNow;
      gpLight = btn(gb.light);
      gpHeavy = btn(gb.heavy);
      gpSpecial = btn(gb.special);
      gpUltimate = btn(gb.ultimate);
      gpGuard = btn(gb.guard);
      gpThrow = btn(gb.throw);
      gpTransform = btn(gb.transform);
      gpPause = btn(gb.pause);

      const justBtn = (idx: number) => btn(idx) && !this.prevGpButtons[idx];
      gpJustJump =
        justBtn(gb.jump) || (dpadUp && !this.prevGpDpadUp) || (axisJumpNow && !this.prevGpAxisJump);
      gpJustGuard = justBtn(gb.guard);
      gpJustLight = justBtn(gb.light);
      gpJustHeavy = justBtn(gb.heavy);
      gpJustSpecial = justBtn(gb.special);
      gpJustUltimate = justBtn(gb.ultimate);
      gpJustThrow = justBtn(gb.throw);
      gpJustTransform = justBtn(gb.transform);
      gpJustPause = justBtn(gb.pause);

      this.prevGpButtons = pad.buttons.map((_, i) => btn(i));
      this.prevGpAxisJump = axisJumpNow;
      this.prevGpDpadUp = dpadUp;
    }

    // Touch edges
    const tJustJump = this.touchJump && !this.prevTouchJump;
    const tJustGuard = this.touchGuard && !this.prevTouchGuard;
    const tJustLight = this.touchLight && !this.prevTouchLight;
    const tJustHeavy = this.touchHeavy && !this.prevTouchHeavy;
    const tJustSpecial = this.touchSpecial && !this.prevTouchSpecial;
    const tJustUltimate = this.touchUltimate && !this.prevTouchUltimate;
    const tJustThrow = this.touchThrow && !this.prevTouchThrow;
    const tJustTransform = this.touchTransform && !this.prevTouchTransform;

    this.prevTouchJump = this.touchJump;
    this.prevTouchGuard = this.touchGuard;
    this.prevTouchLight = this.touchLight;
    this.prevTouchHeavy = this.touchHeavy;
    this.prevTouchSpecial = this.touchSpecial;
    this.prevTouchUltimate = this.touchUltimate;
    this.prevTouchThrow = this.touchThrow;
    this.prevTouchTransform = this.touchTransform;

    let moveX = 0;
    if (kbRight) moveX += 1;
    if (kbLeft) moveX -= 1;
    if (Math.abs(gpMoveX) > Math.abs(moveX)) moveX = gpMoveX;
    if (Math.abs(this.touchMoveX) > Math.abs(moveX)) moveX = this.touchMoveX;

    const guardHeld = kbGuard || gpGuard || this.touchGuard;
    const lightHeld = kbLight || gpLight || this.touchLight;
    const specialHeld = kbSpecial || gpSpecial || this.touchSpecial;

    // Chord shortcuts across all platforms: Guard + Light = Throw, Guard + Special = Transform
    const throwChordNow = guardHeld && lightHeld;
    const transformChordNow = guardHeld && specialHeld;
    const justThrowChord = throwChordNow && !this.prevThrowChord;
    const justTransformChord = transformChordNow && !this.prevTransformChord;
    this.prevThrowChord = throwChordNow;
    this.prevTransformChord = transformChordNow;

    const state: InputState = {
      moveX: Math.max(-1, Math.min(1, moveX)),
      left: moveX < -0.15,
      right: moveX > 0.15,
      jump: kbJump || gpJump || this.touchJump,
      crouch: kbCrouch || gpCrouch || this.touchCrouch,
      guard: guardHeld,
      light: lightHeld,
      heavy: kbHeavy || gpHeavy || this.touchHeavy,
      special: specialHeld,
      ultimate: kbUltimate || gpUltimate || this.touchUltimate,
      throwBtn: kbThrow || gpThrow || this.touchThrow || throwChordNow,
      transformBtn: kbTransform || gpTransform || this.touchTransform || transformChordNow,
      pause: kbPause || gpPause,
      justJump: kbJustJump || gpJustJump || tJustJump,
      justGuard: kbJustGuard || gpJustGuard || tJustGuard,
      justLight: kbJustLight || gpJustLight || tJustLight,
      justHeavy: kbJustHeavy || gpJustHeavy || tJustHeavy,
      justSpecial: kbJustSpecial || gpJustSpecial || tJustSpecial,
      justUltimate: kbJustUltimate || gpJustUltimate || tJustUltimate,
      justThrow: kbJustThrow || gpJustThrow || tJustThrow || justThrowChord,
      justTransform: kbJustTransform || gpJustTransform || tJustTransform || justTransformChord,
      justPause: kbJustPause || gpJustPause,
      justDashLeft: this.dashLeftQueued || gpJustDashLeft,
      justDashRight: this.dashRightQueued || gpJustDashRight,
    };

    this.keyJustPressed.clear();
    this.dashLeftQueued = false;
    this.dashRightQueued = false;
    return state;
  }

  public pollMenuNavigation(): MenuNavInput {
    const empty: MenuNavInput = {
      up: false,
      down: false,
      left: false,
      right: false,
      confirm: false,
      back: false,
      tabPrev: false,
      tabNext: false,
      start: false,
      fromGamepad: false,
    };

    const pad = this.resolveActiveGamepad();
    this.syncConnectionState(pad);
    if (!pad) {
      this.lastMenuDir = null;
      return empty;
    }

    const btn = (idx: number) =>
      Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > 0.42);
    const justBtn = (idx: number) => btn(idx) && !this.prevGpButtons[idx];

    // Yield menu navigation while waiting to bind a gamepad button in Settings
    if (this.listeningForGpBtn) {
      for (let i = 0; i < pad.buttons.length; i++) {
        if (btn(i) && !this.prevGpButtons[i]) {
          const cb = this.listeningForGpBtn;
          this.listeningForGpBtn = null;
          this.prevGpButtons = pad.buttons.map((_, idx) => btn(idx));
          cb(i);
          return empty;
        }
      }
      this.prevGpButtons = pad.buttons.map((_, idx) => btn(idx));
      return empty;
    }

    const dirs = this.readGamepadDirections(pad, 0.42);
    let dir: 'up' | 'down' | 'left' | 'right' | null = null;
    if (dirs.up) dir = 'up';
    else if (dirs.down) dir = 'down';
    else if (dirs.left) dir = 'left';
    else if (dirs.right) dir = 'right';
    else if (Math.abs(dirs.axisX) > 0.52 || Math.abs(dirs.axisY) > 0.52) {
      if (Math.abs(dirs.axisY) >= Math.abs(dirs.axisX)) {
        dir = dirs.axisY < 0 ? 'up' : 'down';
      } else {
        dir = dirs.axisX < 0 ? 'left' : 'right';
      }
    }

    let triggeredDir: 'up' | 'down' | 'left' | 'right' | null = null;
    const now = performance.now();
    if (dir) {
      if (dir !== this.lastMenuDir) {
        triggeredDir = dir;
        this.lastMenuDir = dir;
        this.menuDirHeldSince = now;
        this.menuDirLastRepeat = now;
      } else if (now - this.menuDirHeldSince > 320 && now - this.menuDirLastRepeat > 110) {
        triggeredDir = dir;
        this.menuDirLastRepeat = now;
      }
    } else {
      this.lastMenuDir = null;
    }

    const gb = this.gamepadBindings;
    const confirm = justBtn(0) || (gb.jump !== 0 && justBtn(gb.jump));
    const back = justBtn(1) || justBtn(8);
    const tabPrev = justBtn(4);
    const tabNext = justBtn(5);
    const start = justBtn(9) || justBtn(gb.pause);

    this.prevGpButtons = pad.buttons.map((_, i) => btn(i));

    const anyInput = Boolean(triggeredDir || confirm || back || tabPrev || tabNext || start);
    return {
      up: triggeredDir === 'up',
      down: triggeredDir === 'down',
      left: triggeredDir === 'left',
      right: triggeredDir === 'right',
      confirm,
      back,
      tabPrev,
      tabNext,
      start,
      fromGamepad: anyInput,
    };
  }
}
