import { sound } from './audio';
import { getCanvasPixelRatio } from './canvas-sizing';
import { BIOMES, computeCharacterStats, getCharacterById } from './data';
import { getCharacterMeleeProfile, getEnemyMaxHealth, isWithinAttackArc } from './combat';
import { CAMPAIGN_LEVELS } from './levels';
import {
  buildDoorMap,
  computeVisionCone,
  findPath,
  hasLineOfSight,
  isCellSolid,
  NavGrid,
} from './pathfinding';
import { EffectPools } from './pools';
import {
  CameraState,
  ISO_X,
  ISO_Y,
  IsometricRenderer,
  screenDirToWorld,
  screenToWorld,
  worldToScreen,
} from './renderer';
import {
  AmbientSpec,
  CharacterDef,
  CharacterUpgrade,
  DecoyEntity,
  DoorEntity,
  EnemyEntity,
  EnemyKind,
  HudSnapshot,
  InteractiveEntity,
  LevelDef,
  MissionResult,
  PlayerEntity,
  PlayerStats,
  Vec2,
} from './types';

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * Math.min(1, t);
}

const ENEMY_SPECS: Record<
  EnemyKind,
  {
    visionRange: number;
    visionAngle: number;
    detectRate: number;
    moveSpeed: number;
    chaseSpeed: number;
    scoreValue: number;
    coinDrop: number;
    fireRate: number;
  }
> = {
  scout: {
    visionRange: 3.85,
    visionAngle: 0.47,
    detectRate: 1.25,
    moveSpeed: 1.65,
    chaseSpeed: 2.55,
    scoreValue: 250,
    coinDrop: 18,
    fireRate: 1.25,
  },
  sentry: {
    visionRange: 4.35,
    visionAngle: 0.43,
    detectRate: 1.38,
    moveSpeed: 1.45,
    chaseSpeed: 2.25,
    scoreValue: 300,
    coinDrop: 22,
    fireRate: 1.15,
  },
  hunter: {
    visionRange: 4.2,
    visionAngle: 0.53,
    detectRate: 1.58,
    moveSpeed: 2.18,
    chaseSpeed: 3.1,
    scoreValue: 360,
    coinDrop: 26,
    fireRate: 0.96,
  },
  heavy: {
    visionRange: 3.45,
    visionAngle: 0.6,
    detectRate: 1.22,
    moveSpeed: 1.28,
    chaseSpeed: 1.92,
    scoreValue: 450,
    coinDrop: 34,
    fireRate: 1.4,
  },
  drone: {
    visionRange: 3.35,
    visionAngle: 0.62,
    detectRate: 1.42,
    moveSpeed: 1.98,
    chaseSpeed: 2.48,
    scoreValue: 380,
    coinDrop: 28,
    fireRate: 1.2,
  },
};

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMissionEnd: (result: MissionResult) => void;
  onStatDelta: (deltas: Partial<PlayerStats>) => void;
  onTogglePause: () => void;
  onQuickRestart: () => void;
}

