import * as THREE from 'three';
import { FighterAI } from './ai/FighterAI';
import { SpritesheetBank } from './animations/spritesheetGenerator';
import { AudioEngine } from './audio/AudioEngine';
import { getFighterById } from './characters/roster';
import { CombatEngine } from './combat/CombatEngine';
import { InputManager } from './controls/InputManager';
import { AssetLoader } from './core/AssetLoader';
import { QualityManager } from './core/QualityManager';
import { SaveSystem } from './core/SaveSystem';
import { FighterId, GameMode, InputState, StageId } from './core/types';
import { VFXSystem } from './effects/VFXSystem';
import { StageRenderer, getStageById } from './stages/stages';
import { OnlineClient } from './multiplayer/OnlineClient';
import { MatchStatePayload } from './multiplayer/protocol';
import { GameModesManager } from './tournament/GameModes';
import { UIManager } from './ui/UIManager';
import './ui/styles.css';

const saveSystem = new SaveSystem();
const settings = saveSystem.getSettings();
const qualityManager = new QualityManager(settings.quality);
const assetLoader = new AssetLoader();
const spritesheetBank = new SpritesheetBank();
const audioEngine = new AudioEngine();
audioEngine.setVolumes(settings.masterVolume, settings.musicVolume, settings.sfxVolume);

const inputManager = new InputManager(settings.keyBindings, settings.gamepadBindings);
inputManager.setVibrationEnabled(settings.vibrationEnabled);

const modesManager = new GameModesManager(saveSystem);
const ai = new FighterAI();
ai.setDifficulty(settings.aiDifficulty);

// Three.js Scene & Renderer Setup
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-10, 10, 5.6, -5.6, 0.1, 100);
camera.position.set(0, 1.2, 24);

const initialProfile = qualityManager.getProfile();
const renderer = new THREE.WebGLRenderer({
  antialias: initialProfile.antialias,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(initialProfile.pixelRatio);

const stageRenderer = new StageRenderer(scene, assetLoader);
const vfxSystem = new VFXSystem(scene);
vfxSystem.setMaxParticles(initialProfile.maxParticles);

// Screen flash overlay quad in front of camera
const flashMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 26),
  new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
);
flashMesh.position.set(0, 1.2, 10);
scene.add(flashMesh);

let activeMatchConfig: { p1: FighterId; p2: FighterId; stage: StageId; mode: GameMode } = {
  p1: 'kaito',
  p2: 'ryuzen',
  stage: 'ninja_temple',
  mode: 'quick',
};

const onlineClient = new OnlineClient();
let activeOnlineMeta: { roomId: string; yourSlot: 0 | 1; p1Name: string; p2Name: string } | null = null;
let onlineAssetsReady = false;
let onlineMatchEndShown = false;
let pendingOnlineSnapshot: MatchStatePayload | null = null;

const appRoot = document.querySelector<HTMLElement>('#app')!;
let combatEngine!: CombatEngine;
let uiManager!: UIManager;

const _projVec = new THREE.Vector3();

