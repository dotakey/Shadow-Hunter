export type BiomeId = 'cyber' | 'lab' | 'temple' | 'industrial' | 'neon';

export type TileType =
  | 0 // floor
  | 1 // wall (tall extruded prism)
  | 2 // low crate / half-cover (blocks vision & bullets, slightly shorter height)
  | 3 // hiding zone (shadow vent / bio-mist / foliage / steam / neon canopy)
  | 4; // energy door (solid & opaque when closed, passable floor rail when open)

export type EnemyKind = 'scout' | 'sentry' | 'hunter' | 'heavy' | 'drone';

export type EnemyState = 'patrol' | 'suspicious' | 'alert' | 'search' | 'stunned';

export type ObjectiveKind = 'eliminate' | 'intel' | 'sabotage' | 'keycard';

export type AbilityId = 'blink' | 'cloak' | 'emp' | 'decoy' | 'overdrive';

export type ScreenMode = 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';

export type MenuModal =
  | null
  | 'levels'
  | 'characters'
  | 'chests'
  | 'daily'
  | 'achievements'
  | 'scores';

export interface Vec2 {
  x: number;
  y: number;
}

export interface BiomeTheme {
  id: BiomeId;
  name: string;
  tagline: string;
  bgInner: string;
  bgOuter: string;
  floorA: string;
  floorB: string;
  floorSeam: string;
  floorAccent: string;
  wallTop: string;
  wallTopBevel: string;
  wallLeft: string;
  wallRight: string;
  wallTrim: string;
  wallTrimAlt: string;
  crateTop: string;
  crateLeft: string;
  crateRight: string;
  crateStripe: string;
  hideBase: string;
  hideGlow: string;
  hideMist: string;
  doorGlow: string;
  ambientParticle: string;
  ambientStyle: 'rain' | 'spore' | 'ember' | 'steam' | 'neonrain';
}

export interface CharacterDef {
  id: string;
  name: string;
  codename: string;
  costType: 'free' | 'coins' | 'gems';
  cost: number;
  abilityId: AbilityId;
  abilityName: string;
  abilityDesc: string;
  abilityCooldown: number;
  abilityDuration: number;
  baseSpeed: number; // tiles per second
  baseHp: number;
  baseStealth: number; // multiplier resisting enemy detection (higher = slower fill)
  baseStrikeRange: number; // tiles
  combatStyle: 'balanced' | 'duelist' | 'striker' | 'guardian' | 'reaper' | 'juggernaut' | 'phantom' | 'ronin' | 'support' | 'tinkerer';
  lightDamage: number;
  heavyDamage: number;
  attackCooldownScale: number;
  attackRangeScale: number;
  dodgeSpeed: number;
  dodgeCooldown: number;
  dodgeInvulnerability: number;
  cloakColor: string;
  cloakShadow: string;
  trimColor: string;
  visorColor: string;
  scarfColor: string;
  accentGlow: string;
  bladeStyle: 'cyan' | 'violet' | 'arc' | 'emerald' | 'eclipse';
  visualStyle?: 'hooded' | 'armored' | 'recon' | 'ronin' | 'medic' | 'engineer' | 'specter' | 'brute' | 'assassin' | 'scavenger';
}

export interface CharacterUpgrade {
  agility: number; // 1..5
  vitality: number; // 1..5
  stealth: number; // 1..5
}

export interface EnemySpawn {
  kind: EnemyKind;
  x: number;
  y: number;
  facing: number; // radians in world tile space
  patrol: Vec2[]; // tile center waypoints
  sweepArc?: number; // extra sweep for sentry
  sweepSpeed?: number;
  isBoss?: boolean;
}

export interface InteractiveDef {
  id: string;
  kind: 'keycard' | 'terminal' | 'intel' | 'coin_cache' | 'gem_cache' | 'medkit';
  x: number;
  y: number;
  doorGroup?: string;
}

export interface DoorDef {
  x: number;
  y: number;
  group: string;
  orientation: 'h' | 'v';
}

export interface LevelDef {
  id: number; // 0 = tutorial, 1..12 = core campaign, >= 100 = endless tier
  name: string;
  subtitle: string;
  biome: BiomeId;
  objective: ObjectiveKind;
  objectiveLabel: string;
  ghostBonus?: boolean;
  isTutorial?: boolean;
  isProcedural?: boolean;
  seed?: number;
  width: number;
  height: number;
  tiles: TileType[][]; // [y][x]
  spawn: Vec2;
  extraction: Vec2;
  doors: DoorDef[];
  interactives: InteractiveDef[];
  enemies: EnemySpawn[];
  rewardCoins: number;
  rewardGems: number;
  parTime: number;
  star2Score: number;
  star3Score: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  targetFacing: number;
  state: EnemyState;
  stateTimer: number;
  alertMeter: number; // 0..1
  visionRange: number;
  visionAngle: number; // half-angle in radians
  detectRate: number;
  moveSpeed: number;
  chaseSpeed: number;
  patrol: Vec2[];
  patrolIndex: number;
  patrolWait: number;
  sweepBase: number;
  sweepArc: number;
  sweepSpeed: number;
  sweepPhase: number;
  path: Vec2[];
  lastSeen: Vec2 | null;
  fireCooldown: number;
  fireTelegraph: number; // 0..1 brief windup flash before firing
  stunTimer: number;
  walkCycle: number;
  bobPhase: number;
  alive: boolean;
  health: number;
  maxHealth: number;
  isBoss: boolean;
  bossPhase: 1 | 2;
  conePoints: Vec2[];
  recastTimer: number;
}

