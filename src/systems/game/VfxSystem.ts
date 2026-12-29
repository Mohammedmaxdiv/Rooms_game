import * as THREE from 'three';

interface VfxParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  ttl: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  active: boolean;
  mat: THREE.MeshBasicMaterial;
}

interface BlastWave {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  age: number;
  ttl: number;
  maxRadius: number;
  active: boolean;
}

const SMOKE_POOL = 24;
const DUST_POOL = 28;
const IMPACT_POOL = 18;
const HIT_SPARK_POOL = 24;
const BLAST_POOL = 4;
const SKILL_RING_POOL = 6;

/**
 * Lightweight zero-GC pooled VFX manager covering:
 * - Muzzle smoke puffs
 * - Wall/ground bullet impact dust bursts
 * - Running & downhill slide dust clouds
 * - 4m radius explosion shockwave rings & flash cores
 */
export class VfxSystem {
  private readonly scene: THREE.Scene;
  private readonly smokeGeo: THREE.IcosahedronGeometry;
  private readonly impactGeo: THREE.DodecahedronGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly coreGeo: THREE.SphereGeometry;

  private readonly smokePool: VfxParticle[] = [];
  private readonly dustPool: VfxParticle[] = [];
  private readonly impactPool: VfxParticle[] = [];
  private readonly headSparkPool: VfxParticle[] = [];
  private readonly armorSparkPool: VfxParticle[] = [];
  private readonly blastPool: BlastWave[] = [];
  private readonly skillPool: {
    ring: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    ttl: number;
    maxRadius: number;
    active: boolean;
  }[] = [];

  private smokeCursor = 0;
  private dustCursor = 0;
  private impactCursor = 0;
  private headSparkCursor = 0;
  private armorSparkCursor = 0;
  private blastCursor = 0;
  private skillCursor = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.smokeGeo = new THREE.IcosahedronGeometry(0.14, 0);
    this.impactGeo = new THREE.DodecahedronGeometry(0.085, 0);
    this.ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.coreGeo = new THREE.SphereGeometry(0.95, 12, 10);