combatEngine = new CombatEngine(scene, spritesheetBank, vfxSystem, audioEngine, {
  onHudUpdate: (p1, p2, timer, round) => {
    uiManager.updateCombatHud(
      p1,
      p2,
      timer,
      round,
      activeMatchConfig.mode === 'survival' ? 1 : saveSystem.getSettings().roundsToWin
    );
  },
  onAnnouncement: (title, sub) => {
    uiManager.setAnnouncement(title, sub);
  },
  onRoundEnd: () => {},
  onMatchEnd: (winnerIdx) => {
    if (activeMatchConfig.mode === 'online' && activeOnlineMeta) {
      if (onlineMatchEndShown) return;
      onlineMatchEndShown = true;
      const won = winnerIdx === activeOnlineMeta.yourSlot;
      const data = saveSystem.getData();
      data.totalMatches++;
      if (won) {
        data.totalWins++;
        data.totalKos++;
      }
      saveSystem.save();
      uiManager.showMatchResult({
        won,
        title: won ? 'VICTOIRE EN LIGNE !' : 'DÉFAITE EN LIGNE',
        subtitle: won ? 'Duel remporté face à votre adversaire.' : 'Votre adversaire a remporté ce duel.',
      });
      return;
    }

    const won = winnerIdx === 0;
    const data = saveSystem.getData();
    data.totalMatches++;
    if (won) {
      data.totalWins++;
      data.totalKos++;
    }
    saveSystem.save();

    if (activeMatchConfig.mode === 'tournament') {
      if (won) {
        const res = modesManager.advanceTournamentWin();
        if (res.unlocked) {
          audioEngine.playSfx('ui_unlock');
        }
        const unlockedMsg = res.unlocked
          ? `Nouveau combattant débloqué : ${getFighterById(res.unlocked).name} !`
          : '';
        if (res.completed) {
          uiManager.showMatchResult({
            won: true,
            title: 'CHAMPION DU TOURNOI !',
            subtitle: unlockedMsg || 'Vous avez triomphé de tous les rivaux du tournoi.',
            nextLabel: 'Voir l’Arbre',
            onNext: () => {
              modesManager.buildTournamentBracket(activeMatchConfig.p1);
              uiManager.showScreen('tournament');
            },
          });
        } else {
          const nextMatch = modesManager.getCurrentTournamentMatch()!;
          uiManager.showMatchResult({
            won: true,
            title: 'VICTOIRE !',
            subtitle: unlockedMsg || `Prochain adversaire : ${getFighterById(nextMatch.opponentId).name}`,
            nextLabel: 'Combat Suivant',
            onNext: () => {
              startMatch({
                p1: activeMatchConfig.p1,
                p2: nextMatch.opponentId,
                stage: nextMatch.arenaId,
                mode: 'tournament',
              });
            },
          });
        }
      } else {
        uiManager.showMatchResult({
          won: false,
          title: 'DÉFAITE',
          subtitle: 'Votre adversaire vous a barré la route. Réessayez cette étape !',
        });
      }
      return;
    }

    if (activeMatchConfig.mode === 'story') {
      const hero = getFighterById(activeMatchConfig.p1);
      if (won) {
        const res = modesManager.advanceStoryChapter(activeMatchConfig.p1);
        if (res.unlocked) audioEngine.playSfx('ui_unlock');
        uiManager.showMatchResult({
          won: true,
          title: res.completed ? 'HISTOIRE TERMINÉE !' : 'CHAPITRE RÉUSSI',
          subtitle:
            hero.story.victoryQuote +
            (res.unlocked ? ` · Débloqué : ${getFighterById(res.unlocked).name}` : ''),
          nextLabel: res.completed ? 'Menu Histoire' : 'Chapitre Suivant',
          onNext: () => {
            if (res.completed) {
              uiManager.showScreen('story');
            } else {
              uiManager.showScreen('story');
            }
          },
        });
      } else {
        uiManager.showMatchResult({
          won: false,
          title: 'DÉFAITE',
          subtitle: 'Relevez-vous et reprenez le chapitre !',
        });
      }
      return;
    }

    if (activeMatchConfig.mode === 'survival') {
      if (won && combatEngine.actors) {
        const p1 = combatEngine.actors[0];
        const newBest = modesManager.recordSurvivalWin(p1.hp / p1.config.maxHp);
        const next = modesManager.nextSurvivalOpponent(activeMatchConfig.p1);
        uiManager.showMatchResult({
          won: true,
          title: `SÉRIE : ${modesManager.survivalStreak}`,
          subtitle: newBest
            ? `Nouveau record de survie ! Prochain rival : ${getFighterById(next.opponentId).name}`
            : `Prochain rival : ${getFighterById(next.opponentId).name}`,
          nextLabel: 'Combat Suivant',
          onNext: () => {
            startMatch({
              p1: activeMatchConfig.p1,
              p2: next.opponentId,
              stage: next.stageId,
              mode: 'survival',
            });
          },
        });
      } else {
        uiManager.showMatchResult({
          won: false,
          title: 'FIN DE SURVIE',
          subtitle: `Série finale : ${modesManager.survivalStreak} victoire(s)`,
        });
      }
      return;
    }

    uiManager.showMatchResult({
      won,
      title: won ? 'VICTOIRE !' : 'DÉFAITE',
      subtitle: won ? 'Duels maîtrisés avec brio.' : 'Analysez la garde adverse et retentez !',
    });
  },
  onDamageNumber: (wx, wy, amount, label) => {
    _projVec.set(wx, wy, 0).project(camera);
    const nx = (_projVec.x + 1) * 0.5;
    const ny = (1 - _projVec.y) * 0.5;
    uiManager.spawnDamagePop(nx, ny, amount, label);
  },
  onRumble: (intensity, durationMs) => {
    inputManager.triggerRumble(intensity, durationMs);
  },
});

