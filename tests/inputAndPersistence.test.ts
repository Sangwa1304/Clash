import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { AudioEngine } from '../src/audio/AudioEngine';
import { InputManager } from '../src/controls/InputManager';
import { DEFAULT_SETTINGS, SAVE_STORAGE_KEY, SaveSystem } from '../src/core/SaveSystem';
import { VFXSystem } from '../src/effects/VFXSystem';
import { GameModesManager } from '../src/tournament/GameModes';
import { getFighterCount } from '../src/characters/roster';

function installMemoryStorage(): void {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  });
}

describe('InputManager — Keyboard, DualShock/DualSense & Touch Unification', () => {
  it('supports keyboard double-tap dash and keeps face-button chords for per-fighter combo resolution', () => {
    const input = new InputManager(DEFAULT_SETTINGS.keyBindings, DEFAULT_SETTINGS.gamepadBindings);

    // Double-tap right ('d')
    input.handleKeyDown('d');
    input.poll();
    input.handleKeyUp('d');
    input.handleKeyDown('d');
    const dashPoll = input.poll();
    expect(dashPoll.justDashRight).toBe(true);
    expect(dashPoll.right).toBe(true);
    input.handleKeyUp('d');

    // Circle + Square is exposed as a normalized chord, not a global throw shortcut.
    input.handleKeyDown('i');
    input.handleKeyDown('j');
    const chord1 = input.poll();
    expect(chord1.justGuard).toBe(true);
    expect(chord1.justLight).toBe(true);
    expect(chord1.justThrow).toBe(false);
    input.poll();
    input.handleKeyUp('i');
    input.handleKeyUp('j');

    // Dedicated Transform key ('q')
    input.handleKeyDown('q');
    const tfPoll = input.poll();
    expect(tfPoll.justTransform).toBe(true);
    input.handleKeyUp('q');
  });

  it('supports Touch virtual joystick flick-dash and DualSense gamepad mapping', () => {
    const input = new InputManager(DEFAULT_SETTINGS.keyBindings, DEFAULT_SETTINGS.gamepadBindings);

    // Touch flick left twice
    input.setVirtualTouchState({ moveX: -0.9 });
    input.poll();
    input.setVirtualTouchState({ moveX: 0 });
    input.poll();
    input.setVirtualTouchState({ moveX: -0.85 });
    const touchDash = input.poll();
    expect(touchDash.justDashLeft).toBe(true);
    input.setVirtualTouchState({ moveX: 0 });

    // Mock DualSense navigator.getGamepads
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false }));
    buttons[5] = { pressed: true, value: 1, touched: true }; // R1 = throw
    buttons[6] = { pressed: true, value: 1, touched: true }; // L2 = transform

    vi.stubGlobal('navigator', {
      getGamepads: () => [
        {
          id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
          index: 0,
          connected: true,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons,
          timestamp: 100,
          vibrationActuator: { playEffect: vi.fn().mockResolvedValue(undefined) },
        },
      ],
    });

    const status = input.getControllerStatus();
    expect(status.connected).toBe(true);
    expect(status.isDualSenseOrDS4).toBe(true);
    expect(status.name).toBe('Sony DualSense');
    expect(status.hasVibration).toBe(true);

    const gpState = input.poll();
    expect(gpState.justThrow).toBe(true);
    expect(gpState.justTransform).toBe(true);

    vi.unstubAllGlobals();
  });

  it('polls DualShock menu navigation with repeat timing and yields during button rebind', () => {
    const input = new InputManager(DEFAULT_SETTINGS.keyBindings, DEFAULT_SETTINGS.gamepadBindings);
    const makePad = (pressedIndices: number[], axes: [number, number] = [0, 0]) => {
      const buttons = Array.from({ length: 16 }, (_, idx) => ({
        pressed: pressedIndices.includes(idx),
        value: pressedIndices.includes(idx) ? 1 : 0,
        touched: pressedIndices.includes(idx),
      }));
      return {
        id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
        index: 0,
        connected: true,
        mapping: 'standard',
        axes: [axes[0], axes[1], 0, 0],
        buttons,
        timestamp: 200,
      };
    };

    let pad = makePad([13, 0, 5, 9]); // D-Pad Down + Cross + R1 + Options
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });

    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const nav1 = input.pollMenuNavigation();
    expect(nav1.fromGamepad).toBe(true);
    expect(nav1.down).toBe(true);
    expect(nav1.confirm).toBe(true);
    expect(nav1.tabNext).toBe(true);
    expect(nav1.start).toBe(true);

    // Held within repeat threshold -> edge buttons must not refire, direction held waits 320ms
    nowMs = 1150;
    const nav2 = input.pollMenuNavigation();
    expect(nav2.down).toBe(false);
    expect(nav2.confirm).toBe(false);
    expect(nav2.tabNext).toBe(false);
    expect(nav2.start).toBe(false);

    // Held past initial 320ms repeat threshold -> direction repeats cleanly
    nowMs = 1350;
    const nav3 = input.pollMenuNavigation();
    expect(nav3.down).toBe(true);
    expect(nav3.fromGamepad).toBe(true);

    // Release and press Circle (back) + L1 (tabPrev) + left stick left
    pad = makePad([]);
    input.pollMenuNavigation();
    pad = makePad([1, 4], [-0.85, 0]);
    const nav4 = input.pollMenuNavigation();
    expect(nav4.back).toBe(true);
    expect(nav4.tabPrev).toBe(true);
    expect(nav4.left).toBe(true);

    // Rebind capture intercepts next gamepad button instead of emitting menu navigation
    pad = makePad([]);
    input.pollMenuNavigation();
    let capturedBtn: number | null = null;
    input.captureNextGamepadButton((btnIdx) => {
      capturedBtn = btnIdx;
    });
    expect(input.isCapturingBinding()).toBe(true);

    pad = makePad([3]); // Triangle
    const nav5 = input.pollMenuNavigation();
    expect(capturedBtn).toBe(3);
    expect(nav5.fromGamepad).toBe(false);
    expect(input.isCapturingBinding()).toBe(false);

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('notifies controller connection changes during poll and compensates 90deg CSS landscape rotation', () => {
    const input = new InputManager(DEFAULT_SETTINGS.keyBindings, DEFAULT_SETTINGS.gamepadBindings);
    const changes: boolean[] = [];
    input.setCallbacks({
      onControllerChange: (status) => {
        changes.push(status.connected);
      },
    });

    // Initial setCallbacks emits false
    expect(changes).toEqual([false]);

    // Simulate gamepad appearing mid-session without window event
    const pad = {
      id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false })),
      timestamp: 300,
    };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    input.poll();
    expect(changes).toEqual([false, true]);

    // Simulate gamepad disconnecting mid-session
    vi.stubGlobal('navigator', { getGamepads: () => [null] });
    input.pollMenuNavigation();
    expect(changes).toEqual([false, true, false]);

    // Verify 90deg clockwise CSS landscape rotation maps physical screen coordinates cleanly
    input.setCssLandscapeRotated(true);
    const listeners: Record<string, (e: unknown) => void> = {};
    const fakeZone = {
      addEventListener: (ev: string, fn: (e: unknown) => void) => {
        listeners[ev] = fn;
      },
      getBoundingClientRect: () => ({ left: 100, top: 200, width: 100, height: 100 }),
    } as unknown as HTMLElement;

    input.bindVirtualJoystick(fakeZone);
    // Center is (150, 250). Dragging physically down (+40 on Y) maps to moving right (+moveX)
    listeners['pointerdown']({ pointerId: 1, clientX: 150, clientY: 290, preventDefault: () => {} });
    const rightInRotated = input.poll();
    expect(rightInRotated.moveX).toBeGreaterThan(0.7);
    expect(rightInRotated.right).toBe(true);

    // Dragging physically right (+40 on X) maps to jumping (up = -Y)
    listeners['pointermove']({ pointerId: 1, clientX: 190, clientY: 250, preventDefault: () => {} });
    const jumpInRotated = input.poll();
    expect(jumpInRotated.jump).toBe(true);

    vi.unstubAllGlobals();
  });

  it('reads dominant analog stick axis and non-standard HID hat switch accurately', () => {
    const input = new InputManager(DEFAULT_SETTINGS.keyBindings, DEFAULT_SETTINGS.gamepadBindings);
    const buttons = Array.from({ length: 12 }, () => ({ pressed: false, value: 0, touched: false }));

    // Non-standard HID controller with hat switch on axes[9]
    const axes = [0, 0, 0, 0, 0, 0, 0, 0, 0, -1.0]; // -1.0 = D-Pad Up
    const rawPad = {
      id: 'Sony DualShock 4',
      index: 0,
      connected: true,
      mapping: '',
      axes,
      buttons,
      timestamp: 400,
    };
    vi.stubGlobal('navigator', { getGamepads: () => [rawPad] });

    const combatUp = input.poll();
    expect(combatUp.justJump).toBe(true);
    expect(combatUp.jump).toBe(true);

    axes[9] = 0.714; // +0.714 = D-Pad Left
    const menuLeft = input.pollMenuNavigation();
    expect(menuLeft.left).toBe(true);
    expect(menuLeft.up).toBe(false);

    // Neutral hat (3.2857) + diagonal stick favoring horizontal (+0.90 X, -0.55 Y) -> right wins cleanly
    axes[9] = 3.2857;
    axes[0] = 0.9;
    axes[1] = -0.55;
    const menuRight = input.pollMenuNavigation();
    expect(menuRight.right).toBe(true);
    expect(menuRight.up).toBe(false);

    vi.unstubAllGlobals();
  });
});

