import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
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
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
}

interface SpeedLine {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
}

export class VFXSystem {
  private readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private slashes: SlashArc[] = [];
  private speedLines: SpeedLine[] = [];
  private maxParticles = 140;

  private readonly circleGeo = new THREE.CircleGeometry(0.11, 10);
  private readonly ringGeo = new THREE.RingGeometry(0.32, 0.44, 24);
  private readonly slashGeo = new THREE.RingGeometry(0.55, 0.92, 18, 1, -0.9, 1.8);
  private readonly lineGeo = new THREE.PlaneGeometry(2.6, 0.045);

  public shakeAmount = 0;
  public flashAlpha = 0;
  public zoomBoost = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  public setMaxParticles(limit: number): void {
    this.maxParticles = limit;
  }

  public spawnHitSparks(x: number, y: number, colorHex: number, count = 12, speed = 7.5): void {
    const allowed = Math.min(count, Math.max(0, this.maxParticles - this.particles.length));
    for (let i = 0; i < allowed; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.circleGeo, mat);
      mesh.position.set(x, y, 3.5);
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.85) * speed;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag + 1.5,
        gravity: 13,
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.56,
        scaleStart: 0.9 + Math.random() * 0.7,
        scaleEnd: 0.05,
      });
    }
  }

  public spawnDustPuff(x: number, y: number, dir = 0, count = 6): void {
    const allowed = Math.min(count, Math.max(0, this.maxParticles - this.particles.length));
    for (let i = 0; i < allowed; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd6d3e8,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.circleGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.08, 2.2);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: dir * (1.5 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4,
        vy: 0.6 + Math.random() * 1.3,
        gravity: 2.5,
        life: 0.32,
        maxLife: 0.32,
        scaleStart: 0.9,
        scaleEnd: 2.1,
      });
    }
  }

  public spawnShockwave(x: number, y: number, colorHex: number, endScale = 3.2): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, 3.6);
    this.group.add(mesh);
    this.shockwaves.push({
      mesh,
      life: 0.28,
      maxLife: 0.28,
      startScale: 0.35,
      endScale,
    });
  }

  public spawnSlashArc(x: number, y: number, facing: 1 | -1, colorHex: number, scale = 1.2): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.set(x + facing * 0.35, y, 3.4);
    mesh.scale.set(facing * scale, scale, 1);
    mesh.rotation.z = (Math.random() - 0.5) * 0.7;
    this.group.add(mesh);
    this.slashes.push({
      mesh,
      life: 0.16,
      maxLife: 0.16,
      vx: facing * 2.2,
    });
  }

  public spawnUltimateBurst(x: number, y: number, colorHex: number): void {
    this.shakeAmount = 0.42;
    this.flashAlpha = 0.65;
    this.zoomBoost = 0.18;
    this.spawnShockwave(x, y, colorHex, 5.2);
    this.spawnShockwave(x, y, 0xffffff, 3.5);
    this.spawnHitSparks(x, y, colorHex, 26, 11);

    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.lineGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 8, -1.8 + Math.random() * 5.2, 4.2);
      this.group.add(mesh);
      this.speedLines.push({
        mesh,
        life: 0.38,
        maxLife: 0.38,
        vx: (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 14),
      });
    }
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

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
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

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.group.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const prog = 1 - s.life / s.maxLife;
      const sc = THREE.MathUtils.lerp(s.startScale, s.endScale, 1 - Math.pow(1 - prog, 2));
      s.mesh.scale.setScalar(sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.9;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) {
        this.group.remove(sl.mesh);
        (sl.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const prog = 1 - sl.life / sl.maxLife;
      sl.mesh.position.x += sl.vx * dt;
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - prog;
    }

    for (let i = this.speedLines.length - 1; i >= 0; i--) {
      const l = this.speedLines[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.group.remove(l.mesh);
        (l.mesh.material as THREE.Material).dispose();
        this.speedLines.splice(i, 1);
        continue;
      }
      const prog = 1 - l.life / l.maxLife;
      l.mesh.position.x += l.vx * dt;
      (l.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.75;
    }
  }

  public clear(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const s of this.shockwaves) {
      this.group.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    for (const sl of this.slashes) {
      this.group.remove(sl.mesh);
      (sl.mesh.material as THREE.Material).dispose();
    }
    for (const l of this.speedLines) {
      this.group.remove(l.mesh);
      (l.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.shockwaves = [];
    this.slashes = [];
    this.speedLines = [];
    this.shakeAmount = 0;
    this.flashAlpha = 0;
    this.zoomBoost = 0;
  }

  public dispose(): void {
    this.clear();
    this.circleGeo.dispose();
    this.ringGeo.dispose();
    this.slashGeo.dispose();
    this.lineGeo.dispose();
  }
}
