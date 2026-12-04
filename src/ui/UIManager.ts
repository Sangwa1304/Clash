import { SpritesheetBank } from '../animations/spritesheetGenerator';
import { AudioEngine } from '../audio/AudioEngine';
import { FIGHTER_BY_ID } from '../characters/fighter-roster';
import { UNIVERSE_GROUPS, mapUniverseToGroup } from '../characters/registry';
import { FIGHTERS, characterRegistry, getFighterById } from '../characters/roster';
import { ControllerStatus, InputManager, MenuNavInput } from '../controls/InputManager';
import { QualityManager } from '../core/QualityManager';
import { SaveSystem } from '../core/SaveSystem';
import {
  AIDifficulty,
  FighterComboDefinition,
  FighterConfig,
  FighterId,
  FighterRuntimeSnapshot,
  GamepadBindings,
  GameMode,
  InputAction,
  KeyBindings,
  QualityPreset,
  ScreenId,
  StageId,
  UniverseGroupId,
} from '../core/types';
import { STAGES, getStageById } from '../stages/stages';
import { OnlineClient } from '../multiplayer/OnlineClient';
import { RoomState, RoomVisibility } from '../multiplayer/protocol';
import { GameModesManager } from '../tournament/GameModes';

export interface UIActions {
  onStartCombat: (opts: {
    p1: FighterId;
    p2: FighterId;
    stage: StageId;
    mode: GameMode;
  }) => void;
  onPauseToggle: (paused: boolean) => void;
  onRematch: () => void;
  onExitCombat: () => void;
  onTrainingDummyChange: (mode: 'stand' | 'guard' | 'ai') => void;
  onTrainingReset: () => void;
  onHitboxToggle: (enabled: boolean) => void;
  onQualityChange: () => void;
}

const KEY_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'left', label: 'Gauche' },
  { key: 'right', label: 'Droite' },
  { key: 'jump', label: 'Saut' },
  { key: 'crouch', label: 'Accroupi' },
  { key: 'light', label: 'Attaque légère' },
  { key: 'heavy', label: 'Attaque lourde' },
  { key: 'special', label: 'Spéciale' },
  { key: 'ultimate', label: 'Ultime' },
  { key: 'guard', label: 'Garde' },
  { key: 'throw', label: 'Projection' },
  { key: 'transform', label: 'Transformation' },
  { key: 'pause', label: 'Pause' },
];

const GP_LABELS: Array<{ key: keyof GamepadBindings; label: string }> = [
  { key: 'jump', label: 'Saut (Croix)' },
  { key: 'light', label: 'Léger (Carré)' },
  { key: 'heavy', label: 'Lourd (Triangle)' },
  { key: 'special', label: 'Spéciale (Rond)' },
  { key: 'ultimate', label: 'Ultime (R2)' },
  { key: 'guard', label: 'Garde (L1)' },
  { key: 'throw', label: 'Projection (R1)' },
  { key: 'transform', label: 'Transformation (L2)' },
  { key: 'pause', label: 'Pause (Options)' },
];

type SettingsTab = 'general' | 'keyboard' | 'gamepad' | 'system';

export class UIManager {
  private readonly root: HTMLElement;
  private readonly save: SaveSystem;
  private readonly bank: SpritesheetBank;
  private readonly audio: AudioEngine;
  private readonly input: InputManager;
  private readonly modes: GameModesManager;
  private readonly quality: QualityManager;
  private readonly online: OnlineClient;
  private readonly actions: UIActions;

  private currentScreen: ScreenId = 'title';
  private pendingMode: GameMode = 'quick';
  private selectedP1: FighterId = 'kaito';
  private selectedP2: FighterId = 'ryuzen';
  private activeCombatP1Id: FighterId = 'kaito';
  private activeCombatP2Id: FighterId = 'ryuzen';
  private activeLocalHeroId: FighterId = 'kaito';
  private onlineModeActive = false;
  private pickingOnlineFighter = false;
  private onlineCodeInput = '';
  private onlineCreateForm: {
    roomName: string;
    stageId: StageId;
    roundsToWin: number;
    roundTime: number;
    visibility: RoomVisibility;
  } = {
    roomName: '',
    stageId: 'ninja_temple',
    roundsToWin: 2,
    roundTime: 99,
    visibility: 'public',
  };
  private charUniverseFilter: UniverseGroupId = 'all';
  private charSelectSlot: 'p1' | 'p2' = 'p1';
  private selectedStage: StageId = 'ninja_temple';
  private paused = false;
  private p1TrailHp = 100;
  private p2TrailHp = 100;
  private settingsTab: SettingsTab = 'general';
  private creditsTab: 'controls' | 'about' = 'controls';
  private focusedEl: HTMLElement | null = null;
  private lastFocusKey: string | null = null;
  private gpNavActive = false;
  private cssRotated90 = false;
  private controllerStatus: ControllerStatus = {
    connected: false,
    name: 'Aucune manette',
    isDualSenseOrDS4: false,
    hasVibration: false,
  };

  // DOM refs for fast combat updates
  public viewportMount!: HTMLElement;
  private hudRefs!: {
    p1Name: HTMLElement;
    p2Name: HTMLElement;
    p1Avatar: HTMLImageElement;
    p2Avatar: HTMLImageElement;
    p1Hp: HTMLElement;
    p1Trail: HTMLElement;
    p2Hp: HTMLElement;
    p2Trail: HTMLElement;
    p1Energy: HTMLElement;
    p1ResourceLabel: HTMLElement;
    p1ResourceDetail: HTMLElement;
    p1Ult: HTMLElement;
    p1Guard: HTMLElement;
    p2Energy: HTMLElement;
    p2ResourceLabel: HTMLElement;
    p2ResourceDetail: HTMLElement;
    p2Ult: HTMLElement;
    p2Guard: HTMLElement;
    p1Rounds: HTMLElement;
    p2Rounds: HTMLElement;
    timer: HTMLElement;
    roundLabel: HTMLElement;
    p1Combo: HTMLElement;
    p2Combo: HTMLElement;
    announceTitle: HTMLElement;
    announceSub: HTMLElement;
    damageLayer: HTMLElement;
    trainingBar: HTMLElement;
    touchDeck: HTMLElement;
    joyKnob: HTMLElement;
    pauseBackdrop: HTMLElement;
    pauseHeroInfo: HTMLElement;
    resultBackdrop: HTMLElement;
    resultTitle: HTMLElement;
    resultSub: HTMLElement;
    resultNextBtn: HTMLButtonElement;
    toast: HTMLElement;
  };

  constructor(
    root: HTMLElement,
    save: SaveSystem,
    bank: SpritesheetBank,
    audio: AudioEngine,
    input: InputManager,
    modes: GameModesManager,
    quality: QualityManager,
    online: OnlineClient,
    actions: UIActions
  ) {
    this.root = root;
    this.save = save;
    this.bank = bank;
    this.audio = audio;
    this.input = input;
    this.modes = modes;
    this.quality = quality;
    this.online = online;
    this.actions = actions;
    this.online.playerName = save.getSettings().onlinePlayerName || 'Shinobi';

    this.buildShell();
    this.applyPortraitFrame();
    this.setupAndroidImmersiveLock();
    this.showScreen('title');

    // Clear gamepad visual ring when user switches to mouse/touch
    this.root.addEventListener(
      'pointerdown',
      () => {
        if (this.gpNavActive) {
          this.gpNavActive = false;
          this.clearGpFocus();
        }
      },
      { passive: true }
    );

    this.input.setCallbacks({
      onJoyVisual: (dx, dy, active) => {
        if (!this.hudRefs?.joyKnob) return;
        this.hudRefs.joyKnob.style.transform = `translate(${dx}px, ${dy}px) scale(${active ? 1.08 : 1})`;
      },
      onControllerChange: (status) => {
        const wasConnected = this.controllerStatus.connected;
        this.controllerStatus = status;
        this.updateTouchDeckVisibility();
        if (status.connected) {
          this.showToast(`${status.name} connectée${status.hasVibration ? ' · Vibration active' : ''}`);
          this.gpNavActive = true;
          this.ensureInitialGpFocus();
        } else if (wasConnected) {
          this.showToast('Manette déconnectée');
        }
        if (this.currentScreen !== 'combat') {
          this.renderCurrentScreen();
        }
      },
      onRumbleVisual: () => {
        this.viewportMount?.animate(
          [{ filter: 'brightness(1.12)' }, { filter: 'brightness(1)' }],
          { duration: 90 }
        );
      },
    });
  }

