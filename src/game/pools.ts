import {
  Afterimage,
  FloatingText,
  Particle,
  PickupOrb,
  Projectile,
  RingEffect,
  SlashEffect,
} from './types';

export class EffectPools {
  readonly particles: Particle[];
  readonly rings: RingEffect[];
  readonly slashes: SlashEffect[];
  readonly afterimages: Afterimage[];
  readonly projectiles: Projectile[];
  readonly pickups: PickupOrb[];
  readonly texts: FloatingText[];

  constructor() {
    this.particles = Array.from({ length: 240 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 3,
      color: '#00e5ff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 0,
      shape: 'dot',
      rotation: 0,
      vRot: 0,
    }));

    this.rings = Array.from({ length: 36 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      radius: 0.1,
      maxRadius: 1,
      color: '#00e5ff',
      lineWidth: 2,
      life: 0,
      maxLife: 0.5,
    }));

    this.slashes = Array.from({ length: 18 }, () => ({
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      radius: 0.8,
      color: '#00e5ff',
      colorAlt: '#a855f7',
      life: 0,
      maxLife: 0.25,
    }));

    this.afterimages = Array.from({ length: 36 }, () => ({
      active: false,
      x: 0,
      y: 0,
      facing: 0,
      color: '#00e5ff',
      life: 0,
      maxLife: 0.28,
    }));

    this.projectiles = Array.from({ length: 48 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: '#fb7185',
      life: 0,
      maxLife: 1.5,
      fromEnemyId: -1,
    }));

    this.pickups = Array.from({ length: 80 }, () => ({
      active: false,
      kind: 'coin',
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      value: 5,
      age: 0,
    }));

    this.texts = Array.from({ length: 32 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      text: '',
      color: '#ffffff',
      scale: 1,
      life: 0,
      maxLife: 0.9,
    }));
  }

  clearAll(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const s of this.slashes) s.active = false;
    for (const a of this.afterimages) a.active = false;
    for (const pr of this.projectiles) pr.active = false;
    for (const pk of this.pickups) pk.active = false;
    for (const t of this.texts) t.active = false;
  }

  spawnParticle(opts: Omit<Particle, 'active' | 'life'>): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = opts.x;
        p.y = opts.y;
        p.z = opts.z;
        p.vx = opts.vx;
        p.vy = opts.vy;
        p.vz = opts.vz;
        p.size = opts.size;
        p.color = opts.color;
        p.alpha = opts.alpha;
        p.life = opts.maxLife;
        p.maxLife = opts.maxLife;
        p.gravity = opts.gravity;
        p.shape = opts.shape;
        p.rotation = opts.rotation;
        p.vRot = opts.vRot;
        return;
      }
    }
  }

  spawnBurst(
    x: number,
    y: number,
    color: string,
    colorAlt: string,
    count: number,
    shape: Particle['shape'] = 'cube',
    speedMin = 1.6,
    speedMax = 4.6
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.spawnParticle({
        x,
        y,
        z: 10 + Math.random() * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 45 + Math.random() * 85,
        size: 3 + Math.random() * 4.5,
        color: i % 2 === 0 ? color : colorAlt,
        alpha: 1,
        maxLife: 0.36 + Math.random() * 0.34,
        gravity: 210,
        shape,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  spawnRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    maxLife = 0.42,
    lineWidth = 2.6,
    z = 2
  ): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) {
        r.active = true;
        r.x = x;
        r.y = y;
        r.z = z;
        r.radius = 0.08;
        r.maxRadius = maxRadius;
        r.color = color;
        r.lineWidth = lineWidth;
        r.life = maxLife;
        r.maxLife = maxLife;
        return;
      }
    }
  }

  spawnSlash(
    x: number,
    y: number,
    angle: number,
    color: string,
    colorAlt: string,
    radius = 0.95
  ): void {
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      if (!s.active) {
        s.active = true;
        s.x = x;
        s.y = y;
        s.angle = angle;
        s.radius = radius;
        s.color = color;
        s.colorAlt = colorAlt;
        s.life = 0.26;
        s.maxLife = 0.26;
        return;
      }
    }
  }

  spawnAfterimage(x: number, y: number, facing: number, color: string, maxLife = 0.28): void {
    for (let i = 0; i < this.afterimages.length; i++) {
      const a = this.afterimages[i];
      if (!a.active) {
        a.active = true;
        a.x = x;
        a.y = y;
        a.facing = facing;
        a.color = color;
        a.life = maxLife;
        a.maxLife = maxLife;
        return;
      }
    }
  }

  spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    fromEnemyId: number
  ): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) {
        pr.active = true;
        pr.x = x;
        pr.y = y;
        pr.vx = vx;
        pr.vy = vy;
        pr.color = color;
        pr.life = 1.6;
        pr.maxLife = 1.6;
        pr.fromEnemyId = fromEnemyId;
        return;
      }
    }
  }

  spawnPickup(x: number, y: number, kind: 'coin' | 'gem', value: number): void {
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (!pk.active) {
        const a = Math.random() * Math.PI * 2;
        const spd = 1.1 + Math.random() * 1.9;
        pk.active = true;
        pk.kind = kind;
        pk.x = x;
        pk.y = y;
        pk.z = 12;
        pk.vx = Math.cos(a) * spd;
        pk.vy = Math.sin(a) * spd;
        pk.vz = 75 + Math.random() * 55;
        pk.value = value;
        pk.age = 0;
        return;
      }
    }
  }

  spawnText(x: number, y: number, text: string, color: string, scale = 1, z = 44): void {
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) {
        t.active = true;
        t.x = x;
        t.y = y;
        t.z = z;
        t.text = text;
        t.color = color;
        t.scale = scale;
        t.life = 0.92;
        t.maxLife = 0.92;
        return;
      }
    }
  }
}