async function startMatch(opts: { p1: FighterId; p2: FighterId; stage: StageId; mode: GameMode }): Promise<void> {
  activeMatchConfig = opts;
  const s = saveSystem.getSettings();
  const profile = qualityManager.getProfile();

  ai.setDifficulty(s.aiDifficulty);
  combatEngine.setShowHitboxes(s.showHitboxes && opts.mode === 'training');
  vfxSystem.setMaxParticles(profile.maxParticles);

  const stageCfg = getStageById(opts.stage);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const p1Cfg = getFighterById(opts.p1);
  const p2Cfg = getFighterById(opts.p2);

  await Promise.all([
    stageRenderer.loadStage(stageCfg, profile.stageParticles, maxAniso),
    spritesheetBank.preloadBatch([p1Cfg, p2Cfg], profile.spriteCellSize),
  ]);
  audioEngine.playMusic(stageCfg.musicKey);

  const rounds = opts.mode === 'survival' ? 1 : s.roundsToWin;
  combatEngine.startMatch(
    p1Cfg,
    p2Cfg,
    opts.mode,
    profile.spriteCellSize,
    rounds,
    s.roundTime
  );

  if (opts.mode === 'survival' && combatEngine.actors) {
    const a1 = combatEngine.actors[0];
    a1.hp = Math.max(25, Math.round(a1.config.maxHp * modesManager.survivalCarryHpRatio));
  }

  lastViewportW = 0;
  lastViewportH = 0;
  requestAnimationFrame(() => {
    resizeViewport();
  });
}

async function startOnlineMatch(payload: {
  roomId: string;
  yourSlot: 0 | 1;
  p1: FighterId;
  p2: FighterId;
  p1Name: string;
  p2Name: string;
  stageId: StageId;
  roundsToWin: number;
  roundTime: number;
}): Promise<void> {
  activeMatchConfig = { p1: payload.p1, p2: payload.p2, stage: payload.stageId, mode: 'online' };
  activeOnlineMeta = {
    roomId: payload.roomId,
    yourSlot: payload.yourSlot,
    p1Name: payload.p1Name,
    p2Name: payload.p2Name,
  };
  onlineAssetsReady = false;
  onlineMatchEndShown = false;
  pendingOnlineSnapshot = null;

  uiManager.enterOnlineCombat(payload.p1, payload.p2, payload.yourSlot);

  const profile = qualityManager.getProfile();
  combatEngine.setShowHitboxes(false);
  vfxSystem.setMaxParticles(profile.maxParticles);

  const stageCfg = getStageById(payload.stageId);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const p1Cfg = getFighterById(payload.p1);
  const p2Cfg = getFighterById(payload.p2);

  await Promise.all([
    stageRenderer.loadStage(stageCfg, profile.stageParticles, maxAniso),
    spritesheetBank.preloadBatch([p1Cfg, p2Cfg], profile.spriteCellSize),
  ]);
  const metaAfterLoad = activeOnlineMeta as { roomId: string } | null;
  if (!metaAfterLoad || metaAfterLoad.roomId !== payload.roomId) return;

  audioEngine.playMusic(stageCfg.musicKey);
  combatEngine.startOnlineViewer(
    p1Cfg,
    p2Cfg,
    profile.spriteCellSize,
    payload.roundsToWin,
    payload.roundTime,
    payload.yourSlot
  );
  onlineAssetsReady = true;
  const bufferedSnap = pendingOnlineSnapshot as MatchStatePayload | null;
  if (bufferedSnap && bufferedSnap.roomId === payload.roomId) {
    combatEngine.applyOnlineSnapshot(bufferedSnap);
    pendingOnlineSnapshot = null;
  }

  lastViewportW = 0;
  lastViewportH = 0;
  requestAnimationFrame(() => {
    resizeViewport();
  });
}

