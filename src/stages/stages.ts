import * as THREE from 'three';
import { AssetLoader } from '../core/AssetLoader';
import { StageConfig, StageId } from '../core/types';

import ninjaTempleUrl from '../assets/images/arena_ninja_temple_1796082296238.jpg';
import futuristicCityUrl from '../assets/images/arena_futuristic_city_1796082296923.jpg';
import burningVolcanoUrl from '../assets/images/arena_burning_volcano_1796082297874.jpg';
import mysticForestUrl from '../assets/images/arena_mystic_forest_1796082298299.jpg';
import celestialArenaUrl from '../assets/images/arena_celestial_arena_1796082297569.jpg';
import shadowPalaceUrl from '../assets/images/arena_shadow_palace_1796082299404.jpg';

export const STAGES: StageConfig[] = [
  {
    id: 'ninja_temple',
    name: 'Temple des Ninjas',
    subtitle: 'Sanctuaire des Cerisiers',
    description: 'Cour sacrée baignée par les lanternes de papier et les pétales de sakura au crépuscule.',
    backdropUrl: ninjaTempleUrl,
    ambientColor: 0x3a284c,
    keyLightColor: 0xffb38a,
    floorColor: 0x262138,
    floorLineColor: 0xff7b9c,
    accentColor: 0xff9ec7,
    fogColor: 0x1a142d,
    particleType: 'sakura',
    musicKey: 'ninja_temple',
    timeOfDay: 'Crépuscule',
  },
  {
    id: 'futuristic_city',
    name: 'Ville Futuriste',
    subtitle: 'Néo-Tokyo 2099',
    description: 'Toit d’un gratte-ciel surplombant les autoroutes lumineuses et les néons sous la pluie.',
    backdropUrl: futuristicCityUrl,
    ambientColor: 0x182b49,
    keyLightColor: 0x38bdf8,
    floorColor: 0x151e2e,
    floorLineColor: 0x38bdf8,
    accentColor: 0x22d3ee,
    fogColor: 0x0b1526,
    particleType: 'rain',
    musicKey: 'futuristic_city',
    timeOfDay: 'Nuit pluvieuse',
  },
  {
    id: 'burning_volcano',
    name: 'Volcan Ardent',
    subtitle: 'Gouffre d’Obsidienne',
    description: 'Pont de basalte suspendu au-dessus de rivières de magma et de braises incandescentes.',
    backdropUrl: burningVolcanoUrl,
    ambientColor: 0x451a13,
    keyLightColor: 0xff6b35,
    floorColor: 0x241515,
    floorLineColor: 0xff6b35,
    accentColor: 0xfbbf24,
    fogColor: 0x220c09,
    particleType: 'embers',
    musicKey: 'burning_volcano',
    timeOfDay: 'Éruption',
  },
  {
    id: 'mystic_forest',
    name: 'Forêt Mystique',
    subtitle: 'Clairière Ancienne',
    description: 'Sous-bois millénaire traversé par des rayons dorés et des lucioles spirituelles.',
    backdropUrl: mysticForestUrl,
    ambientColor: 0x1a3830,
    keyLightColor: 0x86efac,
    floorColor: 0x172b22,
    floorLineColor: 0x34d399,
    accentColor: 0xa7f3d0,
    fogColor: 0x0e221d,
    particleType: 'spores',
    musicKey: 'mystic_forest',
    timeOfDay: 'Aube dorée',
  },
  {
    id: 'celestial_arena',
    name: 'Arène Céleste',
    subtitle: 'Sanctuaire des Nuages',
    description: 'Plateforme de marbre suspendue au sommet d’une mer de nuages sous les aurores.',
    backdropUrl: celestialArenaUrl,
    ambientColor: 0x47557a,
    keyLightColor: 0xfef08a,
    floorColor: 0x3b425c,
    floorLineColor: 0xfacc15,
    accentColor: 0xfef9c3,
    fogColor: 0x2c3756,
    particleType: 'light_motes',
    musicKey: 'celestial_arena',
    timeOfDay: 'Zénith astral',
  },
  {
    id: 'shadow_palace',
    name: 'Palais des Ombres',
    subtitle: 'Salle de l’Éclipse',
    description: 'Cathédrale d’obsidienne illuminée par des braseros spectraux et des runes violettes.',
    backdropUrl: shadowPalaceUrl,
    ambientColor: 0x2b1742,
    keyLightColor: 0xc084fc,
    floorColor: 0x191029,
    floorLineColor: 0xa855f7,
    accentColor: 0xe879f9,
    fogColor: 0x120920,
    particleType: 'shadow_wisps',
    musicKey: 'shadow_palace',
    timeOfDay: 'Éclipse',
  },
];

