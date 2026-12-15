import type { CharacterUpgrade, HighScoreEntry, LevelProgress, PlayerStats, SaveData } from './types.ts';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : {};
}

function finiteInteger(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function boundedString(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === 'string' && value.length > 0 ? value.slice(0, maxLength) : fallback;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Normalize persisted browser data before it reaches game and UI state. */
export function sanitizeSaveData(
  value: unknown,
  defaults: SaveData,
  allowedCharacterIds: readonly string[],
  allowedAchievementIds: readonly string[],
): SaveData {
  const input = asRecord(value);
  const statsInput = asRecord(input.stats);
  const upgradesInput = asRecord(input.upgrades);
  const progressInput = asRecord(input.levelProgress);
  const characterIds = new Set(allowedCharacterIds);
  const achievementIds = new Set(allowedAchievementIds);
  const starterCharacter = defaults.unlockedCharacters[0] ?? defaults.selectedCharacter;

  const unlockedCharacters = Array.isArray(input.unlockedCharacters)
    ? Array.from(
        new Set([
          starterCharacter,
          ...input.unlockedCharacters.filter(
            (id): id is string => typeof id === 'string' && characterIds.has(id),
          ),
        ]),
      )
    : [...defaults.unlockedCharacters];
  const selectedCandidate = boundedString(input.selectedCharacter, defaults.selectedCharacter, 80);

  const upgrades: Record<string, CharacterUpgrade> = {};
  for (const characterId of allowedCharacterIds) {
    const current = asRecord(upgradesInput[characterId]);
    const fallback = defaults.upgrades[characterId] ?? { agility: 1, vitality: 1, stealth: 1 };
    upgrades[characterId] = {
      agility: finiteInteger(current.agility, fallback.agility, 1, 5),
      vitality: finiteInteger(current.vitality, fallback.vitality, 1, 5),
      stealth: finiteInteger(current.stealth, fallback.stealth, 1, 5),
    };
  }

  const stats = {} as PlayerStats;
  for (const key of Object.keys(defaults.stats) as (keyof PlayerStats)[]) {
    stats[key] = finiteInteger(statsInput[key], defaults.stats[key]);
  }

  const levelProgress: Record<number, LevelProgress> = {};
  for (const [key, rawProgress] of Object.entries(progressInput)) {
    const levelId = Number(key);
    if (!Number.isInteger(levelId) || levelId < 1 || levelId > 18) continue;
    const progress = asRecord(rawProgress);
    levelProgress[levelId] = {
      stars: finiteInteger(progress.stars, 0, 0, 3),
      bestScore: finiteInteger(progress.bestScore, 0),
      bestTime:
        typeof progress.bestTime === 'number' && Number.isFinite(progress.bestTime) && progress.bestTime >= 0
          ? progress.bestTime
          : 0,
      ghostCleared: booleanValue(progress.ghostCleared, false),
    };
  }

  const highScores: HighScoreEntry[] = [];
  if (Array.isArray(input.highScores)) {
    for (const rawEntry of input.highScores.slice(0, 50)) {
      if (highScores.length >= 10) break;
      const entry = asRecord(rawEntry);
      if (typeof entry.id !== 'string' || entry.id.length === 0 || typeof entry.levelLabel !== 'string') continue;
      const characterId = boundedString(entry.characterId, starterCharacter, 80);
      highScores.push({
        id: boundedString(entry.id, '', 120),
        score: finiteInteger(entry.score, 0),
        levelLabel: boundedString(entry.levelLabel, 'Unknown level', 120),
        characterId: characterIds.has(characterId) ? characterId : starterCharacter,
        stars: finiteInteger(entry.stars, 0, 0, 3),
        ghost: booleanValue(entry.ghost, false),
        maxCombo: finiteInteger(entry.maxCombo, 0),
        date: finiteInteger(entry.date, 0),
      });
    }
  }

  const claimedAchievements = Array.isArray(input.claimedAchievements)
    ? Array.from(
        new Set(
          input.claimedAchievements.filter(
            (id): id is string => typeof id === 'string' && achievementIds.has(id),
          ),
        ),
      )
    : [];

  return {
    ...defaults,
    coins: finiteInteger(input.coins, defaults.coins),
    gems: finiteInteger(input.gems, defaults.gems),
    freeChests: finiteInteger(input.freeChests, defaults.freeChests, 0, 99),
    lastFreeChestTime: finiteInteger(input.lastFreeChestTime, defaults.lastFreeChestTime),
    unlockedCharacters,
    selectedCharacter: unlockedCharacters.includes(selectedCandidate) ? selectedCandidate : starterCharacter,
    upgrades,
    highestUnlockedLevel: finiteInteger(input.highestUnlockedLevel, defaults.highestUnlockedLevel, 1, 18),
    tutorialCompleted: booleanValue(input.tutorialCompleted, defaults.tutorialCompleted),
    levelProgress,
    dailyStreak: finiteInteger(input.dailyStreak, defaults.dailyStreak, 0, 6),
    lastDailyClaimDate:
      input.lastDailyClaimDate === null
        ? null
        : boundedString(input.lastDailyClaimDate, defaults.lastDailyClaimDate ?? '', 64) || null,
    claimedAchievements,
    stats,
    highScores,
    musicEnabled: booleanValue(input.musicEnabled, defaults.musicEnabled),
    sfxEnabled: booleanValue(input.sfxEnabled, defaults.sfxEnabled),
  };
}