export class ShadowHunterEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new IsometricRenderer();
  private pools = new EffectPools();
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private visibilitySuspended = false;
  private wasPausedBeforeHidden = false;
  private time = 0;
  private hitstop = 0;
  private paused = false;
  private developerInvincible = false;
  private ended = false;
  private isAttractMode = true;
  private hudEmitTimer = 0;
  private lockedDoorMsgTimer = 0;
  private shieldBounceTimer = 0;
  private lightAttackCooldown = 0;
  private heavyAttackCooldown = 0;
  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private dodgeVx = 0;
  private dodgeVy = 0;
  private afterimageTimer = 0;
  private attractTimer = 0;

  private level!: LevelDef;
  private nav!: NavGrid;
  private character!: CharacterDef;
  private player!: PlayerEntity;
  private enemies: EnemyEntity[] = [];
  private doors: DoorEntity[] = [];
  private interactives: InteractiveEntity[] = [];
  private decoy: DecoyEntity = { active: false, x: 0, y: 0, life: 0, maxLife: 4, pingTimer: 0 };
  private ambient: AmbientSpec[] = [];

  private camera: CameraState = {
    x: 5,
    y: 5,
    zoom: 1,
    shakeX: 0,
    shakeY: 0,
    viewW: 800,
    viewH: 600,
  };
  private shakeMag = 0;

  // Blink velocity burst override
  private blinkTimer = 0;
  private blinkVx = 0;
  private blinkVy = 0;

  // Scoring & stats for active run
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private readonly comboMaxWindow = 4.6;
  private maxCombo = 0;
  private takedowns = 0;
  private totalEnemies = 0;
  private damageTaken = 0;
  private timesAlerted = 0;
  private runCoins = 0;
  private runGems = 0;
  private runTime = 0;
  private extractionUnlockedAnnounced = false;
  private endlessFloor = 0;

  // Tutorial progression flags
  private tutMovedToKey = false;
  private tutHidOnce = false;
  private tutStruckGuard = false;
  private tutorialStep = 0;

  // Strike reticle indicators
  private strikeCandidateId: number | null = null;
  private strikeBlockedId: number | null = null;

  // Input states
  private keys = new Set<string>();
  private pointerDown = false;
  private pointerId: number | null = null;
  private dragRepathTimer = 0;
  private lockRepathTimer = 0;
  private lastPointerScreen: Vec2 = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.callbacks = callbacks;

    this.initAmbient();
    this.handleResize();
    this.bindEvents();
  }

  private initAmbient(): void {
    this.ambient = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speedX: -0.025 - Math.random() * 0.03,
      speedY: 0.09 + Math.random() * 0.14,
      size: 0.75 + Math.random() * 1.15,
      alpha: 0.18 + Math.random() * 0.36,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      if (!this.visibilitySuspended) {
        this.wasPausedBeforeHidden = this.paused;
        this.visibilitySuspended = true;
      }
      this.setPaused(true);
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      return;
    }

    if (!this.visibilitySuspended) return;
    this.visibilitySuspended = false;
    this.setPaused(this.wasPausedBeforeHidden);
    this.start();
  };

  private handleResize = (): void => {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width ?? window.innerWidth));
    const h = Math.max(320, Math.floor(rect?.height ?? window.innerHeight));
    // Bound the backing store to roughly 4 megapixels to reduce mobile GPU memory pressure.
    const dpr = getCanvasPixelRatio(w, h, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.viewW = w;
    this.camera.viewH = h;
    this.updateCameraZoom(true);
  };

  private updateCameraZoom(immediate = false): void {
    if (!this.level) return;
    const w = this.camera.viewW;
    const h = this.camera.viewH;
    const mapPixelW = (this.level.width + this.level.height) * ISO_X;
    const mapPixelH = (this.level.width + this.level.height) * ISO_Y + 95;
    const fitZoom = Math.min((w * 0.94) / mapPixelW, (h * 0.86) / mapPixelH);
    const minPlayableZoom = Math.min(w, h) < 520 ? 0.86 : 0.94;
    const maxPlayableZoom = Math.min(w, h) < 520 ? 1.08 : 1.32;
    const targetZoom = this.isAttractMode
      ? Math.max(0.76, Math.min(1.18, fitZoom * 1.12))
      : Math.max(minPlayableZoom, Math.min(maxPlayableZoom, fitZoom * 1.06));
    if (immediate) this.camera.zoom = targetZoom;
    else this.camera.zoom += (targetZoom - this.camera.zoom) * 0.1;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    sound.unlock();
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
      if (!this.isAttractMode) e.preventDefault();
    }
    this.keys.add(k);

    if (this.isAttractMode) return;
    if (k === 'escape' || k === 'p') {
      if (!this.ended) this.callbacks.onTogglePause();
    } else if (k === 'r') {
      this.callbacks.onQuickRestart();
    } else if ((k === ' ' || k === 'shift') && !this.paused && !this.ended) {
      this.triggerAbility();
    } else if (k === 'j' && !this.paused && !this.ended) {
      this.lightAttack();
    } else if (k === 'k' && !this.paused && !this.ended) {
      this.heavyAttack();
    } else if ((k === 'l' || k === 'x') && !this.paused && !this.ended) {
      this.triggerDodge();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private getCanvasCoords(e: PointerEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    sound.unlock();
    if (this.isAttractMode || this.paused || this.ended) return;
    const pt = this.getCanvasCoords(e);
    this.pointerDown = true;
    this.pointerId = e.pointerId;
    this.lastPointerScreen = pt;
    this.dragRepathTimer = 0.09;
    this.issueTapCommand(pt.x, pt.y, true);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.pointerId) return;
    if (this.isAttractMode || this.paused || this.ended) return;
    this.lastPointerScreen = this.getCanvasCoords(e);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.pointerId) {
      this.pointerDown = false;
      this.pointerId = null;
    }
  };

  private issueTapCommand(sx: number, sy: number, showFeedback: boolean): void {
    // 1. Check direct generous tap on any living guard to lock chase-assassinate
    if (showFeedback) {
      let bestEnemy: EnemyEntity | null = null;
      let bestDist = 42 * Math.max(0.9, this.camera.zoom);
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const ep = worldToScreen(this.camera, enemy.x, enemy.y, 14);
        const d = Math.hypot(ep.x - sx, ep.y - sy);
        if (d < bestDist) {
          bestDist = d;
          bestEnemy = enemy;
        }
      }
      if (bestEnemy) {
        this.player.lockedEnemyId = bestEnemy.id;
        this.routeToEnemy(bestEnemy);
        this.pools.spawnRing(bestEnemy.x, bestEnemy.y, 0.72, '#f43f5e', 0.34, 2.5);
        sound.playTapMove();
        return;
      }
    }

    // 2. Otherwise inverse-project onto ground plane & compute smooth A* path
    const world = screenToWorld(this.camera, sx, sy);
    const path = findPath(this.nav, this.player.x, this.player.y, world.x, world.y);
    if (path.length === 0) return;

    this.player.lockedEnemyId = null;
    this.player.path = path;
    const finalPt = path[path.length - 1];
    this.player.moveTarget = { x: finalPt.x, y: finalPt.y };
    this.player.targetPulse = 1;

    if (showFeedback) {
      this.pools.spawnRing(finalPt.x, finalPt.y, 0.56, this.character.accentGlow, 0.34, 2.2);
      sound.playTapMove();
    }
  }

  private routeToEnemy(enemy: EnemyEntity): void {
    // Prefer approaching behind armored Heavy guards automatically when tapping them!
    let tx = enemy.x;
    let ty = enemy.y;
    if (enemy.kind === 'heavy' && enemy.state !== 'stunned') {
      const bx = enemy.x - Math.cos(enemy.facing) * 0.72;
      const by = enemy.y - Math.sin(enemy.facing) * 0.72;
      if (!isCellSolid(this.nav, Math.floor(bx), Math.floor(by))) {
        tx = bx;
        ty = by;
      }
    }
    const path = findPath(this.nav, this.player.x, this.player.y, tx, ty);
    this.player.path = path;
    this.player.moveTarget = path.length > 0 ? path[path.length - 1] : null;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setDeveloperInvincible(enabled: boolean): void {
    this.developerInvincible = enabled;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.pointerDown = false;
      sound.setAlertTension(0);
    } else {
      this.lastTimestamp = performance.now();
    }
  }

  startAttractMode(selectedCharId: string): void {
    this.isAttractMode = true;
    this.paused = false;
    this.ended = false;
    sound.setAlertTension(0);
    const showcase = CAMPAIGN_LEVELS[4] ?? CAMPAIGN_LEVELS[0];
    this.setupLevel(showcase, selectedCharId, { agility: 2, vitality: 2, stealth: 2 }, 0);
    this.camera.x = showcase.width * 0.5;
    this.camera.y = showcase.height * 0.52;
    this.attractTimer = 0.2;
    this.updateCameraZoom(true);
    this.start();
  }

  loadMission(
    level: LevelDef,
    characterId: string,
    upgrade: CharacterUpgrade,
    endlessFloor = 0
  ): void {
    this.isAttractMode = false;
    this.paused = false;
    this.ended = false;
    this.keys.clear();
    this.pointerDown = false;
    sound.setAlertTension(0);
    this.setupLevel(level, characterId, upgrade, endlessFloor);
    this.updateCameraZoom(true);
    this.emitHud();
    this.start();
  }

  private setupLevel(
    level: LevelDef,
    characterId: string,
    upgrade: CharacterUpgrade,
    endlessFloor: number
  ): void {
    this.level = level;
    this.endlessFloor = endlessFloor;
    this.character = getCharacterById(characterId);
    const stats = computeCharacterStats(this.character, upgrade);

    this.pools.clearAll();
    this.renderer.invalidateCache();
    this.hitstop = 0;
    this.shakeMag = 0;
    this.lightAttackCooldown = 0;
    this.heavyAttackCooldown = 0;
    this.dodgeCooldown = 0;
    this.dodgeTimer = 0;
    this.blinkTimer = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.takedowns = 0;
    this.damageTaken = 0;
    this.timesAlerted = 0;
    this.runCoins = 0;
    this.runGems = 0;
    this.runTime = 0;
    this.extractionUnlockedAnnounced = false;
    this.decoy.active = false;
    this.tutMovedToKey = false;
    this.tutHidOnce = false;
    this.tutStruckGuard = false;
    this.tutorialStep = 0;
    this.strikeCandidateId = null;
    this.strikeBlockedId = null;

    this.doors = level.doors.map((d) => ({ ...d, open: false, openProgress: 0 }));
    this.nav = {
      width: level.width,
      height: level.height,
      tiles: level.tiles,
      doorMap: buildDoorMap(level.width, this.doors),
    };

    this.interactives = level.interactives.map((it, i) => ({
      ...it,
      collected: false,
      activated: false,
      hackProgress: 0,
      pulsePhase: i * 1.37,
    }));

    this.player = {
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      speed: stats.speed,
      stealthFactor: stats.stealthFactor,
      strikeRange: stats.strikeRange,
      hidden: false,
      invulnTimer: 0.4,
      hurtFlash: 0,
      actionTimer: 0,
      actionType: 'none',
      abilityActiveTimer: 0,
      abilityCooldownTimer: 0,
      abilityCooldownMax: stats.cooldown,
      abilityDurationMax: stats.duration,
      walkCycle: 0,
      idleTime: 0,
      stepTimer: 0,
      path: [],
      moveTarget: null,
      targetPulse: 0,
      lockedEnemyId: null,
      scarf: Array.from({ length: 6 }, () => ({ x: level.spawn.x, y: level.spawn.y })),
      keycardCount: 0,
      occluded: false,
    };

    this.enemies = level.enemies.map((sp, idx) => {
      const cfg = ENEMY_SPECS[sp.kind];
      const cone = computeVisionCone(
        this.nav,
        sp.x,
        sp.y,
        sp.facing,
        cfg.visionAngle,
        cfg.visionRange,
        22
      );
      return {
        id: idx + 1,
        kind: sp.kind,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        facing: sp.facing,
        targetFacing: sp.facing,
        state: 'patrol',
        stateTimer: 0,
        alertMeter: 0,
        visionRange: cfg.visionRange,
        visionAngle: cfg.visionAngle,
        detectRate: level.isTutorial ? cfg.detectRate * 0.56 : cfg.detectRate,
        moveSpeed: level.isTutorial ? cfg.moveSpeed * 0.78 : cfg.moveSpeed,
        chaseSpeed: cfg.chaseSpeed,
        patrol: sp.patrol.map((p) => ({ ...p })),
        patrolIndex: sp.patrol.length > 1 ? 1 : 0,
        patrolWait: 0,
        sweepBase: sp.facing,
        sweepArc: sp.sweepArc ?? 1.1,
        sweepSpeed: sp.sweepSpeed ?? 1.25,
        sweepPhase: idx * 1.1,
        path: [],
        lastSeen: null,
        fireCooldown: 0.45,
        fireTelegraph: 0,
        stunTimer: 0,
        walkCycle: 0,
        bobPhase: idx * 1.4,
        alive: true,
        health: getEnemyMaxHealth(sp.kind, Boolean(sp.isBoss)),
        maxHealth: getEnemyMaxHealth(sp.kind, Boolean(sp.isBoss)),
        isBoss: Boolean(sp.isBoss),
        bossPhase: 1,
        conePoints: cone,
        recastTimer: 0,
      };
    });

    this.totalEnemies = this.enemies.length;
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
  }

  lightAttack(): void {
    this.performMeleeAttack('light');
  }

  heavyAttack(): void {
    this.performMeleeAttack('heavy');
  }

  private performMeleeAttack(kind: 'light' | 'heavy'): void {
    if (this.isAttractMode || this.paused || this.ended || this.dodgeTimer > 0) return;
    const cooldown = kind === 'light' ? this.lightAttackCooldown : this.heavyAttackCooldown;
    if (cooldown > 0) return;

    const p = this.player;
    const profile = getCharacterMeleeProfile(kind, this.character);
    const range = p.strikeRange + profile.rangeBonus;
    let target: EnemyEntity | null = null;
    let targetDistance = range;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const distance = Math.hypot(dx, dy);
      if (distance > range || distance >= targetDistance) continue;
      const angle = Math.atan2(dy, dx);
      if (!isWithinAttackArc(p.facing, angle, profile.halfAngle)) continue;
      if (!hasLineOfSight(this.nav, p.x, p.y, enemy.x, enemy.y)) continue;
      target = enemy;
      targetDistance = distance;
    }

    p.actionType = kind;
    p.actionTimer = profile.actionDuration;
    if (target) {
      const angle = Math.atan2(target.y - p.y, target.x - p.x);
      p.facing = angle;
      target.health = Math.max(0, target.health - profile.damage);
      if (target.isBoss && target.bossPhase === 1 && target.health <= target.maxHealth * 0.5) {
        target.bossPhase = 2;
        target.chaseSpeed *= 1.28;
        target.moveSpeed *= 1.16;
        target.fireCooldown = 0.15;
        target.state = 'alert';
        target.alertMeter = 1;
        this.pools.spawnRing(target.x, target.y, 1.9, '#f97316', 0.7, 3.8);
        this.pools.spawnBurst(target.x, target.y, '#f97316', '#fef3c7', 22, 'spark', 2.2, 5.2);
        this.pools.spawnText(target.x, target.y, 'PHASE II', '#fbbf24', 1.25);
        this.addShake(10);
      }
      const push = profile.knockback;
      this.moveCircleWithCollision(target, Math.cos(angle) * push, Math.sin(angle) * push, target.kind === 'heavy' ? 0.31 : 0.26);
      target.state = 'stunned';
      target.stunTimer = kind === 'light' ? 0.28 : 0.62;
      target.alertMeter = Math.max(target.alertMeter, 0.35);
      target.fireTelegraph = 0;
      target.vx = 0;
      target.vy = 0;
      this.pools.spawnSlash(target.x, target.y, angle, kind === 'heavy' ? '#fbbf24' : this.character.trimColor, this.character.scarfColor, kind === 'heavy' ? 1.28 : 0.82);
      this.pools.spawnBurst(target.x, target.y, kind === 'heavy' ? '#fbbf24' : this.character.accentGlow, '#ffffff', kind === 'heavy' ? 12 : 7, 'spark', 1.4, kind === 'heavy' ? 4.6 : 3.2);
      sound.playTakedown(kind === 'heavy' ? 2 : 1, false);
      this.hitstop = kind === 'heavy' ? 0.045 : 0.025;
      this.addShake(kind === 'heavy' ? 6.5 : 3.2);
      if (target.health <= 0) this.executeTakedown(target, false, false, kind);
      else this.pools.spawnText(target.x, target.y, kind === 'heavy' ? 'HEAVY HIT' : 'HIT', kind === 'heavy' ? '#fbbf24' : '#e6d3b0', 0.9);
    } else {
      const fx = p.x + Math.cos(p.facing) * (range * 0.72);
      const fy = p.y + Math.sin(p.facing) * (range * 0.72);
      this.pools.spawnSlash(fx, fy, p.facing, this.character.trimColor, this.character.scarfColor, kind === 'heavy' ? 1.15 : 0.72);
      sound.playTapMove();
    }

    if (kind === 'light') this.lightAttackCooldown = profile.cooldown;
    else this.heavyAttackCooldown = profile.cooldown;
    this.emitHud();
  }

  triggerDodge(): void {
    if (this.isAttractMode || this.paused || this.ended || this.dodgeCooldown > 0 || this.dodgeTimer > 0) return;
    const p = this.player;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (dx === 0 && dy === 0) { dx = Math.cos(p.facing); dy = Math.sin(p.facing); }
    const direction = screenDirToWorld(dx, dy);
    const length = Math.hypot(direction.x, direction.y) || 1;
    this.dodgeVx = (direction.x / length) * this.character.dodgeSpeed;
    this.dodgeVy = (direction.y / length) * this.character.dodgeSpeed;
    this.dodgeTimer = 0.19;
    this.dodgeCooldown = this.character.dodgeCooldown;
    p.invulnTimer = Math.max(p.invulnTimer, this.character.dodgeInvulnerability);
    p.actionType = 'dodge';
    p.actionTimer = 0.2;
    p.facing = Math.atan2(this.dodgeVy, this.dodgeVx);
    p.path = [];
    p.moveTarget = null;
    p.lockedEnemyId = null;
    sound.playAbility('blink');
    this.pools.spawnRing(p.x, p.y, 0.82, this.character.accentGlow, 0.3, 2.4);
    this.addShake(2.2);
    this.emitHud();
  }

  triggerAbility(): void {
    if (this.isAttractMode || this.paused || this.ended) return;
    if (this.player.abilityCooldownTimer > 0) return;

    const ab = this.character.abilityId;
    sound.unlock();
    sound.playAbility(ab);

    this.player.abilityCooldownTimer = this.player.abilityCooldownMax;
    this.player.abilityActiveTimer = this.player.abilityDurationMax;
    this.player.actionTimer = 0.28;
    this.player.actionType = ab === 'blink' ? 'blink' : 'ability';

    if (ab === 'blink') {
      // Aim toward locked enemy, path waypoint, or facing direction
      let dirX = Math.cos(this.player.facing);
      let dirY = Math.sin(this.player.facing);
      const locked = this.player.lockedEnemyId
        ? this.enemies.find((e) => e.id === this.player.lockedEnemyId && e.alive)
        : null;
      if (locked) {
        const len = Math.hypot(locked.x - this.player.x, locked.y - this.player.y);
        if (len > 0.05) {
          dirX = (locked.x - this.player.x) / len;
          dirY = (locked.y - this.player.y) / len;
        }
      } else if (this.player.path.length > 0) {
        const wp = this.player.path[0];
        const len = Math.hypot(wp.x - this.player.x, wp.y - this.player.y);
        if (len > 0.05) {
          dirX = (wp.x - this.player.x) / len;
          dirY = (wp.y - this.player.y) / len;
        }
      }
      this.player.facing = Math.atan2(dirY, dirX);
      this.blinkTimer = this.player.abilityDurationMax;
      this.blinkVx = dirX * 14.5;
      this.blinkVy = dirY * 14.5;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, this.blinkTimer + 0.14);
      this.player.path = [];
      this.player.moveTarget = null;
      this.pools.spawnRing(this.player.x, this.player.y, 1.1, '#00e5ff', 0.35, 3);
      this.pools.spawnBurst(this.player.x, this.player.y, '#00e5ff', '#6366f1', 10, 'spark');
      this.addShake(5);
    } else if (ab === 'cloak') {
      this.pools.spawnRing(this.player.x, this.player.y, 1.35, '#c084fc', 0.48, 3);
      this.pools.spawnBurst(this.player.x, this.player.y, '#c084fc', '#f0abfc', 12, 'smoke', 0.6, 2.1);
      this.pools.spawnText(this.player.x, this.player.y, 'PHASE CLOAK', '#f0abfc', 1.05);
      // Drop current active pursuit into search right away
      for (const e of this.enemies) {
        if (e.alive && e.state === 'alert') {
          e.state = 'search';
          e.stateTimer = 3.2;
          e.fireTelegraph = 0;
        }
      }
    } else if (ab === 'emp') {
      const radius = 3.9;
      this.pools.spawnRing(this.player.x, this.player.y, radius, '#38bdf8', 0.56, 4.2, 8);
      this.pools.spawnRing(this.player.x, this.player.y, radius * 0.65, '#e0f2fe', 0.38, 2.5, 8);
      this.pools.spawnBurst(this.player.x, this.player.y, '#38bdf8', '#a855f7', 18, 'spark', 2, 5.5);
      this.addShake(8);
      let hitCount = 0;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= radius) {
          e.state = 'stunned';
          e.stunTimer = 3.6;
          e.alertMeter = 0;
          e.fireTelegraph = 0;
          e.vx = 0;
          e.vy = 0;
          hitCount++;
          this.pools.spawnBurst(e.x, e.y, '#7dd3fc', '#ffffff', 8, 'spark', 1, 3.2);
          this.pools.spawnText(e.x, e.y, 'STUNNED!', '#7dd3fc', 0.95);
        }
      }
      if (hitCount === 0) {
        this.pools.spawnText(this.player.x, this.player.y, 'EMP PULSE', '#7dd3fc', 1);
      }
    } else if (ab === 'decoy') {
      this.decoy = {
        active: true,
        x: this.player.x,
        y: this.player.y,
        life: this.player.abilityDurationMax,
        maxLife: this.player.abilityDurationMax,
        pingTimer: 0,
      };
      this.pools.spawnRing(this.player.x, this.player.y, 4.6, '#2dd4bf', 0.6, 2.8);
      this.pools.spawnText(this.player.x, this.player.y, 'DECOY DEPLOYED', '#5eead4', 1);
      this.lureEnemiesTo(this.player.x, this.player.y, 5.4);
    } else if (ab === 'overdrive') {
      this.pools.spawnRing(this.player.x, this.player.y, 1.8, '#fbbf24', 0.5, 3.5);
      this.pools.spawnBurst(this.player.x, this.player.y, '#e879f9', '#fbbf24', 18, 'cube', 1.8, 4.8);
      this.pools.spawnText(this.player.x, this.player.y, 'ECLIPSE SURGE!', '#fde047', 1.18);
      this.addShake(6.5);
    }

    this.emitHud();
  }

  private lureEnemiesTo(x: number, y: number, radius: number): void {
    for (const e of this.enemies) {
      if (!e.alive || e.state === 'stunned' || e.state === 'alert') continue;
      if (Math.hypot(e.x - x, e.y - y) <= radius) {
        e.state = 'search';
        e.stateTimer = 4.2;
        e.lastSeen = { x, y };
        e.alertMeter = Math.max(e.alertMeter, 0.45);
        e.path = findPath(this.nav, e.x, e.y, x, y);
      }
    }
  }

  private addShake(amount: number): void {
    this.shakeMag = Math.min(14, Math.max(this.shakeMag, amount));
  }

  private loop = (timestamp: number): void => {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused) {
      this.step(dt);
    }
    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    this.time += dt;
    this.updateAmbient(dt);

    // Smooth camera shake decay
    if (this.shakeMag > 0.1) {
      this.camera.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.camera.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeMag *= Math.pow(0.0012, dt);
    } else {
      this.shakeMag = 0;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    if (!this.ended && !this.isAttractMode) {
      this.runTime += dt;
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    this.lockedDoorMsgTimer = Math.max(0, this.lockedDoorMsgTimer - dt);
    this.shieldBounceTimer = Math.max(0, this.shieldBounceTimer - dt);

    if (this.isAttractMode) {
      this.updateAttractAI(dt);
    }

    if (!this.ended) {
      this.updatePlayer(dt);
      this.updateDoors(dt);
      this.updateInteractives(dt);
      this.updateDecoy(dt);
      this.updateEnemies(dt);
      if (!this.isAttractMode) {
        this.checkTakedowns();
        this.updateTutorialProgress();
        this.checkExtraction();
      }
    }

    this.updateEffects(dt);
    this.updateCamera(dt);

    if (!this.isAttractMode && !this.ended) {
      this.hudEmitTimer -= dt;
      if (this.hudEmitTimer <= 0) {
        this.hudEmitTimer = 0.085;
        this.emitHud();
      }
    }
  }

  private updateAttractAI(dt: number): void {
    this.attractTimer -= dt;
    if (this.attractTimer <= 0 || this.player.path.length === 0) {
      this.attractTimer = 2.6 + Math.random() * 2;
      for (let tries = 0; tries < 24; tries++) {
        const gx = 1 + Math.floor(Math.random() * (this.level.width - 2));
        const gy = 1 + Math.floor(Math.random() * (this.level.height - 2));
        if (this.level.tiles[gy][gx] === 0 || this.level.tiles[gy][gx] === 3) {
          const path = findPath(this.nav, this.player.x, this.player.y, gx + 0.5, gy + 0.5);
          if (path.length >= 2) {
            this.player.path = path;
            this.player.moveTarget = path[path.length - 1];
            break;
          }
        }
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.idleTime += dt;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3.4);
    p.actionTimer = Math.max(0, p.actionTimer - dt);
    this.lightAttackCooldown = Math.max(0, this.lightAttackCooldown - dt);
    this.heavyAttackCooldown = Math.max(0, this.heavyAttackCooldown - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    p.abilityActiveTimer = Math.max(0, p.abilityActiveTimer - dt);
    p.abilityCooldownTimer = Math.max(0, p.abilityCooldownTimer - dt);

    // Continuous touch drag steering
    if (this.pointerDown && !this.isAttractMode) {
      this.dragRepathTimer -= dt;
      if (this.dragRepathTimer <= 0) {
        this.dragRepathTimer = 0.085;
        this.issueTapCommand(this.lastPointerScreen.x, this.lastPointerScreen.y, false);
      }
    }

    // Track locked enemy path with lightweight repath throttle
    if (p.lockedEnemyId !== null) {
      const target = this.enemies.find((e) => e.id === p.lockedEnemyId && e.alive);
      if (!target) {
        p.lockedEnemyId = null;
      } else {
        this.lockRepathTimer -= dt;
        if (this.lockRepathTimer <= 0 && Math.hypot(target.x - p.x, target.y - p.y) > 0.55) {
          this.lockRepathTimer = 0.12;
          this.routeToEnemy(target);
        }
      }
    }

    // Read screen-aligned keyboard axis
    let kx = 0;
    let ky = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) ky -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) ky += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;

    const isCloak = this.character.abilityId === 'cloak' && p.abilityActiveTimer > 0;
    const isOverdrive = this.character.abilityId === 'overdrive' && p.abilityActiveTimer > 0;
    const speedMult = isOverdrive ? 1.48 : isCloak ? 1.24 : this.isAttractMode ? 0.72 : 1;
    const moveSpeed = p.speed * speedMult;

    if (this.dodgeTimer > 0) {
      p.vx = this.dodgeVx;
      p.vy = this.dodgeVy;
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.035;
        this.pools.spawnAfterimage(p.x, p.y, p.facing, this.character.accentGlow, 0.32);
      }
    } else if (this.blinkTimer > 0) {
      this.blinkTimer -= dt;
      p.vx = this.blinkVx;
      p.vy = this.blinkVy;
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.032;
        this.pools.spawnAfterimage(p.x, p.y, p.facing, this.character.accentGlow, 0.28);
      }
    } else if (kx !== 0 || ky !== 0) {
      p.path = [];
      p.moveTarget = null;
      p.lockedEnemyId = null;
      const dir = screenDirToWorld(kx, ky);
      p.vx = dir.x * moveSpeed;
      p.vy = dir.y * moveSpeed;
      p.facing = lerpAngle(p.facing, Math.atan2(dir.y, dir.x), dt * 16);
    } else if (p.path.length > 0) {
      const wp = p.path[0];
      const dx = wp.x - p.x;
      const dy = wp.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= Math.max(0.11, moveSpeed * dt * 1.1)) {
        p.path.shift();
        if (p.path.length === 0) {
          p.moveTarget = null;
          p.vx *= 0.25;
          p.vy *= 0.25;
        }
      } else {
        p.vx = (dx / dist) * moveSpeed;
        p.vy = (dy / dist) * moveSpeed;
        p.facing = lerpAngle(p.facing, Math.atan2(dy, dx), dt * 16);
      }
    } else {
      p.vx *= Math.pow(0.0004, dt);
      p.vy *= Math.pow(0.0004, dt);
      if (Math.hypot(p.vx, p.vy) < 0.05) {
        p.vx = 0;
        p.vy = 0;
      }
    }

    this.moveCircleWithCollision(p, p.vx * dt, p.vy * dt, 0.27);

    // Check if player stepped into a hiding vent tile
    const gx = Math.floor(p.x);
    const gy = Math.floor(p.y);
    const inHideTile =
      gy >= 0 && gy < this.level.height && gx >= 0 && gx < this.level.width && this.level.tiles[gy][gx] === 3;
    if (inHideTile !== p.hidden) {
      p.hidden = inHideTile;
      if (!this.isAttractMode) {
        sound.playHideToggle(inHideTile);
        if (inHideTile) {
          this.tutHidOnce = true;
          this.pools.spawnRing(p.x, p.y, 0.72, '#a855f7', 0.36, 2);
        }
      }
    }

    // Occlusion check against tall foreground prism (+x or +y cell)
    const frontX = gx + 1 < this.level.width && this.level.tiles[gy]?.[gx + 1] === 1;
    const frontY = gy + 1 < this.level.height && this.level.tiles[gy + 1]?.[gx] === 1;
    const frontDiag =
      gx + 1 < this.level.width && gy + 1 < this.level.height && this.level.tiles[gy + 1]?.[gx + 1] === 1;
    p.occluded = frontX || frontY || frontDiag;

    // Walk cycle, subtle overdrive afterimages & adaptive footsteps
    const spd = Math.hypot(p.vx, p.vy);
    if (spd > 0.35) {
      p.walkCycle += dt * spd * 3.15;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0 && !this.isAttractMode) {
        p.stepTimer = Math.max(0.2, 1.25 / spd);
        sound.playFootstep(p.hidden || isCloak);
      }
      if (isOverdrive) {
        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 0.055;
          this.pools.spawnAfterimage(p.x, p.y, p.facing, '#e879f9', 0.24);
        }
      }
    }

    // Physics ribbon scarf follow chain
    p.scarf[0].x = p.x - Math.cos(p.facing) * 0.1;
    p.scarf[0].y = p.y - Math.sin(p.facing) * 0.1;
    const windX = Math.cos(this.time * 3.2) * 0.004;
    const windY = Math.sin(this.time * 2.5) * 0.004;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x += windX * i;
      cur.y += windY * i;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy);
      const segLen = 0.095;
      if (d > segLen) {
        cur.x = prev.x + (dx / d) * segLen;
        cur.y = prev.y + (dy / d) * segLen;
      }
    }
  }

  private moveCircleWithCollision(ent: { x: number; y: number }, dx: number, dy: number, r: number): void {
    ent.x += dx;
    this.resolveCollisions(ent, r);
    ent.y += dy;
    this.resolveCollisions(ent, r);
  }

  private resolveCollisions(ent: { x: number; y: number }, r: number): void {
    const minX = Math.floor(ent.x - r);
    const maxX = Math.floor(ent.x + r);
    const minY = Math.floor(ent.y - r);
    const maxY = Math.floor(ent.y + r);

    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        if (!isCellSolid(this.nav, gx, gy)) continue;
        const nearestX = Math.max(gx, Math.min(ent.x, gx + 1));
        const nearestY = Math.max(gy, Math.min(ent.y, gy + 1));
        const ox = ent.x - nearestX;
        const oy = ent.y - nearestY;
        const distSq = ox * ox + oy * oy;
        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            const push = r - dist;
            ent.x += (ox / dist) * push;
            ent.y += (oy / dist) * push;
          } else {
            ent.x += r;
          }
          // Gentle door-locked feedback hint if player pushes against a closed energy door
          if (
            ent === this.player &&
            !this.isAttractMode &&
            this.lockedDoorMsgTimer <= 0 &&
            this.level.tiles[gy]?.[gx] === 4
          ) {
            this.lockedDoorMsgTimer = 1.4;
            const hasTerm = this.interactives.some(
              (it) => it.kind === 'terminal' && !it.activated
            );
            this.pools.spawnText(
              gx + 0.5,
              gy + 0.5,
              hasTerm ? 'HACK TERMINALS' : 'KEYCARD LOCKED',
              '#38bdf8',
              0.88
            );
          }
        }
      }
    }
  }

  private updateDoors(dt: number): void {
    for (const door of this.doors) {
      const target = door.open ? 1 : 0;
      if (door.openProgress !== target) {
        door.openProgress += (target - door.openProgress) * Math.min(1, dt * 6.5);
        if (Math.abs(door.openProgress - target) < 0.01) {
          door.openProgress = target;
        }
      }
    }
  }

  private openDoorGroup(group: string): void {
    let openedAny = false;
    for (const d of this.doors) {
      if (d.group === group && !d.open) {
        d.open = true;
        openedAny = true;
        this.pools.spawnRing(d.x + 0.5, d.y + 0.5, 1.5, d.group === 'b' ? '#f472b6' : '#00f0ff', 0.55, 3);
        this.pools.spawnText(d.x + 0.5, d.y + 0.5, 'GATE OPEN', '#67e8f9', 0.96);
      }
    }
    if (openedAny) {
      sound.playDoorOpen();
    }
  }

  private updateInteractives(dt: number): void {
    if (this.isAttractMode) return;
    const p = this.player;
    for (const it of this.interactives) {
      if (it.collected) continue;
      const dist = Math.hypot(it.x - p.x, it.y - p.y);

      if (it.kind === 'terminal') {
        if (it.activated) continue;
        if (dist < 1.02) {
          it.hackProgress = Math.min(1, it.hackProgress + dt * 1.9);
          if (it.hackProgress >= 1) {
            it.activated = true;
            this.score += 220;
            sound.playPickupItem();
            this.pools.spawnRing(it.x, it.y, 1.4, '#34d399', 0.48, 3);
            this.pools.spawnBurst(it.x, it.y, '#34d399', '#00f0ff', 14, 'cube');
            this.pools.spawnText(it.x, it.y, 'OVERRIDDEN +220', '#6ee7b7', 1);
            this.addShake(3.5);
            this.callbacks.onStatDelta({ terminalsHacked: 1 });
            // Unlock group door once all terminals sharing that door group are activated
            const group = it.doorGroup ?? 'a';
            const remaining = this.interactives.some(
              (other) => other.kind === 'terminal' && (other.doorGroup ?? 'a') === group && !other.activated
            );
            if (!remaining) this.openDoorGroup(group);
            this.emitHud();
          }
        } else {
          it.hackProgress = Math.max(0, it.hackProgress - dt * 1.2);
        }
        continue;
      }

      if (dist < 0.72) {
        it.collected = true;
        if (it.kind === 'keycard') {
          p.keycardCount++;
          this.tutMovedToKey = true;
          this.score += 150;
          sound.playPickupItem();
          this.pools.spawnBurst(it.x, it.y, '#00f0ff', '#a855f7', 12, 'spark');
          this.pools.spawnText(it.x, it.y, 'KEYCARD +150', '#67e8f9', 1);
          this.openDoorGroup(it.doorGroup ?? 'a');
        } else if (it.kind === 'intel') {
          this.score += 260;
          sound.playGem();
          this.pools.spawnBurst(it.x, it.y, '#c084fc', '#e879f9', 14, 'cube');
          this.pools.spawnText(it.x, it.y, 'DATA CORE +260', '#e9d5ff', 1.05);
          this.callbacks.onStatDelta({ intelCollected: 1 });
        } else if (it.kind === 'coin_cache') {
          this.runCoins += 35;
          this.score += 100;
          sound.playCoin();
          this.pools.spawnBurst(it.x, it.y, '#fbbf24', '#fef08a', 10, 'dot');
          this.pools.spawnText(it.x, it.y, '+35 COINS', '#fde047', 0.96);
        } else if (it.kind === 'gem_cache') {
          this.runGems += 4;
          this.score += 180;
          sound.playGem();
          this.pools.spawnBurst(it.x, it.y, '#38bdf8', '#e0f2fe', 12, 'cube');
          this.pools.spawnText(it.x, it.y, '+4 GEMS', '#7dd3fc', 1);
        } else if (it.kind === 'medkit') {
          const healed = p.hp < p.maxHp;
          p.hp = Math.min(p.maxHp, p.hp + 1);
          this.score += 80;
          sound.playPickupItem();
          this.pools.spawnBurst(it.x, it.y, '#34d399', '#a7f3d0', 10, 'dot');
          this.pools.spawnText(it.x, it.y, healed ? '+1 SHIELD HP' : 'MAX HP +80', '#6ee7b7', 0.96);
        }
        this.emitHud();
      }
    }
  }

  private updateDecoy(dt: number): void {
    if (!this.decoy.active) return;
    this.decoy.life -= dt;
    this.decoy.pingTimer -= dt;
    if (this.decoy.pingTimer <= 0) {
      this.decoy.pingTimer = 1.1;
      this.pools.spawnRing(this.decoy.x, this.decoy.y, 2.2, '#2dd4bf', 0.55, 2);
      this.lureEnemiesTo(this.decoy.x, this.decoy.y, 4.8);
    }
    if (this.decoy.life <= 0) {
      this.decoy.active = false;
      this.pools.spawnBurst(this.decoy.x, this.decoy.y, '#2dd4bf', '#a855f7', 10, 'smoke');
    }
  }

  private isPlayerDetectableBy(enemy: EnemyEntity): boolean {
    if (this.isAttractMode || this.ended) return false;
    const p = this.player;
    const isCloaked = this.character.abilityId === 'cloak' && p.abilityActiveTimer > 0;
    if (isCloaked) return false;

    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const dist = Math.hypot(dx, dy);

    // Vents conceal the hunter from ordinary patrols. Scanner drones can
    // sweep close to a vent mouth and expose movement inside it, so hiding
    // remains useful but is not a universal answer to every enemy type.
    const hideSafeDistance = enemy.kind === 'drone' ? 1.65 : 0.68;
    if (p.hidden && dist > hideSafeDistance) return false;
    if (dist > enemy.visionRange) return false;

    const angleTo = Math.atan2(dy, dx);
    const diff = Math.abs(normalizeAngle(angleTo - enemy.facing));
    if (diff > enemy.visionAngle && dist > 0.62) return false;

    return hasLineOfSight(this.nav, enemy.x, enemy.y, p.x, p.y);
  }

  private updateEnemies(dt: number): void {
    let highestAlert = 0;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      if (e.state === 'stunned') {
        e.stunTimer -= dt;
        e.vx = 0;
        e.vy = 0;
        if (e.stunTimer <= 0) {
          e.state = 'search';
          e.stateTimer = 2.6;
          e.lastSeen = { x: e.x, y: e.y };
        }
        continue;
      }

      const canSee = this.isPlayerDetectableBy(e);
      if (canSee) {
        const dist = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        const proximityBoost = 1 + Math.max(0, 1 - dist / e.visionRange) * 0.95;
        const rate = (e.detectRate * proximityBoost) / this.player.stealthFactor;
        const prevState = e.state;
        e.alertMeter = Math.min(1, e.alertMeter + rate * dt);
        e.lastSeen = { x: this.player.x, y: this.player.y };

        if (e.alertMeter >= 1 && e.state !== 'alert') {
          e.state = 'alert';
          e.stateTimer = 5.5;
          e.fireCooldown = 0.42;
          this.timesAlerted++;
          sound.playAlert();
          this.pools.spawnRing(e.x, e.y, e.kind === 'drone' ? 4.8 : 2.9, '#f43f5e', 0.48, 2.8);
          if (e.kind === 'drone' && this.player.hidden) {
            this.pools.spawnRing(this.player.x, this.player.y, 1.15, '#fbbf24', 0.42, 2.4);
            this.pools.spawnText(this.player.x, this.player.y, 'VENT SCAN', '#fde68a', 0.9);
          }
          this.addShake(4);
          // Radio ping draws nearby guards to investigate
          const pingR = e.kind === 'drone' ? 4.9 : 2.9;
          this.lureEnemiesTo(this.player.x, this.player.y, pingR);
        } else if (e.state === 'patrol' && e.alertMeter > 0.16) {
          e.state = 'suspicious';
          e.stateTimer = 2.2;
          if (prevState === 'patrol') sound.playSuspicious();
        }
      } else {
        const decay = e.state === 'alert' ? 0.14 : 0.34;
        e.alertMeter = Math.max(0, e.alertMeter - decay * dt);
        e.fireTelegraph = Math.max(0, e.fireTelegraph - dt * 4);
      }

      if (e.state === 'alert') {
        highestAlert = 1;
        if (canSee) {
          e.stateTimer = 4.6;
          const angleTo = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          e.facing = lerpAngle(e.facing, angleTo, dt * 11);
          const dist = Math.hypot(this.player.x - e.x, this.player.y - e.y);

          // Hold tactical distance while telegraphing pulse burst
          if (dist > 2.35) {
            this.steerEnemyToward(e, this.player.x, this.player.y, e.chaseSpeed, dt);
          } else {
            e.vx = 0;
            e.vy = 0;
          }

          if (e.fireCooldown <= 0.32) {
            e.fireTelegraph = Math.min(1, (0.32 - e.fireCooldown) / 0.32);
          }
          if (e.fireCooldown <= 0) {
            this.fireEnemyProjectile(e, angleTo);
            e.fireCooldown = ENEMY_SPECS[e.kind].fireRate;
            e.fireTelegraph = 0;
          }
        } else {
          e.stateTimer -= dt;
          if (e.lastSeen) {
            if (e.path.length === 0) {
              e.path = findPath(this.nav, e.x, e.y, e.lastSeen.x, e.lastSeen.y);
            }
            const arrived = this.followEnemyPath(e, e.chaseSpeed * 0.92, dt);
            if (arrived) {
              e.state = 'search';
              e.stateTimer = e.kind === 'hunter' ? 4.6 : 3.4;
              e.sweepBase = e.facing;
              e.sweepPhase = 0;
            }
          }
          if (e.stateTimer <= 0) {
            e.state = 'search';
            e.stateTimer = 3.2;
            e.sweepBase = e.facing;
          }
        }
      } else if (e.state === 'suspicious') {
        highestAlert = Math.max(highestAlert, e.alertMeter * 0.65);
        e.vx = 0;
        e.vy = 0;
        if (e.lastSeen) {
          const ang = Math.atan2(e.lastSeen.y - e.y, e.lastSeen.x - e.x);
          e.facing = lerpAngle(e.facing, ang, dt * 7);
        }
        if (!canSee) {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            if (e.alertMeter > 0.35 && e.lastSeen) {
              e.state = 'search';
              e.stateTimer = 3.1;
              e.path = findPath(this.nav, e.x, e.y, e.lastSeen.x, e.lastSeen.y);
            } else {
              e.state = 'patrol';
              e.lastSeen = null;
              e.path = [];
            }
          }
        }
      } else if (e.state === 'search') {
        highestAlert = Math.max(highestAlert, 0.35);
        const arrived = this.followEnemyPath(e, e.moveSpeed * 1.15, dt);
        if (arrived) {
          e.vx = 0;
          e.vy = 0;
          e.sweepPhase += dt * 2.25;
          e.facing = e.sweepBase + Math.sin(e.sweepPhase) * 1.15;
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'patrol';
            e.lastSeen = null;
            e.path = [];
            e.alertMeter = 0;
          }
        }
      } else {
        // Patrol / sentry scanning behavior
        highestAlert = Math.max(highestAlert, e.alertMeter * 0.5);
        if (e.patrol.length <= 1 || e.kind === 'sentry') {
          const home = e.patrol[0];
          const distHome = Math.hypot(home.x - e.x, home.y - e.y);
          if (distHome > 0.25) {
            if (e.path.length === 0) e.path = findPath(this.nav, e.x, e.y, home.x, home.y);
            this.followEnemyPath(e, e.moveSpeed, dt);
          } else {
            e.vx = 0;
            e.vy = 0;
            e.sweepPhase += dt * e.sweepSpeed;
            e.facing = lerpAngle(
              e.facing,
              e.sweepBase + Math.sin(e.sweepPhase) * e.sweepArc,
              dt * 5
            );
          }
        } else if (e.patrolWait > 0) {
          e.patrolWait -= dt;
          e.vx = 0;
          e.vy = 0;
          // Gentle attentive glance while pausing at patrol corner
          e.facing += Math.sin(this.time * 2.4 + e.id) * 0.42 * dt;
        } else {
          const goal = e.patrol[e.patrolIndex];
          if (e.path.length === 0) {
            e.path = findPath(this.nav, e.x, e.y, goal.x, goal.y);
          }
          const arrived = this.followEnemyPath(e, e.moveSpeed, dt);
          if (arrived) {
            e.patrolIndex = (e.patrolIndex + 1) % e.patrol.length;
            e.patrolWait = e.kind === 'drone' ? 0.25 : 0.65;
          }
          if (e.kind === 'drone') {
            e.facing += dt * 1.35; // Smooth sweeping drone optic along lane
          }
        }
      }

      const spd = Math.hypot(e.vx, e.vy);
      if (spd > 0.15) {
        e.walkCycle += dt * spd * 3.4;
      }

      // Recompute raycasted volumetric cone cleanly (~30-45Hz staggered or immediately when rotating/moving)
      e.recastTimer -= dt;
      if (e.recastTimer <= 0) {
        e.recastTimer = 0.025;
        e.conePoints = computeVisionCone(
          this.nav,
          e.x,
          e.y,
          e.facing,
          e.visionAngle,
          e.visionRange,
          22
        );
      }
    }

    if (!this.isAttractMode) {
      sound.setAlertTension(highestAlert);
    }
  }

  private steerEnemyToward(e: EnemyEntity, tx: number, ty: number, speed: number, dt: number): void {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.08) {
      e.vx = 0;
      e.vy = 0;
      return;
    }
    e.vx = (dx / d) * speed;
    e.vy = (dy / d) * speed;
    this.moveCircleWithCollision(e, e.vx * dt, e.vy * dt, e.kind === 'heavy' ? 0.31 : 0.26);
  }

  private followEnemyPath(e: EnemyEntity, speed: number, dt: number): boolean {
    if (e.path.length === 0) return true;
    const wp = e.path[0];
    const dx = wp.x - e.x;
    const dy = wp.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d <= Math.max(0.14, speed * dt * 1.25)) {
      e.path.shift();
      return e.path.length === 0;
    }
    e.vx = (dx / d) * speed;
    e.vy = (dy / d) * speed;
    if (e.kind !== 'drone' || e.state !== 'patrol') {
      e.facing = lerpAngle(e.facing, Math.atan2(dy, dx), dt * 8.5);
    }
    this.moveCircleWithCollision(e, e.vx * dt, e.vy * dt, e.kind === 'heavy' ? 0.31 : 0.26);
    return false;
  }

  private fireEnemyProjectile(e: EnemyEntity, angle: number): void {
    sound.playLaser();
    const speed = e.kind === 'hunter' ? 8.2 : 7.0;
    const muzzleX = e.x + Math.cos(angle) * 0.36;
    const muzzleY = e.y + Math.sin(angle) * 0.36;
    if (e.isBoss) {
      for (const spread of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const a = angle + spread;
        this.pools.spawnProjectile(muzzleX, muzzleY, Math.cos(a) * (speed * 0.92), Math.sin(a) * (speed * 0.92), e.bossPhase === 2 ? '#f97316' : '#fb923c', e.id);
      }
    } else if (e.kind === 'heavy') {
      for (const spread of [-0.11, 0.11]) {
        const a = angle + spread;
        this.pools.spawnProjectile(muzzleX, muzzleY, Math.cos(a) * speed, Math.sin(a) * speed, '#fb923c', e.id);
      }
    } else {
      this.pools.spawnProjectile(muzzleX, muzzleY, Math.cos(angle) * speed, Math.sin(angle) * speed, '#fb7185', e.id);
    }
  }

  private checkTakedowns(): void {
    const p = this.player;
    const isOverdrive = this.character.abilityId === 'overdrive' && p.abilityActiveTimer > 0;
    const isCloaked = this.character.abilityId === 'cloak' && p.abilityActiveTimer > 0;
    const isBlinking = this.blinkTimer > 0;
    const reach = p.strikeRange + (isOverdrive || isBlinking ? 0.34 : 0);
    const previewReach = reach + 0.72;

    this.strikeCandidateId = null;
    this.strikeBlockedId = null;
    let bestPreviewDist = previewReach;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > previewReach) continue;
      if (!hasLineOfSight(this.nav, p.x, p.y, e.x, e.y)) continue;

      const angleFromEnemy = Math.atan2(p.y - e.y, p.x - e.x);
      const frontAngleDiff = Math.abs(normalizeAngle(angleFromEnemy - e.facing));
      const blockedByShield =
        e.kind === 'heavy' &&
        e.state !== 'stunned' &&
        !isOverdrive &&
        !isCloaked &&
        frontAngleDiff < 0.88;

      if (dist <= reach) {
        if (blockedByShield) {
          if (this.shieldBounceTimer <= 0 && dist < 0.85) {
            this.shieldBounceTimer = 0.45;
            const nx = (p.x - e.x) / Math.max(0.05, dist);
            const ny = (p.y - e.y) / Math.max(0.05, dist);
            this.moveCircleWithCollision(p, nx * 0.42, ny * 0.42, 0.27);
            this.blinkTimer = 0;
            sound.playShieldBlock();
            this.pools.spawnBurst((p.x + e.x) * 0.5, (p.y + e.y) * 0.5, '#38bdf8', '#ffffff', 9, 'spark');
            this.pools.spawnText(e.x, e.y, 'SHIELD! FLANK', '#fbbf24', 0.94);
            this.addShake(4.5);
          }
          this.strikeBlockedId = e.id;
        } else if (e.state !== 'alert') {
          // Preserve stealth takedowns, but detected enemies must be fought with deliberate attacks.
          this.executeTakedown(e, isOverdrive);
          return;
        } else {
          this.strikeCandidateId = e.id;
        }
      } else if (dist < bestPreviewDist) {
        bestPreviewDist = dist;
        if (blockedByShield) this.strikeBlockedId = e.id;
        else this.strikeCandidateId = e.id;
      }
    }
  }

  private executeTakedown(e: EnemyEntity, overdrive: boolean, snapToTarget = true, action: 'light' | 'heavy' | null = null): void {
    const p = this.player;
    const startX = p.x;
    const startY = p.y;
    const angle = Math.atan2(e.y - startY, e.x - startX);
    const silent = e.state !== 'alert';

    // Spawn rapid fading neon shadow-blink afterimages between strike origin and target
    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      this.pools.spawnAfterimage(
        startX + (e.x - startX) * t,
        startY + (e.y - startY) * t,
        angle,
        overdrive ? '#fbbf24' : this.character.accentGlow,
        0.32
      );
    }

    // Crisp kinetic snap right into target tile
    if (snapToTarget) {
      p.x = e.x;
      p.y = e.y;
      this.resolveCollisions(p, 0.27);
    }
    p.facing = angle;
    p.actionTimer = action === 'heavy' ? 0.38 : action === 'light' ? 0.22 : 0.26;
    p.actionType = action ?? 'strike';
    p.invulnTimer = Math.max(p.invulnTimer, 0.36);
    if (p.lockedEnemyId === e.id) {
      p.lockedEnemyId = null;
      p.path = [];
      p.moveTarget = null;
    }

    // Neutralize target (non-graphic glowing holo-shard dissolve!)
    e.alive = false;
    this.takedowns++;
    this.tutStruckGuard = true;

    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = this.comboMaxWindow;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const spec = ENEMY_SPECS[e.kind];
    const silentBonus = silent ? 100 : 0;
    const points = Math.round((spec.scoreValue + silentBonus) * (1 + (this.combo - 1) * 0.4));
    this.score += points;

    const cPrimary = overdrive ? '#fbbf24' : this.character.trimColor;
    const cAlt = this.character.scarfColor;

    this.pools.spawnSlash(e.x, e.y, angle, cPrimary, cAlt, overdrive ? 1.25 : 1.0);
    this.pools.spawnRing(e.x, e.y, overdrive ? 1.65 : 1.28, cPrimary, 0.4, 3.2, 10);
    this.pools.spawnBurst(e.x, e.y, cPrimary, cAlt, 14, 'cube', 1.8, 4.8);
    this.pools.spawnBurst(e.x, e.y, '#ffffff', cPrimary, 8, 'spark', 2.4, 5.8);

    // Pop bouncy magnetic coins & occasional sparkling gem crystal
    const coinMult = overdrive ? 2 : 1;
    const orbs = 3 + (e.kind === 'heavy' ? 2 : 0);
    const valPerOrb = Math.ceil((spec.coinDrop * coinMult) / orbs);
    for (let i = 0; i < orbs; i++) {
      this.pools.spawnPickup(e.x, e.y, 'coin', valPerOrb);
    }
    if (e.kind === 'heavy' || e.kind === 'drone' || Math.random() < 0.25) {
      this.pools.spawnPickup(e.x, e.y, 'gem', e.kind === 'heavy' ? 2 : 1);
    }

    const label =
      this.combo >= 2
        ? `+${points}  x${this.combo}!`
        : silent
          ? `+${points} SILENT`
          : `+${points}`;
    this.pools.spawnText(
      e.x,
      e.y,
      label,
      this.combo >= 3 ? '#fde047' : silent ? '#67e8f9' : '#f0abfc',
      this.combo >= 2 ? 1.18 : 1.02
    );

    sound.playTakedown(this.combo, silent);
    this.hitstop = 0.052;
    this.addShake(Math.min(10, 5.8 + this.combo * 0.85));

    // Close-range subtle ripple only alerts guards standing right nearby with line-of-sight
    const hearR = silent ? 1.9 : 2.8;
    for (const other of this.enemies) {
      if (!other.alive || other.state === 'stunned' || other.state === 'alert') continue;
      if (
        Math.hypot(other.x - e.x, other.y - e.y) <= hearR &&
        hasLineOfSight(this.nav, other.x, other.y, e.x, e.y)
      ) {
        other.state = 'suspicious';
        other.stateTimer = 2.4;
        other.lastSeen = { x: e.x, y: e.y };
        other.alertMeter = Math.max(other.alertMeter, 0.42);
      }
    }

    this.callbacks.onStatDelta({
      takedowns: 1,
      silentTakedowns: silent ? 1 : 0,
      heavyTakedowns: e.kind === 'heavy' ? 1 : 0,
      maxCombo: this.combo,
    });

    this.emitHud();
  }

  private damagePlayer(x: number, y: number): void {
    const p = this.player;
    if (this.developerInvincible || p.invulnTimer > 0 || this.ended || this.isAttractMode) return;
    p.hp = Math.max(0, p.hp - 1);
    this.damageTaken++;
    p.invulnTimer = 0.95;
    p.hurtFlash = 1;
    this.combo = 0;
    this.comboTimer = 0;

    sound.playPlayerHit();
    this.addShake(11);
    this.hitstop = 0.045;
    this.pools.spawnBurst(x, y, '#fb7185', '#ffffff', 14, 'spark', 1.8, 4.8);
    this.pools.spawnRing(p.x, p.y, 1.15, '#f43f5e', 0.36, 3.2, 12);
    this.pools.spawnText(p.x, p.y, '-1 SHIELD', '#fb7185', 1.1);
    this.emitHud();

    if (p.hp <= 0) {
      this.finishMission(false);
    }
  }

  private updateEffects(dt: number): void {
    const pools = this.pools;
    const p = this.player;

    // Projectiles
    for (const pr of pools.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (isCellSolid(this.nav, Math.floor(pr.x), Math.floor(pr.y))) {
        pr.active = false;
        pools.spawnBurst(pr.x, pr.y, pr.color, '#ffffff', 5, 'spark', 0.9, 2.6);
        continue;
      }
      if (!this.isAttractMode && !this.ended && Math.hypot(pr.x - p.x, pr.y - p.y) < 0.36) {
        pr.active = false;
        this.damagePlayer(pr.x, pr.y);
      }
    }

    // Bouncy magnetic coin/gem drops
    const magnetR = this.character.abilityId === 'overdrive' && p.abilityActiveTimer > 0 ? 4.8 : 2.9;
    for (const pk of pools.pickups) {
      if (!pk.active) continue;
      pk.age += dt;
      pk.vz -= 290 * dt;
      pk.z += pk.vz * dt;
      if (pk.z < 0) {
        pk.z = 0;
        pk.vz = -pk.vz * 0.42;
        pk.vx *= 0.65;
        pk.vy *= 0.65;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      if (isCellSolid(this.nav, Math.floor(pk.x), Math.floor(pk.y))) {
        pk.vx *= -0.5;
        pk.vy *= -0.5;
        pk.x += pk.vx * dt * 2;
        pk.y += pk.vy * dt * 2;
      }

      if (pk.age > 0.24) {
        const dx = p.x - pk.x;
        const dy = p.y - pk.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.42) {
          pk.active = false;
          if (pk.kind === 'coin') {
            this.runCoins += pk.value;
            this.score += pk.value;
            sound.playCoin();
          } else {
            this.runGems += pk.value;
            this.score += pk.value * 25;
            sound.playGem();
          }
          continue;
        } else if (d < magnetR) {
          const pull = (1 - d / magnetR) * 14 + 4.5;
          pk.x += (dx / d) * pull * dt;
          pk.y += (dy / d) * pull * dt;
        }
      }
    }

    // Particles
    for (const pt of pools.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vz -= pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.rotation += pt.vRot * dt;
      if (pt.z === 0 && pt.gravity > 0) {
        pt.vx *= 0.8;
        pt.vy *= 0.8;
      }
    }

    // Rings
    for (const r of pools.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.radius = 0.08 + (r.maxRadius - 0.08) * eased;
    }

    // Slashes
    for (const s of pools.slashes) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) s.active = false;
    }

    // Afterimages
    for (const a of pools.afterimages) {
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }

    // Floating callouts
    for (const ft of pools.texts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.z += dt * 32;
    }
  }

  private updateAmbient(dt: number): void {
    const theme = BIOMES[this.level?.biome ?? 'cyber'];
    const mult = theme.ambientStyle === 'rain' || theme.ambientStyle === 'neonrain' ? 3.8 : 0.45;
    const dirY = theme.ambientStyle === 'ember' || theme.ambientStyle === 'steam' ? -0.55 : 1;
    for (const s of this.ambient) {
      s.x += s.speedX * mult * dt;
      s.y += s.speedY * mult * dirY * dt;
    }
  }

  private updateCamera(dt: number): void {
    this.updateCameraZoom(false);
    if (this.isAttractMode) {
      const tx = this.level.width * 0.5 + Math.sin(this.time * 0.35) * 1.4;
      const ty = this.level.height * 0.5 + Math.cos(this.time * 0.28) * 1.1;
      this.camera.x += (tx - this.camera.x) * Math.min(1, dt * 1.8);
      this.camera.y += (ty - this.camera.y) * Math.min(1, dt * 1.8);
      return;
    }

    const lookX = this.player.vx * 0.08;
    const lookY = this.player.vy * 0.08;
    const centerX = this.level.width * 0.5;
    const centerY = this.level.height * 0.5;

    // On spacious desktop viewports gently anchor nearer diorama center for effortless overview
    const portrait = this.camera.viewH > this.camera.viewW * 1.05;
    const wideBias = portrait ? 0.02 : Math.min(this.camera.viewW, this.camera.viewH) > 740 ? 0.22 : 0.08;
    const targetX = (this.player.x + lookX) * (1 - wideBias) + centerX * wideBias;
    const targetY = (this.player.y + lookY) * (1 - wideBias) + centerY * wideBias;

    const smooth = 1 - Math.exp(-dt * (portrait ? 10 : 8));
    this.camera.x += (targetX - this.camera.x) * smooth;
    this.camera.y += (targetY - this.camera.y) * smooth;
  }

  private getObjectiveStatus(): { ready: boolean; text: string; progress: string } {
    const alive = this.enemies.filter((e) => e.alive).length;
    if (this.level.objective === 'eliminate') {
      const done = this.totalEnemies - alive;
      return {
        ready: alive === 0,
        text: alive === 0 ? 'Reach Extraction' : 'Neutralize Guards',
        progress: `${done}/${this.totalEnemies}`,
      };
    }
    if (this.level.objective === 'intel') {
      const total = this.interactives.filter((i) => i.kind === 'intel').length;
      const done = this.interactives.filter((i) => i.kind === 'intel' && i.collected).length;
      return {
        ready: done >= total,
        text: done >= total ? 'Reach Extraction' : 'Collect Data Cores',
        progress: `${done}/${total}`,
      };
    }
    if (this.level.objective === 'sabotage') {
      const total = this.interactives.filter((i) => i.kind === 'terminal').length;
      const done = this.interactives.filter((i) => i.kind === 'terminal' && i.activated).length;
      return {
        ready: done >= total,
        text: done >= total ? 'Reach Extraction' : 'Hack Terminals',
        progress: `${done}/${total}`,
      };
    }
    // keycard objective: unlock vault doors & clear targets (or sweep all enemies)
    const allDoorsOpen = this.doors.every((d) => d.open);
    const done = this.totalEnemies - alive;
    return {
      ready: allDoorsOpen && alive <= 1,
      text: !allDoorsOpen
        ? 'Find Keycard'
        : alive > 1
          ? 'Clear Vault Guards'
          : 'Reach Extraction',
      progress: allDoorsOpen ? `${done}/${this.totalEnemies}` : `${this.player.keycardCount}/${Math.max(1, this.doors.length)}`,
    };
  }

  private updateTutorialProgress(): void {
    if (!this.level.isTutorial) return;
    if (!this.tutMovedToKey) this.tutorialStep = 0;
    else if (!this.tutHidOnce && !this.tutStruckGuard) this.tutorialStep = 1;
    else if (!this.tutStruckGuard) this.tutorialStep = 2;
    else this.tutorialStep = 3;
  }

  private getTutorialOverlay(): { hint: string | null; beacon: Vec2 | null } {
    if (!this.level.isTutorial || this.isAttractMode || this.ended) {
      return { hint: null, beacon: null };
    }
    if (this.tutorialStep === 0) {
      const key = this.interactives.find((i) => i.kind === 'keycard' && !i.collected);
      return {
        hint: 'Tap or use WASD to collect the glowing Keycard',
        beacon: key ? { x: key.x, y: key.y } : null,
      };
    }
    if (this.tutorialStep === 1) {
      return {
        hint: 'Slip into a violet Shadow Vent to conceal yourself',
        beacon: { x: 4.5, y: 5.5 },
      };
    }
    if (this.tutorialStep === 2) {
      const guard = this.enemies.find((e) => e.alive);
      return {
        hint: 'Tap the guard from behind to trigger a Shadow Takedown',
        beacon: guard ? { x: guard.x, y: guard.y } : null,
      };
    }
    return {
      hint: 'Gate unlocked — move into the Extraction Portal!',
      beacon: { ...this.level.extraction },
    };
  }

  private checkExtraction(): void {
    const obj = this.getObjectiveStatus();
    if (obj.ready && !this.extractionUnlockedAnnounced) {
      this.extractionUnlockedAnnounced = true;
      this.pools.spawnRing(this.level.extraction.x, this.level.extraction.y, 2.2, '#00f0ff', 0.72, 3.6);
      this.pools.spawnText(this.player.x, this.player.y, 'EXTRACTION OPEN!', '#67e8f9', 1.15);
      sound.playReward();
      this.emitHud();
    }
    if (!obj.ready) return;
    const d = Math.hypot(this.player.x - this.level.extraction.x, this.player.y - this.level.extraction.y);
    if (d < 0.72) {
      this.finishMission(true);
    }
  }

  private finishMission(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.pointerDown = false;
    this.keys.clear();
    sound.setAlertTension(0);

    // Vacuum any remaining spawned floor orbs automatically on victory
    if (victory) {
      for (const pk of this.pools.pickups) {
        if (!pk.active) continue;
        pk.active = false;
        if (pk.kind === 'coin') this.runCoins += pk.value;
        else this.runGems += pk.value;
      }

      const timeBonus = Math.max(0, Math.round((this.level.parTime - this.runTime) * 18));
      const noDmgBonus = this.damageTaken === 0 ? 400 : 0;
      const ghostBonus = this.timesAlerted === 0 ? (this.level.ghostBonus ? 850 : 600) : 0;
      const finalScore = this.score + 350 + timeBonus + noDmgBonus + ghostBonus;
      this.score = finalScore;

      let stars = 1;
      if (finalScore >= this.level.star2Score || this.damageTaken === 0) stars = 2;
      if (
        finalScore >= this.level.star3Score ||
        (this.damageTaken === 0 && this.timesAlerted === 0)
      ) {
        stars = 3;
      }

      const coinsEarned = this.level.rewardCoins + this.runCoins + (stars === 3 ? 45 : stars === 2 ? 20 : 0);
      const gemsEarned = this.level.rewardGems + this.runGems + (stars === 3 ? 3 : 0);

      sound.playVictory();
      this.pools.spawnRing(this.player.x, this.player.y, 2.8, '#00f0ff', 0.85, 4);
      this.pools.spawnBurst(this.player.x, this.player.y, '#00f0ff', '#a855f7', 26, 'cube', 1.8, 5.4);

      this.emitHud();
      this.callbacks.onMissionEnd({
        victory: true,
        levelId: this.level.id,
        levelName: this.level.name,
        biomeName: BIOMES[this.level.biome].name,
        isTutorial: Boolean(this.level.isTutorial),
        isProcedural: Boolean(this.level.isProcedural),
        endlessFloor: this.endlessFloor,
        score: finalScore,
        isNewRecord: false,
        stars,
        timeElapsed: this.runTime,
        takedowns: this.takedowns,
        totalEnemies: this.totalEnemies,
        maxCombo: this.maxCombo,
        damageTaken: this.damageTaken,
        timesAlerted: this.timesAlerted,
        coinsEarned,
        gemsEarned,
        bonusChestAwarded: false,
      });
    } else {
      sound.playDefeat();
      const tips = [
        'Use violet Shadow Vents to wait safely while golden cones pass by.',
        'Armored Heavy guards deflect frontal strikes — flank them or trigger EMP!',
        'Break line of sight behind walls to force alerted guards into Search mode.',
        'Chain rapid takedowns within 4.5s to build massive score multipliers.',
        'Tap directly on a guard to auto-route around corners for a clean strike.',
        'Upgrade Agility & Stealth on the Hunters screen for quicker cooldowns.',
      ];
      const tip = tips[Math.floor(Math.random() * tips.length)];
      this.emitHud();
      this.callbacks.onMissionEnd({
        victory: false,
        levelId: this.level.id,
        levelName: this.level.name,
        biomeName: BIOMES[this.level.biome].name,
        isTutorial: Boolean(this.level.isTutorial),
        isProcedural: Boolean(this.level.isProcedural),
        endlessFloor: this.endlessFloor,
        score: this.score,
        isNewRecord: false,
        stars: 0,
        timeElapsed: this.runTime,
        takedowns: this.takedowns,
        totalEnemies: this.totalEnemies,
        maxCombo: this.maxCombo,
        damageTaken: this.damageTaken,
        timesAlerted: this.timesAlerted,
        coinsEarned: Math.floor(this.runCoins * 0.5),
        gemsEarned: this.runGems,
        bonusChestAwarded: false,
        tip,
      });
    }
  }

  private emitHud(): void {
    const obj = this.getObjectiveStatus();
    const alive = this.enemies.filter((e) => e.alive).length;
    let maxDetect = 0;
    let alertLevel: HudSnapshot['alertLevel'] = 'calm';
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.alertMeter > maxDetect) maxDetect = e.alertMeter;
      if (e.state === 'alert') alertLevel = 'alert';
      else if ((e.state === 'suspicious' || e.state === 'search') && alertLevel !== 'alert') {
        alertLevel = 'suspicious';
      }
    }
    const tut = this.getTutorialOverlay();
    this.callbacks.onHudUpdate({
      levelId: this.level.id,
      levelName: this.level.name,
      biomeName: BIOMES[this.level.biome].name,
      isTutorial: Boolean(this.level.isTutorial),
      isProcedural: Boolean(this.level.isProcedural),
      endlessFloor: this.endlessFloor,
      objectiveText: obj.text,
      objectiveProgress: obj.progress,
      extractionReady: obj.ready,
      score: this.score,
      combo: this.combo,
      comboTimerRatio: this.combo > 0 ? Math.max(0, this.comboTimer / this.comboMaxWindow) : 0,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      runCoins: this.runCoins,
      runGems: this.runGems,
      keycards: this.player.keycardCount,
      hidden: this.player.hidden,
      alertLevel,
      maxDetectRatio: maxDetect,
      abilityName: this.character.abilityName,
      abilityReady: this.player.abilityCooldownTimer <= 0,
      abilityCooldownRatio:
        this.player.abilityCooldownMax > 0
          ? this.player.abilityCooldownTimer / this.player.abilityCooldownMax
          : 0,
      abilityActiveRatio:
        this.player.abilityDurationMax > 0
          ? this.player.abilityActiveTimer / this.player.abilityDurationMax
          : 0,
      abilityCooldownSec: Math.ceil(this.player.abilityCooldownTimer * 10) / 10,
      lightAttackReady: this.lightAttackCooldown <= 0,
      heavyAttackReady: this.heavyAttackCooldown <= 0,
      dodgeReady: this.dodgeCooldown <= 0,
      lightAttackCooldownSec: Math.ceil(this.lightAttackCooldown * 10) / 10,
      heavyAttackCooldownSec: Math.ceil(this.heavyAttackCooldown * 10) / 10,
      dodgeCooldownSec: Math.ceil(this.dodgeCooldown * 10) / 10,
      characterId: this.character.id,
      enemiesRemaining: alive,
      enemiesTotal: this.totalEnemies,
      timeElapsed: this.runTime,
      tutorialHint: tut.hint,
      tutorialStep: this.tutorialStep,
    });
  }

  private draw(): void {
    if (!this.level) return;
    let alertRatio = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.state === 'alert') {
        alertRatio = 1;
        break;
      }
      if (e.alertMeter > alertRatio) alertRatio = e.alertMeter * 0.55;
    }
    const tut = this.getTutorialOverlay();
    this.renderer.render(this.ctx, {
      level: this.level,
      character: this.character,
      player: this.player,
      enemies: this.enemies,
      doors: this.doors,
      interactives: this.interactives,
      decoy: this.decoy,
      pools: this.pools,
      ambient: this.ambient,
      camera: this.camera,
      time: this.time,
      extractionReady: this.getObjectiveStatus().ready,
      strikeCandidateId: this.strikeCandidateId,
      strikeBlockedId: this.strikeBlockedId,
      alertRatio,
      tutorialBeacon: tut.beacon,
      isAttractMode: this.isAttractMode,
    });
  }
}