export interface InteractiveEntity extends InteractiveDef {
  collected: boolean;
  activated: boolean;
  hackProgress: number; // 0..1
  pulsePhase: number;
}

export interface DoorEntity extends DoorDef {
  open: boolean;
  openProgress: number; // 0 = closed, 1 = open
}

export interface PickupOrb {
  active: boolean;
  kind: 'coin' | 'gem';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  value: number;
  age: number;
}

export interface Projectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  fromEnemyId: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'dot' | 'cube' | 'spark' | 'smoke';
  rotation: number;
  vRot: number;
}

export interface RingEffect {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface SlashEffect {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  colorAlt: string;
  life: number;
  maxLife: number;
}

export interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  facing: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface AmbientSpec {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  size: number;
  alpha: number;
  phase: number;
}

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  speed: number;
  stealthFactor: number;
  strikeRange: number;
  hidden: boolean;
  invulnTimer: number;
  hurtFlash: number;
  actionTimer: number;
  actionType: 'none' | 'strike' | 'blink' | 'ability' | 'light' | 'heavy' | 'dodge';
  abilityActiveTimer: number;
  abilityCooldownTimer: number;
  abilityCooldownMax: number;
  abilityDurationMax: number;
  walkCycle: number;
  idleTime: number;
  stepTimer: number;
  path: Vec2[];
  moveTarget: Vec2 | null;
  targetPulse: number;
  lockedEnemyId: number | null;
  scarf: Vec2[];
  keycardCount: number;
  occluded: boolean;
}

export interface DecoyEntity {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  pingTimer: number;
}

export interface LevelProgress {
  stars: number;
  bestScore: number;
  bestTime: number;
  ghostCleared: boolean;
}

export interface HighScoreEntry {
  id: string;
  score: number;
  levelLabel: string;
  characterId: string;
  stars: number;
  ghost: boolean;
  maxCombo: number;
  date: number;
}

export interface DailyRewardDef {
  day: number;
  coins: number;
  gems: number;
  freeChests?: number;
  label: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  target: number;
  statKey: keyof PlayerStats;
  rewardCoins: number;
  rewardGems: number;
}

export interface PlayerStats {
  takedowns: number;
  silentTakedowns: number;
  heavyTakedowns: number;
  levelsCompleted: number;
  ghostClears: number;
  maxCombo: number;
  intelCollected: number;
  terminalsHacked: number;
  chestsOpened: number;
  upgradesBought: number;
  endlessBestFloor: number;
}

export interface SaveData {
  version: number;
  coins: number;
  gems: number;
  freeChests: number;
  lastFreeChestTime: number;
  unlockedCharacters: string[];
  selectedCharacter: string;
  upgrades: Record<string, CharacterUpgrade>;
  highestUnlockedLevel: number; // 1..12
  tutorialCompleted: boolean;
  levelProgress: Record<number, LevelProgress>;
  dailyStreak: number; // 0..6 next index
  lastDailyClaimDate: string | null;
  claimedAchievements: string[];
  stats: PlayerStats;
  highScores: HighScoreEntry[];
  musicEnabled: boolean;
  sfxEnabled: boolean;
}

export interface MissionResult {
  victory: boolean;
  levelId: number;
  levelName: string;
  biomeName: string;
  isTutorial: boolean;
  isProcedural: boolean;
  endlessFloor: number;
  score: number;
  isNewRecord: boolean;
  stars: number;
  timeElapsed: number;
  takedowns: number;
  totalEnemies: number;
  maxCombo: number;
  damageTaken: number;
  timesAlerted: number;
  coinsEarned: number;
  gemsEarned: number;
  bonusChestAwarded: boolean;
  tip?: string;
}

export interface HudSnapshot {
  levelId: number;
  levelName: string;
  biomeName: string;
  isTutorial: boolean;
  isProcedural: boolean;
  endlessFloor: number;
  objectiveText: string;
  objectiveProgress: string;
  extractionReady: boolean;
  score: number;
  combo: number;
  comboTimerRatio: number; // 0..1
  hp: number;
  maxHp: number;
  runCoins: number;
  runGems: number;
  keycards: number;
  hidden: boolean;
  alertLevel: 'calm' | 'suspicious' | 'alert';
  maxDetectRatio: number;
  abilityName: string;
  abilityReady: boolean;
  abilityCooldownRatio: number; // 0 = ready, 1 = just cast
  abilityActiveRatio: number; // >0 while active
  abilityCooldownSec: number;
  lightAttackReady: boolean;
  heavyAttackReady: boolean;
  dodgeReady: boolean;
  lightAttackCooldownSec: number;
  heavyAttackCooldownSec: number;
  dodgeCooldownSec: number;
  characterId: string;
  enemiesRemaining: number;
  enemiesTotal: number;
  timeElapsed: number;
  tutorialHint: string | null;
  tutorialStep: number;
}
