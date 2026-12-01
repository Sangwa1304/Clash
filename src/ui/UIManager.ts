import { SpritesheetBank } from '../animations/spritesheetGenerator';
import { AudioEngine } from '../audio/AudioEngine';
import { FIGHTERS, getFighterById } from '../characters/roster';
import { ControllerStatus, InputManager } from '../controls/InputManager';
import { QualityManager } from '../core/QualityManager';
import { SaveSystem } from '../core/SaveSystem';
import {
  AIDifficulty,
  FighterId,
  FighterRuntimeSnapshot,
  GamepadBindings,
  GameMode,
  KeyBindings,
  QualityPreset,
  ScreenId,
  StageId,
} from '../core/types';
import { STAGES, getStageById } from '../stages/stages';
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
  { key: 'pause', label: 'Pause' },
];

const GP_LABELS: Array<{ key: keyof GamepadBindings; label: string }> = [
  { key: 'jump', label: 'Saut (Croix)' },
  { key: 'light', label: 'Léger (Carré)' },
  { key: 'heavy', label: 'Lourd (Triangle)' },
  { key: 'special', label: 'Spéciale (Rond)' },
  { key: 'ultimate', label: 'Ultime (R2)' },
  { key: 'guard', label: 'Garde (L1)' },
  { key: 'pause', label: 'Pause (Options)' },
];

export class UIManager {
  private readonly root: HTMLElement;
  private readonly save: SaveSystem;
  private readonly bank: SpritesheetBank;
  private readonly audio: AudioEngine;
  private readonly input: InputManager;
  private readonly modes: GameModesManager;
  private readonly quality: QualityManager;
  private readonly actions: UIActions;

