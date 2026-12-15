export type MeleeAttackKind = 'light' | 'heavy';

export interface MeleeAttackProfile {
  rangeBonus: number;
  halfAngle: number;
  damage: number;
  cooldown: number;
  actionDuration: number;
  knockback: number;
}

const ENEMY_HEALTH: Record<string, number> = {
  scout: 1,
  sentry: 2,
  hunter: 2,
  heavy: 4,
  drone: 1,
};

const MELEE_PROFILES: Record<MeleeAttackKind, MeleeAttackProfile> = {
  light: {
    rangeBonus: 0.28,
    halfAngle: 0.92,
    damage: 1,
    cooldown: 0.34,
    actionDuration: 0.22,
    knockback: 0.22,
  },
  heavy: {
    rangeBonus: 0.58,
    halfAngle: 1.32,
    damage: 2,
    cooldown: 0.82,
    actionDuration: 0.38,
    knockback: 0.52,
  },
};

export function getEnemyMaxHealth(kind: string, isBoss = false): number {
  return isBoss ? 12 : ENEMY_HEALTH[kind] ?? 1;
}

export function getMeleeAttackProfile(kind: MeleeAttackKind): MeleeAttackProfile {
  return MELEE_PROFILES[kind];
}

export function isWithinAttackArc(
  facing: number,
  targetAngle: number,
  halfAngle: number,
): boolean {
  const fullTurn = Math.PI * 2;
  let difference = ((targetAngle - facing) % fullTurn + fullTurn) % fullTurn;
  if (difference > Math.PI) difference -= fullTurn;
  return Math.abs(difference) <= halfAngle;
}


export interface CharacterCombatTuning {
  lightDamage: number;
  heavyDamage: number;
  attackCooldownScale: number;
  attackRangeScale: number;
}

export function getCharacterMeleeProfile(
  kind: MeleeAttackKind,
  tuning: CharacterCombatTuning,
): MeleeAttackProfile {
  const base = getMeleeAttackProfile(kind);
  return {
    ...base,
    rangeBonus: base.rangeBonus * tuning.attackRangeScale,
    damage: kind === 'light' ? tuning.lightDamage : tuning.heavyDamage,
    cooldown: base.cooldown * tuning.attackCooldownScale,
  };
}