  private getCombatIconSvg(action: InputAction | 'pause'): string {
    switch (action) {
      case 'light':
        // Swift punch / jab impact icon
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13h7"/><path d="M7 9h5"/><path d="M12 7h4a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><path d="M19 6l2-2"/><path d="M20 12h2"/></svg>`;
      case 'heavy':
        // Bold katana cleave + impact burst
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 4L8 15"/><path d="M6 13l5 5"/><path d="M4 20l3-3"/><path d="M14 4l6 6"/><path d="M12 18l3 2 1-3"/></svg>`;
      case 'special':
        // Chakra / ki energy wave sphere
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.35"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><path d="M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/></svg>`;
      case 'ultimate':
        // Supernova ultimate star burst
        return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.5l2.7 6.8 7.3.7-5.6 4.7 1.8 7.1L12 17l-6.2 3.8 1.8-7.1L2 9l7.3-.7L12 1.5z"/></svg>`;
      case 'jump':
        // Double upward leap arrows
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 12l6-6 6 6"/><path d="M6 19l6-6 6 6"/></svg>`;
      case 'guard':
        // Shinobi defensive shield
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3Z" fill="currentColor" fill-opacity="0.22"/><path d="M12 7v9"/></svg>`;
      case 'throw':
        // Grappling toss curved dual arrows
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15c1-5 5-8 10-8h4"/><path d="M15 4l3 3-3 3"/><path d="M20 13c-1 4-4 6-8 6H7"/><path d="M9 16l-3 3 3 3"/></svg>`;
      case 'transform':
        // Rising awakening flame / aura
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2c2 3.5 5 5.8 5 10a5 5 0 1 1-10 0c0-2.2 1-4.3 2.5-6 0 2 1.2 3 2.2 3.5C11 7 11.4 4.4 12 2Z" fill="currentColor" fill-opacity="0.3"/><path d="M4 18l2-2M20 18l-2-2"/></svg>`;
      case 'pause':
      default:
        return `<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
    }
  }

  private setupAndroidImmersiveLock(): void {
    if (this.quality.isMobileDevice) {
      this.root.classList.add('mobile-locked');
      const onceHandler = () => {
        this.requestImmersiveLandscape();
        document.removeEventListener('pointerdown', onceHandler);
      };
      document.addEventListener('pointerdown', onceHandler, { passive: true });
    }
  }

  public requestImmersiveLandscape(): void {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
        .catch(() => {
          document.documentElement.requestFullscreen?.().catch(() => {});
        });
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    orientation
      ?.lock?.('landscape')
      .catch(() => orientation?.lock?.('landscape-primary').catch(() => {}));
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div id="screen-title" class="screen title-screen"></div>
      <div id="screen-menu" class="screen"></div>
      <div id="screen-character_select" class="screen"></div>
      <div id="screen-stage_select" class="screen"></div>
      <div id="screen-tournament" class="screen"></div>
      <div id="screen-story" class="screen"></div>
      <div id="screen-training" class="screen"></div>
      <div id="screen-online" class="screen"></div>
      <div id="screen-settings" class="screen"></div>
      <div id="screen-credits" class="screen"></div>
      <div id="screen-combat" class="screen combat-screen">
        <div class="arena-viewport" id="arena-viewport">
          <div class="combat-hud">
            <div class="hud-top-row">
              <div class="fighter-hud left">
                <div class="fighter-hud-head">
                  <img id="hud-p1-avatar" class="hud-avatar" alt="P1" />
                  <div>
                    <div id="hud-p1-name" class="hud-name">KAITO</div>
                    <div id="hud-p1-rounds" class="rounds-dots"></div>
                  </div>
                </div>
                <div class="hp-bar-outer">
                  <div id="hud-p1-trail" class="hp-bar-trail" style="width:100%"></div>
                  <div id="hud-p1-hp" class="hp-bar-fill" style="width:100%"></div>
                </div>
                <div class="sub-meters">
                  <div class="meter-column resource-meter-column"><span id="hud-p1-resource-label" class="meter-caption">ÉNERGIE</span><div class="meter-box"><div id="hud-p1-energy" class="meter-energy" style="width:25%"></div></div><span id="hud-p1-resource-detail" class="resource-detail" aria-live="polite"></span></div>
                  <div class="meter-column"><span class="meter-caption">ULTIME</span><div class="meter-box"><div id="hud-p1-ult" class="meter-ult" style="width:0%"></div></div></div>
                  <div class="meter-column meter-box-guard"><span class="meter-caption">GARDE</span><div class="meter-box"><div id="hud-p1-guard" class="meter-guard" style="width:100%"></div></div></div>
                </div>
              </div>

              <div class="hud-center">
                <div class="hud-center-row">
                  <div id="hud-timer" class="hud-timer tabular">99</div>
                  <button id="hud-pause-btn" class="btn btn-sm hud-pause-btn" type="button" aria-label="Pause">${this.getCombatIconSvg('pause')}</button>
                </div>
                <div id="hud-round-label" class="hud-round-label">ROUND 1</div>
              </div>

              <div class="fighter-hud right">
                <div class="fighter-hud-head">
                  <img id="hud-p2-avatar" class="hud-avatar" alt="P2" />
                  <div>
                    <div id="hud-p2-name" class="hud-name">RYUZEN</div>
                    <div id="hud-p2-rounds" class="rounds-dots"></div>
                  </div>
                </div>
                <div class="hp-bar-outer">
                  <div id="hud-p2-trail" class="hp-bar-trail" style="width:100%"></div>
                  <div id="hud-p2-hp" class="hp-bar-fill" style="width:100%"></div>
                </div>
                <div class="sub-meters">
                  <div class="meter-column resource-meter-column"><span id="hud-p2-resource-label" class="meter-caption">ÉNERGIE</span><div class="meter-box"><div id="hud-p2-energy" class="meter-energy" style="width:25%"></div></div><span id="hud-p2-resource-detail" class="resource-detail" aria-live="polite"></span></div>
                  <div class="meter-column"><span class="meter-caption">ULTIME</span><div class="meter-box"><div id="hud-p2-ult" class="meter-ult" style="width:0%"></div></div></div>
                  <div class="meter-column meter-box-guard"><span class="meter-caption">GARDE</span><div class="meter-box"><div id="hud-p2-guard" class="meter-guard" style="width:100%"></div></div></div>
                </div>
              </div>
            </div>
          </div>

          <div id="hud-p1-combo" class="combo-banner left"></div>
          <div id="hud-p2-combo" class="combo-banner right"></div>
          <div class="center-announcement">
            <h2 id="hud-announce-title"></h2>
            <p id="hud-announce-sub"></p>
          </div>
          <div id="hud-damage-layer" class="damage-layer"></div>

          <div id="training-bar" class="training-bar" style="display:none">
            <button id="tr-dummy-btn" class="btn btn-sm" type="button">Mannequin : Immobile</button>
            <button id="tr-hitbox-btn" class="btn btn-sm" type="button">Hitboxes : Off</button>
            <button id="tr-reset-btn" class="btn btn-sm" type="button">Réinitialiser</button>
          </div>

          <div id="combat-pause-modal" class="combat-modal-backdrop">
            <div class="combat-modal pause-modal">
              <div class="pause-modal-head">
                <h2>PAUSE</h2>
                <span class="pause-modal-sub">Fiche combattant · Attaques & Combinaisons</span>
              </div>
              <div id="pause-hero-info" class="pause-scroll"></div>
              <div class="pause-actions">
                <button id="pause-resume-btn" class="btn btn-primary" type="button">Reprendre</button>
                <button id="pause-restart-btn" class="btn" type="button">Recommencer</button>
                <button id="pause-quit-btn" class="btn btn-ghost" type="button">Menu</button>
              </div>
            </div>
          </div>

          <div id="combat-result-modal" class="combat-modal-backdrop">
            <div class="combat-modal">
              <h2 id="result-title">VICTOIRE</h2>
              <p id="result-sub" style="color:var(--text-muted);margin:0"></p>
              <button id="result-next-btn" class="btn btn-primary" type="button">Continuer</button>
              <button id="result-rematch-btn" class="btn" type="button">Rejouer</button>
              <button id="result-menu-btn" class="btn btn-ghost" type="button">Menu Principal</button>
            </div>
          </div>
        </div>

        <div id="touch-deck" class="touch-deck">
          <div id="virtual-joystick" class="joystick-zone" aria-label="Joystick de déplacement">
            <svg class="joystick-hints" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
              <path d="M44 12l6-6 6 6M44 88l6 6 6-6M12 44l-6 6 6 6M88 44l6 6-6 6"/>
            </svg>
            <div id="joystick-knob" class="joystick-knob"></div>
          </div>
          <div class="touch-actions-grid" aria-label="Commandes universelles de combat">
            <button class="touch-btn btn-light" data-touch="light" type="button" aria-label="Attaque légère" title="Attaque légère">${this.getCombatIconSvg('light')}</button>
            <button class="touch-btn btn-heavy" data-touch="heavy" type="button" aria-label="Attaque lourde" title="Attaque lourde">${this.getCombatIconSvg('heavy')}</button>
            <button class="touch-btn btn-spec" data-touch="special" type="button" aria-label="Attaque spéciale" title="Attaque spéciale">${this.getCombatIconSvg('special')}</button>
            <button class="touch-btn btn-ult" data-touch="ultimate" type="button" aria-label="Attaque ultime" title="Attaque ultime">${this.getCombatIconSvg('ultimate')}</button>
            <button class="touch-btn btn-guard" data-touch="guard" type="button" aria-label="Garde" title="Garde">${this.getCombatIconSvg('guard')}</button>
            <button class="touch-btn btn-jump" data-touch="jump" type="button" aria-label="Saut" title="Saut">${this.getCombatIconSvg('jump')}</button>
          </div>
        </div>
      </div>
      <div id="controller-toast" class="controller-toast"></div>
    `;

    this.viewportMount = this.root.querySelector('#arena-viewport')!;
    this.hudRefs = {
      p1Name: this.root.querySelector('#hud-p1-name')!,
      p2Name: this.root.querySelector('#hud-p2-name')!,
      p1Avatar: this.root.querySelector('#hud-p1-avatar')!,
      p2Avatar: this.root.querySelector('#hud-p2-avatar')!,
      p1Hp: this.root.querySelector('#hud-p1-hp')!,
      p1Trail: this.root.querySelector('#hud-p1-trail')!,
      p2Hp: this.root.querySelector('#hud-p2-hp')!,
      p2Trail: this.root.querySelector('#hud-p2-trail')!,
      p1Energy: this.root.querySelector('#hud-p1-energy')!,
      p1ResourceLabel: this.root.querySelector('#hud-p1-resource-label')!,
      p1ResourceDetail: this.root.querySelector('#hud-p1-resource-detail')!,
      p1Ult: this.root.querySelector('#hud-p1-ult')!,
      p1Guard: this.root.querySelector('#hud-p1-guard')!,
      p2Energy: this.root.querySelector('#hud-p2-energy')!,
      p2ResourceLabel: this.root.querySelector('#hud-p2-resource-label')!,
      p2ResourceDetail: this.root.querySelector('#hud-p2-resource-detail')!,
      p2Ult: this.root.querySelector('#hud-p2-ult')!,
      p2Guard: this.root.querySelector('#hud-p2-guard')!,
      p1Rounds: this.root.querySelector('#hud-p1-rounds')!,
      p2Rounds: this.root.querySelector('#hud-p2-rounds')!,
      timer: this.root.querySelector('#hud-timer')!,
      roundLabel: this.root.querySelector('#hud-round-label')!,
      p1Combo: this.root.querySelector('#hud-p1-combo')!,
      p2Combo: this.root.querySelector('#hud-p2-combo')!,
      announceTitle: this.root.querySelector('#hud-announce-title')!,
      announceSub: this.root.querySelector('#hud-announce-sub')!,
      damageLayer: this.root.querySelector('#hud-damage-layer')!,
      trainingBar: this.root.querySelector('#training-bar')!,
      touchDeck: this.root.querySelector('#touch-deck')!,
      joyKnob: this.root.querySelector('#joystick-knob')!,
      pauseBackdrop: this.root.querySelector('#combat-pause-modal')!,
      pauseHeroInfo: this.root.querySelector('#pause-hero-info')!,
      resultBackdrop: this.root.querySelector('#combat-result-modal')!,
      resultTitle: this.root.querySelector('#result-title')!,
      resultSub: this.root.querySelector('#result-sub')!,
      resultNextBtn: this.root.querySelector('#result-next-btn')!,
      toast: this.root.querySelector('#controller-toast')!,
    };

    // Bind virtual joystick & four normalized PlayStation-style multi-touch buttons
    this.input.bindVirtualJoystick(this.root.querySelector('#virtual-joystick')!);
    this.root.querySelectorAll<HTMLElement>('[data-touch]').forEach((btn) => {
      const action = btn.dataset.touch as InputAction;
      this.input.bindTouchButton(btn, action);
    });

    this.root.querySelector('#hud-pause-btn')?.addEventListener('click', () => {
      this.togglePause();
    });
    this.root.querySelector('#pause-resume-btn')?.addEventListener('click', () => {
      this.togglePause(false);
    });
    this.root.querySelector('#pause-restart-btn')?.addEventListener('click', () => {
      if (this.onlineModeActive) return;
      this.togglePause(false);
      this.actions.onRematch();
    });
    this.root.querySelector('#pause-quit-btn')?.addEventListener('click', () => {
      this.togglePause(false);
      if (this.onlineModeActive) {
        this.online.forfeitMatch();
        this.onlineModeActive = false;
        this.actions.onExitCombat();
        this.showScreen('online');
      } else {
        this.actions.onExitCombat();
        this.showScreen('menu');
      }
    });

    this.root.querySelector('#result-rematch-btn')?.addEventListener('click', () => {
      this.hudRefs.resultBackdrop.classList.remove('open');
      if (this.onlineModeActive) {
        this.online.requestRematch();
        this.onlineModeActive = false;
        this.actions.onExitCombat();
        this.showScreen('online');
      } else {
        this.actions.onRematch();
      }
    });
    this.root.querySelector('#result-menu-btn')?.addEventListener('click', () => {
      this.hudRefs.resultBackdrop.classList.remove('open');
      const wasOnline = this.onlineModeActive;
      this.onlineModeActive = false;
      this.actions.onExitCombat();
      this.showScreen(wasOnline ? 'online' : 'menu');
    });

    // Training toolbar bindings
    let dummyModes: Array<'stand' | 'guard' | 'ai'> = ['stand', 'guard', 'ai'];
    let dummyIdx = 0;
    const dummyBtn = this.root.querySelector('#tr-dummy-btn')!;
    dummyBtn.addEventListener('click', () => {
      dummyIdx = (dummyIdx + 1) % dummyModes.length;
      const m = dummyModes[dummyIdx];
      const labels = { stand: 'Immobile', guard: 'Garde Auto', ai: 'IA Active' };
      dummyBtn.textContent = `Mannequin : ${labels[m]}`;
      this.actions.onTrainingDummyChange(m);
    });

    const hitboxBtn = this.root.querySelector('#tr-hitbox-btn')!;
    hitboxBtn.addEventListener('click', () => {
      const next = !this.save.getSettings().showHitboxes;
      this.save.updateSettings({ showHitboxes: next });
      hitboxBtn.textContent = `Hitboxes : ${next ? 'On' : 'Off'}`;
      this.actions.onHitboxToggle(next);
    });

    this.root.querySelector('#tr-reset-btn')?.addEventListener('click', () => {
      this.actions.onTrainingReset();
    });
  }

  public showToast(msg: string): void {
    if (!this.hudRefs?.toast) return;
    this.hudRefs.toast.textContent = msg;
    this.hudRefs.toast.classList.add('show');
    window.setTimeout(() => {
      this.hudRefs.toast.classList.remove('show');
    }, 2600);
  }

  public applyPortraitFrame(): void {
    const s = this.save.getSettings();
    const isPortraitDesktopPreview = !this.quality.isMobileDevice && s.portraitPreview;
    this.root.classList.toggle('portrait-frame', isPortraitDesktopPreview);
    this.root.classList.toggle('mobile-locked', this.quality.isMobileDevice);
    const isCssRotated =
      this.quality.isMobileDevice &&
      window.innerHeight > window.innerWidth &&
      (window.matchMedia?.('(pointer: coarse)').matches ?? true);
    this.cssRotated90 = isCssRotated;
    this.input.setCssLandscapeRotated(isCssRotated);
    this.updateTouchDeckVisibility();
  }

  private isRootCssRotated90(): boolean {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const tr = window.getComputedStyle(this.root).transform;
      if (tr && tr !== 'none') {
        const m = tr.match(/matrix\(([^)]+)\)/);
        if (m) {
          const parts = m[1].split(',').map((v) => Number(v.trim()));
          // rotate(90deg) -> matrix(0, 1, -1, 0, tx, ty)
          if (parts.length >= 4 && Math.abs(parts[0]) < 0.25 && parts[1] > 0.5 && parts[2] < -0.5) {
            return true;
          }
          return false;
        }
      }
    }
    return this.cssRotated90;
  }

  public updateTouchDeckVisibility(): void {
    if (!this.hudRefs?.touchDeck) return;
    const s = this.save.getSettings();
    // Hide on-screen touch controls whenever a physical controller is connected
    const hideForGamepad = this.controllerStatus.connected;
    const isPortrait =
      !this.quality.isMobileDevice && (s.portraitPreview || window.innerHeight > window.innerWidth);
    const isTouchCapable =
      !hideForGamepad &&
      (s.forceTouchControls ||
        s.portraitPreview ||
        this.quality.isMobileDevice ||
        navigator.maxTouchPoints > 0 ||
        isPortrait);

    this.hudRefs.touchDeck.classList.toggle('visible', isTouchCapable);
    // Keep touch deck floating transparently over bottom corners in horizontal landscape
    this.hudRefs.touchDeck.classList.toggle('overlay-mode', isTouchCapable && !isPortrait);
  }

  public showScreen(id: ScreenId): void {
    this.currentScreen = id;
    this.focusedEl = null;
    this.lastFocusKey = null;
    this.root.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    const target = this.root.querySelector(`#screen-${id}`);
    target?.classList.add('active');

    if (id === 'online') {
      this.online.connect();
      this.online.refreshRooms();
    }

    if (id !== 'combat') {
      this.audio.playMusic('menu');
      this.renderCurrentScreen();
      if (this.controllerStatus.connected || this.gpNavActive) {
        this.ensureInitialGpFocus();
      }
    } else {
      this.clearGpFocus();
      this.updateTouchDeckVisibility();
    }
  }

  public getCurrentScreen(): ScreenId {
    return this.currentScreen;
  }

  public refreshOnlineScreen(): void {
    if (this.currentScreen !== 'online') return;
    const screen = this.root.querySelector('#screen-online');
    const activeEl = document.activeElement as HTMLElement | null;
    const isTypingInLobby =
      !this.online.currentRoom &&
      activeEl instanceof HTMLInputElement &&
      activeEl.type === 'text' &&
      screen?.contains(activeEl);

    if (isTypingInLobby) {
      this.patchOnlineLobbyDynamicSections();
      return;
    }
    this.renderOnlineScreen();
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderCurrentScreen(): void {
    switch (this.currentScreen) {
      case 'title':
        this.renderTitleScreen();
        break;
      case 'menu':
        this.renderMainMenu();
        break;
      case 'character_select':
        this.renderCharacterSelect();
        break;
      case 'stage_select':
        this.renderStageSelect();
        break;
      case 'tournament':
        this.renderTournamentScreen();
        break;
      case 'story':
        this.renderStoryScreen();
        break;
      case 'training':
        this.renderTrainingScreen();
        break;
      case 'online':
        this.renderOnlineScreen();
        break;
      case 'settings':
        this.renderSettingsScreen();
        break;
      case 'credits':
        this.renderCreditsScreen();
        break;
    }
  }

  private topbarHtml(title: string, backTo: ScreenId = 'menu'): string {
    return `
      <header class="topbar">
        <div class="brand-mark"><span>ANIME</span> CLASH</div>
        <div class="topbar-meta">${title}</div>
        <button class="btn btn-sm" data-nav="${backTo}" type="button">Retour</button>
      </header>
    `;
  }

  private controllerHintHtml(hasTabs = false): string {
    if (!this.controllerStatus.connected) return '';
    return `
      <footer class="gp-hint-bar">
        <span><strong>Stick / Croix</strong> Naviguer</span>
        <span><strong>Croix (✕)</strong> Valider / Modifier</span>
        <span><strong>Rond (○)</strong> Retour</span>
        ${hasTabs ? '<span><strong>L1 / R1</strong> Changer d’onglet</span>' : ''}
        <span><strong>Options</strong> Action rapide</span>
      </footer>
    `;
  }

  private wireNavButtons(container: Element): void {
    container.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        this.audio.playSfx('ui_confirm');
        this.showScreen(el.dataset.nav as ScreenId);
      });
    });
  }

  private renderTitleScreen(): void {
    const el = this.root.querySelector('#screen-title')!;
    const totalFighters = characterRegistry.count();
    const portraits = FIGHTERS.slice(0, 8)
      .map(
        (f) =>
          `<div class="title-portrait-card" title="${f.name}"><img src="${this.bank.getPortraitUrl(f)}" alt="${f.name}" /></div>`
      )
      .join('');

    el.innerHTML = `
      <div class="topbar" style="background:transparent;border:0">
        <div class="brand-mark"><span>ANIME</span> CLASH</div>
        <div class="topbar-meta">Édition Shinobi · Android / Windows / DualShock</div>
        <button id="btn-fullscreen" class="btn btn-sm btn-ghost" type="button">Plein écran</button>
      </div>
      <div class="title-hero">
        <h1 class="title-logo"><span>ANIME</span><br>CLASH</h1>
        <p class="title-sub">Jeu de combat 2D Chibi Action avec ${totalFighters} combattants jouables, 6 arènes en parallaxe et attaques ultimes cinématiques.</p>
        <div class="title-showcase">${portraits}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px">
          <button id="title-start-btn" class="btn btn-primary" type="button">Entrer dans l’arène</button>
        </div>
      </div>
      <div style="text-align:center;font-size:12px;color:var(--text-muted)">
        Clavier (A/D/W/S + J/K/U/L/I/E/Q) · Tactile Paysage · Sony DualShock / DualSense
      </div>
      ${this.controllerHintHtml()}
    `;

    el.querySelector('#title-start-btn')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_confirm');
      if (this.quality.isMobileDevice) {
        this.requestImmersiveLandscape();
      }
      this.showScreen('menu');
    });

    el.querySelector('#btn-fullscreen')?.addEventListener('click', () => {
      this.audio.unlock();
      if (!document.fullscreenElement) {
        this.requestImmersiveLandscape();
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderMainMenu(): void {
    const el = this.root.querySelector('#screen-menu')!;
    const data = this.save.getData();
    const gp = this.controllerStatus;
    const totalFighters = characterRegistry.count();

    el.innerHTML = `
      ${this.topbarHtml('Menu Principal', 'title')}
      <div class="menu-body">
        <nav class="menu-nav">
          <button id="go-quick" class="btn btn-primary menu-btn" type="button">
            <span>Combat Rapide</span><small>1v1 libre</small>
          </button>
          <button id="go-online" class="btn menu-btn menu-btn-online" type="button">
            <span>Multijoueur En Ligne</span><small>1v1 · Créer, Rejoindre, Aléatoire</small>
          </button>
          <button id="go-tournament" class="btn menu-btn" type="button">
            <span>Mode Tournoi</span><small>${data.unlockedFighters.length}/${totalFighters} combattants</small>
          </button>
          <button id="go-story" class="btn menu-btn" type="button">
            <span>Mode Histoire</span><small>Chapitres & dialogues</small>
          </button>
          <button id="go-survival" class="btn menu-btn" type="button">
            <span>Mode Survie</span><small>Record : ${data.survivalBestStreak}</small>
          </button>
          <button id="go-training" class="btn menu-btn" type="button">
            <span>Entraînement</span><small>Hitboxes & combos</small>
          </button>
          <button class="btn menu-btn" data-nav="settings" type="button">
            <span>Paramètres</span><small>Audio, commandes, qualité</small>
          </button>
          <button class="btn btn-ghost menu-btn" data-nav="credits" type="button">
            <span>Crédits & Guide</span><small>Commandes détaillées</small>
          </button>
        </nav>

        <section class="menu-spotlight">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <div>
              <h2 style="font-size:32px">PRÊT AU DUEL</h2>
              <div style="font-size:13px;color:var(--text-muted);margin-top:4px">
                Périphérique : ${gp.connected ? gp.name : 'Clavier & Tactile'} · Difficulté IA : ${data.settings.aiDifficulty.toUpperCase()}
              </div>
            </div>
            ${
              this.quality.isMobileDevice
                ? `<button id="menu-fullscreen-btn" class="btn btn-sm" type="button">Plein écran Paysage</button>`
                : `<button id="menu-portrait-toggle" class="btn btn-sm" type="button">
                    ${data.settings.portraitPreview ? 'Vue Desktop' : 'Aperçu Portrait 9:16'}
                  </button>`
            }
          </div>
          <p style="margin:0;color:var(--text-muted);line-height:1.6;font-size:14px">
            Maîtrisez les enchaînements légers et lourds, déclenchez des parades parfaites en bloquant au bon moment, brisez la garde adverse par projection, activez votre transformation à 60% d’énergie ou affrontez un rival en 1v1 en ligne.
          </p>
          <div class="stats-row tabular">
            <div class="stat-cell"><strong>${data.totalWins}</strong><span>Victoires totales</span></div>
            <div class="stat-cell"><strong>${data.tournamentWins}</strong><span>Tournois gagnés</span></div>
            <div class="stat-cell"><strong>${data.unlockedFighters.length} / ${totalFighters}</strong><span>Combattants débloqués</span></div>
          </div>
        </section>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireNavButtons(el);

    el.querySelector('#go-quick')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'quick';
      this.pickingOnlineFighter = false;
      this.showScreen('character_select');
    });
    el.querySelector('#go-online')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'online';
      this.pickingOnlineFighter = false;
      this.showScreen('online');
    });
    el.querySelector('#go-tournament')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'tournament';
      this.pickingOnlineFighter = false;
      this.showScreen('tournament');
    });
    el.querySelector('#go-story')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'story';
      this.pickingOnlineFighter = false;
      this.showScreen('story');
    });
    el.querySelector('#go-survival')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'survival';
      this.pickingOnlineFighter = false;
      this.modes.resetSurvival();
      this.showScreen('character_select');
    });
    el.querySelector('#go-training')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'training';
      this.pickingOnlineFighter = false;
      this.showScreen('training');
    });
    el.querySelector('#menu-fullscreen-btn')?.addEventListener('click', () => {
      this.requestImmersiveLandscape();
    });
    el.querySelector('#menu-portrait-toggle')?.addEventListener('click', () => {
      const cur = this.save.getSettings().portraitPreview;
      this.save.updateSettings({ portraitPreview: !cur });
      this.applyPortraitFrame();
      this.renderMainMenu();
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private formatComboSequence(sequence: string[]): string {
    const tokenMap: Record<string, string> = {
      square: '□',
      triangle: '△',
      circle: '○',
      cross: '✕',
      forward: 'Avant',
      back: 'Arrière',
      down: 'Bas',
    };
    return sequence
      .map((step) =>
        step
          .split('+')
          .map((part) => tokenMap[part] ?? part)
          .join('+')
      )
      .join(' → ');
  }

  private getUniverseLabel(universe?: string): string {
    const group = mapUniverseToGroup(universe);
    const found = UNIVERSE_GROUPS.find((g) => g.id === group);
    if (group !== 'others') return found?.label ?? 'Originaux';
    if (!universe) return 'Autres Univers';
    return universe
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private renderCharacterSelect(): void {
    const el = this.root.querySelector('#screen-character_select')!;
    const isOnlinePick = this.pickingOnlineFighter;
    const isFreeSelect = !isOnlinePick && (this.pendingMode === 'quick' || this.pendingMode === 'training');
    const allFightersUnlocked = isFreeSelect || isOnlinePick;
    if (!isFreeSelect) {
      this.charSelectSlot = 'p1';
      if (!allFightersUnlocked && !this.save.isFighterUnlocked(this.selectedP1)) {
        this.selectedP1 = FIGHTERS.find((f) => this.save.isFighterUnlocked(f.id))?.id ?? 'kaito';
      }
    }

    const activeFighterId = isFreeSelect && this.charSelectSlot === 'p2' ? this.selectedP2 : this.selectedP1;
    const hero = getFighterById(activeFighterId);
    const p1Hero = getFighterById(this.selectedP1);
    const p2Hero = getFighterById(this.selectedP2);
    const heroDef = FIGHTER_BY_ID[hero.id];
    const settings = this.save.getSettings();

    const orderedFighters = [...FIGHTERS].sort((a, b) => {
      const aAuth = FIGHTER_BY_ID[a.id] ? 0 : 1;
      const bAuth = FIGHTER_BY_ID[b.id] ? 0 : 1;
      if (aAuth !== bAuth) return aAuth - bAuth;
      return a.name.localeCompare(b.name, 'fr');
    });

    const universeCounts = new Map<UniverseGroupId, number>();
    for (const g of UNIVERSE_GROUPS) universeCounts.set(g.id, 0);
    universeCounts.set('all', orderedFighters.length);
    for (const f of orderedFighters) {
      const grp = mapUniverseToGroup(f.universe);
      universeCounts.set(grp, (universeCounts.get(grp) ?? 0) + 1);
    }

    const filteredFighters =
      this.charUniverseFilter === 'all'
        ? orderedFighters
        : orderedFighters.filter((f) => mapUniverseToGroup(f.universe) === this.charUniverseFilter);

    const tilesHtml = filteredFighters
      .map((f) => {
        const unlocked = allFightersUnlocked || this.save.isFighterUnlocked(f.id);
        const isP1 = f.id === this.selectedP1;
        const isP2 = isFreeSelect && f.id === this.selectedP2;
        const slotMark = isP1 && isP2 ? 'J1/J2' : isP1 ? (isOnlinePick ? 'MOI' : 'J1') : isP2 ? 'J2' : '';
        return `
        <button class="fighter-tile ${isP1 ? 'selected' : ''} ${isP2 ? 'selected-p2' : ''} ${unlocked ? '' : 'locked'}" data-fid="${f.id}" type="button" ${unlocked ? '' : 'disabled'}>
          ${slotMark ? `<span class="fighter-slot-tag ${isP2 && !isP1 ? 'is-p2' : ''}">${slotMark}</span>` : ''}
          <img src="${this.bank.getPortraitUrl(f)}" alt="${f.name}" loading="lazy" />
          <div class="fighter-tile-name">${unlocked ? f.name : 'VERROUILLÉ'}</div>
          <div class="fighter-tile-sub">${unlocked ? `${this.getUniverseLabel(f.universe)} · ${f.title}` : 'Débloquer en Tournoi'}</div>
        </button>
      `;
      })
      .join('');

    const oppOptions = orderedFighters
      .map((f) => `<option value="${f.id}" ${f.id === this.selectedP2 ? 'selected' : ''}>${f.name} — ${this.getUniverseLabel(f.universe)}</option>`)
      .join('');

    const universeTabsHtml = UNIVERSE_GROUPS.map(
      (g) =>
        `<button class="btn universe-tab ${this.charUniverseFilter === g.id ? 'btn-primary' : ''}" data-uni-tab="${g.id}" type="button">${g.label} (${universeCounts.get(g.id) ?? 0})</button>`
    ).join('');

    const signatureCombos = (hero.commandProfile?.combos ?? []).slice(0, 3);
    const modeLabel = isOnlinePick
      ? 'En Ligne 1v1'
      : this.pendingMode === 'quick'
      ? 'Combat Rapide'
      : this.pendingMode === 'training'
      ? 'Entraînement'
      : 'Mode Survie';

    el.innerHTML = `
      ${this.topbarHtml(`Hub des Combattants · ${modeLabel}`, isOnlinePick ? 'online' : 'menu')}
      <div class="hub-toolbar">
        <div class="universe-tabs" role="tablist" aria-label="Filtrer par univers">${universeTabsHtml}</div>
        ${
          isFreeSelect
            ? `
          <div class="matchup-strip">
            <button class="slot-pick-btn ${this.charSelectSlot === 'p1' ? 'active-p1' : ''}" data-slot-pick="p1" type="button">
              <img src="${this.bank.getPortraitUrl(p1Hero)}" alt="${p1Hero.name}" />
              <span>J1 · ${p1Hero.name}</span>
            </button>
            <span class="matchup-vs">VS</span>
            <button class="slot-pick-btn ${this.charSelectSlot === 'p2' ? 'active-p2' : ''}" data-slot-pick="p2" type="button">
              <img src="${this.bank.getPortraitUrl(p2Hero)}" alt="${p2Hero.name}" />
              <span>J2 · ${p2Hero.name}</span>
            </button>
            <button id="char-random-btn" class="btn btn-sm btn-ghost" type="button" title="Tirage aléatoire">Aléatoire</button>
          </div>`
            : ''
        }
      </div>
      <div class="select-layout">
        <div class="select-left">
          <div class="fighter-list-scroll">
            <div class="fighter-grid">${tilesHtml}</div>
            ${
              isFreeSelect
                ? `
              <div class="panel-card" style="margin-top:12px">
                <div class="setting-row" style="padding:0;border:0">
                  <label for="opp-select" style="font-weight:600;font-size:13px">Adversaire (J2 / IA)</label>
                  <select id="opp-select" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none;max-width:220px">
                    ${oppOptions}
                  </select>
                </div>
                <div class="setting-row" style="padding:0;border:0">
                  <span style="font-weight:600;font-size:13px">Difficulté IA</span>
                  <div style="display:flex;gap:6px">
                    ${(['easy', 'normal', 'hard'] as AIDifficulty[])
                      .map(
                        (d) =>
                          `<button class="btn btn-sm ${settings.aiDifficulty === d ? 'btn-primary' : ''}" data-diff="${d}" type="button">${
                            d === 'easy' ? 'Facile' : d === 'normal' ? 'Normal' : 'Difficile'
                          }</button>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>`
                : ''
            }
          </div>
        </div>

        <aside class="detail-panel">
          <div class="detail-header">
            <img class="detail-portrait" src="${this.bank.getPortraitUrl(hero)}" alt="${hero.name}" />
            <div style="min-width:0">
              <div style="font-size:11px;color:var(--text-muted)">${isFreeSelect && this.charSelectSlot === 'p2' ? 'Joueur 2 / IA' : 'Joueur 1'} · ${this.getUniverseLabel(hero.universe)}</div>
              <h2 style="font-size:28px;color:${hero.palette.primary};line-height:1">${hero.name}</h2>
              <div style="font-size:12px;color:var(--accent-gold);margin-top:2px">${hero.archetype} · ${hero.element}</div>
            </div>
          </div>
          <p class="detail-bio" style="margin:0;font-size:12px;color:var(--text-muted);line-height:1.45">${hero.shortBio}</p>
          ${
            heroDef
              ? `<div style="font-size:11.5px;color:var(--text-muted);line-height:1.4">
                  <strong style="color:var(--text-primary)">Style :</strong> ${heroDef.martialStyle.join(' · ')}
                  ${heroDef.weapons.primary.length ? ` · <strong style="color:var(--text-primary)">Arme :</strong> ${heroDef.weapons.primary.join(', ')}` : ''}
                </div>`
              : ''
          }
          <div class="stat-bars tabular">
            ${[
              ['Puissance', hero.powerRating],
              ['Vitesse', hero.speedRating],
              ['Défense', hero.defenseRating],
              ['Technique', hero.techniqueRating],
            ]
              .map(
                ([lbl, val]) => `
              <div class="stat-bar-row">
                <span>${lbl}</span>
                <div class="stat-track"><div class="stat-fill" style="width:${Number(val) * 20}%;background:${hero.palette.primary}"></div></div>
              </div>`
              )
              .join('')}
          </div>
          <div style="font-size:12px;line-height:1.4;border-top:1px solid var(--border-subtle);padding-top:8px">
            <div><strong style="color:var(--accent-cyan)">Spéciales :</strong> ${(hero.specialNames?.length ? hero.specialNames : [hero.specialName]).join(' · ')}</div>
            <div style="margin-top:3px"><strong style="color:var(--accent-gold)">Ultime :</strong> ${hero.ultimateName}</div>
            ${
              hero.transformation
                ? `<div style="margin-top:3px"><strong style="color:${hero.transformation.accentColor}">Éveil :</strong> ${hero.transformation.name} (+${Math.round((hero.transformation.damageMult - 1) * 100)}% ATQ)</div>`
                : ''
            }
            ${
              signatureCombos.length
                ? `<div class="detail-combos">
                    ${signatureCombos
                      .map((c) => `<div><span>${c.name}</span><strong>${this.formatComboSequence(c.sequence)}</strong></div>`)
                      .join('')}
                  </div>`
                : ''
            }
          </div>
          <button id="char-next-btn" class="btn btn-primary" type="button" style="flex-shrink:0">
            ${isOnlinePick ? 'Valider ce Combattant' : this.pendingMode === 'survival' ? 'Lancer la Survie' : 'Choisir l’Arène'}
          </button>
        </aside>
      </div>
      ${this.controllerHintHtml(true)}
    `;

    this.wireNavButtons(el);

    el.querySelectorAll<HTMLElement>('[data-uni-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.charUniverseFilter = tabBtn.dataset.uniTab as UniverseGroupId;
        this.audio.playSfx('ui_nav');
        this.renderCharacterSelect();
      });
    });

    el.querySelectorAll<HTMLElement>('[data-slot-pick]').forEach((slotBtn) => {
      slotBtn.addEventListener('click', () => {
        this.charSelectSlot = slotBtn.dataset.slotPick as 'p1' | 'p2';
        this.audio.playSfx('ui_nav');
        this.renderCharacterSelect();
      });
    });

    el.querySelector('#char-random-btn')?.addEventListener('click', () => {
      const pool = filteredFighters.length ? filteredFighters : orderedFighters;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!pick) return;
      if (this.charSelectSlot === 'p2' && isFreeSelect) {
        this.selectedP2 = pick.id;
      } else {
        this.selectedP1 = pick.id;
        if (this.selectedP2 === pick.id) {
          this.selectedP2 = orderedFighters.find((f) => f.id !== pick.id)?.id ?? 'ryuzen';
        }
      }
      this.audio.playSfx('ui_select');
      this.renderCharacterSelect();
    });

    el.querySelectorAll<HTMLElement>('[data-fid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.fid as FighterId;
        if (isFreeSelect && this.charSelectSlot === 'p2') {
          this.selectedP2 = fid;
        } else {
          this.selectedP1 = fid;
          if (this.selectedP2 === fid) {
            this.selectedP2 = FIGHTERS.find((f) => f.id !== fid)?.id ?? 'ryuzen';
          }
        }
        this.audio.playSfx('ui_select');
        this.renderCharacterSelect();
      });
    });

    el.querySelector('#opp-select')?.addEventListener('change', (e) => {
      this.selectedP2 = (e.target as HTMLSelectElement).value as FighterId;
      this.renderCharacterSelect();
    });

    el.querySelectorAll<HTMLElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.save.updateSettings({ aiDifficulty: btn.dataset.diff as AIDifficulty });
        this.audio.playSfx('ui_nav');
        this.renderCharacterSelect();
      });
    });

    el.querySelector('#char-next-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      if (isOnlinePick) {
        this.pickingOnlineFighter = false;
        if (this.online.currentRoom) {
          this.online.updateFighter(this.selectedP1);
        }
        this.showScreen('online');
      } else if (this.pendingMode === 'survival') {
        const next = this.modes.nextSurvivalOpponent(this.selectedP1);
        this.launchCombat(this.selectedP1, next.opponentId, next.stageId, 'survival');
      } else {
        this.showScreen('stage_select');
      }
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderStageSelect(): void {
    const el = this.root.querySelector('#screen-stage_select')!;
    const cardsHtml = STAGES.map(
      (s) => `
      <button class="stage-card ${s.id === this.selectedStage ? 'selected' : ''}" data-sid="${s.id}" type="button">
        <img src="${s.backdropUrl}" alt="${s.name}" />
        <div class="stage-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h3 style="font-size:22px">${s.name}</h3>
            <span style="font-size:11px;color:var(--accent-gold)">${s.timeOfDay}</span>
          </div>
          <p>${s.description}</p>
        </div>
      </button>
    `
    ).join('');

    el.innerHTML = `
      ${this.topbarHtml('Sélection de l’Arène', 'character_select')}
      <div class="stage-grid">${cardsHtml}</div>
      <div style="padding:4px 16px 12px;display:flex;justify-content:center;flex-shrink:0">
        <button id="stage-fight-btn" class="btn btn-primary" type="button">Lancer le Combat !</button>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireNavButtons(el);
    el.querySelectorAll<HTMLElement>('[data-sid]').forEach((card) => {
      card.addEventListener('click', () => {
        this.selectedStage = card.dataset.sid as StageId;
        this.audio.playSfx('ui_select');
        this.renderStageSelect();
      });
    });

    el.querySelector('#stage-fight-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      this.launchCombat(this.selectedP1, this.selectedP2, this.selectedStage, this.pendingMode);
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderTournamentScreen(): void {
    const el = this.root.querySelector('#screen-tournament')!;
    const unlocked = FIGHTERS.filter((f) => this.save.isFighterUnlocked(f.id));
    if (this.modes.tournamentActiveFighter && this.save.isFighterUnlocked(this.modes.tournamentActiveFighter)) {
      this.selectedP1 = this.modes.tournamentActiveFighter;
    }
    if (this.modes.tournamentRoster.length === 0) {
      this.modes.buildTournamentBracket(this.selectedP1);
    }

    const bracketHtml = this.modes.tournamentRoster
      .map((m, idx) => {
        const opp = getFighterById(m.opponentId);
        const stage = getStageById(m.arenaId);
        const reward = m.rewardUnlock ? getFighterById(m.rewardUnlock) : null;
        const cleared = idx < this.modes.tournamentIndex;
        const current = idx === this.modes.tournamentIndex;
        return `
        <div class="bracket-node ${cleared ? 'cleared' : current ? 'current' : ''}">
          <div style="font-size:11px;color:var(--text-muted)">${m.roundName ?? `ÉTAPE ${idx + 1}`}</div>
          <img src="${this.bank.getPortraitUrl(opp)}" alt="${opp.name}" />
          <strong class="display-font" style="font-size:20px">${opp.name}</strong>
          <small style="color:var(--text-muted)">${stage.name}</small>
          <div style="font-size:11px;color:${cleared ? '#10b981' : 'var(--accent-gold)'}">
            ${cleared ? 'VAINCU' : reward ? `Débloque ${reward.name}` : 'Finale'}
          </div>
        </div>
      `;
      })
      .join('');

    el.innerHTML = `
      ${this.topbarHtml('Tournoi Shinobi', 'menu')}
      <div class="content-wrap">
        <div class="menu-scroll">
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
              <div>
                <h2 style="font-size:30px">ARBRE DU TOURNOI</h2>
                <p style="margin:4px 0 0;font-size:13px;color:var(--text-muted)">
                  Remportez ${this.modes.tournamentRoster.length} combats pour devenir champion et débloquer de nouveaux combattants.
                </p>
              </div>
              <select id="tourn-hero-select" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                ${unlocked.map((f) => `<option value="${f.id}" ${f.id === this.selectedP1 ? 'selected' : ''}>Héros : ${f.name}</option>`).join('')}
              </select>
            </div>
            <div class="bracket-list">${bracketHtml}</div>
            <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
              <button id="tourn-reset-btn" class="btn btn-sm btn-ghost" type="button">Nouveau Tournoi</button>
              <button id="tourn-fight-btn" class="btn btn-primary" type="button">Combattre l’Étape ${this.modes.tournamentIndex + 1}</button>
            </div>
          </div>
        </div>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireNavButtons(el);
    el.querySelector('#tourn-hero-select')?.addEventListener('change', (e) => {
      this.selectedP1 = (e.target as HTMLSelectElement).value as FighterId;
      this.modes.buildTournamentBracket(this.selectedP1);
      this.renderTournamentScreen();
    });
    el.querySelector('#tourn-reset-btn')?.addEventListener('click', () => {
      this.modes.buildTournamentBracket(this.selectedP1);
      this.renderTournamentScreen();
    });
    el.querySelector('#tourn-fight-btn')?.addEventListener('click', () => {
      const m = this.modes.getCurrentTournamentMatch();
      if (!m) {
        this.modes.buildTournamentBracket(this.selectedP1);
      }
      const next = this.modes.getCurrentTournamentMatch()!;
      this.audio.playSfx('ui_confirm');
      this.launchCombat(this.selectedP1, next.opponentId, next.arenaId, 'tournament');
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderStoryScreen(): void {
    const el = this.root.querySelector('#screen-story')!;
    const unlocked = FIGHTERS.filter((f) => this.save.isFighterUnlocked(f.id));
    const hero = getFighterById(this.selectedP1);
    if (this.modes.storyFighters.length === 0) {
      this.modes.buildStoryArc(hero);
    }
    const chapterOppId = this.modes.storyFighters[this.modes.storyChapterIndex] ?? hero.story.rivalId;
    const opp = getFighterById(chapterOppId);
    const stage = STAGES[this.modes.storyChapterIndex % STAGES.length];

    el.innerHTML = `
      ${this.topbarHtml('Mode Histoire', 'menu')}
      <div class="content-wrap">
        <div class="menu-scroll">
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
              <div>
                <h2 style="font-size:30px;color:${hero.palette.primary}">${hero.name} — ${hero.story.chapterTitle}</h2>
                <div style="font-size:13px;color:var(--text-muted)">Chapitre ${this.modes.storyChapterIndex + 1} / ${this.modes.storyFighters.length}</div>
              </div>
              <select id="story-hero-select" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                ${unlocked.map((f) => `<option value="${f.id}" ${f.id === this.selectedP1 ? 'selected' : ''}>${f.name}</option>`).join('')}
              </select>
            </div>
            <p style="margin:0;color:var(--text-primary);line-height:1.6">${hero.story.intro}</p>
            <div style="display:flex;gap:16px;align-items:center;background:var(--bg-elevated);padding:14px;border-radius:10px;border:1px solid var(--border-subtle)">
              <img src="${this.bank.getPortraitUrl(opp)}" alt="${opp.name}" style="width:74px;height:74px;border-radius:8px;object-fit:cover" />
              <div>
                <div style="font-weight:700;font-size:16px">Adversaire : ${opp.name} (${opp.title})</div>
                <div style="font-size:13px;color:var(--text-muted);margin-top:4px">${hero.story.preFightLines.join('<br>')}</div>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button id="story-start-btn" class="btn btn-primary" type="button">Lancer le Chapitre</button>
            </div>
          </div>
        </div>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireNavButtons(el);
    el.querySelector('#story-hero-select')?.addEventListener('change', (e) => {
      this.selectedP1 = (e.target as HTMLSelectElement).value as FighterId;
      this.modes.buildStoryArc(getFighterById(this.selectedP1));
      this.renderStoryScreen();
    });
    el.querySelector('#story-start-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      this.launchCombat(this.selectedP1, opp.id, stage.id, 'story');
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderTrainingScreen(): void {
    const el = this.root.querySelector('#screen-training')!;
    el.innerHTML = `
      ${this.topbarHtml('Mode Entraînement', 'menu')}
      <div class="content-wrap">
        <div class="menu-scroll">
          <div class="panel-card">
            <h2 style="font-size:30px">DOJO D’ENTRAÎNEMENT</h2>
            <p style="margin:0;color:var(--text-muted);font-size:14px">
              Énergie et jauge ultime illimitées, affichage des dégâts en direct et visualisation des hitboxes / hurtboxes.
            </p>
            <div class="setting-row">
              <label for="tr-p1">Votre Combattant</label>
              <select id="tr-p1" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                ${FIGHTERS.map((f) => `<option value="${f.id}" ${f.id === this.selectedP1 ? 'selected' : ''}>${f.name}</option>`).join('')}
              </select>
            </div>
            <div class="setting-row">
              <label for="tr-p2">Mannequin</label>
              <select id="tr-p2" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                ${FIGHTERS.map((f) => `<option value="${f.id}" ${f.id === this.selectedP2 ? 'selected' : ''}>${f.name}</option>`).join('')}
              </select>
            </div>
            <div class="setting-row">
              <label for="tr-stage">Arène</label>
              <select id="tr-stage" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                ${STAGES.map((s) => `<option value="${s.id}" ${s.id === this.selectedStage ? 'selected' : ''}>${s.name}</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button id="tr-go-btn" class="btn btn-primary" type="button">Entrer dans le Dojo</button>
            </div>
          </div>
        </div>
      </div>
      ${this.controllerHintHtml()}
    `;
    this.wireNavButtons(el);
    el.querySelector('#tr-p1')?.addEventListener('change', (e) => {
      this.selectedP1 = (e.target as HTMLSelectElement).value as FighterId;
    });
    el.querySelector('#tr-p2')?.addEventListener('change', (e) => {
      this.selectedP2 = (e.target as HTMLSelectElement).value as FighterId;
    });
    el.querySelector('#tr-stage')?.addEventListener('change', (e) => {
      this.selectedStage = (e.target as HTMLSelectElement).value as StageId;
    });
    el.querySelector('#tr-go-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      this.launchCombat(this.selectedP1, this.selectedP2, this.selectedStage, 'training');
    });
    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private buildOnlineStatsHtml(): string {
    const statusLabel =
      this.online.connectionState === 'connected'
        ? `En ligne · ${this.online.pingMs > 0 ? `${this.online.pingMs} ms` : 'Prêt'}`
        : this.online.connectionState === 'connecting'
        ? 'Connexion au serveur...'
        : 'Hors ligne';
    const dotClass =
      this.online.connectionState === 'connected'
        ? 'is-connected'
        : this.online.connectionState === 'connecting'
        ? 'is-connecting'
        : 'is-offline';

    return `
      <div class="online-status-pill">
        <span class="online-dot ${dotClass}" aria-hidden="true"></span>
        <strong>${statusLabel}</strong>
      </div>
      <div class="online-stats-metrics tabular">
        <span><strong>${this.online.stats.onlinePlayers}</strong> joueur(s) connecté(s)</span>
        <span><strong>${this.online.stats.openRooms}</strong> salon(s) ouvert(s)</span>
        <span><strong>${this.online.queueSize}</strong> en recherche aléatoire</span>
      </div>
      ${
        this.online.connectionState !== 'connected'
          ? `<button id="online-reconnect-btn" class="btn btn-sm" type="button">Reconnecter</button>`
          : `<button id="online-refresh-btn" class="btn btn-sm btn-ghost" type="button">Actualiser</button>`
      }
    `;
  }

  private buildOnlineRoomsListHtml(): string {
    const rooms = this.online.rooms;
    if (rooms.length === 0) {
      return `
        <div class="online-empty-state">
          <strong>Aucune partie publique disponible pour le moment.</strong>
          <span>Créez votre propre salon à gauche ou lancez la Sélection Aléatoire 1v1 pour affronter le prochain adversaire.</span>
        </div>
      `;
    }

    return rooms
      .map((room) => {
        const hostHero = getFighterById(room.hostFighterId);
        const stage = getStageById(room.stageId);
        const isOpen = room.phase === 'waiting' && room.playerCount < 2;
        const phaseText =
          room.phase === 'waiting'
            ? isOpen
              ? 'OUVERT (1/2)'
              : 'COMPLET (2/2)'
            : room.phase === 'countdown'
            ? 'LANCEMENT'
            : room.phase === 'fighting'
            ? 'EN COMBAT'
            : 'TERMINÉ';
        const phaseClass = isOpen ? 'badge-open' : 'badge-busy';

        return `
          <div class="online-room-row">
            <img class="online-room-avatar" src="${this.bank.getPortraitUrl(hostHero)}" alt="${this.escapeHtml(hostHero.name)}" />
            <div class="online-room-info">
              <div class="online-room-title-line">
                <strong>${this.escapeHtml(room.name)}</strong>
                <span class="online-badge ${phaseClass}">${phaseText}</span>
              </div>
              <div class="online-room-meta">
                Hôte : ${this.escapeHtml(room.hostName)} (${this.escapeHtml(hostHero.name)})
                ${room.guestName ? ` vs ${this.escapeHtml(room.guestName)}` : ''}
                · ${this.escapeHtml(stage.name)} · ${room.roundsToWin} round(s) · ${room.roundTime}s · Code <code>${this.escapeHtml(room.code)}</code>
              </div>
            </div>
            <button class="btn btn-sm ${isOpen ? 'btn-primary' : ''}" data-join-room="${this.escapeHtml(room.id)}" type="button" ${isOpen ? '' : 'disabled'}>
              ${isOpen ? 'Rejoindre' : 'Occupé'}
            </button>
          </div>
        `;
      })
      .join('');
  }

  private patchOnlineLobbyDynamicSections(): void {
    const el = this.root.querySelector('#screen-online');
    if (!el) return;
    const statsBar = el.querySelector('#online-stats-bar');
    if (statsBar) {
      statsBar.innerHTML = this.buildOnlineStatsHtml();
      this.wireOnlineStatsButtons(el);
    }
    const roomsBody = el.querySelector('#online-rooms-list-body');
    if (roomsBody) {
      roomsBody.innerHTML = this.buildOnlineRoomsListHtml();
      this.wireOnlineRoomJoinButtons(el);
    }
  }

  private wireOnlineStatsButtons(el: Element): void {
    el.querySelector('#online-reconnect-btn')?.addEventListener('click', () => {
      this.online.connect();
    });
    el.querySelector('#online-refresh-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_nav');
      this.online.refreshRooms();
    });
  }

  private wireOnlineRoomJoinButtons(el: Element): void {
    el.querySelectorAll<HTMLButtonElement>('[data-join-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roomId = btn.dataset.joinRoom;
        if (!roomId) return;
        this.audio.playSfx('ui_confirm');
        this.online.joinRoom({
          roomId,
          playerName: this.online.playerName,
          fighterId: this.selectedP1,
        });
      });
    });
  }

  private renderOnlineRoomView(el: Element, room: RoomState): void {
    const mySlot = this.online.yourSlot ?? 0;
    const myPlayer = room.players[mySlot];
    const p1 = room.players[0];
    const p2 = room.players[1];
    const stage = getStageById(room.stageId);
    const isHost = mySlot === 0;
    const bothPresent = Boolean(p1 && p2);

    const renderPlayerCard = (slot: typeof p1, slotIndex: 0 | 1) => {
      if (!slot) {
        return `
          <div class="online-slot-card is-empty">
            <div class="online-slot-tag">JOUEUR 2 · EN ATTENTE</div>
            <div class="online-slot-empty-msg">
              En attente d’un adversaire en ligne.<br />
              Partagez le code <strong>${this.escapeHtml(room.code)}</strong> ou patientez via la liste publique.
            </div>
          </div>
        `;
      }
      const hero = getFighterById(slot.fighterId);
      const isMe = slotIndex === mySlot;
      const statusLabel =
        room.phase === 'finished'
          ? slot.rematch
            ? 'REVANCHE DEMANDÉE'
            : 'EN ATTENTE'
          : slot.ready
          ? 'PRÊT'
          : 'EN PRÉPARATION';
      const statusClass =
        (room.phase === 'finished' ? slot.rematch : slot.ready) ? 'is-ready' : 'is-waiting';

      return `
        <div class="online-slot-card ${isMe ? 'is-me' : ''}">
          <div class="online-slot-head">
            <span class="online-slot-tag">${slotIndex === 0 ? 'J1 · HÔTE' : 'J2 · INVITÉ'}${isMe ? ' (VOUS)' : ''}</span>
            <span class="online-ready-pill ${statusClass}">${statusLabel}</span>
          </div>
          <div class="online-slot-fighter">
            <img src="${this.bank.getPortraitUrl(hero)}" alt="${this.escapeHtml(hero.name)}" />
            <div>
              <strong class="online-player-name">${this.escapeHtml(slot.name)}</strong>
              <div class="online-fighter-name" style="color:${hero.palette.primary}">${this.escapeHtml(hero.name)}</div>
              <div class="online-fighter-meta">${this.getUniverseLabel(hero.universe)} · ${this.escapeHtml(hero.archetype)}</div>
            </div>
          </div>
        </div>
      `;
    };

    const stageOptions = STAGES.map(
      (s) =>
        `<option value="${s.id}" ${s.id === room.stageId ? 'selected' : ''}>${this.escapeHtml(s.name)}</option>`
    ).join('');

    const countdownBanner =
      room.phase === 'countdown'
        ? `<div class="online-countdown-banner">LES DEUX JOUEURS SONT PRÊTS · COMBAT DANS ${room.countdownSec}...</div>`
        : '';

    const canChangeReady = room.phase === 'waiting';
    const isReady = Boolean(myPlayer?.ready);

    el.innerHTML = `
      <header class="topbar">
        <div class="brand-mark"><span>ANIME</span> CLASH</div>
        <div class="topbar-meta">Salon 1v1 · ${this.escapeHtml(room.name)}</div>
        <button id="online-back-btn" class="btn btn-sm" type="button">Quitter le salon</button>
      </header>
      <div class="content-wrap">
        <div class="menu-scroll">
          <div id="online-stats-bar" class="online-stats-bar">${this.buildOnlineStatsHtml()}</div>
          ${countdownBanner}
          <div class="panel-card online-room-header-card">
            <div class="online-room-header-row">
              <div>
                <h2 style="font-size:26px">${this.escapeHtml(room.name)}</h2>
                <div class="online-room-meta">
                  ${room.visibility === 'public' ? 'Salon Public' : 'Salon Privé'} · ${room.roundsToWin} round(s) gagnant(s) · ${room.roundTime}s · Arène : ${this.escapeHtml(stage.name)}
                </div>
              </div>
              <div class="online-code-box">
                <span>CODE SALON</span>
                <strong class="tabular">${this.escapeHtml(room.code)}</strong>
                <button id="online-copy-code-btn" class="btn btn-sm" type="button">Copier</button>
              </div>
            </div>
          </div>

          <div class="online-matchup-grid">
            ${renderPlayerCard(p1, 0)}
            <div class="online-vs-badge">VS</div>
            ${renderPlayerCard(p2, 1)}
          </div>

          <div class="panel-card online-room-controls">
            <div class="online-room-control-row">
              <button id="online-room-fighter-btn" class="btn" type="button" ${room.phase === 'countdown' ? 'disabled' : ''}>
                Changer de Combattant (${this.escapeHtml(getFighterById(myPlayer?.fighterId ?? this.selectedP1).name)})
              </button>
              <div class="online-stage-picker">
                <label for="online-room-stage">Arène</label>
                <select id="online-room-stage" class="btn btn-sm" ${isHost && room.phase !== 'countdown' ? '' : 'disabled'}>
                  ${stageOptions}
                </select>
              </div>
            </div>
            <div class="online-room-control-row">
              ${
                room.phase === 'finished'
                  ? `<button id="online-rematch-btn" class="btn btn-primary" type="button" ${!bothPresent || myPlayer?.rematch ? 'disabled' : ''}>
                      ${myPlayer?.rematch ? 'Revanche demandée...' : 'Demander la Revanche'}
                    </button>`
                  : `<button id="online-ready-btn" class="btn ${isReady ? 'btn-gold-outline' : 'btn-primary'}" type="button" ${canChangeReady ? '' : 'disabled'}>
                      ${isReady ? 'Prêt (Cliquer pour annuler)' : 'Prêt au Combat !'}
                    </button>`
              }
              <button id="online-leave-btn" class="btn btn-ghost" type="button">Quitter le Salon</button>
            </div>
          </div>
        </div>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireOnlineStatsButtons(el);
    const leaveFn = () => {
      this.audio.playSfx('ui_nav');
      this.online.leaveRoom();
    };
    el.querySelector('#online-back-btn')?.addEventListener('click', leaveFn);
    el.querySelector('#online-leave-btn')?.addEventListener('click', leaveFn);

    el.querySelector('#online-copy-code-btn')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(room.code).catch(() => {});
      this.showToast(`Code copié : ${room.code}`);
    });

    el.querySelector('#online-room-fighter-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pickingOnlineFighter = true;
      this.showScreen('character_select');
    });

    el.querySelector('#online-room-stage')?.addEventListener('change', (e) => {
      const sid = (e.target as HTMLSelectElement).value as StageId;
      this.online.updateStage(sid);
    });

    el.querySelector('#online-ready-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      this.online.setReady(!isReady);
    });

    el.querySelector('#online-rematch-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      this.online.requestRematch();
    });
  }

  private renderOnlineScreen(): void {
    const el = this.root.querySelector('#screen-online')!;
    if (this.online.currentRoom) {
      this.renderOnlineRoomView(el, this.online.currentRoom);
      if (this.gpNavActive) this.restoreFocusOrFirst();
      return;
    }

    const hero = getFighterById(this.selectedP1);
    const stageOptions = STAGES.map(
      (s) =>
        `<option value="${s.id}" ${s.id === this.onlineCreateForm.stageId ? 'selected' : ''}>${this.escapeHtml(s.name)}</option>`
    ).join('');

    el.innerHTML = `
      ${this.topbarHtml('Multijoueur 1v1 En Ligne', 'menu')}
      <div class="content-wrap">
        <div class="menu-scroll">
          <div id="online-stats-bar" class="online-stats-bar">${this.buildOnlineStatsHtml()}</div>

          <div class="online-lobby-grid">
            <section class="online-col-actions">
              <div class="panel-card">
                <h3 style="font-size:20px">VOTRE PROFIL & COMBATTANT</h3>
                <div class="online-field">
                  <label for="online-name-input">Pseudo</label>
                  <input id="online-name-input" class="online-input" type="text" maxlength="24" value="${this.escapeHtml(this.online.playerName)}" placeholder="Shinobi" />
                </div>
                <div class="online-hero-preview">
                  <img src="${this.bank.getPortraitUrl(hero)}" alt="${this.escapeHtml(hero.name)}" />
                  <div style="min-width:0;flex:1">
                    <strong style="color:${hero.palette.primary}">${this.escapeHtml(hero.name)}</strong>
                    <div class="online-fighter-meta">${this.getUniverseLabel(hero.universe)} · ${this.escapeHtml(hero.archetype)}</div>
                  </div>
                  <button id="online-pick-fighter-btn" class="btn btn-sm" type="button">Changer</button>
                </div>
              </div>

              <div class="panel-card online-random-card">
                <h3 style="font-size:20px">SÉLECTION ALÉATOIRE 1V1</h3>
                <p style="margin:0;font-size:12.5px;color:var(--text-muted);line-height:1.45">
                  Trouve instantanément un adversaire en ligne (file rapide ou salon public disponible) sur une arène aléatoire.
                </p>
                ${
                  this.online.matchmakingSearching
                    ? `<div class="online-searching-box">
                        <span>${this.escapeHtml(this.online.matchmakingMessage || 'Recherche d’un adversaire en cours...')}</span>
                        <button id="online-cancel-random-btn" class="btn btn-sm" type="button">Annuler</button>
                      </div>`
                    : `<button id="online-random-btn" class="btn btn-primary" type="button">Trouver un Adversaire Aléatoire</button>`
                }
              </div>

              <div class="panel-card">
                <h3 style="font-size:20px">LANCER UNE PARTIE (CRÉER UN SALON)</h3>
                <div class="online-field">
                  <label for="online-room-name">Nom du salon</label>
                  <input id="online-room-name" class="online-input" type="text" maxlength="36" value="${this.escapeHtml(this.onlineCreateForm.roomName)}" placeholder="Arène de ${this.escapeHtml(this.online.playerName)}" />
                </div>
                <div class="online-form-row">
                  <div class="online-field">
                    <label for="online-stage-select">Arène</label>
                    <select id="online-stage-select" class="btn btn-sm online-select">${stageOptions}</select>
                  </div>
                  <div class="online-field">
                    <label for="online-vis-select">Visibilité</label>
                    <select id="online-vis-select" class="btn btn-sm online-select">
                      <option value="public" ${this.onlineCreateForm.visibility === 'public' ? 'selected' : ''}>Publique (Liste)</option>
                      <option value="private" ${this.onlineCreateForm.visibility === 'private' ? 'selected' : ''}>Privée (Code)</option>
                    </select>
                  </div>
                </div>
                <div class="online-form-row">
                  <div class="online-field">
                    <label for="online-rounds-select">Rounds</label>
                    <select id="online-rounds-select" class="btn btn-sm online-select">
                      ${[1, 2, 3].map((r) => `<option value="${r}" ${r === this.onlineCreateForm.roundsToWin ? 'selected' : ''}>${r} round(s)</option>`).join('')}
                    </select>
                  </div>
                  <div class="online-field">
                    <label for="online-time-select">Temps</label>
                    <select id="online-time-select" class="btn btn-sm online-select">
                      ${[60, 99, 120].map((t) => `<option value="${t}" ${t === this.onlineCreateForm.roundTime ? 'selected' : ''}>${t} sec</option>`).join('')}
                    </select>
                  </div>
                </div>
                <button id="online-create-btn" class="btn btn-primary" type="button">Créer et Ouvrir le Salon</button>
              </div>
            </section>

            <section class="online-col-rooms">
              <div class="panel-card">
                <h3 style="font-size:20px">REJOINDRE PAR CODE</h3>
                <div class="online-code-join-row">
                  <input id="online-code-input" class="online-input online-code-input" type="text" maxlength="6" value="${this.escapeHtml(this.onlineCodeInput)}" placeholder="EX: K7M2P9" />
                  <button id="online-join-code-btn" class="btn btn-sm btn-primary" type="button">Rejoindre</button>
                </div>
              </div>

              <div class="panel-card online-rooms-panel">
                <div class="online-rooms-head">
                  <h3 style="font-size:20px">PARTIES DISPONIBLES</h3>
                  <span style="font-size:12px;color:var(--text-muted)">Mise à jour en direct</span>
                </div>
                <div id="online-rooms-list-body" class="online-rooms-list">
                  ${this.buildOnlineRoomsListHtml()}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
      ${this.controllerHintHtml()}
    `;

    this.wireNavButtons(el);
    this.wireOnlineStatsButtons(el);
    this.wireOnlineRoomJoinButtons(el);

    const nameInput = el.querySelector<HTMLInputElement>('#online-name-input');
    nameInput?.addEventListener('input', () => {
      const clean = nameInput.value.slice(0, 24);
      this.online.setPlayerName(clean || 'Shinobi');
      this.save.updateSettings({ onlinePlayerName: clean.trim() || 'Shinobi' });
    });

    el.querySelector('#online-pick-fighter-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pickingOnlineFighter = true;
      this.showScreen('character_select');
    });

    el.querySelector('#online-random-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      const playerName = nameInput?.value.trim() || this.online.playerName || 'Shinobi';
      this.online.startRandomMatchmaking(playerName, this.selectedP1);
    });

    el.querySelector('#online-cancel-random-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_nav');
      this.online.cancelRandomMatchmaking();
    });

    const roomNameInput = el.querySelector<HTMLInputElement>('#online-room-name');
    roomNameInput?.addEventListener('input', () => {
      this.onlineCreateForm.roomName = roomNameInput.value.slice(0, 36);
    });
    el.querySelector('#online-stage-select')?.addEventListener('change', (e) => {
      this.onlineCreateForm.stageId = (e.target as HTMLSelectElement).value as StageId;
    });
    el.querySelector('#online-vis-select')?.addEventListener('change', (e) => {
      this.onlineCreateForm.visibility = (e.target as HTMLSelectElement).value as RoomVisibility;
    });
    el.querySelector('#online-rounds-select')?.addEventListener('change', (e) => {
      this.onlineCreateForm.roundsToWin = Number((e.target as HTMLSelectElement).value) || 2;
    });
    el.querySelector('#online-time-select')?.addEventListener('change', (e) => {
      this.onlineCreateForm.roundTime = Number((e.target as HTMLSelectElement).value) || 99;
    });

    el.querySelector('#online-create-btn')?.addEventListener('click', () => {
      this.audio.playSfx('ui_confirm');
      const playerName = nameInput?.value.trim() || this.online.playerName || 'Shinobi';
      this.online.createRoom({
        roomName: this.onlineCreateForm.roomName.trim() || undefined,
        playerName,
        fighterId: this.selectedP1,
        stageId: this.onlineCreateForm.stageId,
        roundsToWin: this.onlineCreateForm.roundsToWin,
        roundTime: this.onlineCreateForm.roundTime,
        visibility: this.onlineCreateForm.visibility,
      });
    });

    const codeInput = el.querySelector<HTMLInputElement>('#online-code-input');
    codeInput?.addEventListener('input', () => {
      this.onlineCodeInput = codeInput.value.toUpperCase().slice(0, 6);
      codeInput.value = this.onlineCodeInput;
    });
    el.querySelector('#online-join-code-btn')?.addEventListener('click', () => {
      const code = (codeInput?.value ?? this.onlineCodeInput).trim().toUpperCase();
      if (!code) {
        this.showToast('Saisissez un code de salon');
        return;
      }
      this.audio.playSfx('ui_confirm');
      const playerName = nameInput?.value.trim() || this.online.playerName || 'Shinobi';
      this.online.joinRoom({
        code,
        playerName,
        fighterId: this.selectedP1,
      });
    });

    if (this.gpNavActive) this.restoreFocusOrFirst();
  }

  private renderSettingsScreen(): void {
    const el = this.root.querySelector('#screen-settings')!;
    const s = this.save.getSettings();
    const gp = this.controllerStatus;

    const tabs: Array<{ id: SettingsTab; label: string }> = [
      { id: 'general', label: 'Audio & Écran' },
      { id: 'keyboard', label: 'Clavier' },
      { id: 'gamepad', label: 'Manette' },
      { id: 'system', label: 'Système' },
    ];

    let bodyHtml = '';
    if (this.settingsTab === 'general') {
      bodyHtml = `
        <div class="panel-card">
          <h3 style="font-size:20px">AUDIO</h3>
          <div class="setting-row">
            <span id="lbl-vol-master">Volume Général (${Math.round(s.masterVolume * 100)}%)</span>
            <input id="vol-master" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" data-label-id="lbl-vol-master" data-label-prefix="Volume Général" />
          </div>
          <div class="setting-row">
            <span id="lbl-vol-music">Musique (${Math.round(s.musicVolume * 100)}%)</span>
            <input id="vol-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" data-label-id="lbl-vol-music" data-label-prefix="Musique" />
          </div>
          <div class="setting-row">
            <span id="lbl-vol-sfx">Effets Sonores (${Math.round(s.sfxVolume * 100)}%)</span>
            <input id="vol-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" data-label-id="lbl-vol-sfx" data-label-prefix="Effets Sonores" />
          </div>
        </div>

        <div class="panel-card">
          <h3 style="font-size:20px">AFFICHAGE & ANDROID</h3>
          <div class="setting-row">
            <span>Qualité Graphique</span>
            <select id="set-quality" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
              ${(['auto', 'low', 'medium', 'high'] as QualityPreset[])
                .map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q.toUpperCase()}</option>`)
                .join('')}
            </select>
          </div>
          ${
            this.quality.isMobileDevice
              ? `<div class="setting-row">
                  <span>Orientation écran</span>
                  <button id="set-landscape-lock" class="btn btn-sm btn-primary" type="button">Paysage forcé</button>
                </div>`
              : `<div class="setting-row">
                  <span>Mode Portrait (9:16)</span>
                  <button id="set-portrait" class="btn btn-sm ${s.portraitPreview ? 'btn-primary' : ''}" type="button">${s.portraitPreview ? 'Activé' : 'Désactivé'}</button>
                </div>`
          }
          <div class="setting-row">
            <span>Contrôles Tactiles</span>
            <button id="set-touch" class="btn btn-sm ${s.forceTouchControls ? 'btn-primary' : ''}" type="button">${s.forceTouchControls ? 'Toujours' : 'Auto'}</button>
          </div>
          <div class="setting-row">
            <span>Vibration Manette</span>
            <button id="set-vibe" class="btn btn-sm ${s.vibrationEnabled ? 'btn-primary' : ''}" type="button">${s.vibrationEnabled ? 'Activée' : 'Désactivée'}</button>
          </div>
        </div>
      `;
    } else if (this.settingsTab === 'keyboard') {
      bodyHtml = `
        <div class="panel-card">
          <h3 style="font-size:20px">COMMANDES CLAVIER (WINDOWS)</h3>
          <div class="keybind-grid">
            ${KEY_LABELS.map(
              (item) => `
              <div class="keybind-item">
                <span>${item.label}</span>
                <button class="btn btn-sm" data-rebind-key="${item.key}" type="button">${s.keyBindings[item.key].toUpperCase()}</button>
              </div>`
            ).join('')}
          </div>
        </div>
      `;
    } else if (this.settingsTab === 'gamepad') {
      bodyHtml = `
        <div class="panel-card">
          <h3 style="font-size:20px">MANETTE DUALSHOCK / DUALSENSE</h3>
          <div style="font-size:12px;color:var(--text-muted)">Statut : ${gp.connected ? gp.name : 'Aucune manette détectée (appuyez sur un bouton)'}</div>
          <div class="keybind-grid">
            ${GP_LABELS.map(
              (item) => `
              <div class="keybind-item">
                <span>${item.label}</span>
                <button class="btn btn-sm" data-rebind-gp="${item.key}" type="button">BTN ${s.gamepadBindings[item.key]}</button>
              </div>`
            ).join('')}
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="panel-card">
          <h3 style="font-size:20px">RÈGLES DE MATCH & SYSTÈME</h3>
          <div class="setting-row">
            <span>Rounds pour gagner</span>
            <select id="set-rounds" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
              ${[1, 2, 3].map((r) => `<option value="${r}" ${s.roundsToWin === r ? 'selected' : ''}>${r} Round(s)</option>`).join('')}
            </select>
          </div>
          <div class="setting-row">
            <span>Durée d’un round</span>
            <select id="set-time" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
              ${[60, 99, 120].map((t) => `<option value="${t}" ${s.roundTime === t ? 'selected' : ''}>${t} sec</option>`).join('')}
            </select>
          </div>
          <div class="setting-row">
            <span>Plein écran immersif</span>
            <button id="set-fullscreen" class="btn btn-sm" type="button">Activer</button>
          </div>
          <div class="setting-row">
            <span>Réinitialiser la progression</span>
            <button id="reset-save-btn" class="btn btn-sm" type="button">Réinitialiser</button>
          </div>
        </div>
      `;
    }

    el.innerHTML = `
      ${this.topbarHtml('Paramètres', 'menu')}
      <div class="content-wrap">
        <div class="settings-tabs">
          ${tabs
            .map(
              (t) =>
                `<button class="btn settings-tab ${this.settingsTab === t.id ? 'btn-primary' : ''}" data-set-tab="${t.id}" type="button">${t.label}</button>`
            )
            .join('')}
        </div>
        <div class="settings-scroll">
          ${bodyHtml}
        </div>
      </div>
      ${this.controllerHintHtml(true)}
    `;

    this.wireNavButtons(el);

    el.querySelectorAll<HTMLElement>('[data-set-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.settingsTab = tabBtn.dataset.setTab as SettingsTab;
        this.audio.playSfx('ui_nav');
        this.renderSettingsScreen();
      });
    });

    const updateVol = () => {
      const mEl = el.querySelector('#vol-master') as HTMLInputElement | null;
      const muEl = el.querySelector('#vol-music') as HTMLInputElement | null;
      const sfEl = el.querySelector('#vol-sfx') as HTMLInputElement | null;
      if (!mEl || !muEl || !sfEl) return;
      const m = Number(mEl.value);
      const mu = Number(muEl.value);
      const sf = Number(sfEl.value);
      this.save.updateSettings({ masterVolume: m, musicVolume: mu, sfxVolume: sf });
      this.audio.setVolumes(m, mu, sf);

      for (const slider of [mEl, muEl, sfEl]) {
        const lblId = slider.dataset.labelId;
        const prefix = slider.dataset.labelPrefix;
        if (lblId && prefix) {
          const lbl = el.querySelector(`#${lblId}`);
          if (lbl) lbl.textContent = `${prefix} (${Math.round(Number(slider.value) * 100)}%)`;
        }
      }
    };
    el.querySelector('#vol-master')?.addEventListener('input', updateVol);
    el.querySelector('#vol-music')?.addEventListener('input', updateVol);
    el.querySelector('#vol-sfx')?.addEventListener('input', updateVol);

    el.querySelector('#set-quality')?.addEventListener('change', (e) => {
      const q = (e.target as HTMLSelectElement).value as QualityPreset;
      this.save.updateSettings({ quality: q });
      this.quality.setPreset(q);
      this.actions.onQualityChange();
    });
    el.querySelector('#set-landscape-lock')?.addEventListener('click', () => {
      this.requestImmersiveLandscape();
    });
    el.querySelector('#set-portrait')?.addEventListener('click', () => {
      this.save.updateSettings({ portraitPreview: !s.portraitPreview });
      this.applyPortraitFrame();
      this.renderSettingsScreen();
    });
    el.querySelector('#set-touch')?.addEventListener('click', () => {
      this.save.updateSettings({ forceTouchControls: !s.forceTouchControls });
      this.updateTouchDeckVisibility();
      this.renderSettingsScreen();
    });
    el.querySelector('#set-vibe')?.addEventListener('click', () => {
      const next = !s.vibrationEnabled;
      this.save.updateSettings({ vibrationEnabled: next });
      this.input.setVibrationEnabled(next);
      this.renderSettingsScreen();
    });
    el.querySelector('#set-rounds')?.addEventListener('change', (e) => {
      this.save.updateSettings({ roundsToWin: Number((e.target as HTMLSelectElement).value) });
    });
    el.querySelector('#set-time')?.addEventListener('change', (e) => {
      this.save.updateSettings({ roundTime: Number((e.target as HTMLSelectElement).value) });
    });
    el.querySelector('#set-fullscreen')?.addEventListener('click', () => {
      this.requestImmersiveLandscape();
    });

    el.querySelectorAll<HTMLButtonElement>('[data-rebind-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.rebindKey as keyof KeyBindings;
        btn.textContent = '...';
        this.input.captureNextKey((newKey) => {
          const updated = { ...this.save.getSettings().keyBindings, [field]: newKey };
          this.save.updateSettings({ keyBindings: updated });
          this.input.setBindings(updated, this.save.getSettings().gamepadBindings);
          this.renderSettingsScreen();
        });
      });
    });

    el.querySelectorAll<HTMLButtonElement>('[data-rebind-gp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.rebindGp as keyof GamepadBindings;
        btn.textContent = 'Appuyez...';
        this.input.captureNextGamepadButton((btnIdx) => {
          const updated = { ...this.save.getSettings().gamepadBindings, [field]: btnIdx };
          this.save.updateSettings({ gamepadBindings: updated });
          this.input.setBindings(this.save.getSettings().keyBindings, updated);
          this.renderSettingsScreen();
        });
      });
    });

    el.querySelector('#reset-save-btn')?.addEventListener('click', () => {
      this.save.resetProgress();
      this.showToast('Progression réinitialisée');
      this.renderSettingsScreen();
    });

    if (this.gpNavActive) {
      this.restoreFocusOrFirst();
    }
  }

  private renderCreditsScreen(): void {
    const el = this.root.querySelector('#screen-credits')!;
    el.innerHTML = `
      ${this.topbarHtml('Crédits & Guide', 'menu')}
      <div class="content-wrap">
        <div class="settings-tabs" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          <button class="btn settings-tab ${this.creditsTab === 'controls' ? 'btn-primary' : ''}" data-cred-tab="controls" type="button">Commandes</button>
          <button class="btn settings-tab ${this.creditsTab === 'about' ? 'btn-primary' : ''}" data-cred-tab="about" type="button">À propos</button>
        </div>
        <div class="menu-scroll">
          ${
            this.creditsTab === 'controls'
              ? `
            <div class="panel-card">
              <h3 style="font-size:20px">GUIDE DES COMMANDES</h3>
              <div style="font-size:12px;color:var(--text-muted);line-height:1.55">
                <div><strong style="color:var(--text-primary)">Clavier Windows :</strong> A/D (bouger, double-tap sprinter) · W (saut) · S (accroupi) · J (léger □) · K (lourd △) · U (spéciale 25%) · L (ultime 100%) · I (garde ○) · E (projection) · Q (transformation 60%).</div>
                <div style="margin-top:6px"><strong style="color:var(--text-primary)">DualShock / DualSense :</strong> Stick/Croix · ✕ Saut / Valider · □ Léger · △ Lourd · ○ Garde / Retour · L1 Spéciale · R2 Ultime · R1 Projection · L2 Éveil · Options Pause.</div>
                <div style="margin-top:6px"><strong style="color:var(--text-primary)">Android Paysage :</strong> Joystick gauche (double-flick sprinter) + boutons tactiles multipoints à droite (masqués automatiquement si une manette est connectée).</div>
              </div>
            </div>`
              : `
            <div class="panel-card">
              <h2 style="font-size:26px">ANIME CLASH — ÉDITION SHINOBI</h2>
              <p style="margin:0;color:var(--text-muted);font-size:13px;line-height:1.55">
                Moteur de combat 2D temps réel sous Three.js WebGL avec spritesheets Chibi dessinées en cel-shading (23 états d’animation par personnage), 6 arènes en parallaxe, synthèse audio ninja Web Audio API et compatibilité Android Paysage, Windows Clavier et Sony DualShock / DualSense.
              </p>
            </div>`
          }
        </div>
      </div>
      ${this.controllerHintHtml(true)}
    `;
    this.wireNavButtons(el);
    el.querySelectorAll<HTMLElement>('[data-cred-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.creditsTab = tab.dataset.credTab as 'controls' | 'about';
        this.audio.playSfx('ui_nav');
        this.renderCreditsScreen();
      });
    });
    if (this.gpNavActive) {
      this.restoreFocusOrFirst();
    }
  }

  private launchCombat(p1: FighterId, p2: FighterId, stage: StageId, mode: GameMode): void {
    this.onlineModeActive = false;
    this.activeCombatP1Id = p1;
    this.activeCombatP2Id = p2;
    this.activeLocalHeroId = p1;
    this.paused = false;
    this.p1TrailHp = 100;
    this.p2TrailHp = 100;
    this.hudRefs.pauseBackdrop.classList.remove('open');
    this.hudRefs.resultBackdrop.classList.remove('open');
    this.hudRefs.trainingBar.style.display = mode === 'training' ? 'flex' : 'none';
    const restartBtn = this.root.querySelector<HTMLElement>('#pause-restart-btn');
    if (restartBtn) restartBtn.style.display = '';
    const quitBtn = this.root.querySelector<HTMLElement>('#pause-quit-btn');
    if (quitBtn) quitBtn.textContent = 'Menu';
    const resRematchBtn = this.root.querySelector<HTMLElement>('#result-rematch-btn');
    if (resRematchBtn) resRematchBtn.textContent = 'Rejouer';
    const resMenuBtn = this.root.querySelector<HTMLElement>('#result-menu-btn');
    if (resMenuBtn) resMenuBtn.textContent = 'Menu Principal';
    const hbBtn = this.root.querySelector('#tr-hitbox-btn');
    if (hbBtn) hbBtn.textContent = `Hitboxes : ${this.save.getSettings().showHitboxes ? 'On' : 'Off'}`;

    if (this.quality.isMobileDevice) {
      this.requestImmersiveLandscape();
    }
    this.input.syncGamepadEdgeBaseline();
    this.showScreen('combat');
    this.actions.onStartCombat({ p1, p2, stage, mode });
  }

  public enterOnlineCombat(p1: FighterId, p2: FighterId, localSlot: 0 | 1): void {
    this.onlineModeActive = true;
    this.activeCombatP1Id = p1;
    this.activeCombatP2Id = p2;
    this.activeLocalHeroId = localSlot === 0 ? p1 : p2;
    this.paused = false;
    this.p1TrailHp = 100;
    this.p2TrailHp = 100;
    this.hudRefs.pauseBackdrop.classList.remove('open');
    this.hudRefs.resultBackdrop.classList.remove('open');
    this.hudRefs.trainingBar.style.display = 'none';
    const restartBtn = this.root.querySelector<HTMLElement>('#pause-restart-btn');
    if (restartBtn) restartBtn.style.display = 'none';
    const quitBtn = this.root.querySelector<HTMLElement>('#pause-quit-btn');
    if (quitBtn) quitBtn.textContent = 'Abandonner';
    const resRematchBtn = this.root.querySelector<HTMLElement>('#result-rematch-btn');
    if (resRematchBtn) resRematchBtn.textContent = 'Revanche';
    const resMenuBtn = this.root.querySelector<HTMLElement>('#result-menu-btn');
    if (resMenuBtn) resMenuBtn.textContent = 'Salon En Ligne';

    if (this.quality.isMobileDevice) {
      this.requestImmersiveLandscape();
    }
    this.input.syncGamepadEdgeBaseline();
    this.showScreen('combat');
  }

  public isOnlineMode(): boolean {
    return this.onlineModeActive;
  }

  public isModalOpen(): boolean {
    return (
      this.paused ||
      this.hudRefs.pauseBackdrop.classList.contains('open') ||
      this.hudRefs.resultBackdrop.classList.contains('open')
    );
  }

  private renderPauseHeroInfo(heroId: FighterId): void {
    const container = this.hudRefs?.pauseHeroInfo;
    if (!container) return;
    const hero = getFighterById(heroId);
    const opponent = getFighterById(
      heroId === this.activeCombatP1Id ? this.activeCombatP2Id : this.activeCombatP1Id
    );
    const def = FIGHTER_BY_ID[hero.id];
    const pauseSub = this.hudRefs.pauseBackdrop.querySelector('.pause-modal-sub');
    if (pauseSub) {
      pauseSub.textContent = `${hero.name} vs ${opponent.name} · Attaques & Combinaisons`;
    }
    const combos: FighterComboDefinition[] = hero.commandProfile?.combos ?? [];

    const lightNames = def
      ? ['l1', 'l2', 'l3', 'air1']
          .map((sfx) => def.moves.find((m) => m.id.endsWith(`-${sfx}`))?.name)
          .filter(Boolean)
          .join(' · ')
      : `Attaque rapide · Enchaînement · Attaque aérienne`;
    const heavyNames = def
      ? ['h1', 'h2', 'h3', 'run1', 'run2']
          .map((sfx) => def.moves.find((m) => m.id.endsWith(`-${sfx}`))?.name)
          .filter(Boolean)
          .join(' · ')
      : `Attaque puissante · Projection`;
    const specialList = def
      ? ['sp1', 'sp2', 'sp3', 'sp4']
          .map((sfx) => def.moves.find((m) => m.id.endsWith(`-${sfx}`)))
          .filter((m): m is NonNullable<typeof m> => Boolean(m))
          .map((m) => `${m.name} (${m.resourceCost} EN)`)
      : hero.specialNames?.length
      ? hero.specialNames
      : [hero.specialName];

    const comboRowsHtml = combos
      .map((c) => {
        const costTag = c.ultCost ? `${c.ultCost}% ULT` : c.energyCost ? `${c.energyCost} EN` : 'Gratuit';
        return `
          <div class="pause-combo-row">
            <div class="pause-combo-name">${c.name} <span class="pause-combo-cost tabular">${costTag}</span></div>
            <div class="pause-combo-seq">${this.formatComboSequence(c.sequence)}</div>
          </div>
        `;
      })
      .join('');

    const authoredChainHtml = def
      ? `
        <div class="pause-section">
          <h4>Enchaînements recommandés</h4>
          <div class="pause-chains">
            <div><strong>Base :</strong> ${def.beginnerCombos.join(' · ')}</div>
            <div><strong>Intermédiaire :</strong> ${def.intermediateCombos.join(' · ')}</div>
            <div><strong>Avancé :</strong> ${def.advancedCombos.join(' · ')}</div>
            <div><strong>Combo Signature :</strong> ${def.signatureCombo}</div>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div class="pause-hero-card">
        <img src="${this.bank.getPortraitUrl(hero)}" alt="${hero.name}" class="pause-hero-portrait" />
        <div class="pause-hero-meta">
          <div class="pause-hero-title">
            <strong style="color:${hero.palette.primary}">${hero.name}</strong>
            <span>${this.getUniverseLabel(hero.universe)} · ${hero.archetype} · ${hero.element}</span>
          </div>
          <div class="pause-hero-sub">
            ${def ? `${def.martialStyle.join(' · ')}${def.weapons.primary.length ? ` · Arme : ${def.weapons.primary.join(', ')}` : ''}` : hero.shortBio}
          </div>
          <div class="pause-hero-resource">
            <strong>${hero.resourceProfile?.name ?? 'Énergie'} :</strong> ${hero.resourceProfile?.mechanic ?? 'Générée en attaque et garde.'}
          </div>
        </div>
      </div>

      <div class="pause-section">
        <h4>Attaques du héros</h4>
        <div class="pause-attack-list">
          <div><strong>Rapides (□ / Aérienne ✕+□) :</strong> ${lightNames}</div>
          <div><strong>Puissantes (△ / Course) :</strong> ${heavyNames}</div>
          <div><strong>Spéciales :</strong> ${specialList.join(' · ')}</div>
          <div><strong>Ultime (100% ULT) :</strong> ${hero.ultimateName} — ${hero.ultimateDesc}</div>
          ${
            hero.transformation
              ? `<div><strong style="color:${hero.transformation.accentColor}">Éveil :</strong> ${hero.transformation.name} (+${Math.round((hero.transformation.damageMult - 1) * 100)}% ATQ · ${hero.transformation.energyCost} EN)</div>`
              : ''
          }
          ${
            def
              ? `<div><strong>Défense & Contre :</strong> ${def.defense.guard} · <em>Parade :</em> ${def.defense.parry}</div>`
              : ''
          }
        </div>
      </div>

      <div class="pause-section">
        <h4>Combinaisons de touches</h4>
        <div class="pause-combo-grid">
          ${comboRowsHtml || '<div class="pause-combo-row">□ → □ → △ · Frappe spéciale · ○ Garde / ✕ Saut</div>'}
        </div>
      </div>

      ${authoredChainHtml}
    `;
    container.scrollTop = 0;
  }

  public togglePause(force?: boolean): void {
    if (this.currentScreen !== 'combat') return;
    if (this.hudRefs.resultBackdrop.classList.contains('open')) return;
    this.paused = force !== undefined ? force : !this.paused;
    if (this.paused) {
      if (this.onlineModeActive) {
        this.renderPauseHeroInfo(this.activeLocalHeroId);
      } else {
        this.renderPauseHeroInfo(this.activeCombatP1Id);
      }
    }
    this.hudRefs.pauseBackdrop.classList.toggle('open', this.paused);
    if (!this.onlineModeActive) {
      this.actions.onPauseToggle(this.paused);
    }
    this.input.syncGamepadEdgeBaseline();
    if (this.paused && (this.controllerStatus.connected || this.gpNavActive)) {
      this.ensureInitialGpFocus();
    } else {
      this.clearGpFocus();
    }
  }

  private getElementFocusKey(el: HTMLElement): string {
    if (el.id) return `#${el.id}`;
    const attrs = ['data-set-tab', 'data-cred-tab', 'data-uni-tab', 'data-slot-pick', 'data-fid', 'data-sid', 'data-diff', 'data-rebind-key', 'data-rebind-gp', 'data-nav'];
    for (const attr of attrs) {
      const val = el.getAttribute(attr);
      if (val) return `[${attr}="${val}"]`;
    }
    return '';
  }

  private getActiveNavContainer(): HTMLElement | null {
    if (this.currentScreen === 'combat') {
      if (this.hudRefs.resultBackdrop.classList.contains('open')) return this.hudRefs.resultBackdrop;
      if (this.hudRefs.pauseBackdrop.classList.contains('open')) return this.hudRefs.pauseBackdrop;
      return null;
    }
    return this.root.querySelector<HTMLElement>(`#screen-${this.currentScreen}`);
  }

  private getFocusableElements(): HTMLElement[] {
    const container = this.getActiveNavContainer();
    if (!container) return [];
    const candidates = Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input[type="range"]:not(:disabled), select:not(:disabled)'
      )
    );
    return candidates.filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
  }

  private clearGpFocus(): void {
    this.root.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
    this.focusedEl = null;
  }

  private setGpFocus(el: HTMLElement | null): void {
    this.root.querySelectorAll('.gp-focus').forEach((node) => node.classList.remove('gp-focus'));
    this.focusedEl = el;
    if (el) {
      el.classList.add('gp-focus');
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const key = this.getElementFocusKey(el);
      if (key) this.lastFocusKey = key;
    }
  }

  private restoreFocusOrFirst(): void {
    const items = this.getFocusableElements();
    if (items.length === 0) return;
    if (this.lastFocusKey) {
      const container = this.getActiveNavContainer();
      const matched = container?.querySelector<HTMLElement>(this.lastFocusKey);
      if (matched && items.includes(matched)) {
        this.setGpFocus(matched);
        return;
      }
    }
    this.setGpFocus(items[0]);
  }

  private ensureInitialGpFocus(): void {
    const items = this.getFocusableElements();
    if (items.length === 0) return;
    if (!this.focusedEl || !items.includes(this.focusedEl)) {
      const preferred =
        items.find((el) => el.classList.contains('btn-primary')) ??
        items.find((el) => !el.hasAttribute('data-nav')) ??
        items[0];
      this.setGpFocus(preferred);
    }
  }

  private moveGpFocus(dir: 'up' | 'down' | 'left' | 'right'): void {
    const items = this.getFocusableElements();
    if (items.length === 0) return;
    if (!this.focusedEl || !items.includes(this.focusedEl)) {
      this.setGpFocus(items[0]);
      return;
    }

    const rotated90 = this.isRootCssRotated90();
    const curRect = this.focusedEl.getBoundingClientRect();
    const cx = curRect.left + curRect.width * 0.5;
    const cy = curRect.top + curRect.height * 0.5;

    let best: HTMLElement | null = null;
    let bestScore = Infinity;

    for (const cand of items) {
      if (cand === this.focusedEl) continue;
      const r = cand.getBoundingClientRect();
      const tx = r.left + r.width * 0.5;
      const ty = r.top + r.height * 0.5;
      const rawDx = tx - cx;
      const rawDy = ty - cy;
      // Map physical bounding-box deltas back into visual UI coordinates when CSS-rotated 90deg clockwise
      const dx = rotated90 ? rawDy : rawDx;
      const dy = rotated90 ? -rawDx : rawDy;

      let primary = 0;
      let secondary = 0;
      if (dir === 'up') {
        if (dy >= -4) continue;
        primary = -dy;
        secondary = Math.abs(dx);
      } else if (dir === 'down') {
        if (dy <= 4) continue;
        primary = dy;
        secondary = Math.abs(dx);
      } else if (dir === 'left') {
        if (dx >= -4) continue;
        primary = -dx;
        secondary = Math.abs(dy);
      } else {
        if (dx <= 4) continue;
        primary = dx;
        secondary = Math.abs(dy);
      }

      const score = primary + secondary * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    // Scroll hero attacks/combos card with Up/Down when in the combat pause modal
    if (!best && this.currentScreen === 'combat' && this.hudRefs.pauseBackdrop.classList.contains('open')) {
      if (dir === 'up' || dir === 'down') {
        const delta = dir === 'down' ? 110 : -110;
        if (typeof this.hudRefs.pauseHeroInfo.scrollBy === 'function') {
          this.hudRefs.pauseHeroInfo.scrollBy({ top: delta, behavior: 'smooth' });
        } else {
          this.hudRefs.pauseHeroInfo.scrollTop += delta;
        }
        return;
      }
    }

    // Wrap cleanly only inside 1D combat modals (Result), never cross-axis on grids
    if (!best && this.currentScreen === 'combat') {
      const idx = items.indexOf(this.focusedEl);
      if (dir === 'down') {
        best = items[(idx + 1) % items.length];
      } else if (dir === 'up') {
        best = items[(idx - 1 + items.length) % items.length];
      }
    }

    if (best) {
      this.audio.playSfx('ui_nav');
      this.setGpFocus(best);
    }
  }

  public handleMenuNavigation(nav: MenuNavInput): void {
    if (!nav.fromGamepad) return;
    this.gpNavActive = true;
    this.audio.unlock();

    // Switch Settings, Credits, or Character Hub universe tabs cleanly with L1 / R1
    if (nav.tabPrev || nav.tabNext) {
      if (this.currentScreen === 'character_select') {
        const order = UNIVERSE_GROUPS.map((g) => g.id);
        const cur = order.indexOf(this.charUniverseFilter);
        const nextIdx = nav.tabNext
          ? (cur + 1) % order.length
          : (cur - 1 + order.length) % order.length;
        this.charUniverseFilter = order[nextIdx];
        this.lastFocusKey = `[data-uni-tab="${this.charUniverseFilter}"]`;
        this.audio.playSfx('ui_nav');
        this.renderCharacterSelect();
        return;
      }
      if (this.currentScreen === 'settings') {
        const order: SettingsTab[] = ['general', 'keyboard', 'gamepad', 'system'];
        const cur = order.indexOf(this.settingsTab);
        const nextIdx = nav.tabNext
          ? (cur + 1) % order.length
          : (cur - 1 + order.length) % order.length;
        this.settingsTab = order[nextIdx];
        this.lastFocusKey = `[data-set-tab="${this.settingsTab}"]`;
        this.audio.playSfx('ui_nav');
        this.renderSettingsScreen();
        return;
      }
      if (this.currentScreen === 'credits') {
        this.creditsTab = this.creditsTab === 'controls' ? 'about' : 'controls';
        this.lastFocusKey = `[data-cred-tab="${this.creditsTab}"]`;
        this.audio.playSfx('ui_nav');
        this.renderCreditsScreen();
        return;
      }
    }

    // Circle / B -> Back or Resume
    if (nav.back) {
      if (this.currentScreen === 'combat' && this.paused) {
        this.audio.playSfx('ui_nav');
        this.togglePause(false);
        return;
      }
      const container = this.getActiveNavContainer();
      const backBtn =
        container?.querySelector<HTMLElement>('[data-nav]') ??
        container?.querySelector<HTMLElement>('#online-back-btn');
      if (backBtn) {
        backBtn.click();
        return;
      }
    }

    // Options / Start -> Trigger primary screen CTA
    if (nav.start) {
      const container = this.getActiveNavContainer();
      const primarySelectors = [
        '#title-start-btn',
        '#char-next-btn',
        '#stage-fight-btn',
        '#tourn-fight-btn',
        '#story-start-btn',
        '#tr-go-btn',
        '#online-ready-btn',
        '#online-random-btn',
        '#pause-resume-btn',
        '#result-next-btn',
        '#result-rematch-btn',
      ];
      for (const sel of primarySelectors) {
        const btn = container?.querySelector<HTMLElement>(sel);
        if (btn && btn.getBoundingClientRect().width > 0) {
          btn.click();
          return;
        }
      }
    }

    this.ensureInitialGpFocus();

    // Native Range Slider adjustment with Left/Right without losing focus
    if (
      this.focusedEl instanceof HTMLInputElement &&
      this.focusedEl.type === 'range' &&
      (nav.left || nav.right)
    ) {
      const step = Number(this.focusedEl.step || 0.05);
      const cur = Number(this.focusedEl.value);
      const next = Math.max(
        Number(this.focusedEl.min || 0),
        Math.min(Number(this.focusedEl.max || 1), cur + (nav.right ? step : -step))
      );
      this.focusedEl.value = next.toFixed(2);
      this.focusedEl.dispatchEvent(new Event('input', { bubbles: true }));
      this.audio.playSfx('ui_nav');
      return;
    }

    // Native <select> cycling with Left/Right or Confirm
    if (
      this.focusedEl instanceof HTMLSelectElement &&
      (nav.left || nav.right || nav.confirm)
    ) {
      const len = this.focusedEl.options.length;
      if (len > 0) {
        const delta = nav.left ? -1 : 1;
        this.focusedEl.selectedIndex = (this.focusedEl.selectedIndex + delta + len) % len;
        this.focusedEl.dispatchEvent(new Event('change', { bubbles: true }));
        this.audio.playSfx('ui_nav');
      }
      return;
    }

    if (nav.up) this.moveGpFocus('up');
    else if (nav.down) this.moveGpFocus('down');
    else if (nav.left) this.moveGpFocus('left');
    else if (nav.right) this.moveGpFocus('right');

    if (nav.confirm && this.focusedEl) {
      this.lastFocusKey = this.getElementFocusKey(this.focusedEl);
      this.focusedEl.click();
      if (this.gpNavActive && this.currentScreen !== 'combat') {
        this.restoreFocusOrFirst();
      }
    }
  }

  public updateCombatHud(
    p1: FighterRuntimeSnapshot,
    p2: FighterRuntimeSnapshot,
    timer: number,
    round: number,
    roundsToWin: number
  ): void {
    this.activeCombatP1Id = p1.id;
    this.activeCombatP2Id = p2.id;
    const f1 = getFighterById(p1.id);
    const f2 = getFighterById(p2.id);

    this.hudRefs.p1Name.textContent = p1.transformed && p1.transformName ? `${f1.name} ★` : f1.name;
    this.hudRefs.p2Name.textContent = p2.transformed && p2.transformName ? `${f2.name} ★` : f2.name;
    this.hudRefs.p1Avatar.src = this.bank.getPortraitUrl(f1);
    this.hudRefs.p2Avatar.src = this.bank.getPortraitUrl(f2);

    const p1Pct = Math.max(0, Math.min(100, (p1.hp / p1.maxHp) * 100));
    const p2Pct = Math.max(0, Math.min(100, (p2.hp / p2.maxHp) * 100));

    this.p1TrailHp = Math.max(p1Pct, this.p1TrailHp - 0.65);
    this.p2TrailHp = Math.max(p2Pct, this.p2TrailHp - 0.65);

    this.hudRefs.p1Hp.style.width = `${p1Pct}%`;
    this.hudRefs.p1Trail.style.width = `${this.p1TrailHp}%`;
    this.hudRefs.p2Hp.style.width = `${p2Pct}%`;
    this.hudRefs.p2Trail.style.width = `${this.p2TrailHp}%`;

    const updateResourceHud = (
      bar: HTMLElement,
      label: HTMLElement,
      detail: HTMLElement,
      fighter: FighterConfig,
      runtime: FighterRuntimeSnapshot
    ) => {
      const percent = Math.max(0, Math.min(100, (runtime.energy / Math.max(1, runtime.resourceMax)) * 100));
      bar.style.width = `${percent}%`;
      const kind = runtime.resourceKind;
      for (const resourceKind of ['resonance', 'heat', 'marks', 'charges', 'stamina', 'rage', 'solar', 'concentration']) {
        bar.classList.toggle(`resource-${resourceKind}`, kind === resourceKind);
      }
      const column = bar.closest('.resource-meter-column');
      if (column) {
        for (const resourceKind of ['resonance', 'heat', 'marks', 'charges', 'stamina', 'rage', 'solar', 'concentration']) {
          column.classList.toggle(`resource-layout-${resourceKind}`, kind === resourceKind);
        }
        column.classList.toggle('resource-state-overheated', runtime.resourceOverheated);
      }
      bar.classList.toggle('resource-overheated', runtime.resourceOverheated);
      const profile = fighter.resourceProfile;
      const resourceName = profile?.name ?? 'ÉNERGIE';
      const stacks = runtime.resourceStacks;
      const shortLabels: Record<string, string> = {
        resonance: 'RÉSONANCE', heat: 'CHALEUR', marks: 'MARQUES', charges: 'CHARGES',
        stamina: 'ENDURANCE', rage: 'RAGE', solar: 'SOLEIL', concentration: 'FOCUS',
      };
      label.textContent = shortLabels[kind] ?? resourceName.toLocaleUpperCase('fr-FR');
      label.title = profile?.mechanic ?? 'Jauge d’énergie';
      const statusByKind: Record<string, string> = {
        resonance: `${Math.round(percent)}% disponible`,
        heat: runtime.resourceOverheated ? 'SURCHAUFFE · SPÉCIALES BLOQUÉES' : `${Math.round(percent)}% chaleur`,
        marks: `${stacks} sceau${stacks === 1 ? '' : 'x'}`,
        charges: `${stacks} charge${stacks === 1 ? '' : 's'}`,
        stamina: `${Math.round(percent)}% endurance`,
        rage: `${stacks} palier${stacks === 1 ? '' : 's'} de rage`,
        solar: percent >= 90 ? 'PLEIN SOLEIL · BONUS ACTIF' : `${Math.round(percent)}% solaire`,
        concentration: `${Math.round(percent)}% concentration`,
      };
      detail.textContent = statusByKind[kind] ?? resourceName;
      detail.title = profile?.mechanic ?? resourceName;
      detail.classList.toggle('is-alert', runtime.resourceOverheated);
      detail.classList.toggle('is-primed', kind === 'solar' && percent >= 90);
      detail.setAttribute('aria-label', `${resourceName} : ${statusByKind[kind] ?? Math.round(percent) + '%'}`);
      label.setAttribute('aria-label', `${resourceName}, ${Math.round(percent)} pour cent`);
    };
    updateResourceHud(this.hudRefs.p1Energy, this.hudRefs.p1ResourceLabel, this.hudRefs.p1ResourceDetail, f1, p1);
    updateResourceHud(this.hudRefs.p2Energy, this.hudRefs.p2ResourceLabel, this.hudRefs.p2ResourceDetail, f2, p2);
    this.hudRefs.p1Ult.style.width = `${p1.ult}%`;
    this.hudRefs.p2Ult.style.width = `${p2.ult}%`;
    this.hudRefs.p1Guard.style.width = `${p1.guardGauge}%`;
    this.hudRefs.p2Guard.style.width = `${p2.guardGauge}%`;
    this.hudRefs.p1Ult.classList.toggle('ready', p1.ult >= 100);
    this.hudRefs.p2Ult.classList.toggle('ready', p2.ult >= 100);

    this.hudRefs.timer.textContent = String(timer);
    this.hudRefs.roundLabel.textContent = `ROUND ${round}`;

    const renderOrbs = (won: number) =>
      Array.from({ length: roundsToWin }, (_, i) => `<span class="round-orb ${i < won ? 'won' : ''}"></span>`).join('');
    this.hudRefs.p1Rounds.innerHTML = renderOrbs(p1.roundsWon);
    this.hudRefs.p2Rounds.innerHTML = renderOrbs(p2.roundsWon);

    if (p1.comboCount >= 2) {
      this.hudRefs.p1Combo.textContent = `${p1.comboCount} HIT COMBO !`;
      this.hudRefs.p1Combo.classList.add('show');
    } else {
      this.hudRefs.p1Combo.classList.remove('show');
    }

    if (p2.comboCount >= 2) {
      this.hudRefs.p2Combo.textContent = `${p2.comboCount} HIT COMBO !`;
      this.hudRefs.p2Combo.classList.add('show');
    } else {
      this.hudRefs.p2Combo.classList.remove('show');
    }
  }

  public setAnnouncement(title: string, sub = ''): void {
    this.hudRefs.announceTitle.textContent = title;
    this.hudRefs.announceSub.textContent = sub;
  }

  public spawnDamagePop(normX: number, normY: number, amount: number, label?: string): void {
    const el = document.createElement('div');
    el.className = 'dmg-pop';
    el.style.left = `${normX * 100}%`;
    el.style.top = `${normY * 100}%`;
    el.textContent = label ? `${label}${amount > 0 ? ` · ${amount}` : ''}` : `-${amount}`;
    this.hudRefs.damageLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 660);
  }

  public showMatchResult(opts: {
    won: boolean;
    title: string;
    subtitle: string;
    nextLabel?: string;
    onNext?: () => void;
  }): void {
    this.hudRefs.resultTitle.textContent = opts.title;
    this.hudRefs.resultTitle.style.color = opts.won ? '#fde047' : '#ff4b5c';
    this.hudRefs.resultSub.textContent = opts.subtitle;

    const nextBtn = this.hudRefs.resultNextBtn;
    if (opts.onNext && opts.nextLabel) {
      nextBtn.style.display = 'inline-flex';
      nextBtn.textContent = opts.nextLabel;
      nextBtn.onclick = () => {
        this.hudRefs.resultBackdrop.classList.remove('open');
        opts.onNext!();
      };
    } else {
      nextBtn.style.display = 'none';
    }

    this.hudRefs.resultBackdrop.classList.add('open');
    if (this.controllerStatus.connected || this.gpNavActive) {
      this.input.syncGamepadEdgeBaseline();
      this.ensureInitialGpFocus();
    }
  }
}
