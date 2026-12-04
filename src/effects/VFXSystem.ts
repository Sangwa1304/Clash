import * as THREE from 'three';
import type { SlashVisualStyle, VfxTheme } from '../core/types';

interface Particle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  scaleStart: number;
  scaleEnd: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
}

interface SpeedLine {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
}

interface BeamEffect {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  baseScaleY: number;
}

export class VFXSystem {
  private readonly group = new THREE.Group();
  private particlePool: Particle[] = [];
  private shockwavePool: Shockwave[] = [];
  private slashPool: SlashArc[] = [];
  private linePool: SpeedLine[] = [];
  private beamPool: BeamEffect[] = [];
  private maxParticles = 140;

  private readonly circleGeo = new THREE.CircleGeometry(0.11, 10);
  private readonly ringGeo = new THREE.RingGeometry(0.32, 0.44, 24);
  private readonly slashGeo = new THREE.RingGeometry(0.55, 0.92, 18, 1, -0.9, 1.8);
  private readonly lineGeo = new THREE.PlaneGeometry(2.6, 0.045);
  private readonly beamGeo = new THREE.PlaneGeometry(1, 1.05);

  public shakeAmount = 0;
  public flashAlpha = 0;
  public zoomBoost = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.warmPools();
  }

  private warmPools(): void {
    for (let i = 0; i < 48; i++) this.createParticleSlot();
    for (let i = 0; i < 8; i++) this.createShockwaveSlot();
    for (let i = 0; i < 8; i++) this.createSlashSlot();
    for (let i = 0; i < 16; i++) this.createLineSlot();
    for (let i = 0; i < 3; i++) this.createBeamSlot();
  }

  private createParticleSlot(): Particle {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.circleGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    const slot: Particle = {
      mesh,
      active: false,
      vx: 0,
      vy: 0,
      gravity: 12,
      life: 0,
      maxLife: 1,
      scaleStart: 1,
      scaleEnd: 0.1,
    };
    this.particlePool.push(slot);
    return slot;
  }

  private createShockwaveSlot(): Shockwave {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    const slot: Shockwave = {
      mesh,
      active: false,
      life: 0,
      maxLife: 0.28,
      startScale: 0.35,
      endScale: 3.2,
    };
    this.shockwavePool.push(slot);
    return slot;
  }

  private createSlashSlot(): SlashArc {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    const slot: SlashArc = {
      mesh,
      active: false,
      life: 0,
      maxLife: 0.16,
      vx: 0,
    };
    this.slashPool.push(slot);
    return slot;
  }

  private createLineSlot(): SpeedLine {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.lineGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    const slot: SpeedLine = {
      mesh,
      active: false,
      life: 0,
      maxLife: 0.38,
      vx: 0,
    };
    this.linePool.push(slot);
    return slot;
  }

  private createBeamSlot(): BeamEffect {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    const slot: BeamEffect = {
      mesh,
      active: false,
      life: 0,
      maxLife: 0.35,
      baseScaleY: 1,
    };
    this.beamPool.push(slot);
    return slot;
  }

  private acquireParticle(): Particle | null {
    const activeCount = this.particlePool.reduce((acc, p) => acc + (p.active ? 1 : 0), 0);
    if (activeCount >= this.maxParticles) return null;
    const free = this.particlePool.find((p) => !p.active);
    if (free) return free;
    return this.createParticleSlot();
  }

  public setMaxParticles(limit: number): void {
    this.maxParticles = limit;
  }

  public getPoolStats(): {
    particlesTotal: number;
    particlesActive: number;
    shockwavesTotal: number;
    slashesTotal: number;
    beamsTotal: number;
  } {
    return {
      particlesTotal: this.particlePool.length,
      particlesActive: this.particlePool.filter((p) => p.active).length,
      shockwavesTotal: this.shockwavePool.length,
      slashesTotal: this.slashPool.length,
      beamsTotal: this.beamPool.length,
    };
  }

  public spawnHitSparks(x: number, y: number, colorHex: number, count = 12, speed = 7.5): void {
    for (let i = 0; i < count; i++) {
      const slot = this.acquireParticle();
      if (!slot) break;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 3 === 0 ? 0xffffff : colorHex);
      mat.opacity = 1;

      slot.mesh.position.set(x, y, 3.5);
      slot.mesh.scale.setScalar(1);
      slot.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.85) * speed;
      slot.active = true;
      slot.vx = Math.cos(angle) * mag;
      slot.vy = Math.sin(angle) * mag + 1.5;
      slot.gravity = 13;
      slot.maxLife = 0.56;
      slot.life = 0.34 + Math.random() * 0.22;
      slot.scaleStart = 0.9 + Math.random() * 0.7;
      slot.scaleEnd = 0.05;
    }
  }

  public spawnDustPuff(x: number, y: number, dir = 0, count = 6): void {
    for (let i = 0; i < count; i++) {
      const slot = this.acquireParticle();
      if (!slot) break;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(0xd6d3e8);
      mat.opacity = 0.55;

      slot.mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.08, 2.2);
      slot.mesh.scale.setScalar(0.9);
      slot.mesh.visible = true;

      slot.active = true;
      slot.vx = dir * (1.5 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4;
      slot.vy = 0.6 + Math.random() * 1.3;
      slot.gravity = 2.5;
      slot.life = 0.32;
      slot.maxLife = 0.32;
      slot.scaleStart = 0.9;
      slot.scaleEnd = 2.1;
    }
  }

  public spawnShockwave(x: number, y: number, colorHex: number, endScale = 3.2): void {
    const slot = this.shockwavePool.find((s) => !s.active) ?? this.createShockwaveSlot();
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.9;
    slot.mesh.position.set(x, y, 3.6);
    slot.mesh.scale.setScalar(0.35);
    slot.mesh.visible = true;
    slot.active = true;
    slot.life = 0.28;
    slot.maxLife = 0.28;
    slot.startScale = 0.35;
    slot.endScale = endScale;
  }

  public spawnSlashArc(
    x: number,
    y: number,
    facing: 1 | -1,
    colorHex: number,
    scale = 1.2,
    style: SlashVisualStyle = 'arc'
  ): void {
    const count = style === 'cross' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const slot = this.slashPool.find((s) => !s.active) ?? this.createSlashSlot();
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i === 1 ? 0xffffff : colorHex);
      mat.opacity = 0.95;
      slot.mesh.position.set(x + facing * 0.35, y, 3.4);
      const sx = style === 'crescent' ? facing * scale * 1.25 : style === 'impact' ? facing * scale * 0.88 : facing * scale;
      const sy = style === 'lightning' ? scale * 0.72 : style === 'water' ? scale * 1.15 : scale;
      slot.mesh.scale.set(sx, sy, 1);
      if (style === 'cross') {
        slot.mesh.rotation.z = i === 0 ? 0.65 : -0.65;
      } else if (style === 'lightning') {
        slot.mesh.rotation.z = (Math.random() - 0.5) * 1.4;
      } else {
        slot.mesh.rotation.z = (Math.random() - 0.5) * 0.7;
      }
      slot.mesh.visible = true;
      slot.active = true;
      slot.life = style === 'crescent' ? 0.2 : 0.16;
      slot.maxLife = slot.life;
      slot.vx = facing * (style === 'crescent' ? 3.2 : 2.2);
    }

    if (style === 'petals' || style === 'flame' || style === 'water' || style === 'lightning') {
      const sparkCount = style === 'petals' ? 5 : 4;
      this.spawnHitSparks(x + facing * 0.65, y, colorHex, sparkCount, style === 'petals' ? 3.5 : 5.5);
    }
  }

  public spawnBeam(
    originX: number,
    originY: number,
    facing: 1 | -1,
    length: number,
    colorHex: number
  ): void {
    // Outer colored beam + crisp white core
    const layers = [
      { color: colorHex, heightScale: 1.35, z: 3.45 },
      { color: 0xffffff, heightScale: 0.55, z: 3.55 },
    ];
    for (const layer of layers) {
      const slot = this.beamPool.find((b) => !b.active) ?? this.createBeamSlot();
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(layer.color);
      mat.opacity = 0.95;
      slot.mesh.position.set(originX + facing * (length * 0.5 + 0.35), originY, layer.z);
      slot.mesh.scale.set(length, layer.heightScale, 1);
      slot.mesh.visible = true;
      slot.active = true;
      slot.life = 0.36;
      slot.maxLife = 0.36;
      slot.baseScaleY = layer.heightScale;
    }
  }

  public spawnUltimateBurst(x: number, y: number, colorHex: number): void {
    this.shakeAmount = 0.42;
    this.flashAlpha = 0.65;
    this.zoomBoost = 0.18;
    this.spawnShockwave(x, y, colorHex, 5.2);
    this.spawnShockwave(x, y, 0xffffff, 3.5);
    this.spawnHitSparks(x, y, colorHex, 26, 11);

    for (let i = 0; i < 14; i++) {
      const slot = this.linePool.find((l) => !l.active) ?? this.createLineSlot();
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 2 === 0 ? 0xffffff : colorHex);
      mat.opacity = 0.78;
      slot.mesh.position.set(x + (Math.random() - 0.5) * 8, -1.8 + Math.random() * 5.2, 4.2);
      slot.mesh.visible = true;
      slot.active = true;
      slot.life = 0.38;
      slot.maxLife = 0.38;
      slot.vx = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 14);
    }
  }

  public spawnThemedBurst(
    x: number,
    y: number,
    theme: VfxTheme,
    primaryHex: number,
    accentHex: number,
    intensity = 1
  ): void {
    const count = Math.max(4, Math.round(10 * intensity));
    const speed = theme === 'lightning' || theme === 'blade_wind' ? 9.5 : theme === 'petal_sakura' ? 4.2 : 7.0;
    const gravity = theme === 'petal_sakura' || theme === 'psychic_prism' ? 2.4 : theme === 'crimson_fire' || theme === 'solar_gold' ? -4.2 : 11;

    for (let i = 0; i < count; i++) {
      const slot = this.acquireParticle();
      if (!slot) break;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 2 === 0 ? primaryHex : accentHex);
      mat.opacity = 0.92;

      slot.mesh.position.set(x + (Math.random() - 0.5) * 0.45, y + (Math.random() - 0.5) * 0.45, 3.52);
      slot.mesh.scale.setScalar(1);
      slot.mesh.visible = true;

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const mag = (0.4 + Math.random() * 0.8) * speed * Math.min(1.5, intensity);
      slot.active = true;
      slot.vx = Math.cos(angle) * mag;
      slot.vy = Math.sin(angle) * mag + (gravity < 0 ? 2.2 : 0.8);
      slot.gravity = gravity;
      slot.maxLife = theme === 'petal_sakura' ? 0.72 : 0.46;
      slot.life = slot.maxLife * (0.7 + Math.random() * 0.3);
      slot.scaleStart = theme === 'earth_impact' ? 1.3 : 0.9;
      slot.scaleEnd = 0.08;
    }

    if (intensity >= 1.1) {
      this.spawnShockwave(x, y, primaryHex, 2.2 * Math.min(2, intensity));
    }
  }

  public spawnProjectileTrail(
    x: number,
    y: number,
    theme: VfxTheme,
    primaryHex: number,
    accentHex: number
  ): void {
    const slot = this.acquireParticle();
    if (!slot) return;
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(Math.random() > 0.4 ? primaryHex : accentHex);
    mat.opacity = 0.8;

    slot.mesh.position.set(x + (Math.random() - 0.5) * 0.18, y + (Math.random() - 0.5) * 0.18, 3.15);
    slot.mesh.visible = true;
    slot.active = true;
    slot.vx = (Math.random() - 0.5) * 1.4;
    slot.vy = theme === 'crimson_fire' || theme === 'solar_gold' ? 1.8 : (Math.random() - 0.5) * 1.4;
    slot.gravity = theme === 'petal_sakura' ? 1.5 : 0;
    slot.maxLife = 0.24;
    slot.life = 0.24;
    slot.scaleStart = 0.95;
    slot.scaleEnd = 0.08;
  }

  public spawnAuraTick(
    x: number,
    y: number,
    theme: VfxTheme,
    primaryHex: number,
    accentHex: number,
    isTransformed: boolean
  ): void {
    const count = isTransformed ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireParticle();
      if (!slot) break;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 2 === 0 ? primaryHex : accentHex);
      mat.opacity = 0.85;

      slot.mesh.position.set(x + (Math.random() - 0.5) * 0.9, y + Math.random() * 1.1, 2.6);
      slot.mesh.visible = true;
      slot.active = true;
      slot.vx = (Math.random() - 0.5) * 1.2;
      slot.vy = theme === 'shadow_void' || theme === 'cursed_black' ? 2.2 : 3.4;
      slot.gravity = -1.2;
      slot.maxLife = 0.36;
      slot.life = 0.36;
      slot.scaleStart = isTransformed ? 1.05 : 0.72;
      slot.scaleEnd = 0.1;
    }
  }

  public spawnVictoryVFX(
    x: number,
    y: number,
    theme: VfxTheme,
    primaryHex: number,
    accentHex: number
  ): void {
    this.spawnShockwave(x, y + 0.9, primaryHex, 3.6);
    this.spawnThemedBurst(x, y + 1.0, theme, primaryHex, accentHex, 1.45);
  }

  public triggerImpact(shake = 0.18, flash = 0.18, zoom = 0.04): void {
    this.shakeAmount = Math.max(this.shakeAmount, shake);
    this.flashAlpha = Math.max(this.flashAlpha, flash);
    this.zoomBoost = Math.max(this.zoomBoost, zoom);
  }

  public update(dt: number): void {
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.6);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    this.zoomBoost = Math.max(0, this.zoomBoost - dt * 0.45);

    for (const p of this.particlePool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      const sc = THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, prog);
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog);
    }

    for (const s of this.shockwavePool) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const prog = 1 - s.life / s.maxLife;
      const sc = THREE.MathUtils.lerp(s.startScale, s.endScale, 1 - Math.pow(1 - prog, 2));
      s.mesh.scale.setScalar(sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.9;
    }

    for (const sl of this.slashPool) {
      if (!sl.active) continue;
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.active = false;
        sl.mesh.visible = false;
        continue;
      }
      const prog = 1 - sl.life / sl.maxLife;
      sl.mesh.position.x += sl.vx * dt;
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - prog;
    }

    for (const l of this.linePool) {
      if (!l.active) continue;
      l.life -= dt;
      if (l.life <= 0) {
        l.active = false;
        l.mesh.visible = false;
        continue;
      }
      const prog = 1 - l.life / l.maxLife;
      l.mesh.position.x += l.vx * dt;
      (l.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.75;
    }

    for (const b of this.beamPool) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const prog = 1 - b.life / b.maxLife;
      const pulse = 1 + Math.sin(prog * Math.PI * 6) * 0.14;
      b.mesh.scale.y = b.baseScaleY * pulse * (1 - prog * 0.45);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog * prog);
    }
  }

  public clear(): void {
    for (const p of this.particlePool) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const s of this.shockwavePool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const sl of this.slashPool) {
      sl.active = false;
      sl.mesh.visible = false;
    }
    for (const l of this.linePool) {
      l.active = false;
      l.mesh.visible = false;
    }
    for (const b of this.beamPool) {
      b.active = false;
      b.mesh.visible = false;
    }
    this.shakeAmount = 0;
    this.flashAlpha = 0;
    this.zoomBoost = 0;
  }

  public dispose(): void {
    this.clear();
    const disposePool = (arr: Array<{ mesh: THREE.Mesh }>) => {
      for (const item of arr) {
        this.group.remove(item.mesh);
        (item.mesh.material as THREE.Material).dispose();
      }
    };
    disposePool(this.particlePool);
    disposePool(this.shockwavePool);
    disposePool(this.slashPool);
    disposePool(this.linePool);
    disposePool(this.beamPool);
    this.particlePool = [];
    this.shockwavePool = [];
    this.slashPool = [];
    this.linePool = [];
    this.beamPool = [];
    this.circleGeo.dispose();
    this.ringGeo.dispose();
    this.slashGeo.dispose();
    this.lineGeo.dispose();
    this.beamGeo.dispose();
  }
}