describe('SaveSystem & GameModesManager — Tournament, Story, Survival Persistence', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('migrates v3 PlayStation defaults and rejects malformed saved bindings', () => {
    localStorage.setItem('anime_clash_save_v3', JSON.stringify({
      schemaVersion: 3,
      unlockedFighters: ['kaito', 'unknown_fighter'],
      settings: {
        keyBindings: { left: '', right: 'd' },
        gamepadBindings: { guard: 4, special: 1, jump: 99 },
      },
    }));
    const save = new SaveSystem();
    expect(save.getData().schemaVersion).toBe(4);
    expect(save.getData().unlockedFighters).not.toContain('unknown_fighter');
    expect(save.getData().settings.keyBindings.left).toBe('a');
    expect(save.getData().settings.gamepadBindings.guard).toBe(1);
    expect(save.getData().settings.gamepadBindings.special).toBe(4);
    expect(save.getData().settings.gamepadBindings.jump).toBe(0);
    expect(localStorage.getItem(SAVE_STORAGE_KEY)).not.toBeNull();
  });

  it('persists active tournament bracket & stage across reloads and unlocks rewards', () => {
    const save1 = new SaveSystem();
    const modes1 = new GameModesManager(save1);

    const bracket = modes1.buildTournamentBracket('kaito');
    const rosterCount = getFighterCount();
    const expectedRounds = Math.ceil(Math.log2(rosterCount));
    const expectedFirstRoundSlots = 2 ** (expectedRounds - 1);
    const expectedFirstRoundMatches = Math.max(1, rosterCount - expectedFirstRoundSlots);
    expect(bracket.length).toBe(expectedRounds);
    expect(bracket[0].roundName).toBe('Tour préliminaire');
    expect(bracket[1].roundName).toBe('32èmes de finale');
    expect(bracket.at(-1)?.roundName).toBe('Grande Finale');
    expect(modes1.tournamentBracket?.rounds[0]).toHaveLength(expectedFirstRoundSlots);
    expect(modes1.tournamentBracket?.rounds[0].filter((slot) => slot.p1Id === slot.p2Id && slot.winnerId === slot.p1Id)).toHaveLength(rosterCount - expectedFirstRoundMatches * 2);
    expect(modes1.tournamentActiveFighter).toBe('kaito');

    // Win match 0
    const res1 = modes1.advanceTournamentWin();
    expect(res1.completed).toBe(false);
    expect(res1.unlocked).toBeTruthy();

    // Simulate page reload into a new SaveSystem + GameModesManager
    const save2 = new SaveSystem();
    const modes2 = new GameModesManager(save2);

    expect(modes2.tournamentActiveFighter).toBe('kaito');
    expect(modes2.tournamentIndex).toBe(1);
    expect(modes2.tournamentRoster.length).toBe(expectedRounds);
    expect(save2.isFighterUnlocked(res1.unlocked!)).toBe(true);

    // Finish every remaining player round; the bracket scales with the live roster size.
    while (modes2.tournamentIndex < expectedRounds - 1) modes2.advanceTournamentWin();
    const finalRes = modes2.advanceTournamentWin();
    expect(finalRes.completed).toBe(true);
    expect(save2.getData().tournamentWins).toBe(1);
    expect(save2.getData().tournamentActiveFighter).toBeNull();
  });

  it('tracks Survival best streak and unlocks the complete roster cleanly', () => {
    const save = new SaveSystem();
    const modes = new GameModesManager(save);

    const next = modes.nextSurvivalOpponent('kaito');
    expect(next.opponentId).not.toBe('kaito');
    expect(modes.recordSurvivalWin(0.5)).toBe(true);
    expect(save.getData().survivalBestStreak).toBe(1);

    save.unlockAllFighters();
    expect(save.getData().unlockedFighters.length).toBe(getFighterCount());
  });
});