uiManager = new UIManager(
  appRoot,
  saveSystem,
  spritesheetBank,
  audioEngine,
  inputManager,
  modesManager,
  qualityManager,
  onlineClient,
  {
    onStartCombat: (opts) => {
      startMatch(opts);
    },
    onPauseToggle: (paused) => {
      combatEngine.setPaused(paused);
    },
    onRematch: () => {
      startMatch(activeMatchConfig);
    },
    onExitCombat: () => {
      activeOnlineMeta = null;
      onlineAssetsReady = false;
      pendingOnlineSnapshot = null;
      combatEngine.disposeActors();
      stageRenderer.clearStage();
      vfxSystem.clear();
    },
    onTrainingDummyChange: (mode) => {
      combatEngine.setTrainingDummyMode(mode);
    },
    onTrainingReset: () => {
      combatEngine.resetTrainingPositions();
    },
    onHitboxToggle: (enabled) => {
      combatEngine.setShowHitboxes(enabled);
    },
    onQualityChange: () => {
      const p = qualityManager.getProfile();
      renderer.setPixelRatio(p.pixelRatio);
      vfxSystem.setMaxParticles(p.maxParticles);
    },
  }
);

onlineClient.setCallbacks({
  onStateChange: () => {
    uiManager.refreshOnlineScreen();
  },
  onError: (message) => {
    uiManager.showToast(message);
  },
  onRoomClosed: (reason) => {
    uiManager.showToast(reason);
  },
  onMatchStart: (payload) => {
    void startOnlineMatch(payload);
  },
  onMatchState: (state) => {
    if (activeMatchConfig.mode !== 'online' || !activeOnlineMeta || state.roomId !== activeOnlineMeta.roomId) {
      return;
    }
    if (!onlineAssetsReady) {
      pendingOnlineSnapshot = state;
      return;
    }
    combatEngine.applyOnlineSnapshot(state);
  },
  onMatchEnded: (payload) => {
    if (activeMatchConfig.mode !== 'online' || !activeOnlineMeta || payload.roomId !== activeOnlineMeta.roomId) {
      return;
    }
    if (onlineMatchEndShown) return;
    onlineMatchEndShown = true;
    const won = payload.winnerSlot === activeOnlineMeta.yourSlot;
    const data = saveSystem.getData();
    data.totalMatches++;
    if (won) data.totalWins++;
    saveSystem.save();
    const subtitle =
      payload.reason === 'disconnect'
        ? 'Adversaire déconnecté — victoire par forfait.'
        : payload.reason === 'forfeit'
        ? won
          ? 'Votre adversaire a abandonné le combat.'
          : 'Vous avez abandonné le combat.'
        : won
        ? 'Duel remporté face à votre adversaire.'
        : 'Votre adversaire a remporté ce duel.';
    uiManager.showMatchResult({
      won,
      title: won ? 'VICTOIRE EN LIGNE !' : 'DÉFAITE EN LIGNE',
      subtitle,
    });
  },
});

uiManager.viewportMount.appendChild(renderer.domElement);

let lastViewportW = 0;
let lastViewportH = 0;
let resizeRafId = 0;

const CAMERA_BASE_Y = -0.35;

function resizeViewport(): void {
  const w = uiManager.viewportMount.clientWidth;
  const h = uiManager.viewportMount.clientHeight;
  if (w < 10 || h < 10) return;
  if (w === lastViewportW && h === lastViewportH) return;
  lastViewportW = w;
  lastViewportH = h;

  renderer.setSize(w, h, false);

  const aspect = w / h;
  // Adaptive framing: ensures both fighters are bold, grounded, and unobstructed on 9:16 portrait AND 20:9 landscape
  const halfH = aspect < 1 ? 5.4 : 3.85;
  const halfW = halfH * aspect;
  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.position.y = CAMERA_BASE_Y;
  camera.updateProjectionMatrix();

  stageRenderer.fitToViewport(halfW * 2, halfH * 2);
}

function scheduleResize(): void {
  if (resizeRafId) return;
  resizeRafId = requestAnimationFrame(() => {
    resizeRafId = 0;
    resizeViewport();
  });
}

new ResizeObserver(scheduleResize).observe(uiManager.viewportMount);
const handleViewportChange = () => {
  uiManager.applyPortraitFrame();
  scheduleResize();
};
window.addEventListener('resize', handleViewportChange);
window.addEventListener('orientationchange', handleViewportChange);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    inputManager.clearAllInputs();
    if (activeMatchConfig.mode === 'online') {
      onlineClient.sendMatchInput(NEUTRAL_INPUT);
    }
    audioEngine.setMusicPaused(true);
    if (
      uiManager.getCurrentScreen() === 'combat' &&
      activeMatchConfig.mode !== 'online' &&
      combatEngine.phase === 'fight'
    ) {
      uiManager.togglePause(true);
    }
  } else {
    audioEngine.setMusicPaused(false);
  }
});

