import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Coins,
  Crosshair,
  EyeOff,
  Flame,
  Gem,
  Gift,
  GraduationCap,
  Heart,
  Infinity as InfinityIcon,
  KeyRound,
  LayoutGrid,
  Package,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  AchievementsModal,
  CharactersModal,
  ChestOutcome,
  ChestsModal,
  DailyModal,
  HighScoresModal,
  LevelsModal,
  PauseModal,
  ResultModal,
} from '@/components/Overlays';
import { sound } from '@/game/audio';
import {
  ACHIEVEMENTS,
  CHARACTERS,
  ChestTierDef,
  getCharacterById,
  getUpgradeCost,
  MAX_UPGRADE_LEVEL,
} from '@/game/data';
import { ShadowHunterEngine } from '@/game/engine';
import { CAMPAIGN_LEVELS, generateProceduralLevel, getLevelById } from '@/game/levels';
import {
  canClaimDaily,
  claimDailyReward,
  getClaimableAchievementCount,
  insertHighScore,
  loadSave,
  persistSave,
  syncFreeChest,
} from '@/game/storage';
import {
  CharacterUpgrade,
  HudSnapshot,
  LevelDef,
  MenuModal,
  MissionResult,
  PlayerStats,
  SaveData,
  ScreenMode,
} from '@/game/types';

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export function ShadowHunterApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ShadowHunterEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => {
    const loaded = loadSave();
    sound.setPreferences(loaded.musicEnabled, loaded.sfxEnabled);
    return loaded;
  });
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const screenRef = useRef<ScreenMode>(screen);
  screenRef.current = screen;

  const [modal, setModal] = useState<MenuModal>(null);
  const [devMode, setDevMode] = useState(false);
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [devLevelId, setDevLevelId] = useState(1);
  const [devGodMode, setDevGodMode] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<MissionResult | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; sub?: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const enabled = new URLSearchParams(window.location.search).get('dev') === '1';
    setDevMode(enabled);
    if (!enabled) return;
    const onDevShortcut = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault();
        setDevPanelOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onDevShortcut);
    return () => window.removeEventListener('keydown', onDevShortcut);
  }, []);

  useEffect(() => {
    engineRef.current?.setDeveloperInvincible(devGodMode);
  }, [devGodMode]);

  // Track currently launched mission for instant restart / procedural remix / endless climb
  const activeRunRef = useRef<{
    level: LevelDef;
    endlessFloor: number;
    baseCampaignId: number | null;
    isVariant: boolean;
  } | null>(null);

  const pushToast = useCallback((text: string, sub?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, sub });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2850);
  }, []);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  const launchLevelDef = useCallback(
    (level: LevelDef, endlessFloor: number, baseCampaignId: number | null, isVariant: boolean) => {
      const eng = engineRef.current;
      if (!eng) return;
      sound.unlock();
      const cur = saveRef.current;
      const charId = cur.selectedCharacter;
      const up = cur.upgrades[charId] ?? { agility: 1, vitality: 1, stealth: 1 };
      activeRunRef.current = { level, endlessFloor, baseCampaignId, isVariant };
      setModal(null);
      setResult(null);
      setScreen('playing');
      eng.loadMission(level, charId, up, endlessFloor);
    },
    []
  );

  const handleDeveloperUnlockAll = useCallback(() => {
    updateSave((prev) => {
      const upgrades = { ...prev.upgrades };
      for (const character of CHARACTERS) {
        upgrades[character.id] = { agility: MAX_UPGRADE_LEVEL, vitality: MAX_UPGRADE_LEVEL, stealth: MAX_UPGRADE_LEVEL };
      }
      return {
        ...prev,
        highestUnlockedLevel: CAMPAIGN_LEVELS.length,
        unlockedCharacters: CHARACTERS.map((character) => character.id),
        upgrades,
        coins: Math.max(prev.coins, 99999),
        gems: Math.max(prev.gems, 9999),
      };
    });
    pushToast('Developer unlocks applied', 'All campaign missions, operatives and upgrades unlocked');
  }, [pushToast, updateSave]);

  const handlePlayLevel = useCallback(
    (levelId: number, variant = false) => {
      const base = getLevelById(levelId);
      if (variant && levelId >= 1 && levelId <= CAMPAIGN_LEVELS.length) {
        const seed = Math.floor(Math.random() * 900000) + 1000;
        const proc = generateProceduralLevel(levelId, base.biome, seed, levelId);
        launchLevelDef(proc, 0, levelId, true);
      } else {
        launchLevelDef(base, 0, levelId, false);
      }
    },
    [launchLevelDef]
  );

  const handlePlayEndless = useCallback(
    (floor = 1) => {
      const seed = Math.floor(Math.random() * 900000) + 1000;
      const proc = generateProceduralLevel(floor, undefined, seed);
      launchLevelDef(proc, floor, null, true);
    },
    [launchLevelDef]
  );

  const handleRestart = useCallback(() => {
    const run = activeRunRef.current;
    if (!run) return;
    launchLevelDef(run.level, run.endlessFloor, run.baseCampaignId, run.isVariant);
  }, [launchLevelDef]);

  const handleRemixCurrent = useCallback(() => {
    const run = activeRunRef.current;
    if (!run) return;
    if (run.endlessFloor > 0) {
      handlePlayEndless(run.endlessFloor);
    } else if (run.baseCampaignId && run.baseCampaignId >= 1) {
      handlePlayLevel(run.baseCampaignId, true);
    } else {
      handlePlayLevel(1, true);
    }
  }, [handlePlayEndless, handlePlayLevel]);

  const handleNext = useCallback(() => {
    const run = activeRunRef.current;
    if (!run) {
      handlePlayLevel(1);
      return;
    }
    if (run.endlessFloor > 0) {
      handlePlayEndless(run.endlessFloor + 1);
    } else if (run.baseCampaignId === 0) {
      handlePlayLevel(1, false);
    } else if (run.baseCampaignId && run.baseCampaignId < CAMPAIGN_LEVELS.length) {
      handlePlayLevel(run.baseCampaignId + 1, false);
    } else {
      handlePlayEndless(1);
    }
  }, [handlePlayEndless, handlePlayLevel]);

  const handleReturnMenu = useCallback(
    (openModal: MenuModal = null) => {
      setScreen('menu');
      setResult(null);
      setModal(openModal);
      engineRef.current?.startAttractMode(saveRef.current.selectedCharacter);
    },
    []
  );

  const handleTogglePause = useCallback(() => {
    if (screenRef.current === 'playing') {
      setScreen('paused');
      engineRef.current?.setPaused(true);
    } else if (screenRef.current === 'paused') {
      setScreen('playing');
      engineRef.current?.setPaused(false);
    }
  }, []);

  const handleStatDelta = useCallback(
    (deltas: Partial<PlayerStats>) => {
      const prev = saveRef.current;
      const nextStats: PlayerStats = { ...prev.stats };
      const newlyUnlocked: string[] = [];
      for (const [key, val] of Object.entries(deltas) as [keyof PlayerStats, number][]) {
        if (key === 'maxCombo' || key === 'endlessBestFloor') {
          nextStats[key] = Math.max(nextStats[key], val);
        } else {
          nextStats[key] = nextStats[key] + val;
        }
      }
      for (const a of ACHIEVEMENTS) {
        if (prev.claimedAchievements.includes(a.id)) continue;
        if (prev.stats[a.statKey] < a.target && nextStats[a.statKey] >= a.target) {
          newlyUnlocked.push(a.title);
        }
      }
      const next: SaveData = { ...prev, stats: nextStats };
      saveRef.current = next;
      persistSave(next);
      setSave(next);
      if (newlyUnlocked.length > 0) {
        pushToast(`Award Ready: ${newlyUnlocked[0]}`, 'Claim reward on the Awards screen');
      }
    },
    [pushToast]
  );

  const handleMissionEnd = useCallback((raw: MissionResult) => {
    const prev = saveRef.current;
    const run = activeRunRef.current;
    const nextCoins = prev.coins + raw.coinsEarned;
    const nextGems = prev.gems + raw.gemsEarned;

    if (!raw.victory) {
      const next: SaveData = { ...prev, coins: nextCoins, gems: nextGems };
      saveRef.current = next;
      persistSave(next);
      setSave(next);
      setResult(raw);
      setScreen('defeat');
      return;
    }

    const nextCompletedCount = prev.stats.levelsCompleted + 1;
    const bonusChest = nextCompletedCount % 3 === 0;
    const nextStats: PlayerStats = {
      ...prev.stats,
      levelsCompleted: nextCompletedCount,
      ghostClears: prev.stats.ghostClears + (raw.timesAlerted === 0 ? 1 : 0),
      maxCombo: Math.max(prev.stats.maxCombo, raw.maxCombo),
      endlessBestFloor:
        raw.endlessFloor > 0
          ? Math.max(prev.stats.endlessBestFloor, raw.endlessFloor)
          : prev.stats.endlessBestFloor,
    };

    const levelProgress = { ...prev.levelProgress };
    let highestUnlocked = prev.highestUnlockedLevel;
    if (!raw.isTutorial && run?.baseCampaignId && run.baseCampaignId >= 1) {
      const cid = run.baseCampaignId;
      const old = levelProgress[cid];
      levelProgress[cid] = {
        stars: Math.max(old?.stars ?? 0, raw.stars),
        bestScore: Math.max(old?.bestScore ?? 0, raw.score),
        bestTime: old ? Math.min(old.bestTime, raw.timeElapsed) : raw.timeElapsed,
        ghostCleared: Boolean(old?.ghostCleared || raw.timesAlerted === 0),
      };
      if (cid < CAMPAIGN_LEVELS.length) {
        highestUnlocked = Math.max(highestUnlocked, cid + 1);
      }
    }

    const label =
      raw.endlessFloor > 0
        ? `Endless F${raw.endlessFloor}`
        : raw.isTutorial
          ? 'Shadow Trial'
          : `LVL ${String(run?.baseCampaignId ?? raw.levelId).padStart(2, '0')} · ${raw.levelName}`;

    const { nextList, isNewRecord } = insertHighScore(prev.highScores, {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      score: raw.score,
      levelLabel: label,
      characterId: prev.selectedCharacter,
      stars: raw.stars,
      ghost: raw.timesAlerted === 0,
      maxCombo: raw.maxCombo,
      date: Date.now(),
    });

    const next: SaveData = {
      ...prev,
      coins: nextCoins,
      gems: nextGems,
      freeChests: prev.freeChests + (bonusChest ? 1 : 0),
      tutorialCompleted: prev.tutorialCompleted || raw.isTutorial,
      highestUnlockedLevel: highestUnlocked,
      levelProgress,
      stats: nextStats,
      highScores: nextList,
    };

    saveRef.current = next;
    persistSave(next);
    setSave(next);
    setResult({
      ...raw,
      isNewRecord,
      bonusChestAwarded: bonusChest,
    });
    setScreen('victory');
  }, []);

  // Refs passed once into engine constructor
  const cbRefs = useRef({
    handleMissionEnd,
    handleStatDelta,
    handleTogglePause,
    handleRestart,
  });
  cbRefs.current = {
    handleMissionEnd,
    handleStatDelta,
    handleTogglePause,
    handleRestart,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ShadowHunterEngine(canvas, {
      onHudUpdate: (snap) => setHud(snap),
      onMissionEnd: (res) => cbRefs.current.handleMissionEnd(res),
      onStatDelta: (d) => cbRefs.current.handleStatDelta(d),
      onTogglePause: () => cbRefs.current.handleTogglePause(),
      onQuickRestart: () => cbRefs.current.handleRestart(),
    });
    engineRef.current = engine;
    engine.startAttractMode(saveRef.current.selectedCharacter);

    const chestTimer = window.setInterval(() => {
      updateSave((prev) => syncFreeChest(prev));
    }, 15000);

    return () => {
      window.clearInterval(chestTimer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      engine.destroy();
      engineRef.current = null;
    };
  }, [updateSave]);

  // Progression handlers
  const toggleMusic = () => {
    sound.unlock();
    updateSave((prev) => {
      const musicEnabled = !prev.musicEnabled;
      sound.setPreferences(musicEnabled, prev.sfxEnabled);
      return { ...prev, musicEnabled };
    });
    sound.playClick();
  };

  const toggleSfx = () => {
    sound.unlock();
    updateSave((prev) => {
      const sfxEnabled = !prev.sfxEnabled;
      sound.setPreferences(prev.musicEnabled, sfxEnabled);
      if (sfxEnabled) sound.playClick();
      return { ...prev, sfxEnabled };
    });
  };

  const toggleAllAudioQuick = () => {
    sound.unlock();
    updateSave((prev) => {
      const nextOn = !(prev.musicEnabled || prev.sfxEnabled);
      sound.setPreferences(nextOn, nextOn);
      if (nextOn) sound.playClick();
      return { ...prev, musicEnabled: nextOn, sfxEnabled: nextOn };
    });
  };

  const handleSelectCharacter = (id: string) => {
    updateSave((prev) => ({ ...prev, selectedCharacter: id }));
    if (screen === 'menu') {
      engineRef.current?.startAttractMode(id);
    }
  };

  const handleUnlockCharacter = (id: string) => {
    const def = getCharacterById(id);
    const cur = saveRef.current;
    if (cur.unlockedCharacters.includes(id)) return;
    if (def.costType === 'coins' && cur.coins < def.cost) return;
    if (def.costType === 'gems' && cur.gems < def.cost) return;

    sound.unlock();
    sound.playReward();
    updateSave((prev) => ({
      ...prev,
      coins: def.costType === 'coins' ? prev.coins - def.cost : prev.coins,
      gems: def.costType === 'gems' ? prev.gems - def.cost : prev.gems,
      unlockedCharacters: [...prev.unlockedCharacters, id],
      selectedCharacter: id,
    }));
    if (screen === 'menu') engineRef.current?.startAttractMode(id);
    pushToast(`${def.name} Unlocked!`, def.abilityName);
  };

  const handleUpgradeCharacter = (id: string, stat: keyof CharacterUpgrade) => {
    const cur = saveRef.current;
    const up = cur.upgrades[id] ?? { agility: 1, vitality: 1, stealth: 1 };
    const lvl = up[stat];
    if (lvl >= MAX_UPGRADE_LEVEL) return;
    const cost = getUpgradeCost(lvl);
    if (cur.coins < cost) return;

    sound.unlock();
    sound.playPickupItem();
    updateSave((prev) => {
      const prevUp = prev.upgrades[id] ?? { agility: 1, vitality: 1, stealth: 1 };
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [id]: { ...prevUp, [stat]: prevUp[stat] + 1 },
        },
        stats: { ...prev.stats, upgradesBought: prev.stats.upgradesBought + 1 },
      };
    });
  };

  const handleOpenChest = (tier: ChestTierDef): ChestOutcome | null => {
    const cur = saveRef.current;
    if (tier.costType === 'free' && cur.freeChests <= 0) return null;
    if (tier.costType === 'coins' && cur.coins < tier.cost) return null;
    if (tier.costType === 'gems' && cur.gems < tier.cost) return null;

    const coins = randInt(tier.coinsRange[0], tier.coinsRange[1]);
    const gems = randInt(tier.gemsRange[0], tier.gemsRange[1]);
    const lockedPool = CHARACTERS.filter((c) => !cur.unlockedCharacters.includes(c.id));
    let unlockedCharId: string | null = null;
    if (lockedPool.length > 0 && Math.random() < tier.skinChance) {
      unlockedCharId = lockedPool[Math.floor(Math.random() * lockedPool.length)].id;
    }

    updateSave((prev) => ({
      ...prev,
      coins: prev.coins - (tier.costType === 'coins' ? tier.cost : 0) + coins,
      gems: prev.gems - (tier.costType === 'gems' ? tier.cost : 0) + gems,
      freeChests: tier.costType === 'free' ? prev.freeChests - 1 : prev.freeChests,
      lastFreeChestTime: tier.costType === 'free' ? Date.now() : prev.lastFreeChestTime,
      unlockedCharacters: unlockedCharId
        ? [...prev.unlockedCharacters, unlockedCharId]
        : prev.unlockedCharacters,
      stats: { ...prev.stats, chestsOpened: prev.stats.chestsOpened + 1 },
    }));

    return { tierName: tier.name, coins, gems, unlockedCharId };
  };

  const handleClaimDaily = () => {
    const { next, reward } = claimDailyReward(saveRef.current);
    if (!reward) return;
    sound.unlock();
    sound.playReward();
    saveRef.current = next;
    setSave(next);
    pushToast(
      `Day ${reward.day} Claimed!`,
      `+${reward.coins} Coins · +${reward.gems} Gems${reward.freeChests ? ` · +${reward.freeChests} Crate` : ''}`
    );
  };

  const handleClaimAchievement = (id: string) => {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    const cur = saveRef.current;
    if (cur.claimedAchievements.includes(id) || cur.stats[def.statKey] < def.target) return;
    sound.unlock();
    sound.playReward();
    updateSave((prev) => ({
      ...prev,
      coins: prev.coins + def.rewardCoins,
      gems: prev.gems + def.rewardGems,
      claimedAchievements: [...prev.claimedAchievements, id],
    }));
    pushToast(`${def.title} Claimed!`, `+${def.rewardCoins} Coins · +${def.rewardGems} Gems`);
  };

  const dailyReady = canClaimDaily(save);
  const claimableAwards = getClaimableAchievementCount(save);
  const audioOn = save.musicEnabled || save.sfxEnabled;
  const activeChar = getCharacterById(save.selectedCharacter);
  const nextCampaignLevel = getLevelById(save.highestUnlockedLevel);

  // Ability circular stroke gauge math
  const abRadius = 31;
  const abCirc = 2 * Math.PI * abRadius;
  const abProgress = hud
    ? hud.abilityActiveRatio > 0
      ? hud.abilityActiveRatio
      : 1 - hud.abilityCooldownRatio
    : 1;

  return (
    <div className="relative w-dvw h-dvh overflow-hidden bg-ink text-paper select-none">
      {/* Edge-to-edge 2.5D Isometric Stealth Canvas */}
      <canvas ref={canvasRef} className="game-canvas absolute inset-0 w-full h-full" />

      {/* Live Toast Banner */}
      {toast && (
        <div
          key={toast.id}
          className="animate-toast-drop fixed top-16 left-1/2 z-50 pointer-events-none chip px-4 py-2 rounded-md flex items-center gap-2.5 max-w-[90vw]"
        >
          <Sparkles className="size-4 text-sand shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm text-paper truncate">
              {toast.text}
            </div>
            {toast.sub && (
              <div className="text-xs text-muted truncate">{toast.sub}</div>
            )}
          </div>
        </div>
      )}

      {/* ==================== START SCREEN OVERLAY ==================== */}
      {screen === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between menu-veil">
          <header className="pointer-events-auto safe-top px-4 flex items-center justify-between gap-3">
            <p className="font-display text-base text-paper">Field office</p>
            <div className="flex items-center gap-2">
              <div className="chip flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm font-semibold tabular-nums">
                <Coins className="size-4 text-sand" />
                {save.coins.toLocaleString()}
              </div>
              <div className="chip flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm font-semibold tabular-nums">
                <Gem className="size-4 text-olive" />
                {save.gems.toLocaleString()}
              </div>
              <button
                onClick={toggleAllAudioQuick}
                aria-label="Toggle sound"
                className="btn-press chip size-10 rounded-md flex items-center justify-center"
              >
                {audioOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4 text-muted" />}
              </button>
            </div>
          </header>

          <div className="px-6 text-center pointer-events-none">
            <p className="text-xs font-semibold uppercase tracking-widest text-sand">Tactical infiltration</p>
            <h1 className="font-display text-5xl sm:text-7xl text-paper leading-[0.9] mt-2">
              Shadow
              <span className="block text-sand">Hunter</span>
            </h1>
            <p className="mt-3 text-sm text-muted max-w-xs mx-auto leading-relaxed">
              Stay in the margins. Strike only when the patrol turns away.
            </p>
          </div>

          <footer className="pointer-events-auto safe-bottom px-4 w-full max-w-md mx-auto flex flex-col gap-3">
            <button
              onClick={() => {
                sound.playClick();
                setModal('characters');
              }}
              className="btn-press chip self-center px-3 py-1.5 rounded-md flex items-center gap-2 text-sm"
            >
              <span className="size-2 rounded-full bg-sand" />
              <span className="font-display text-paper">{activeChar.name}</span>
              <span className="text-muted">{activeChar.abilityName}</span>
            </button>

            <div className="flex items-stretch gap-2">
              <button
                onClick={() => {
                  sound.playClick();
                  if (!save.tutorialCompleted && save.highestUnlockedLevel === 1) {
                    handlePlayLevel(0, false);
                  } else {
                    handlePlayLevel(save.highestUnlockedLevel, false);
                  }
                }}
                className="btn-play flex-1 py-3.5 px-5 rounded-md flex items-center justify-center gap-2 font-display text-xl"
              >
                <Play className="size-5 fill-current" />
                {!save.tutorialCompleted && save.highestUnlockedLevel === 1
                  ? 'Begin trial'
                  : `Continue ${String(nextCampaignLevel.id).padStart(2, '0')}`}
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  if (!save.tutorialCompleted && save.highestUnlockedLevel === 1) {
                    handlePlayLevel(1, false);
                  } else {
                    handlePlayEndless(1);
                  }
                }}
                className="btn-quiet btn-press min-w-20 px-3 rounded-md flex flex-col items-center justify-center gap-0.5"
              >
                {!save.tutorialCompleted && save.highestUnlockedLevel === 1 ? (
                  <>
                    <GraduationCap className="size-4 text-sand" />
                    <span className="text-xs font-semibold">Op 01</span>
                  </>
                ) : (
                  <>
                    <InfinityIcon className="size-4 text-sand" />
                    <span className="text-xs font-semibold">Endless</span>
                  </>
                )}
              </button>
            </div>

            <nav className="grid grid-cols-4 gap-2">
              {[
                { key: 'levels' as MenuModal, label: 'Ops', icon: <LayoutGrid className="size-4" />, badge: 0 },
                { key: 'characters' as MenuModal, label: 'Unit', icon: <Users className="size-4" />, badge: 0 },
                { key: 'chests' as MenuModal, label: 'Stores', icon: <Package className="size-4" />, badge: save.freeChests },
                { key: 'achievements' as MenuModal, label: 'Marks', icon: <Award className="size-4" />, badge: claimableAwards },
              ].map((item) => (
                <button
                  key={item.key}
                  onClick={() => {
                    sound.playClick();
                    setModal(item.key);
                  }}
                  className="btn-press chip relative py-2.5 rounded-md flex flex-col items-center gap-1"
                >
                  {item.icon}
                  <span className="text-xs font-semibold">{item.label}</span>
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-1 min-w-5 h-5 px-1 rounded-full bg-sand text-ink text-xs font-semibold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="flex justify-center gap-4 pb-1">
              <button
                onClick={() => {
                  sound.playClick();
                  setModal('scores');
                }}
                className="btn-press text-sm text-muted flex items-center gap-1.5"
              >
                <Trophy className="size-3.5" /> Records
              </button>
              <button
                onClick={() => {
                  sound.playClick();
                  setModal('daily');
                }}
                className="btn-press text-sm text-muted flex items-center gap-1.5"
              >
                <Gift className="size-3.5" /> Rations
                {dailyReady && <span className="size-1.5 rounded-full bg-sand" />}
              </button>
            </div>
            <p className="text-center text-[10px] tracking-wide text-muted/70 pb-2">
              Developed by Rajvxr
            </p>
          </footer>
        </div>
      )}

{/* ==================== ACTIVE GAMEPLAY HUD ==================== */}
      {(screen === 'playing' || screen === 'paused') && hud && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
          <div className="safe-top px-3 flex flex-col items-center gap-2">
            <div className="w-full max-w-5xl flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1.5 items-start">
                <div className="chip px-2.5 py-1.5 rounded-md flex items-center gap-1">
                  {Array.from({ length: hud.maxHp }).map((_, i) => {
                    const filled = i < hud.hp;
                    const critical = hud.hp === 1 && filled;
                    return (
                      <Heart
                        key={i}
                        className={`size-4 ${
                          filled
                            ? critical
                              ? 'fill-danger text-danger'
                              : 'fill-sand text-sand'
                            : 'text-line'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center gap-1">
                  {hud.hidden && (
                    <span className="chip px-2 py-0.5 rounded-md text-xs font-semibold uppercase text-olive flex items-center gap-1">
                      <EyeOff className="size-3" /> Hidden
                    </span>
                  )}
                  {hud.alertLevel === 'alert' && (
                    <span className="chip px-2 py-0.5 rounded-md text-xs font-semibold uppercase text-danger">
                      Alert
                    </span>
                  )}
                  {hud.keycards > 0 && (
                    <span className="chip px-2 py-0.5 rounded-md text-xs font-semibold text-sand flex items-center gap-1">
                      <KeyRound className="size-3" /> {hud.keycards}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 min-w-0">
                <div className="chip px-3 py-1.5 rounded-md flex items-center gap-2">
                  <Crosshair className="size-3.5 text-sand shrink-0" />
                  <span className="font-display text-sm text-paper truncate max-w-36 sm:max-w-none">
                    {hud.objectiveText}
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-sand">
                    {hud.objectiveProgress}
                  </span>
                </div>
                {hud.combo >= 2 && (
                  <div className="chip px-3 py-1 rounded-md flex flex-col items-center min-w-24">
                    <span className="flex items-center gap-1 font-display text-xs text-sand">
                      <Flame className="size-3.5" /> x{hud.combo}
                    </span>
                    <div className="w-full h-1 rounded-full bg-stone-2 mt-1 overflow-hidden">
                      <div className="h-full bg-sand" style={{ width: `${hud.comboTimerRatio * 100}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <div className="hidden sm:flex chip px-3 py-1.5 rounded-md flex-col items-end leading-none">
                  <span className="text-xs font-semibold uppercase tracking-widest text-muted">Score</span>
                  <span className="font-display text-sm text-paper tabular-nums mt-0.5">
                    {hud.score.toLocaleString()}
                  </span>
                </div>
                <button
                  onClick={() => {
                    sound.playClick();
                    handleRestart();
                  }}
                  aria-label="Restart level"
                  className="btn-press chip size-10 rounded-md flex items-center justify-center"
                >
                  <RotateCcw className="size-4" />
                </button>
                <button
                  onClick={() => {
                    sound.playClick();
                    handleTogglePause();
                  }}
                  aria-label="Pause game"
                  className="btn-press chip size-10 rounded-md flex items-center justify-center"
                >
                  <Pause className="size-4" />
                </button>
              </div>
            </div>

            {(hud.alertLevel !== 'calm' || hud.maxDetectRatio > 0.04) && (
              <div
                className={`chip w-full max-w-xs px-3 py-1.5 rounded-md flex items-center gap-2 ${hud.alertLevel === 'alert' ? 'border border-danger/70' : 'border border-sand/40'}`}
                role="status"
                aria-live="polite"
              >
                <span className={`text-[10px] font-black tracking-widest shrink-0 ${hud.alertLevel === 'alert' ? 'text-danger' : 'text-sand'}`}>
                  {hud.alertLevel === 'alert' ? 'DETECTED' : 'SUSPICIOUS'}
                </span>
                <div className="h-1.5 flex-1 rounded-full bg-stone-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-150 ${hud.alertLevel === 'alert' ? 'bg-danger' : 'bg-sand'}`}
                    style={{ width: `${Math.max(0, Math.min(1, hud.maxDetectRatio)) * 100}%` }}
                  />
                </div>
                <span className="text-[10px] tabular-nums text-muted">{Math.round(Math.max(0, Math.min(1, hud.maxDetectRatio)) * 100)}%</span>
              </div>
            )}

            {hud.isTutorial && hud.tutorialHint && (
              <div className="chip px-4 py-2 rounded-md flex flex-col items-center gap-1.5 max-w-sm text-center">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 rounded-full ${
                        step === hud.tutorialStep
                          ? 'w-5 bg-sand'
                          : step < hud.tutorialStep
                            ? 'w-2 bg-olive'
                            : 'w-2 bg-line'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-medium text-paper">{hud.tutorialHint}</span>
              </div>
            )}
          </div>

          <div className="safe-bottom px-3 sm:px-4 flex items-end justify-between gap-2 w-full max-w-5xl mx-auto">
            <div className="flex flex-col gap-1 items-start min-w-0">
              <div className="chip px-3 py-1.5 rounded-md flex items-center gap-3 text-sm font-semibold tabular-nums">
                <span className="sm:hidden font-display">{hud.score.toLocaleString()}</span>
                <span className="flex items-center gap-1 text-sand">
                  <Coins className="size-3.5" /> {hud.runCoins}
                </span>
                {hud.runGems > 0 && (
                  <span className="flex items-center gap-1 text-olive">
                    <Gem className="size-3.5" /> {hud.runGems}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted pl-1 flex items-center gap-1.5">
                <Shield className="size-3" />
                <span>{hud.levelName}</span>
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
              {hud.alertLevel === 'alert' && (
                <div className="flex items-center gap-1 sm:gap-1.5 animate-modal-in">
                <button
                  onClick={() => engineRef.current?.lightAttack()}
                  disabled={!hud.lightAttackReady}
                  aria-label="Light attack"
                  className={`btn-press size-10 sm:size-11 rounded-md flex flex-col items-center justify-center border text-[9px] font-bold tracking-wide ${hud.lightAttackReady ? 'chip border-line text-paper' : 'chip text-muted opacity-60'}`}
                >
                  <span className="text-base leading-none">⚔</span>
                  <span>LIGHT</span>
                </button>
                <button
                  onClick={() => engineRef.current?.heavyAttack()}
                  disabled={!hud.heavyAttackReady}
                  aria-label="Heavy attack"
                  className={`btn-press size-10 sm:size-11 rounded-md flex flex-col items-center justify-center border text-[9px] font-bold tracking-wide ${hud.heavyAttackReady ? 'btn-play' : 'chip text-muted opacity-60'}`}
                >
                  <span className="text-base leading-none">✦</span>
                  <span>{hud.heavyAttackReady ? 'HEAVY' : hud.heavyAttackCooldownSec.toFixed(1)}</span>
                </button>
                <button
                  onClick={() => engineRef.current?.triggerDodge()}
                  disabled={!hud.dodgeReady}
                  aria-label="Dodge"
                  className={`btn-press size-10 sm:size-11 rounded-md flex flex-col items-center justify-center border text-[9px] font-bold tracking-wide ${hud.dodgeReady ? 'chip border-line text-paper' : 'chip text-muted opacity-60'}`}
                >
                  <span className="text-base leading-none">➜</span>
                  <span>{hud.dodgeReady ? 'DODGE' : hud.dodgeCooldownSec.toFixed(1)}</span>
                </button>
                  </div>
              )}
              <button
                onClick={() => engineRef.current?.triggerAbility()}
                disabled={!hud.abilityReady}
                aria-label={`Activate ${hud.abilityName}`}
              className={`pointer-events-auto btn-press relative size-16 rounded-md flex flex-col items-center justify-center ${
                hud.abilityReady ? 'btn-play' : 'chip text-muted'
              }`}
            >
              <svg className="absolute inset-1 size-[calc(100%-0.5rem)] -rotate-90" viewBox="0 0 72 72">
                <circle cx="36" cy="36" r={abRadius} fill="none" stroke="rgba(28,25,22,0.35)" strokeWidth="4" />
                <circle
                  cx="36"
                  cy="36"
                  r={abRadius}
                  fill="none"
                  stroke={hud.abilityActiveRatio > 0 ? '#e6d3b0' : '#1c1916'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={abCirc}
                  strokeDashoffset={abCirc * (1 - Math.max(0, Math.min(1, abProgress)))}
                />
              </svg>
              {hud.abilityReady ? (
                <>
                  <Zap className="size-5 text-ink" />
                  <span className="text-[11px] font-semibold uppercase text-ink leading-none max-w-14 truncate">
                    {hud.abilityName.split(' ')[1] ?? hud.abilityName}
                  </span>
                </>
              ) : (
                <span className="font-display text-lg tabular-nums">
                  {hud.abilityCooldownSec.toFixed(1)}
                </span>
              )}
              </button>
            </div>
          </div>
        </div>
      )}

{/* ==================== MENU MODALS ==================== */}
      {devMode && (
        <>
          <button
            type="button"
            onClick={() => setDevPanelOpen((open) => !open)}
            className="fixed z-[60] top-3 right-3 rounded-md border border-amber-300/60 bg-slate-950/95 px-3 py-2 text-[11px] font-black tracking-widest text-amber-200 shadow-xl pointer-events-auto"
            aria-label="Toggle developer console"
          >
            DEV · F2
          </button>
          {devPanelOpen && (
            <section className="fixed z-[59] top-14 right-3 w-[min(340px,calc(100vw-24px))] max-h-[75dvh] overflow-y-auto rounded-lg border border-amber-300/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl pointer-events-auto">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-[10px] font-black tracking-[0.22em] text-amber-300">DEVELOPER TOOLS</p>
                  <h2 className="font-display text-xl">Mission Control</h2>
                </div>
                <button type="button" onClick={() => setDevPanelOpen(false)} className="rounded border border-slate-700 px-2 py-1 text-xs">Close</button>
              </div>
              <label className="block text-xs text-slate-300 mb-1" htmlFor="dev-level-select">Launch any campaign mission</label>
              <select
                id="dev-level-select"
                value={devLevelId}
                onChange={(event) => setDevLevelId(Number(event.target.value))}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm mb-2"
              >
                {CAMPAIGN_LEVELS.map((level) => (
                  <option key={level.id} value={level.id}>Mission {String(level.id).padStart(2, '0')} · {level.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => { sound.playClick(); handlePlayLevel(devLevelId, false); setDevPanelOpen(false); }}
                className="w-full rounded-md bg-amber-300 px-3 py-2.5 text-sm font-black text-slate-950 mb-3"
              >
                Launch selected mission
              </button>
              <button
                type="button"
                onClick={() => setDevGodMode((enabled) => !enabled)}
                className={`w-full rounded-md border px-3 py-2.5 text-sm font-bold mb-2 ${devGodMode ? 'border-emerald-400 bg-emerald-950 text-emerald-200' : 'border-slate-700 bg-slate-900 text-slate-200'}`}
              >
                {devGodMode ? '✓ Invincibility enabled' : 'Enable invincibility'}
              </button>
              <button
                type="button"
                onClick={handleDeveloperUnlockAll}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm font-bold"
              >
                Unlock all missions, operatives & upgrades
              </button>
              <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
                Developer mode is enabled by the ?dev=1 URL parameter. F2 toggles this panel. Unlocks modify this browser's local save.
              </p>
            </section>
          )}
        </>
      )}

      {screen === 'menu' && modal === 'levels' && (
        <LevelsModal
          save={save}
          onClose={() => setModal(null)}
          onPlayLevel={handlePlayLevel}
          onPlayEndless={() => handlePlayEndless(1)}
        />
      )}
      {screen === 'menu' && modal === 'characters' && (
        <CharactersModal
          save={save}
          onClose={() => setModal(null)}
          onSelect={handleSelectCharacter}
          onUnlock={handleUnlockCharacter}
          onUpgrade={handleUpgradeCharacter}
        />
      )}
      {screen === 'menu' && modal === 'chests' && (
        <ChestsModal
          save={save}
          onClose={() => setModal(null)}
          onOpenChest={handleOpenChest}
        />
      )}
      {screen === 'menu' && modal === 'daily' && (
        <DailyModal
          save={save}
          onClose={() => setModal(null)}
          onClaim={handleClaimDaily}
        />
      )}
      {screen === 'menu' && modal === 'achievements' && (
        <AchievementsModal
          save={save}
          onClose={() => setModal(null)}
          onClaim={handleClaimAchievement}
        />
      )}
      {screen === 'menu' && modal === 'scores' && (
        <HighScoresModal save={save} onClose={() => setModal(null)} />
      )}

      {/* ==================== PAUSE & RESULT MODALS ==================== */}
      {screen === 'paused' && hud && (
        <PauseModal
          levelName={hud.levelName}
          musicEnabled={save.musicEnabled}
          sfxEnabled={save.sfxEnabled}
          onToggleMusic={toggleMusic}
          onToggleSfx={toggleSfx}
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onMenu={() => handleReturnMenu(null)}
        />
      )}
      {(screen === 'victory' || screen === 'defeat') && result && (
        <ResultModal
          result={result}
          onNext={handleNext}
          onRetry={handleRestart}
          onRemix={handleRemixCurrent}
          onHunters={() => handleReturnMenu('characters')}
          onMenu={() => handleReturnMenu(null)}
        />
      )}
    </div>
  );
}

export default ShadowHunterApp;
