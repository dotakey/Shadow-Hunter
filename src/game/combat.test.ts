import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCharacterMeleeProfile,
  getEnemyMaxHealth,
  getMeleeAttackProfile,
  isWithinAttackArc,
} from './combat.ts';

test('enemy health differentiates light and heavy archetypes', () => {
  assert.equal(getEnemyMaxHealth('scout'), 1);
  assert.equal(getEnemyMaxHealth('drone'), 1);
  assert.equal(getEnemyMaxHealth('hunter'), 2);
  assert.equal(getEnemyMaxHealth('heavy'), 4);
  assert.equal(getEnemyMaxHealth('heavy', true), 12);
});

test('heavy attacks trade recovery time for damage and reach', () => {
  const light = getMeleeAttackProfile('light');
  const heavy = getMeleeAttackProfile('heavy');
  assert.ok(heavy.damage > light.damage);
  assert.ok(heavy.rangeBonus > light.rangeBonus);
  assert.ok(heavy.cooldown > light.cooldown);
  assert.ok(heavy.knockback > light.knockback);
});

test('attack arc handles wraparound at the -PI / PI boundary', () => {
  assert.equal(isWithinAttackArc(Math.PI - 0.05, -Math.PI + 0.05, 0.2), true);
  assert.equal(isWithinAttackArc(0, Math.PI, 0.5), false);
});

test('character combat tuning creates distinct, bounded melee profiles', () => {
  const duelist = getCharacterMeleeProfile('light', {
    lightDamage: 1, heavyDamage: 2, attackCooldownScale: 0.72, attackRangeScale: 0.94,
  });
  const juggernaut = getCharacterMeleeProfile('heavy', {
    lightDamage: 1, heavyDamage: 3, attackCooldownScale: 1.28, attackRangeScale: 1.12,
  });
  assert.equal(duelist.damage, 1);
  assert.ok(duelist.cooldown < getMeleeAttackProfile('light').cooldown);
  assert.equal(juggernaut.damage, 3);
  assert.ok(juggernaut.cooldown > getMeleeAttackProfile('heavy').cooldown);
  assert.ok(juggernaut.rangeBonus > getMeleeAttackProfile('heavy').rangeBonus);
});