// Main Render Loop (with Software-WebGL pacing guard)
let lastTime = performance.now();
let elapsedTotal = 0;

function afterSoftwareDraw(cb: () => void): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 16);
      }
    };
    window.setTimeout(poll, 5);
  } else {
    window.setTimeout(cb, 32);
  }
}

const NEUTRAL_INPUT: InputState = {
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
  throwBtn: false,
  transformBtn: false,
  pause: false,
  justJump: false,
  justGuard: false,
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

function tick(): void {
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  elapsedTotal += dt;

  if (uiManager.getCurrentScreen() === 'combat') {
    if (activeMatchConfig.mode === 'online') {
      if (uiManager.isModalOpen()) {
        const nav = inputManager.pollMenuNavigation();
        uiManager.handleMenuNavigation(nav);
        onlineClient.sendMatchInput(NEUTRAL_INPUT);
      } else {
        const localInput = inputManager.poll();
        if (localInput.justPause) {
          uiManager.togglePause();
          onlineClient.sendMatchInput(NEUTRAL_INPUT);
        } else if (combatEngine.phase === 'fight') {
          onlineClient.sendMatchInput(localInput);
        } else {
          onlineClient.sendMatchInput(NEUTRAL_INPUT);
        }
      }

      combatEngine.update(dt, NEUTRAL_INPUT, NEUTRAL_INPUT);
      vfxSystem.update(dt);
      stageRenderer.update(dt, combatEngine.cameraX, elapsedTotal);

      const shakeX = (Math.random() - 0.5) * vfxSystem.shakeAmount;
      const shakeY = (Math.random() - 0.5) * vfxSystem.shakeAmount;
      camera.position.x = combatEngine.cameraX + shakeX;
      camera.position.y = CAMERA_BASE_Y + shakeY;
      camera.zoom = combatEngine.cameraZoom;
      camera.updateProjectionMatrix();

      flashMesh.position.x = combatEngine.cameraX;
      flashMesh.position.y = CAMERA_BASE_Y;
      (flashMesh.material as THREE.MeshBasicMaterial).opacity = vfxSystem.flashAlpha;
    } else if (uiManager.isModalOpen()) {
      const nav = inputManager.pollMenuNavigation();
      uiManager.handleMenuNavigation(nav);

      if (combatEngine.phase === 'match_over') {
        combatEngine.update(dt, NEUTRAL_INPUT, NEUTRAL_INPUT);
        vfxSystem.update(dt);
        stageRenderer.update(dt, combatEngine.cameraX, elapsedTotal);
      }
    } else {
      const p1Input = inputManager.poll();
      if (p1Input.justPause) {
        uiManager.togglePause();
      } else {
        const p2Input = combatEngine.actors
          ? ai.computeInput(combatEngine.actors[1], combatEngine.actors[0], dt)
          : p1Input;

        combatEngine.update(dt, p1Input, p2Input);
        vfxSystem.update(dt);
        stageRenderer.update(dt, combatEngine.cameraX, elapsedTotal);

        const shakeX = (Math.random() - 0.5) * vfxSystem.shakeAmount;
        const shakeY = (Math.random() - 0.5) * vfxSystem.shakeAmount;
        camera.position.x = combatEngine.cameraX + shakeX;
        camera.position.y = CAMERA_BASE_Y + shakeY;
        camera.zoom = combatEngine.cameraZoom;
        camera.updateProjectionMatrix();

        flashMesh.position.x = combatEngine.cameraX;
        flashMesh.position.y = CAMERA_BASE_Y;
        (flashMesh.material as THREE.MeshBasicMaterial).opacity = vfxSystem.flashAlpha;
      }
    }

    renderer.render(scene, camera);
  } else {
    const nav = inputManager.pollMenuNavigation();
    uiManager.handleMenuNavigation(nav);
  }

  if (qualityManager.isSoftwareGl) {
    afterSoftwareDraw(tick);
  } else {
    requestAnimationFrame(tick);
  }
}

resizeViewport();
if (qualityManager.isSoftwareGl) {
  afterSoftwareDraw(tick);
} else {
  requestAnimationFrame(tick);
}