export function getStageById(id: StageId): StageConfig {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

interface AtmosphericParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  phase: number;
  rotSpeed: number;
}

export class StageRenderer {
  private readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly assetLoader: AssetLoader;
  private backdropMesh: THREE.Mesh | null = null;
  private midgroundGroup = new THREE.Group();
  private floorGroup = new THREE.Group();
  private particles: AtmosphericParticle[] = [];
  private currentStage: StageConfig = STAGES[0];
  private particleCount = 45;

  constructor(scene: THREE.Scene, assetLoader: AssetLoader) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.scene.add(this.group);
    this.group.add(this.midgroundGroup);
    this.group.add(this.floorGroup);
  }

  public async loadStage(stage: StageConfig, particleBudget: number, maxAnisotropy: number): Promise<void> {
    this.clearStage();
    this.currentStage = stage;
    this.particleCount = particleBudget;
    this.scene.background = new THREE.Color(stage.fogColor);

    // 1. High-Res Drawn 2D Anime Backdrop (distant parallax layer, 16:9 base scaled to cover any aspect)
    const tex = await this.assetLoader.loadTexture(stage.backdropUrl, maxAnisotropy);
    const bgGeo = new THREE.PlaneGeometry(16, 9);
    const bgMat = tex
      ? new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff })
      : new THREE.MeshBasicMaterial({ color: stage.ambientColor });

    this.backdropMesh = new THREE.Mesh(bgGeo, bgMat);
    this.backdropMesh.position.set(0, -0.1, -14);
    this.backdropMesh.scale.setScalar(2.4);
    this.group.add(this.backdropMesh);

    // 2. Subtle atmospheric contrast veil so foreground fighters always pop clearly
    const scrimGeo = new THREE.PlaneGeometry(64, 24);
    const scrimMat = new THREE.MeshBasicMaterial({
      color: stage.fogColor,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const scrim = new THREE.Mesh(scrimGeo, scrimMat);
    scrim.position.set(0, 1.0, -10);
    this.midgroundGroup.add(scrim);

    // 3. Parallax Foreground Pillars / Silhouettes at edges (depth layer)
    const pillarMat = new THREE.MeshBasicMaterial({
      color: stage.floorColor,
      transparent: true,
      opacity: 0.55,
    });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 12), pillarMat);
      pillar.position.set(side * 12.6, 2.5, -5.5);
      this.midgroundGroup.add(pillar);
    }

    // 4. Playable Ground Deck & Glowing Arena Trim
    const groundY = -2.45;
    const floorDeck = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 4.4),
      new THREE.MeshBasicMaterial({
        color: stage.floorColor,
        transparent: true,
        opacity: 0.72,
      })
    );
    floorDeck.position.set(0, groundY - 2.2, -0.8);
    this.floorGroup.add(floorDeck);

    const floorEdge = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 0.09),
      new THREE.MeshBasicMaterial({ color: stage.floorLineColor })
    );
    floorEdge.position.set(0, groundY, -0.4);
    this.floorGroup.add(floorEdge);

    // Subtle glowing arena boundary markers at x = ±9.0
    const markerMat = new THREE.MeshBasicMaterial({
      color: stage.accentColor,
      transparent: true,
      opacity: 0.45,
    });
    for (const bx of [-9.0, 9.0]) {
      const marker = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.55), markerMat);
      marker.position.set(bx, groundY + 0.25, -0.3);
      this.floorGroup.add(marker);
    }

    // 5. Stage-specific Atmospheric Particles
    this.spawnAtmosphericParticles(stage);
  }

  private spawnAtmosphericParticles(stage: StageConfig): void {
    const type = stage.particleType;
    for (let i = 0; i < this.particleCount; i++) {
      let geo: THREE.BufferGeometry;
      if (type === 'rain') {
        geo = new THREE.PlaneGeometry(0.03, 0.42);
      } else if (type === 'sakura') {
        geo = new THREE.PlaneGeometry(0.16, 0.1);
      } else {
        geo = new THREE.CircleGeometry(0.05 + Math.random() * 0.05, 8);
      }

      const mat = new THREE.MeshBasicMaterial({
        color: stage.accentColor,
        transparent: true,
        opacity: type === 'rain' ? 0.35 : 0.45 + Math.random() * 0.4,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      const isForeground = i % 3 === 0;
      mesh.position.set(
        (Math.random() - 0.5) * 24,
        -2.2 + Math.random() * 9.5,
        isForeground ? 2.8 : -3.5
      );
      this.group.add(mesh);

      let vx = (Math.random() - 0.5) * 0.8;
      let vy = -0.6 - Math.random() * 0.8;
      if (type === 'rain') {
        vx = -2.0;
        vy = -12 - Math.random() * 5;
        mesh.rotation.z = -0.18;
      } else if (type === 'embers' || type === 'shadow_wisps') {
        vx = (Math.random() - 0.5) * 1.1;
        vy = 1.1 + Math.random() * 1.8;
      } else if (type === 'spores' || type === 'light_motes') {
        vx = (Math.random() - 0.5) * 0.4;
        vy = 0.25 + Math.random() * 0.45;
      } else if (type === 'sakura') {
        vx = -0.8 - Math.random() * 0.8;
        vy = -0.7 - Math.random() * 0.7;
      }

      this.particles.push({
        mesh,
        vx,
        vy,
        phase: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 3,
      });
    }
  }

  public fitToViewport(frustumWidth: number, frustumHeight: number): void {
    if (!this.backdropMesh) return;
    const neededW = frustumWidth * 1.28;
    const neededH = frustumHeight * 1.15;
    const scale = Math.max(neededW / 16, neededH / 9);
    this.backdropMesh.scale.setScalar(scale);
  }

  public update(dt: number, cameraX: number, timeSec: number): void {
    // True multi-layer parallax driven by camera X
    if (this.backdropMesh) {
      this.backdropMesh.position.x = -cameraX * 0.22;
    }
    this.midgroundGroup.position.x = -cameraX * 0.08;

    const type = this.currentStage.particleType;
    for (const p of this.particles) {
      p.mesh.position.x += (p.vx + Math.sin(timeSec * 1.5 + p.phase) * 0.35) * dt;
      p.mesh.position.y += p.vy * dt;
      if (type === 'sakura') {
        p.mesh.rotation.z += p.rotSpeed * dt;
      }

      if (p.vy < 0 && p.mesh.position.y < -3.2) {
        p.mesh.position.y = 7.2;
        p.mesh.position.x = (Math.random() - 0.5) * 24;
      } else if (p.vy > 0 && p.mesh.position.y > 7.4) {
        p.mesh.position.y = -2.6;
        p.mesh.position.x = (Math.random() - 0.5) * 24;
      }
      if (p.mesh.position.x < -13) p.mesh.position.x = 13;
      if (p.mesh.position.x > 13) p.mesh.position.x = -13;
    }
  }

  public clearStage(): void {
    const disposeObject = (obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    };

    if (this.backdropMesh) {
      this.group.remove(this.backdropMesh);
      this.backdropMesh.geometry.dispose();
      (this.backdropMesh.material as THREE.Material).dispose();
      this.backdropMesh = null;
    }

    while (this.midgroundGroup.children.length > 0) {
      const c = this.midgroundGroup.children[0];
      this.midgroundGroup.remove(c);
      disposeObject(c);
    }

    while (this.floorGroup.children.length > 0) {
      const c = this.floorGroup.children[0];
      this.floorGroup.remove(c);
      disposeObject(c);
    }

    for (const p of this.particles) {
      this.group.remove(p.mesh);
      disposeObject(p.mesh);
    }
    this.particles = [];
  }
}
