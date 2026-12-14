import {
  ACHIEVEMENTS,
  CHARACTERS,
  DAILY_REWARDS,
  FREE_CHEST_COOLDOWN_MS,
} from './data';
import { CharacterUpgrade, HighScoreEntry, SaveData } from './types';

const STORAGE_KEY = 'shadow_hunter_save_v1';

function defaultUpgrades(): Record<string, CharacterUpgrade> {
  const map: Record<string, CharacterUpgrade> = {};
  for (const c of CHARACTERS) {
    map[c.id] = { agility: 1, vitality: 1, stealth: 1 };
  }
  return map;
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    coins: 120,
    gems: 15,
    freeChests: 1,
    lastFreeChestTime: Date.now(),
    unlockedCharacters: ['kuro'],
    selectedCharacter: 'kuro',
    upgrades: defaultUpgrades(),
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
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createDefaultSave();
    const merged: SaveData = {
      ...base,
      ...parsed,
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
      levelProgress: { ...(parsed.levelProgress ?? {}) },
      unlockedCharacters: Array.isArray(parsed.unlockedCharacters)
        ? Array.from(new Set(['kuro', ...parsed.unlockedCharacters]))
        : ['kuro'],
      claimedAchievements: Array.isArray(parsed.claimedAchievements)
        ? parsed.claimedAchievements
        : [],
      highScores: Array.isArray(parsed.highScores) ? parsed.highScores.slice(0, 10) : [],
    };
    return syncFreeChest(merged);
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function syncFreeChest(data: SaveData): SaveData {
  if (data.freeChests >= 3) return data;
  const elapsed = Date.now() - data.lastFreeChestTime;
  if (elapsed >= FREE_CHEST_COOLDOWN_MS) {
    const earned = Math.min(3 - data.freeChests, Math.floor(elapsed / FREE_CHEST_COOLDOWN_MS));
    return {
      ...data,
      freeChests: data.freeChests + earned,
      lastFreeChestTime: Date.now(),
    };
  }
  return data;
}

export function canClaimDaily(data: SaveData): boolean {
  const today = new Date().toDateString();
  return data.lastDailyClaimDate !== today;
}

export function claimDailyReward(data: SaveData): {
  next: SaveData;
  reward: (typeof DAILY_REWARDS)[number] | null;
} {
  if (!canClaimDaily(data)) return { next: data, reward: null };
  const idx = data.dailyStreak % DAILY_REWARDS.length;
  const reward = DAILY_REWARDS[idx];
  const next: SaveData = {
    ...data,
    coins: data.coins + reward.coins,
    gems: data.gems + reward.gems,
    freeChests: data.freeChests + (reward.freeChests ?? 0),
    dailyStreak: (idx + 1) % DAILY_REWARDS.length,
    lastDailyClaimDate: new Date().toDateString(),
  };
  persistSave(next);
  return { next, reward };
}

export function getClaimableAchievementCount(data: SaveData): number {
  let count = 0;
  for (const a of ACHIEVEMENTS) {
    if (data.claimedAchievements.includes(a.id)) continue;
    if (data.stats[a.statKey] >= a.target) count++;
  }
  return count;
}

export function insertHighScore(
  list: HighScoreEntry[],
  entry: HighScoreEntry
): { nextList: HighScoreEntry[]; isNewRecord: boolean } {
  const prevTop = list.length > 0 ? list[0].score : 0;
  const combined = [...list, entry].sort((a, b) => b.score - a.score).slice(0, 10);
  const isNewRecord = entry.score > 0 && (entry.score > prevTop || list.length === 0);
  return { nextList: combined, isNewRecord };
}

export function getTotalStars(data: SaveData): number {
  let sum = 0;
  for (const [k, v] of Object.entries(data.levelProgress)) {
    const id = Number(k);
    if (id >= 1 && id <= 12) {
      sum += v.stars;
    }
  }
  return sum;
}