describe('VFXSystem Pooling & AudioEngine State', () => {
  it('reuses pooled VFX meshes without unbounded material allocation', () => {
    const scene = new THREE.Scene();
    const vfx = new VFXSystem(scene);
    const initialStats = vfx.getPoolStats();

    vfx.spawnHitSparks(0, 0, 0xff0000, 10, 5);
    vfx.spawnBeam(0, 0, 1, 5, 0x38bdf8);
    expect(vfx.getPoolStats().particlesActive).toBe(10);

    // Advance past lifetimes to recycle back to pool
    for (let i = 0; i < 60; i++) {
      vfx.update(1 / 60);
    }
    expect(vfx.getPoolStats().particlesActive).toBe(0);

    // Re-spawning reuses pre-allocated slots without growing pool
    vfx.spawnHitSparks(1, 1, 0x00ff00, 10, 5);
    expect(vfx.getPoolStats().particlesTotal).toBe(initialStats.particlesTotal);
    vfx.dispose();
  });

  it('clamps AudioEngine volumes and handles weapon SFX safely in headless mode', () => {
    const audio = new AudioEngine();
    audio.setVolumes(1.5, -0.2, 0.6);
    expect(audio.getVolumes()).toEqual({ master: 1, music: 0, sfx: 0.6, muted: false });

    audio.setMuted(true);
    expect(audio.getVolumes().muted).toBe(true);

    // Safe no-op calls in headless Node
    expect(() => {
      audio.playWeaponSfx('blade', true);
      audio.playWeaponSfx('fist', false);
      audio.playWeaponSfx('heavy', true);
      audio.playWeaponSfx('wind', false);
      audio.playSfx('transform');
      audio.playSfx('guard_break');
      audio.setMusicPaused(true);
      audio.stopMusic();
    }).not.toThrow();
  });
});