  private currentScreen: ScreenId = 'title';
  private pendingMode: GameMode = 'quick';
  private selectedP1: FighterId = 'kaito';
  private selectedP2: FighterId = 'ryuzen';
  private selectedStage: StageId = 'ninja_temple';
  private paused = false;
  private p1TrailHp = 100;
  private p2TrailHp = 100;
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
    p1Ult: HTMLElement;
    p2Energy: HTMLElement;
    p2Ult: HTMLElement;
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
    actions: UIActions
  ) {
    this.root = root;
    this.save = save;
    this.bank = bank;
    this.audio = audio;
    this.input = input;
    this.modes = modes;
    this.quality = quality;
    this.actions = actions;

    this.buildShell();
    this.applyPortraitFrame();
    this.showScreen('title');

    this.input.setCallbacks({
      onJoyVisual: (dx, dy, active) => {
        if (!this.hudRefs?.joyKnob) return;
        this.hudRefs.joyKnob.style.transform = `translate(${dx}px, ${dy}px) scale(${active ? 1.08 : 1})`;
      },
      onControllerChange: (status) => {
        this.controllerStatus = status;
        this.showToast(
          status.connected
            ? `${status.name} connectée${status.hasVibration ? ' · Vibration active' : ''}`
            : 'Manette déconnectée'
        );
        if (this.currentScreen === 'menu' || this.currentScreen === 'settings') {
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

  private buildShell(): void {
    this.root.innerHTML = `
      <div id="screen-title" class="screen title-screen"></div>
      <div id="screen-menu" class="screen"></div>
      <div id="screen-character_select" class="screen"></div>
      <div id="screen-stage_select" class="screen"></div>
      <div id="screen-tournament" class="screen"></div>
      <div id="screen-story" class="screen"></div>
      <div id="screen-training" class="screen"></div>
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
                  <div class="meter-box"><div id="hud-p1-energy" class="meter-energy" style="width:25%"></div></div>
                  <div class="meter-box"><div id="hud-p1-ult" class="meter-ult" style="width:0%"></div></div>
                </div>
              </div>

              <div class="hud-center">
                <div class="hud-center-row">
                  <div id="hud-timer" class="hud-timer tabular">99</div>
                  <button id="hud-pause-btn" class="btn btn-sm hud-pause-btn" type="button" aria-label="Pause">II</button>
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
                  <div class="meter-box"><div id="hud-p2-energy" class="meter-energy" style="width:25%"></div></div>
                  <div class="meter-box"><div id="hud-p2-ult" class="meter-ult" style="width:0%"></div></div>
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
            <div class="combat-modal">
              <h2>PAUSE</h2>
              <button id="pause-resume-btn" class="btn btn-primary" type="button">Reprendre</button>
              <button id="pause-restart-btn" class="btn" type="button">Recommencer le combat</button>
              <button id="pause-quit-btn" class="btn btn-ghost" type="button">Retour au menu</button>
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
          <div id="virtual-joystick" class="joystick-zone">
            <div id="joystick-knob" class="joystick-knob"></div>
          </div>
          <div class="touch-actions-grid">
            <button class="touch-btn btn-light" data-touch="light" type="button">LÉGER</button>
            <button class="touch-btn" data-touch="heavy" type="button">LOURD</button>
            <button class="touch-btn btn-spec" data-touch="special" type="button">SPÉCIAL</button>
            <button class="touch-btn" data-touch="jump" type="button">SAUT</button>
            <button class="touch-btn" data-touch="guard" type="button">GARDE</button>
            <button class="touch-btn btn-ult" data-touch="ultimate" type="button">ULTIME</button>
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
      p1Ult: this.root.querySelector('#hud-p1-ult')!,
      p2Energy: this.root.querySelector('#hud-p2-energy')!,
      p2Ult: this.root.querySelector('#hud-p2-ult')!,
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
      resultBackdrop: this.root.querySelector('#combat-result-modal')!,
      resultTitle: this.root.querySelector('#result-title')!,
      resultSub: this.root.querySelector('#result-sub')!,
      resultNextBtn: this.root.querySelector('#result-next-btn')!,
      toast: this.root.querySelector('#controller-toast')!,
    };

    // Bind virtual joystick & multi-touch arcade buttons
    this.input.bindVirtualJoystick(this.root.querySelector('#virtual-joystick')!);
    this.root.querySelectorAll<HTMLElement>('[data-touch]').forEach((btn) => {
      const action = btn.dataset.touch as 'light' | 'heavy' | 'special' | 'jump' | 'guard' | 'ultimate';
      this.input.bindTouchButton(btn, action);
    });

    this.root.querySelector('#hud-pause-btn')?.addEventListener('click', () => {
      this.togglePause();
    });
    this.root.querySelector('#pause-resume-btn')?.addEventListener('click', () => {
      this.togglePause(false);
    });
    this.root.querySelector('#pause-restart-btn')?.addEventListener('click', () => {
      this.togglePause(false);
      this.actions.onRematch();
    });
    this.root.querySelector('#pause-quit-btn')?.addEventListener('click', () => {
      this.togglePause(false);
      this.actions.onExitCombat();
      this.showScreen('menu');
    });

    this.root.querySelector('#result-rematch-btn')?.addEventListener('click', () => {
      this.hudRefs.resultBackdrop.classList.remove('open');
      this.actions.onRematch();
    });
    this.root.querySelector('#result-menu-btn')?.addEventListener('click', () => {
      this.hudRefs.resultBackdrop.classList.remove('open');
      this.actions.onExitCombat();
      this.showScreen('menu');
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
    this.root.classList.toggle('portrait-frame', s.portraitPreview);
    this.updateTouchDeckVisibility();
  }

  public updateTouchDeckVisibility(): void {
    if (!this.hudRefs?.touchDeck) return;
    const s = this.save.getSettings();
    const isPortrait = s.portraitPreview || window.innerHeight > window.innerWidth;
    const isTouchCapable =
      s.forceTouchControls ||
      s.portraitPreview ||
      this.quality.isMobileDevice ||
      navigator.maxTouchPoints > 0 ||
      isPortrait;

    this.hudRefs.touchDeck.classList.toggle('visible', isTouchCapable);
    this.hudRefs.touchDeck.classList.toggle('overlay-mode', isTouchCapable && !isPortrait);
  }

  public showScreen(id: ScreenId): void {
    this.currentScreen = id;
    this.root.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    const target = this.root.querySelector(`#screen-${id}`);
    target?.classList.add('active');

    if (id !== 'combat') {
      this.audio.playMusic('menu');
      this.renderCurrentScreen();
    } else {
      this.updateTouchDeckVisibility();
    }
  }

  public getCurrentScreen(): ScreenId {
    return this.currentScreen;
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
    const portraits = FIGHTERS.map(
      (f) => `<div class="title-portrait-card" title="${f.name}"><img src="${this.bank.getPortraitUrl(f)}" alt="${f.name}" /></div>`
    ).join('');

    el.innerHTML = `
      <div class="topbar" style="background:transparent;border:0">
        <div class="brand-mark"><span>ANIME</span> CLASH</div>
        <div class="topbar-meta">Édition Shinobi · Android / Windows / DualShock</div>
        <button id="btn-fullscreen" class="btn btn-sm btn-ghost" type="button">Plein écran</button>
      </div>
      <div class="title-hero">
        <h1 class="title-logo"><span>ANIME</span><br>CLASH</h1>
        <p class="title-sub">Jeu de combat 2D Chibi Action avec 8 combattants originaux, 6 arènes en parallaxe et attaques ultimes cinématiques.</p>
        <div class="title-showcase">${portraits}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px">
          <button id="title-start-btn" class="btn btn-primary" type="button">Entrer dans l’arène</button>
        </div>
      </div>
      <div style="text-align:center;font-size:12px;color:var(--text-muted)">
        Clavier (A/D/W/S + J/K/U/L/I) · Tactile Portrait · Sony DualShock / DualSense
      </div>
    `;

    el.querySelector('#title-start-btn')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('ui_confirm');
      this.showScreen('menu');
    });

    el.querySelector('#btn-fullscreen')?.addEventListener('click', () => {
      this.audio.unlock();
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  private renderMainMenu(): void {
    const el = this.root.querySelector('#screen-menu')!;
    const data = this.save.getData();
    const gp = this.controllerStatus;

    el.innerHTML = `
      ${this.topbarHtml('Menu Principal', 'title')}
      <div class="menu-body">
        <nav class="menu-nav">
          <button id="go-quick" class="btn btn-primary menu-btn" type="button">
            <span>Combat Rapide</span><small>1v1 libre</small>
          </button>
          <button id="go-tournament" class="btn menu-btn" type="button">
            <span>Mode Tournoi</span><small>${data.unlockedFighters.length}/8 combattants</small>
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
            <button id="menu-portrait-toggle" class="btn btn-sm" type="button">
              ${data.settings.portraitPreview ? 'Vue Desktop' : 'Aperçu Portrait 9:16'}
            </button>
          </div>
          <p style="margin:0;color:var(--text-muted);line-height:1.6;font-size:14px">
            Maîtrisez les enchaînements légers et lourds, déclenchez des parades parfaites en bloquant au bon moment, et remplissez votre jauge ultime pour lancer des attaques cinématiques dévastatrices.
          </p>
          <div class="stats-row tabular">
            <div class="stat-cell"><strong>${data.totalWins}</strong><span>Victoires totales</span></div>
            <div class="stat-cell"><strong>${data.tournamentWins}</strong><span>Tournois gagnés</span></div>
            <div class="stat-cell"><strong>${data.unlockedFighters.length} / 8</strong><span>Combattants débloqués</span></div>
          </div>
        </section>
      </div>
    `;

    this.wireNavButtons(el);

    el.querySelector('#go-quick')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'quick';
      this.showScreen('character_select');
    });
    el.querySelector('#go-tournament')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'tournament';
      this.showScreen('tournament');
    });
    el.querySelector('#go-story')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'story';
      this.showScreen('story');
    });
    el.querySelector('#go-survival')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'survival';
      this.modes.resetSurvival();
      this.showScreen('character_select');
    });
    el.querySelector('#go-training')?.addEventListener('click', () => {
      this.audio.playSfx('ui_select');
      this.pendingMode = 'training';
      this.showScreen('training');
    });
    el.querySelector('#menu-portrait-toggle')?.addEventListener('click', () => {
      const cur = this.save.getSettings().portraitPreview;
      this.save.updateSettings({ portraitPreview: !cur });
      this.applyPortraitFrame();
      this.renderMainMenu();
    });
  }

  private renderCharacterSelect(): void {
    const el = this.root.querySelector('#screen-character_select')!;
    const hero = getFighterById(this.selectedP1);
    const settings = this.save.getSettings();

    const tilesHtml = FIGHTERS.map((f) => {
      const unlocked = this.save.isFighterUnlocked(f.id);
      const isSelected = f.id === this.selectedP1;
      return `
        <button class="fighter-tile ${isSelected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-fid="${f.id}" type="button" ${unlocked ? '' : 'disabled'}>
          <img src="${this.bank.getPortraitUrl(f)}" alt="${f.name}" />
          <div class="fighter-tile-name">${unlocked ? f.name : 'VERROUILLÉ'}</div>
          <div class="fighter-tile-sub">${unlocked ? f.title : 'Débloquer en Tournoi'}</div>
        </button>
      `;
    }).join('');

    const oppOptions = FIGHTERS.filter((f) => f.id !== this.selectedP1)
      .map((f) => `<option value="${f.id}" ${f.id === this.selectedP2 ? 'selected' : ''}>${f.name} — ${f.title}</option>`)
      .join('');

    el.innerHTML = `
      ${this.topbarHtml(`Sélection du Combattant · ${this.pendingMode.toUpperCase()}`, 'menu')}
      <div class="select-layout">
        <div>
          <div class="fighter-grid">${tilesHtml}</div>
          ${
            this.pendingMode === 'quick' || this.pendingMode === 'training'
              ? `
            <div class="panel-card" style="margin-top:16px">
              <div class="setting-row" style="padding:0;border:0">
                <label for="opp-select" style="font-weight:600;font-size:14px">Adversaire (IA)</label>
                <select id="opp-select" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
                  ${oppOptions}
                </select>
              </div>
              <div class="setting-row" style="padding:0;border:0">
                <span style="font-weight:600;font-size:14px">Difficulté IA</span>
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

        <aside class="detail-panel">
          <div class="detail-header">
            <img class="detail-portrait" src="${this.bank.getPortraitUrl(hero)}" alt="${hero.name}" />
            <div>
              <h2 style="font-size:30px;color:${hero.palette.primary}">${hero.name}</h2>
              <div style="font-size:13px;color:var(--text-muted)">${hero.title} · ${hero.element}</div>
              <div style="font-size:12px;color:var(--accent-gold);margin-top:3px">${hero.archetype}</div>
            </div>
          </div>
          <p style="margin:0;font-size:13px;color:var(--text-muted);line-height:1.5">${hero.shortBio}</p>
          <div class="stat-bars">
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
          <div style="font-size:12px;line-height:1.5;border-top:1px solid var(--border-subtle);padding-top:10px">
            <div><strong style="color:var(--accent-cyan)">Spéciale :</strong> ${hero.specialName} — ${hero.specialDesc}</div>
            <div style="margin-top:4px"><strong style="color:var(--accent-gold)">Ultime :</strong> ${hero.ultimateName} — ${hero.ultimateDesc}</div>
          </div>
          <button id="char-next-btn" class="btn btn-primary" type="button">
            ${this.pendingMode === 'survival' ? 'Lancer la Survie' : 'Choisir l’Arène'}
          </button>
        </aside>
      </div>
    `;

    this.wireNavButtons(el);

    el.querySelectorAll<HTMLElement>('[data-fid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.fid as FighterId;
        this.selectedP1 = fid;
        if (this.selectedP2 === fid) {
          this.selectedP2 = FIGHTERS.find((f) => f.id !== fid)?.id ?? 'ryuzen';
        }
        this.audio.playSfx('ui_select');
        this.renderCharacterSelect();
      });
    });

    el.querySelector('#opp-select')?.addEventListener('change', (e) => {
      this.selectedP2 = (e.target as HTMLSelectElement).value as FighterId;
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
      if (this.pendingMode === 'survival') {
        const next = this.modes.nextSurvivalOpponent(this.selectedP1);
        this.launchCombat(this.selectedP1, next.opponentId, next.stageId, 'survival');
      } else {
        this.showScreen('stage_select');
      }
    });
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
      <div style="padding:0 24px 24px;display:flex;justify-content:center">
        <button id="stage-fight-btn" class="btn btn-primary" type="button">Lancer le Combat !</button>
      </div>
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
  }

  private renderTournamentScreen(): void {
    const el = this.root.querySelector('#screen-tournament')!;
    const unlocked = FIGHTERS.filter((f) => this.save.isFighterUnlocked(f.id));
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
          <div style="font-size:11px;color:var(--text-muted)">ÉTAPE ${idx + 1}</div>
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
        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
            <div>
              <h2 style="font-size:30px">ARBRE DU TOURNOI</h2>
              <p style="margin:4px 0 0;font-size:13px;color:var(--text-muted)">
                Remportez 4 duels consécutifs pour devenir champion et débloquer de nouveaux combattants.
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
  }

  private renderTrainingScreen(): void {
    const el = this.root.querySelector('#screen-training')!;
    const unlocked = FIGHTERS.filter((f) => this.save.isFighterUnlocked(f.id));
    el.innerHTML = `
      ${this.topbarHtml('Mode Entraînement', 'menu')}
      <div class="content-wrap">
        <div class="panel-card">
          <h2 style="font-size:30px">DOJO D’ENTRAÎNEMENT</h2>
          <p style="margin:0;color:var(--text-muted);font-size:14px">
            Énergie et jauge ultime illimitées, affichage des dégâts en direct et visualisation des hitboxes / hurtboxes.
          </p>
          <div class="setting-row">
            <label for="tr-p1">Votre Combattant</label>
            <select id="tr-p1" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
              ${unlocked.map((f) => `<option value="${f.id}" ${f.id === this.selectedP1 ? 'selected' : ''}>${f.name}</option>`).join('')}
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
  }

  private renderSettingsScreen(): void {
    const el = this.root.querySelector('#screen-settings')!;
    const s = this.save.getSettings();
    const gp = this.controllerStatus;

    el.innerHTML = `
      ${this.topbarHtml('Paramètres', 'menu')}
      <div class="content-wrap">
        <div class="panel-card">
          <h3 style="font-size:24px">AUDIO</h3>
          <div class="setting-row">
            <span>Volume Général (${Math.round(s.masterVolume * 100)}%)</span>
            <input id="vol-master" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" />
          </div>
          <div class="setting-row">
            <span>Musique (${Math.round(s.musicVolume * 100)}%)</span>
            <input id="vol-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" />
          </div>
          <div class="setting-row">
            <span>Effets Sonores (${Math.round(s.sfxVolume * 100)}%)</span>
            <input id="vol-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" />
          </div>
        </div>

        <div class="panel-card">
          <h3 style="font-size:24px">AFFICHAGE & PERFORMANCE ANDROID</h3>
          <div class="setting-row">
            <span>Qualité Graphique</span>
            <select id="set-quality" class="btn btn-sm" style="font-family:var(--font-body);text-transform:none">
              ${(['auto', 'low', 'medium', 'high'] as QualityPreset[])
                .map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q.toUpperCase()}</option>`)
                .join('')}
            </select>
          </div>
          <div class="setting-row">
            <span>Mode Portrait Android (9:16)</span>
            <button id="set-portrait" class="btn btn-sm ${s.portraitPreview ? 'btn-primary' : ''}" type="button">${s.portraitPreview ? 'Activé' : 'Désactivé'}</button>
          </div>
          <div class="setting-row">
            <span>Contrôles Tactiles à l’écran</span>
            <button id="set-touch" class="btn btn-sm ${s.forceTouchControls ? 'btn-primary' : ''}" type="button">${s.forceTouchControls ? 'Toujours' : 'Auto'}</button>
          </div>
          <div class="setting-row">
            <span>Vibration Manette</span>
            <button id="set-vibe" class="btn btn-sm ${s.vibrationEnabled ? 'btn-primary' : ''}" type="button">${s.vibrationEnabled ? 'Activée' : 'Désactivée'}</button>
          </div>
        </div>

        <div class="panel-card">
          <h3 style="font-size:24px">COMMANDES CLAVIER (WINDOWS)</h3>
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

        <div class="panel-card">
          <h3 style="font-size:24px">MANETTE SONY DUALSHOCK / DUALSENSE</h3>
          <div style="font-size:13px;color:var(--text-muted)">Statut : ${gp.connected ? gp.name : 'Aucune manette détectée (appuyez sur un bouton)'}</div>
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

        <div class="panel-card" style="flex-direction:row;justify-content:space-between;align-items:center">
          <span style="font-size:13px;color:var(--text-muted)">Réinitialiser la progression et les déblocages</span>
          <button id="reset-save-btn" class="btn btn-sm" type="button">Réinitialiser</button>
        </div>
      </div>
    `;

    this.wireNavButtons(el);

    const updateVol = () => {
      const m = Number((el.querySelector('#vol-master') as HTMLInputElement).value);
      const mu = Number((el.querySelector('#vol-music') as HTMLInputElement).value);
      const sf = Number((el.querySelector('#vol-sfx') as HTMLInputElement).value);
      this.save.updateSettings({ masterVolume: m, musicVolume: mu, sfxVolume: sf });
      this.audio.setVolumes(m, mu, sf);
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
  }

  private renderCreditsScreen(): void {
    const el = this.root.querySelector('#screen-credits')!;
    el.innerHTML = `
      ${this.topbarHtml('Crédits & Guide', 'menu')}
      <div class="content-wrap">
        <div class="panel-card">
          <h2 style="font-size:32px">ANIME CLASH — ÉDITION SHINOBI</h2>
          <p style="margin:0;color:var(--text-muted);line-height:1.6">
            Moteur de combat 2D temps réel sous Three.js WebGL avec spritesheets Chibi dessinées en cel-shading (19 états d’animation par personnage), 6 arènes en parallaxe, synthèse audio ninja Web Audio API et compatibilité complète Android Portrait Tactile, Windows Clavier et Sony DualShock / DualSense.
          </p>
        </div>
        <div class="panel-card">
          <h3 style="font-size:24px">GUIDE RAPIDE DES COMMANDES</h3>
          <div style="font-size:13px;color:var(--text-muted);line-height:1.7">
            <div><strong style="color:var(--text-primary)">Clavier Windows :</strong> A/D (bouger, double-tap pour sprinter) · W (saut / double saut) · S (accroupi) · J (léger / enchaînement combo) · K (lourd) · U (spéciale à 25% énergie) · L (ultime à 100%) · I (garde / parade parfaite).</div>
            <div style="margin-top:6px"><strong style="color:var(--text-primary)">DualShock 4 / DualSense :</strong> Stick gauche ou Croix directionnelle · Croix (saut) · Carré (léger) · Triangle (lourd) · Rond (spéciale) · R2 (ultime) · L1 (garde) · Options (pause).</div>
            <div style="margin-top:6px"><strong style="color:var(--text-primary)">Android Portrait :</strong> Joystick virtuel à gauche + boutons tactiles multipoint à droite.</div>
          </div>
        </div>
      </div>
    `;
    this.wireNavButtons(el);
  }

  private launchCombat(p1: FighterId, p2: FighterId, stage: StageId, mode: GameMode): void {
    this.paused = false;
    this.p1TrailHp = 100;
    this.p2TrailHp = 100;
    this.hudRefs.pauseBackdrop.classList.remove('open');
    this.hudRefs.resultBackdrop.classList.remove('open');
    this.hudRefs.trainingBar.style.display = mode === 'training' ? 'flex' : 'none';
    const hbBtn = this.root.querySelector('#tr-hitbox-btn');
    if (hbBtn) hbBtn.textContent = `Hitboxes : ${this.save.getSettings().showHitboxes ? 'On' : 'Off'}`;

    this.showScreen('combat');
    this.actions.onStartCombat({ p1, p2, stage, mode });
  }

  public togglePause(force?: boolean): void {
    if (this.currentScreen !== 'combat') return;
    if (this.hudRefs.resultBackdrop.classList.contains('open')) return;
    this.paused = force !== undefined ? force : !this.paused;
    this.hudRefs.pauseBackdrop.classList.toggle('open', this.paused);
    this.actions.onPauseToggle(this.paused);
  }

  public updateCombatHud(
    p1: FighterRuntimeSnapshot,
    p2: FighterRuntimeSnapshot,
    timer: number,
    round: number,
    roundsToWin: number
  ): void {
    const f1 = getFighterById(p1.id);
    const f2 = getFighterById(p2.id);

    this.hudRefs.p1Name.textContent = f1.name;
    this.hudRefs.p2Name.textContent = f2.name;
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

    this.hudRefs.p1Energy.style.width = `${p1.energy}%`;
    this.hudRefs.p2Energy.style.width = `${p2.energy}%`;
    this.hudRefs.p1Ult.style.width = `${p1.ult}%`;
    this.hudRefs.p2Ult.style.width = `${p2.ult}%`;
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
  }
}