    for (let i = 0; i < SMOKE_POOL; i++) {
      this.smokePool.push(this.createParticle(this.smokeGeo, '#cbd5e1'));
    }
    for (let i = 0; i < DUST_POOL; i++) {
      this.dustPool.push(this.createParticle(this.smokeGeo, '#c2b28f'));
    }
    for (let i = 0; i < IMPACT_POOL; i++) {
      this.impactPool.push(this.createParticle(this.impactGeo, '#e5e7eb'));
    }
    for (let i = 0; i < HIT_SPARK_POOL; i++) {
      this.headSparkPool.push(this.createParticle(this.impactGeo, '#ff2d2d'));
      this.armorSparkPool.push(this.createParticle(this.impactGeo, '#fbbf24'));
    }
    for (let i = 0; i < BLAST_POOL; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#fb923c',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      const core = new THREE.Mesh(this.coreGeo, coreMat);
      ring.visible = false;
      core.visible = false;
      scene.add(ring, core);
      this.blastPool.push({ ring, core, ringMat, coreMat, age: 0, ttl: 0.48, maxRadius: 4, active: false });
    }
    for (let i = 0; i < SKILL_RING_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(this.ringGeo, mat);
      ring.visible = false;
      scene.add(ring);
      this.skillPool.push({ ring, mat, age: 0, ttl: 0.65, maxRadius: 5, active: false });
    }
  }

  private createParticle(geo: THREE.BufferGeometry, color: string): VfxParticle {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.scene.add(mesh);
    return {
      mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      ttl: 0.4,
      startScale: 0.6,
      endScale: 1.6,
      startOpacity: 0.5,
      active: false,
      mat,
    };
  }

  private spawnFrom(
    pool: VfxParticle[],
    cursorIdx: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    ttl: number,
    startScale: number,
    endScale: number,
    startOpacity: number,
  ): void {
    const p = pool[cursorIdx % pool.length];
    p.active = true;
    p.age = 0;
    p.ttl = ttl;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.startScale = startScale;
    p.endScale = endScale;
    p.startOpacity = startOpacity;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(startScale);
    p.mat.opacity = startOpacity;
    p.mesh.visible = true;
  }

  public spawnMuzzleSmoke(x: number, y: number, z: number, dirX: number, dirZ: number): void {
    this.spawnFrom(
      this.smokePool,
      this.smokeCursor++,
      x,
      y,
      z,
      dirX * 0.9 + (Math.random() - 0.5) * 0.35,
      0.7 + Math.random() * 0.45,
      dirZ * 0.9 + (Math.random() - 0.5) * 0.35,
      0.42,
      0.45,
      1.65,
      0.42,
    );
  }

  public spawnFootDust(x: number, y: number, z: number, slideBurst = false): void {
    const count = slideBurst ? 2 : 1;
    for (let i = 0; i < count; i++) {
      this.spawnFrom(
        this.dustPool,
        this.dustCursor++,
        x + (Math.random() - 0.5) * 0.25,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.25,
        (Math.random() - 0.5) * (slideBurst ? 1.4 : 0.6),
        slideBurst ? 0.55 + Math.random() * 0.5 : 0.28 + Math.random() * 0.22,
        (Math.random() - 0.5) * (slideBurst ? 1.4 : 0.6),
        slideBurst ? 0.52 : 0.36,
        slideBurst ? 0.75 : 0.5,
        slideBurst ? 2.1 : 1.35,
        slideBurst ? 0.48 : 0.32,
      );
    }
  }

  public spawnWallImpact(x: number, y: number, z: number): void {
    for (let i = 0; i < 2; i++) {
      this.spawnFrom(
        this.impactPool,
        this.impactCursor++,
        x + (Math.random() - 0.5) * 0.1,
        y + (Math.random() - 0.5) * 0.1,
        z + (Math.random() - 0.5) * 0.1,
        (Math.random() - 0.5) * 1.8,
        0.5 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.8,
        0.28,
        0.75,
        1.7,
        0.65,
      );
    }
  }

  public spawnHitSparks(
    x: number,
    y: number,
    z: number,
    isHeadshot: boolean,
    hasArmor: boolean,
  ): void {
    const count = isHeadshot ? 4 : 2;
    const pool = isHeadshot || !hasArmor ? this.headSparkPool : this.armorSparkPool;
    for (let i = 0; i < count; i++) {
      const idx = isHeadshot || !hasArmor ? this.headSparkCursor++ : this.armorSparkCursor++;
      this.spawnFrom(
        pool,
        idx,
        x + (Math.random() - 0.5) * 0.18,
        y + (Math.random() - 0.5) * 0.18,
        z + (Math.random() - 0.5) * 0.18,
        (Math.random() - 0.5) * (isHeadshot ? 3.4 : 2.2),
        0.9 + Math.random() * (isHeadshot ? 2.2 : 1.4),
        (Math.random() - 0.5) * (isHeadshot ? 3.4 : 2.2),
        isHeadshot ? 0.34 : 0.24,
        isHeadshot ? 1.15 : 0.85,
        isHeadshot ? 2.35 : 1.65,
        isHeadshot ? 0.95 : 0.78,
      );
    }
  }

  public spawnExplosion(x: number, y: number, z: number, radius = 4.0): void {
    const b = this.blastPool[this.blastCursor++ % this.blastPool.length];
    b.active = true;
    b.age = 0;
    b.ttl = 0.48;
    b.maxRadius = radius;
    b.ring.position.set(x, y + 0.15, z);
    b.core.position.set(x, y + 0.65, z);
    b.ring.scale.setScalar(0.4);
    b.core.scale.setScalar(0.45);
    b.ringMat.opacity = 0.9;
    b.coreMat.opacity = 0.92;
    b.ring.visible = true;
    b.core.visible = true;

    for (let i = 0; i < 5; i++) {
      this.spawnFrom(
        this.smokePool,
        this.smokeCursor++,
        x + (Math.random() - 0.5) * 1.2,
        y + 0.4 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 2.8,
        1.4 + Math.random() * 1.8,
        (Math.random() - 0.5) * 2.8,
        0.85,
        1.2,
        3.4,
        0.58,
      );
    }
  }

  public spawnSkillPulse(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    maxRadius = 4.5,
  ): void {
    const s = this.skillPool[this.skillCursor++ % this.skillPool.length];
    s.active = true;
    s.age = 0;
    s.ttl = 0.65;
    s.maxRadius = maxRadius;
    s.mat.color.set(colorHex);
    s.mat.opacity = 0.92;
    s.ring.position.set(x, y + 0.18, z);
    s.ring.scale.setScalar(0.45);
    s.ring.visible = true;
  }

  private stepPool(pool: VfxParticle[], dt: number): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.ttl) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.ttl;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = p.startOpacity * (1 - t);
    }
  }

  public update(dt: number): void {
    this.stepPool(this.smokePool, dt);
    this.stepPool(this.dustPool, dt);
    this.stepPool(this.impactPool, dt);
    this.stepPool(this.headSparkPool, dt);
    this.stepPool(this.armorSparkPool, dt);

    for (let i = 0; i < this.blastPool.length; i++) {
      const b = this.blastPool[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.ttl) {
        b.active = false;
        b.ring.visible = false;
        b.core.visible = false;
        continue;
      }
      const t = b.age / b.ttl;
      const easeOut = 1 - Math.pow(1 - t, 3);
      b.ring.scale.setScalar(0.35 + easeOut * b.maxRadius);
      b.core.scale.setScalar(0.4 + easeOut * (b.maxRadius * 0.55));
      b.ringMat.opacity = 0.85 * (1 - t);
      b.coreMat.opacity = 0.9 * Math.max(0, 1 - t * 1.4);
    }

    for (let i = 0; i < this.skillPool.length; i++) {
      const s = this.skillPool[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.ttl) {
        s.active = false;
        s.ring.visible = false;
        continue;
      }
      const t = s.age / s.ttl;
      const easeOut = 1 - Math.pow(1 - t, 3);
      s.ring.scale.setScalar(0.45 + easeOut * s.maxRadius);
      s.mat.opacity = 0.92 * (1 - t);
    }
  }

  public dispose(): void {
    for (const p of [
      ...this.smokePool,
      ...this.dustPool,
      ...this.impactPool,
      ...this.headSparkPool,
      ...this.armorSparkPool,
    ]) {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    }
    for (const b of this.blastPool) {
      this.scene.remove(b.ring, b.core);
      b.ringMat.dispose();
      b.coreMat.dispose();
    }
    for (const s of this.skillPool) {
      this.scene.remove(s.ring);
      s.mat.dispose();
    }
    this.smokeGeo.dispose();
    this.impactGeo.dispose();
    this.ringGeo.dispose();
    this.coreGeo.dispose();
  }
}
