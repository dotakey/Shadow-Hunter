import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeSaveData } from './save-data.ts';
import type { SaveData } from './types.ts';

const defaults: SaveData = {
  version: 1,
  coins: 120,
  gems: 15,
  freeChests: 1,
  lastFreeChestTime: 1000,
  unlockedCharacters: ['kuro'],
  selectedCharacter: 'kuro',
  upgrades: { kuro: { agility: 1, vitality: 1, stealth: 1 }, nyx: { agility: 1, vitality: 1, stealth: 1 } },
  highestUnlockedLevel: 1,
  tutorialCompleted: false,
  levelProgress: {},
  dailyStreak: 0,
  lastDailyClaimDate: null,
  claimedAchievements: [],
  stats: {
    takedowns: 0,
    silentTakedowns: 0,
    heavyTakedowns: 0,
    levelsCompleted: 0,
    ghostClears: 0,
    maxCombo: 0,
    intelCollected: 0,
    terminalsHacked: 0,
    chestsOpened: 0,
    upgradesBought: 0,
    endlessBestFloor: 0,
  },
  highScores: [],
  musicEnabled: true,
  sfxEnabled: true,
};

const characters = ['kuro', 'nyx'];
const achievements = ['first_strike', 'ghost_clear'];
const sanitize = (value: unknown) => sanitizeSaveData(value, defaults, characters, achievements);

describe('sanitizeSaveData', () => {
  it('preserves valid saves while applying defaults to omitted fields', () => {
    const result = sanitize({ coins: 250, stats: { takedowns: 8 }, tutorialCompleted: true });
    assert.equal(result.coins, 250);
    assert.equal(result.gems, defaults.gems);
    assert.equal(result.stats.takedowns, 8);
    assert.equal(result.stats.levelsCompleted, 0);
    assert.equal(result.tutorialCompleted, true);
    assert.deepEqual(result.unlockedCharacters, ['kuro']);
  });

  it('normalizes malformed values, bounds progression, and ignores unknown keys', () => {
    const result = sanitize({
      coins: -20,
      gems: '999',
      freeChests: 1000,
      dailyStreak: 99,
      highestUnlockedLevel: 0,
      selectedCharacter: 'unknown',
      unlockedCharacters: ['nyx', 42, 'intruder'],
      upgrades: { kuro: { agility: 99, vitality: 0, stealth: '3', extra: 5 }, intruder: {} },
      stats: { takedowns: 4.9, extraStat: 500 },
      levelProgress: {
        '2': { stars: 99, bestScore: -1, bestTime: Infinity, ghostCleared: 'yes' },
        '200': { stars: 3, bestScore: 100, bestTime: 1, ghostCleared: true },
      },
      claimedAchievements: ['first_strike', 'unknown', null],
      musicEnabled: 'false',
    });

    assert.equal(result.coins, 0);
    assert.equal(result.gems, defaults.gems);
    assert.equal(result.freeChests, 99);
    assert.equal(result.dailyStreak, 6);
    assert.equal(result.highestUnlockedLevel, 1);
    assert.deepEqual(result.unlockedCharacters, ['kuro', 'nyx']);
    assert.equal(result.selectedCharacter, 'kuro');
    assert.deepEqual(result.upgrades.kuro, { agility: 5, vitality: 1, stealth: 1 });
    assert.equal(result.stats.takedowns, 4);
    assert.equal('extraStat' in result.stats, false);
    assert.deepEqual(result.levelProgress, {
      2: { stars: 3, bestScore: 0, bestTime: 0, ghostCleared: false },
    });
    assert.deepEqual(result.claimedAchievements, ['first_strike']);
    assert.equal(result.musicEnabled, true);
  });

  it('preserves progression and completion data for the expanded campaign', () => {
    const result = sanitize({
      highestUnlockedLevel: 18,
      levelProgress: {
        '18': { stars: 3, bestScore: 9400, bestTime: 72, ghostCleared: true },
      },
    });
    assert.equal(result.highestUnlockedLevel, 18);
    assert.deepEqual(result.levelProgress, {
      18: { stars: 3, bestScore: 9400, bestTime: 72, ghostCleared: true },
    });
  });

  it('handles non-object roots and malformed arrays without throwing', () => {
    assert.equal(sanitize(null).coins, defaults.coins);
    assert.equal(sanitize(['not', 'a', 'save']).selectedCharacter, 'kuro');
    const result = sanitize({
      unlockedCharacters: 'kuro',
      upgrades: null,
      levelProgress: [],
      highScores: 'bad',
      claimedAchievements: {},
    });
    assert.deepEqual(result.highScores, []);
    assert.deepEqual(result.levelProgress, {});
    assert.deepEqual(result.claimedAchievements, []);
  });

  it('filters and caps high-score records while preserving valid values', () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({
      id: `score-${index}`,
      score: index * 100,
      levelLabel: `Level ${index}`,
      characterId: index === 0 ? 'unknown' : 'nyx',
      stars: index,
      ghost: index % 2 === 0,
      maxCombo: index * 2,
      date: 1000 + index,
    }));
    entries.splice(2, 1, { id: '', score: 0, levelLabel: 'missing id', characterId: 'nyx', stars: 1, ghost: false, maxCombo: 0, date: 0 });
    const result = sanitize({ highScores: entries });
    assert.equal(result.highScores.length, 10);
    assert.equal(result.highScores[0].id, 'score-0');
    assert.equal(result.highScores[0].characterId, 'kuro');
    assert.equal(result.highScores[3].stars, 3);
  });
});
