import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Gem,
  Gift,
  GraduationCap,
  Heart,
  Infinity as InfinityIcon,
  Lock,
  Music,
  Package,
  Play,
  RotateCcw,
  Shield,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { sound } from '../game/audio';
import {
  ACHIEVEMENTS,
  BIOMES,
  BIOME_ORDER,
  CHARACTERS,
  CHEST_TIERS,
  ChestTierDef,
  computeCharacterStats,
  DAILY_REWARDS,
  FREE_CHEST_COOLDOWN_MS,
  getCharacterById,
  getUpgradeCost,
  MAX_UPGRADE_LEVEL,
} from '../game/data';
import { CAMPAIGN_LEVELS } from '../game/levels';
import { canClaimDaily, getTotalStars } from '../game/storage';
import { BiomeId, CharacterUpgrade, MissionResult, SaveData } from '../game/types';
import { CharacterPreview } from './CharacterPreview';

interface ShellProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onClose: () => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

const ModalShell: React.FC<ShellProps> = ({
  title,
  subtitle,
  icon,
  onClose,
  rightSlot,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusableElements = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

    (focusableElements()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialog ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === dialog ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/80 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shadow-modal-title"
        aria-describedby={subtitle ? 'shadow-modal-subtitle' : undefined}
        tabIndex={-1}
        className="panel animate-modal-in w-full max-w-2xl max-h-[88dvh] rounded-md flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="size-10 rounded-md bg-stone-2 border border-line flex items-center justify-center text-sand shrink-0"
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h2 id="shadow-modal-title" className="font-display text-2xl text-paper truncate">{title}</h2>
              {subtitle && <p id="shadow-modal-subtitle" className="text-sm text-muted truncate">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {rightSlot}
            <button
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              aria-label="Close"
              className="btn-press size-10 rounded-md bg-stone-2 border border-line flex items-center justify-center text-paper"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto thin-scroll flex-1">{children}</div>
      </div>
    </div>
  );
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/* ========================= LEVEL SELECT MODAL ========================= */
export const LevelsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onPlayLevel: (levelId: number, variant?: boolean) => void;
  onPlayEndless: () => void;
}> = ({ save, onClose, onPlayLevel, onPlayEndless }) => {
  const [filter, setFilter] = useState<'all' | BiomeId>('all');
  const totalStars = getTotalStars(save);
  const filtered =
    filter === 'all'
      ? CAMPAIGN_LEVELS
      : CAMPAIGN_LEVELS.filter((l) => l.biome === filter);

  return (
    <ModalShell
      title="SECTORS"
      subtitle="Campaign Operations & Procedural Mazes"
      icon={<Play className="w-5 h-5 fill-current" />}
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-bold">
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span>{totalStars}/36</span>
        </div>
      }
    >
      {/* Special launch cards: Tutorial + Procedural Endless */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
        <button
          onClick={() => {
            sound.playClick();
            onPlayLevel(0, false);
          }}
          className="btn-press flex items-center justify-between gap-3 p-3.5 rounded-md bg-stone-2 border border-line hover:border-line text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-stone-2 flex items-center justify-center text-sand">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-sm text-paper tracking-wide">
                SHADOW TRIAL
              </div>
              <div className="text-[11px] text-sand/75">
                {save.tutorialCompleted ? 'Replay Guided Tutorial' : 'Playable Tutorial · +110 Coins'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-sand" />
        </button>

        <button
          onClick={() => {
            sound.playClick();
            onPlayEndless();
          }}
          className="btn-press flex items-center justify-between gap-3 p-3.5 rounded-md bg-stone-2 border border-line text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-stone-2 flex items-center justify-center text-sand">
              <InfinityIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-sm text-paper tracking-wide">
                ENDLESS MAZE
              </div>
              <div className="text-[11px] text-sand/80">
                Procedural Floors · Best F{Math.max(1, save.stats.endlessBestFloor)}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-sand" />
        </button>
      </div>

      {/* Biome filter pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-2.5 mb-2 thin-scroll">
        <button
          onClick={() => {
            sound.playClick();
            setFilter('all');
          }}
          className={`btn-press px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border ${
            filter === 'all'
              ? 'bg-stone-2 border-line text-sand'
              : 'bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200'
          }`}
        >
          All (12)
        </button>
        {BIOME_ORDER.map((b) => {
          const theme = BIOMES[b];
          return (
            <button
              key={b}
              onClick={() => {
                sound.playClick();
                setFilter(b);
              }}
              className={`btn-press px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border flex items-center gap-1.5 ${
                filter === b
                  ? 'bg-stone-2 border-line text-paper'
                  : 'bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: theme.wallTrim }}
              />
              {theme.name}
            </button>
          );
        })}
      </div>

      {/* Levels grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {filtered.map((lvl) => {
          const unlocked = lvl.id <= save.highestUnlockedLevel;
          const prog = save.levelProgress[lvl.id];
          const theme = BIOMES[lvl.biome];
          const stars = prog?.stars ?? 0;

          return (
            <div
              key={lvl.id}
              className={`relative rounded-md p-3 border flex flex-col justify-between transition ${
                unlocked
                  ? 'bg-stone-2 border-sky-400/25 hover:border-line'
                  : 'bg-slate-950/65 border-slate-800/80 opacity-60'
              }`}
            >
              <button
                disabled={!unlocked}
                onClick={() => {
                  sound.playClick();
                  onPlayLevel(lvl.id, false);
                }}
                className="text-left w-full btn-press disabled:cursor-not-allowed"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md border"
                    style={{
                      color: theme.wallTrim,
                      borderColor: `${theme.wallTrim}44`,
                      backgroundColor: `${theme.wallTrim}18`,
                    }}
                  >
                    LVL {String(lvl.id).padStart(2, '0')}
                  </span>
                  {unlocked ? (
                    <div className="flex gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= stars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </div>
                <div className="font-display font-bold text-sm text-paper leading-tight">
                  {lvl.name}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {theme.name}
                </div>
                <div className="text-[10px] text-sand/85 font-semibold mt-1.5 uppercase tracking-wide truncate">
                  {lvl.objectiveLabel}
                </div>
              </button>

              {unlocked && (
                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-semibold tabular-nums">
                    {prog ? `Best ${prog.bestScore.toLocaleString()}` : `+${lvl.rewardCoins}c`}
                  </span>
                  <button
                    onClick={() => {
                      sound.playClick();
                      onPlayLevel(lvl.id, true);
                    }}
                    title="Play procedural maze variant"
                    className="btn-press flex items-center gap-1 text-[10px] font-bold text-sand text-sand bg-stone-2 border border-line rounded-lg px-2 py-0.5"
                  >
                    <Shuffle className="w-2.5 h-2.5" />
                    Remix
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

/* ========================= CHARACTER SELECT & UPGRADES ========================= */
const DOCTRINE_PROFILES: Record<string, { role: string; strength: string; tradeoff: string }> = {
  balanced: { role: 'All-rounder', strength: 'Reliable mix of speed, health and damage.', tradeoff: 'No single stat reaches the specialist peak.' },
  duelist: { role: 'Rapid duelist', strength: 'Quick attack recovery and agile dodges.', tradeoff: 'Lower burst damage than heavy hitters.' },
  striker: { role: 'Burst striker', strength: 'Powerful heavy attacks and solid reach.', tradeoff: 'Slower attack recovery.' },
  guardian: { role: 'Defensive controller', strength: 'High durability and safer dodges.', tradeoff: 'Less mobile than evasive operatives.' },
  reaper: { role: 'Long-reach finisher', strength: 'Strong damage with extended attack reach.', tradeoff: 'Special ability takes longer to recharge.' },
  juggernaut: { role: 'Armoured bruiser', strength: 'Highest durability and heavy-hit power.', tradeoff: 'Slower movement and dodge recovery.' },
  phantom: { role: 'Stealth specialist', strength: 'Excellent speed, stealth and evasive movement.', tradeoff: 'Lowest health in the roster.' },
  ronin: { role: 'Reach specialist', strength: 'Longest melee reach for controlled engagements.', tradeoff: 'Less forgiving attack recovery.' },
  support: { role: 'Disruption support', strength: 'Balanced survivability with EMP control.', tradeoff: 'Lower burst damage than dedicated strikers.' },
  tinkerer: { role: 'Mobility engineer', strength: 'Durable kit with flexible dash movement.', tradeoff: 'Less stealth-focused than recon specialists.' },
};
export const CharactersModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onSelect: (id: string) => void;
  onUnlock: (id: string) => void;
  onUpgrade: (id: string, stat: keyof CharacterUpgrade) => void;
}> = ({ save, onClose, onSelect, onUnlock, onUpgrade }) => {
  const [viewedId, setViewedId] = useState(save.selectedCharacter);
  const char = getCharacterById(viewedId);
  const owned = save.unlockedCharacters.includes(char.id);
  const equipped = save.selectedCharacter === char.id;
  const up = save.upgrades[char.id] ?? { agility: 1, vitality: 1, stealth: 1 };
  const stats = computeCharacterStats(char, up);
  const canAfford =
    char.costType === 'free' ||
    (char.costType === 'coins' ? save.coins >= char.cost : save.gems >= char.cost);

  const statRows: {
    key: keyof CharacterUpgrade;
    label: string;
    valueText: string;
    icon: React.ReactNode;
    barColor: string;
  }[] = [
    {
      key: 'agility',
      label: 'Agility',
      valueText: `${stats.speed.toFixed(1)} spd`,
      icon: <Zap className="w-4 h-4 text-sand" />,
      barColor: 'from-sand to-sand-2',
    },
    {
      key: 'vitality',
      label: 'Vitality',
      valueText: `${stats.maxHp} shields`,
      icon: <Heart className="w-4 h-4 text-emerald-300" />,
      barColor: 'from-emerald-400 to-teal-500',
    },
    {
      key: 'stealth',
      label: 'Stealth',
      valueText: `${stats.cooldown.toFixed(1)}s cd`,
      icon: <EyeOff className="w-4 h-4 text-sand" />,
      barColor: 'from-olive to-olive-2',
    },
  ];

  return (
    <ModalShell
      title="HUNTERS"
      subtitle="Unlock Operatives & Upgrade Gear"
      icon={<Shield className="w-5 h-5" />}
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 tabular-nums">
            <Coins className="w-3.5 h-3.5" />
            {save.coins}
          </span>
          <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-olive tabular-nums">
            <Gem className="w-3.5 h-3.5" />
            {save.gems}
          </span>
        </div>
      }
    >
      {/* Roster horizontal strip */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 thin-scroll">
        {CHARACTERS.map((c) => {
          const isOwned = save.unlockedCharacters.includes(c.id);
          const isActive = c.id === viewedId;
          const isEquipped = c.id === save.selectedCharacter;
          return (
            <button
              key={c.id}
              onClick={() => {
                sound.playClick();
                setViewedId(c.id);
              }}
              className={`btn-press relative shrink-0 w-[108px] rounded-md p-2.5 border text-left transition ${
                isActive
                  ? 'bg-stone-2 border-sand'
                  : 'bg-slate-900/65 border-slate-700/60 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className="w-2.5 h-2.5 rounded-full shadow"
                  style={{
                    backgroundColor: c.accentGlow,
                    boxShadow: `0 0 8px ${c.accentGlow}`,
                  }}
                />
                {isEquipped ? (
                  <span className="text-[9px] font-semibold text-sand uppercase">Active</span>
                ) : !isOwned ? (
                  <Lock className="w-3 h-3 text-slate-500" />
                ) : (
                  <Check className="w-3 h-3 text-emerald-400" />
                )}
              </div>
              <div className="font-display font-bold text-sm text-paper tracking-wide">
                {c.name}
              </div>
              <div className="text-[10px] text-slate-400 truncate">{c.codename}</div>
            </button>
          );
        })}
      </div>

      {/* Main operative spotlight */}
      <div className="grid grid-cols-1 sm:grid-cols-[172px_1fr] gap-4 items-center">
        <div className="flex flex-col items-center justify-center rounded-md bg-slate-950/65 border border-sky-400/20 py-3 px-2 relative overflow-hidden">
          <CharacterPreview character={char} size={156} locked={!owned} />
          <div className="text-center -mt-1">
            <div className="font-display font-bold text-xl text-paper tracking-widest">
              {char.name}
            </div>
            <div
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: char.accentGlow }}
            >
              {char.codename}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {/* Special ability showcase */}
          <div
            className="rounded-md p-3 border bg-slate-900/80"
            style={{ borderColor: `${char.accentGlow}44` }}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-paper">
                <Sparkles className="w-3.5 h-3.5" style={{ color: char.accentGlow }} />
                {char.abilityName}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                {stats.cooldown.toFixed(1)}s cooldown
              </span>
            </div>
            <p className="text-xs text-slate-300/90 leading-relaxed">{char.abilityDesc}</p>
          </div>

          {/* Operative-specific combat identity */}
          <div className="rounded-md p-3 border border-amber-300/20 bg-amber-950/20">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-100">Combat doctrine</span>
              <span className="text-[10px] font-bold uppercase tracking-wide text-amber-300">{char.combatStyle}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Light strike: {char.lightDamage} damage · Heavy strike: {char.heavyDamage} damage
              <br />Dodge speed: {char.dodgeSpeed.toFixed(1)} · Recovery: {char.dodgeCooldown.toFixed(2)}s
            </p>
          </div>

          {/* Clear strengths and trade-offs make each operative easier to compare */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md border border-emerald-400/20 bg-emerald-950/20 p-2.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-emerald-300 mb-1">Strength</p>
              <p className="text-[11px] leading-relaxed text-slate-200">{DOCTRINE_PROFILES[char.combatStyle]?.strength}</p>
            </div>
            <div className="rounded-md border border-amber-400/20 bg-amber-950/20 p-2.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-amber-300 mb-1">Trade-off</p>
              <p className="text-[11px] leading-relaxed text-slate-200">{DOCTRINE_PROFILES[char.combatStyle]?.tradeoff}</p>
            </div>
          </div>

          {/* Stat upgrade cards */}
          <div className="space-y-2">
            {statRows.map((row) => {
              const lvl = up[row.key];
              const isMax = lvl >= MAX_UPGRADE_LEVEL;
              const cost = getUpgradeCost(lvl);
              const affordable = save.coins >= cost;
              return (
                <div
                  key={row.key}
                  className="flex items-center gap-2.5 rounded-xl bg-slate-900/70 border border-slate-700/60 px-3 py-2"
                >
                  <div className="shrink-0">{row.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-200">
                        {row.label} <span className="text-slate-400">Lv.{lvl}</span>
                      </span>
                      <span className="text-[11px] text-slate-300 tabular-nums">
                        {row.valueText}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div
                          key={n}
                          className={`h-1.5 rounded-full ${
                            n <= lvl
                              ? `bg-gradient-to-r ${row.barColor}`
                              : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    disabled={!owned || isMax || !affordable}
                    onClick={() => onUpgrade(char.id, row.key)}
                    className={`btn-press shrink-0 min-w-[72px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1 ${
                      !owned
                        ? 'bg-slate-800/50 border-slate-700/40 text-slate-600 cursor-not-allowed'
                        : isMax
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 cursor-default'
                          : affordable
                            ? 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/55 text-amber-200'
                            : 'bg-slate-800/60 border-slate-700/50 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? (
                      'MAX'
                    ) : (
                      <>
                        <Coins className="w-3 h-3" />
                        {cost}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Primary equip / unlock button */}
      <div className="mt-4 pt-3 border-t border-slate-800/80">
        {owned ? (
          <button
            disabled={equipped}
            onClick={() => {
              sound.playClick();
              onSelect(char.id);
            }}
            className={`w-full py-3 rounded-md font-display font-bold text-base tracking-widest uppercase flex items-center justify-center gap-2 ${
              equipped
                ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 cursor-default'
                : 'btn-primary-neon text-paper'
            }`}
          >
            {equipped ? (
              <>
                <Check className="w-5 h-5" /> EQUIPPED
              </>
            ) : (
              `DEPLOY ${char.name}`
            )}
          </button>
        ) : (
          <button
            disabled={!canAfford}
            onClick={() => onUnlock(char.id)}
            className={`w-full py-3 rounded-md font-display font-bold text-base tracking-widest uppercase flex items-center justify-center gap-2 ${
              canAfford
                ? 'btn-primary-neon text-paper'
                : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            UNLOCK FOR{' '}
            {char.costType === 'coins' ? (
              <span className="inline-flex items-center gap-1 text-amber-200">
                <Coins className="w-4 h-4" />
                {char.cost}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-olive">
                <Gem className="w-4 h-4" />
                {char.cost}
              </span>
            )}
          </button>
        )}
      </div>
    </ModalShell>
  );
};

/* ========================= TREASURE CHESTS MODAL ========================= */
export interface ChestOutcome {
  tierName: string;
  coins: number;
  gems: number;
  unlockedCharId: string | null;
}

export const ChestsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onOpenChest: (tier: ChestTierDef) => ChestOutcome | null;
}> = ({ save, onClose, onOpenChest }) => {
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ChestOutcome | null>(null);
  const [now, setNow] = useState(Date.now());
  const openTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(id);
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    };
  }, []);

  const remainingMs = Math.max(0, FREE_CHEST_COOLDOWN_MS - (now - save.lastFreeChestTime));
  const refillText = formatTime(Math.ceil(remainingMs / 1000));

  const handleOpen = (tier: ChestTierDef) => {
    if (shakingId) return;
    const canOpen =
      tier.costType === 'free'
        ? save.freeChests > 0
        : tier.costType === 'coins'
          ? save.coins >= tier.cost
          : save.gems >= tier.cost;
    if (!canOpen) return;

    sound.unlock();
    sound.playChestShake();
    setShakingId(tier.id);
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      const res = onOpenChest(tier);
      setShakingId(null);
      if (res) {
        sound.playReward();
        setOutcome(res);
      }
    }, 640);
  };

  return (
    <ModalShell
      title="VAULT CHESTS"
      subtitle="Crack Supply Crates for Coins, Gems & Hunters"
      icon={<Package className="w-5 h-5" />}
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 tabular-nums">
            <Coins className="w-3.5 h-3.5" />
            {save.coins}
          </span>
          <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-olive tabular-nums">
            <Gem className="w-3.5 h-3.5" />
            {save.gems}
          </span>
        </div>
      }
    >
      {outcome ? (
        <div className="animate-modal-in flex flex-col items-center text-center py-4 px-2">
          <div className="text-xs font-semibold uppercase tracking-[0.22em] text-sand mb-1">
            {outcome.tierName} Opened
          </div>
          <h3 className="font-display text-3xl font-bold text-paper  mb-4">
            LOOT ACQUIRED!
          </h3>

          {outcome.unlockedCharId && (
            <div className="mb-4 flex flex-col items-center p-3 rounded-md bg-stone-2 border border-line">
              <CharacterPreview character={getCharacterById(outcome.unlockedCharId)} size={124} />
              <div className="text-xs font-semibold text-sand uppercase tracking-widest">
                NEW HUNTER: {getCharacterById(outcome.unlockedCharId).name}!
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="flex items-center gap-2 px-5 py-3 rounded-md bg-amber-500/15 border border-amber-400/45">
              <Coins className="w-6 h-6 text-amber-300" />
              <span className="font-display text-2xl font-bold text-amber-200 tabular-nums">
                +{outcome.coins}
              </span>
            </div>
            <div className="flex items-center gap-2 px-5 py-3 rounded-md bg-sky-500/15 border border-sky-400/45">
              <Gem className="w-6 h-6 text-olive" />
              <span className="font-display text-2xl font-bold text-olive tabular-nums">
                +{outcome.gems}
              </span>
            </div>
          </div>

          <button
            onClick={() => {
              sound.playClick();
              setOutcome(null);
            }}
            className="btn-primary-neon px-10 py-3 rounded-md font-display font-bold text-paper tracking-widest uppercase"
          >
            COLLECT
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CHEST_TIERS.map((tier) => {
            const isFree = tier.costType === 'free';
            const canOpen = isFree
              ? save.freeChests > 0
              : tier.costType === 'coins'
                ? save.coins >= tier.cost
                : save.gems >= tier.cost;
            const isShaking = shakingId === tier.id;

            return (
              <div
                key={tier.id}
                className="rounded-md p-4 bg-slate-900/80 border flex flex-col items-center text-center justify-between"
                style={{
                  borderColor: `${tier.accent}48`,
                  boxShadow: canOpen ? `0 0 24px ${tier.glow}` : undefined,
                }}
              >
                <div className="w-full flex justify-between items-center text-[10px] font-bold mb-2">
                  <span style={{ color: tier.accent }} className="uppercase tracking-wide">
                    {Math.round(tier.skinChance * 100)}% Skin
                  </span>
                  {isFree && (
                    <span className="px-2 py-0.5 rounded-full bg-stone-2 text-sand">
                      {save.freeChests} Ready
                    </span>
                  )}
                </div>

                {/* Stylized isometric chest SVG */}
                <div
                  className={`my-2 w-20 h-20 rounded-md flex items-center justify-center relative ${
                    isShaking ? 'animate-chest-shake' : ''
                  }`}
                  style={{
                    background: `radial-gradient(circle, ${tier.glow} 0%, transparent 72%)`,
                  }}
                >
                  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-lg">
                    <polygon points="40,14 68,28 40,42 12,28" fill={tier.accent} fillOpacity="0.88" />
                    <polygon points="12,28 40,42 40,66 12,52" fill="#1e293b" stroke={tier.accent} strokeWidth="2.2" />
                    <polygon points="68,28 40,42 40,66 68,52" fill="#0f172a" stroke={tier.accent} strokeWidth="2.2" />
                    <line x1="26" y1="21" x2="54" y2="35" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2.2" />
                    <rect x="35" y="38" width="10" height="10" rx="2" fill="#ffffff" stroke={tier.accent} strokeWidth="2" />
                  </svg>
                </div>

                <div className="font-display font-bold text-lg text-paper tracking-wide">
                  {tier.name}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 mb-2.5 leading-snug">
                  {tier.subtitle}
                </p>

                <div className="flex items-center gap-2.5 text-[11px] font-bold text-slate-300 mb-3 tabular-nums">
                  <span className="flex items-center gap-1 text-amber-300">
                    <Coins className="w-3.5 h-3.5" />
                    {tier.coinsRange[0]}-{tier.coinsRange[1]}
                  </span>
                  <span className="flex items-center gap-1 text-olive">
                    <Gem className="w-3.5 h-3.5" />
                    {tier.gemsRange[0]}-{tier.gemsRange[1]}
                  </span>
                </div>

                <button
                  disabled={!canOpen || Boolean(shakingId)}
                  onClick={() => handleOpen(tier)}
                  className={`btn-press w-full py-2.5 rounded-xl font-display font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-1.5 ${
                    canOpen
                      ? 'btn-primary-neon text-paper'
                      : 'bg-slate-800/80 border border-slate-700 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isFree ? (
                    save.freeChests > 0 ? (
                      'OPEN FREE'
                    ) : (
                      `REFILL ${refillText}`
                    )
                  ) : tier.costType === 'coins' ? (
                    <>
                      <Coins className="w-4 h-4 text-amber-200" /> {tier.cost}
                    </>
                  ) : (
                    <>
                      <Gem className="w-4 h-4 text-olive" /> {tier.cost}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
};

/* ========================= DAILY REWARDS MODAL ========================= */
export const DailyModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onClaim: () => void;
}> = ({ save, onClose, onClaim }) => {
  const claimable = canClaimDaily(save);
  const currentIdx = save.dailyStreak % DAILY_REWARDS.length;

  return (
    <ModalShell
      title="DAILY DROPS"
      subtitle="Return daily for escalating shadow stipends"
      icon={<Gift className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 mb-4">
        {DAILY_REWARDS.map((r, i) => {
          const past = i < currentIdx;
          const isToday = i === currentIdx && claimable;
          const isDay7 = r.day === 7;
          return (
            <div
              key={r.day}
              className={`rounded-md p-3 border flex flex-col items-center text-center relative ${
                isDay7 ? 'col-span-3 sm:col-span-2 bg-stone-2' : 'bg-stone-2'
              } ${
                isToday
                  ? 'border-sand'
                  : past
                    ? 'border-emerald-400/35 opacity-70'
                    : 'border-slate-700/70'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5">
                DAY {r.day}
              </div>
              {past ? (
                <div className="w-8 h-8 rounded-full bg-emerald-500/25 flex items-center justify-center text-emerald-300 my-1">
                  <Check className="w-4 h-4" />
                </div>
              ) : (
                <div className="space-y-1 my-0.5 text-xs font-semibold tabular-nums">
                  <div className="flex items-center justify-center gap-1 text-amber-300">
                    <Coins className="w-3.5 h-3.5" /> +{r.coins}
                  </div>
                  <div className="flex items-center justify-center gap-1 text-olive">
                    <Gem className="w-3.5 h-3.5" /> +{r.gems}
                  </div>
                  {r.freeChests && (
                    <div className="flex items-center justify-center gap-1 text-sand text-[10px]">
                      <Package className="w-3 h-3" /> +{r.freeChests} Crate
                    </div>
                  )}
                </div>
              )}
              <div className="text-[10px] text-slate-400 mt-1">{r.label}</div>
            </div>
          );
        })}
      </div>

      <button
        disabled={!claimable}
        onClick={onClaim}
        className={`w-full py-3.5 rounded-md font-display font-bold text-base tracking-widest uppercase ${
          claimable
            ? 'btn-primary-neon text-paper'
            : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
        }`}
      >
        {claimable ? `CLAIM DAY ${currentIdx + 1} DROP` : 'CLAIMED — RETURN TOMORROW'}
      </button>
    </ModalShell>
  );
};

/* ========================= ACHIEVEMENTS MODAL ========================= */
export const AchievementsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onClaim: (id: string) => void;
}> = ({ save, onClose, onClaim }) => {
  const sorted = [...ACHIEVEMENTS].sort((a, b) => {
    const aClaimed = save.claimedAchievements.includes(a.id) ? 1 : 0;
    const bClaimed = save.claimedAchievements.includes(b.id) ? 1 : 0;
    const aReady = !aClaimed && save.stats[a.statKey] >= a.target ? 1 : 0;
    const bReady = !bClaimed && save.stats[b.statKey] >= b.target ? 1 : 0;
    if (aReady !== bReady) return bReady - aReady;
    return aClaimed - bClaimed;
  });

  return (
    <ModalShell
      title="AWARDS"
      subtitle={`${save.claimedAchievements.length} / ${ACHIEVEMENTS.length} Milestones Claimed`}
      icon={<Award className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-2.5">
        {sorted.map((a) => {
          const val = Math.min(a.target, save.stats[a.statKey]);
          const pct = Math.min(100, (val / a.target) * 100);
          const claimed = save.claimedAchievements.includes(a.id);
          const ready = !claimed && val >= a.target;

          return (
            <div
              key={a.id}
              className={`rounded-md p-3.5 border flex items-center justify-between gap-3 ${
                ready
                  ? 'bg-stone-2 border-line'
                  : claimed
                    ? 'bg-slate-900/45 border-emerald-500/25 opacity-70'
                    : 'bg-stone-2 border-slate-700/60'
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-sm text-paper tracking-wide">
                    {a.title}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                    {val}/{a.target}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{a.description}</p>
                <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sand to-sand-2 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              <div className="shrink-0">
                {claimed ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" /> Done
                  </span>
                ) : ready ? (
                  <button
                    onClick={() => onClaim(a.id)}
                    className="btn-primary-neon px-3.5 py-2 rounded-xl text-xs font-semibold text-paper tracking-wide uppercase"
                  >
                    Claim
                  </button>
                ) : (
                  <div className="text-right text-[11px] font-bold space-y-0.5 tabular-nums">
                    <div className="flex items-center justify-end gap-1 text-amber-300">
                      <Coins className="w-3 h-3" /> {a.rewardCoins}
                    </div>
                    <div className="flex items-center justify-end gap-1 text-olive">
                      <Gem className="w-3 h-3" /> {a.rewardGems}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

/* ========================= HIGH SCORES MODAL ========================= */
export const HighScoresModal: React.FC<{
  save: SaveData;
  onClose: () => void;
}> = ({ save, onClose }) => (
  <ModalShell
    title="HIGH SCORES"
    subtitle="Top 10 Local Tactical Runs"
    icon={<Trophy className="w-5 h-5" />}
    onClose={onClose}
  >
    {save.highScores.length === 0 ? (
      <div className="py-12 text-center text-slate-400">
        <Trophy className="w-10 h-10 mx-auto mb-3 text-slate-600" />
        <p className="font-display font-bold text-base text-slate-300 tracking-wide">
          NO RECORDS YET
        </p>
        <p className="text-xs mt-1">
          Complete a sector to post your stealth score & combo streak.
        </p>
      </div>
    ) : (
      <div className="space-y-2">
        {save.highScores.map((entry, idx) => {
          const ch = getCharacterById(entry.characterId);
          return (
            <div
              key={entry.id}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border ${
                idx === 0
                  ? 'bg-stone-2 border-sand'
                  : 'bg-stone-2 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center font-display font-bold text-sm shrink-0 ${
                    idx === 0
                      ? 'bg-amber-400/25 text-amber-300'
                      : idx === 1
                        ? 'bg-slate-300/20 text-slate-200'
                        : idx === 2
                          ? 'bg-orange-400/20 text-orange-300'
                          : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: ch.accentGlow }}
                    />
                    <span className="font-display font-bold text-sm text-paper truncate">
                      {entry.levelLabel}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                      · {ch.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                    <span className="flex gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-2.5 h-2.5 ${
                            s <= entry.stars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </span>
                    {entry.ghost && (
                      <span className="text-sand font-bold flex items-center gap-0.5">
                        <EyeOff className="w-2.5 h-2.5" /> Ghost
                      </span>
                    )}
                    {entry.maxCombo >= 2 && (
                      <span className="text-sand font-bold flex items-center gap-0.5">
                        <Flame className="w-2.5 h-2.5" /> x{entry.maxCombo}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="font-display font-bold text-lg text-sand tabular-nums shrink-0">
                {entry.score.toLocaleString()}
              </div>
            </div>
          );
        })}
      </div>
    )}
  </ModalShell>
);

/* ========================= PAUSE OVERLAY ========================= */
export const PauseModal: React.FC<{
  levelName: string;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
}> = ({
  levelName,
  musicEnabled,
  sfxEnabled,
  onToggleMusic,
  onToggleSfx,
  onResume,
  onRestart,
  onMenu,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/80 p-4">
    <div className="panel animate-modal-in w-full max-w-sm rounded-md p-6 text-center">
      <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-sand">
        {levelName}
      </div>
      <h2 className="font-display text-3xl font-bold text-paper tracking-widest mt-1 mb-5">
        PAUSED
      </h2>

      <div className="grid grid-cols-2 gap-2.5 mb-5">
        <button
          onClick={onToggleMusic}
          className={`btn-press flex items-center justify-center gap-2 py-2.5 rounded-md border text-xs font-bold ${
            musicEnabled
              ? 'bg-stone-2 border-sand text-sand'
              : 'bg-slate-900/70 border-slate-700 text-slate-400'
          }`}
        >
          <Music className="w-4 h-4" /> Music {musicEnabled ? 'ON' : 'OFF'}
        </button>
        <button
          onClick={onToggleSfx}
          className={`btn-press flex items-center justify-center gap-2 py-2.5 rounded-md border text-xs font-bold ${
            sfxEnabled
              ? 'bg-stone-2 border-line text-sand'
              : 'bg-slate-900/70 border-slate-700 text-slate-400'
          }`}
        >
          {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          SFX {sfxEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="space-y-2.5">
        <button
          onClick={() => {
            sound.playClick();
            onResume();
          }}
          className="btn-primary-neon w-full py-3.5 rounded-md font-display font-bold text-base text-paper tracking-widest uppercase flex items-center justify-center gap-2"
        >
          <Play className="w-4 h-4 fill-current" /> RESUME
        </button>
        <button
          onClick={() => {
            sound.playClick();
            onRestart();
          }}
          className="btn-press w-full py-3 rounded-md bg-slate-800/85 hover:bg-slate-700/85 border border-slate-600/50 font-display font-bold text-sm text-slate-100 tracking-widest uppercase flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> RESTART
        </button>
        <button
          onClick={() => {
            sound.playClick();
            onMenu();
          }}
          className="btn-press w-full py-2.5 rounded-md bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 font-display font-bold text-xs text-slate-400 hover:text-slate-200 tracking-widest uppercase"
        >
          MAIN MENU
        </button>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-800/80 text-[10px] text-slate-400 leading-relaxed">
        Tap / Drag or <span className="text-slate-200 font-semibold">WASD</span> to move · Tap guard to strike ·{' '}
        <span className="text-slate-200 font-semibold">Space</span> ability ·{' '}
        <span className="text-slate-200 font-semibold">R</span> instant retry
      </div>
    </div>
  </div>
);

/* ========================= VICTORY / DEFEAT MODAL ========================= */
export const ResultModal: React.FC<{
  result: MissionResult;
  onNext: () => void;
  onRetry: () => void;
  onRemix: () => void;
  onHunters: () => void;
  onMenu: () => void;
}> = ({ result, onNext, onRetry, onRemix, onHunters, onMenu }) => {
  const [displayScore, setDisplayScore] = useState(0);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const target = result.score;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 680);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result.score]);

  const hasNext =
    result.victory &&
    (result.isTutorial || result.endlessFloor > 0 || result.levelId < CAMPAIGN_LEVELS.length);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/80 p-4">
      <div className="panel animate-modal-in w-full max-w-md rounded-md p-6 text-center relative overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-1"
          style={{
            background: result.victory
              ? 'linear-gradient(90deg, #c4a574, #6e7a48, #c4a574)'
              : 'linear-gradient(90deg, #a24b3a, #8d5a3c, #a24b3a)',
          }}
        />

        <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
          {result.levelName} · {result.biomeName}
        </div>
        <h2
          className={`font-display text-3xl sm:text-4xl font-bold tracking-widest mt-1 ${
            result.victory ? 'text-paper ' : 'text-rose-400'
          }`}
        >
          {result.victory ? 'MISSION CLEAR' : 'DETECTED'}
        </h2>

        {/* Animated stars on victory */}
        {result.victory && (
          <div className="flex items-center justify-center gap-3 my-4">
            {[1, 2, 3].map((s) => {
              const lit = s <= result.stars;
              return (
                <div
                  key={s}
                  style={{ animationDelay: `${s * 130}ms` }}
                  className={lit ? 'animate-star-pop' : 'opacity-30'}
                >
                  <Star
                    className={`w-10 h-10 ${s === 2 ? '-translate-y-1.5 scale-110' : ''} ${
                      lit
                        ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]'
                        : 'text-slate-600'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Score counter & record badge */}
        <div className="my-3 py-3 px-4 rounded-md bg-slate-950/70 border border-sky-400/20">
          <div className="flex items-center justify-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              SCORE
            </span>
            {result.isNewRecord && result.victory && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-amber-200 text-[9px] font-semibold tracking-wide uppercase">
                NEW RECORD
              </span>
            )}
          </div>
          <div className="font-display text-4xl font-bold text-sand tabular-nums mt-0.5">
            {displayScore.toLocaleString()}
          </div>
          {result.victory && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
              {result.timesAlerted === 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-2 border border-line text-sand">
                  <EyeOff className="w-3 h-3" /> Ghost Bonus
                </span>
              )}
              {result.damageTaken === 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                  <Shield className="w-3 h-3" /> Untouched
                </span>
              )}
              {result.bonusChestAwarded && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-2 border border-line text-sand">
                  <Package className="w-3 h-3" /> +1 Free Crate!
                </span>
              )}
            </div>
          )}
        </div>

        {/* Crisp compact telemetry row */}
        <div className="grid grid-cols-3 gap-2 my-3 text-xs">
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 py-2">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Time</div>
            <div className="font-display font-bold text-paper text-base tabular-nums">
              {formatTime(result.timeElapsed)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 py-2">
            <div className="text-[10px] text-slate-400 uppercase font-bold">KO</div>
            <div className="font-display font-bold text-paper text-base tabular-nums">
              {result.takedowns}/{result.totalEnemies}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 py-2">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Combo</div>
            <div className="font-display font-bold text-sand text-base tabular-nums">
              x{Math.max(1, result.maxCombo)}
            </div>
          </div>
        </div>

        {/* Rewards strip */}
        {(result.coinsEarned > 0 || result.gemsEarned > 0) && (
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 font-display font-bold text-lg tabular-nums">
              <Coins className="w-4 h-4 text-amber-300" /> +{result.coinsEarned}
            </div>
            {result.gemsEarned > 0 && (
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-olive font-display font-bold text-lg tabular-nums">
                <Gem className="w-4 h-4 text-olive" /> +{result.gemsEarned}
              </div>
            )}
          </div>
        )}

        {!result.victory && result.tip && (
          <div className="flex items-start gap-2 text-left text-xs text-slate-300 bg-rose-500/10 border border-rose-400/25 rounded-md p-3 mb-4">
            <Eye className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>{result.tip}</span>
          </div>
        )}

        {/* Action deck */}
        <div className="space-y-2">
          {hasNext ? (
            <button
              onClick={() => {
                sound.playClick();
                onNext();
              }}
              className="btn-primary-neon w-full py-3.5 rounded-md font-display font-bold text-base text-paper tracking-widest uppercase flex items-center justify-center gap-2"
            >
              {result.endlessFloor > 0
                ? `FLOOR ${result.endlessFloor + 1}`
                : result.isTutorial
                  ? 'START SECTOR 01'
                  : 'NEXT SECTOR'}
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              onClick={() => {
                sound.playClick();
                onRetry();
              }}
              className="btn-primary-neon w-full py-3.5 rounded-md font-display font-bold text-base text-paper tracking-widest uppercase flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> {result.victory ? 'PLAY AGAIN' : 'INSTANT RETRY'}
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => {
                sound.playClick();
                onRetry();
              }}
              className="btn-press py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry
            </button>
            {result.victory ? (
              <button
                onClick={() => {
                  sound.playClick();
                  onRemix();
                }}
                className="btn-press py-2.5 rounded-xl bg-stone-2 hover:bg-stone border border-line text-xs font-bold text-sand flex items-center justify-center gap-1"
              >
                <Shuffle className="w-3.5 h-3.5" /> Remix
              </button>
            ) : (
              <button
                onClick={() => {
                  sound.playClick();
                  onHunters();
                }}
                className="btn-press py-2.5 rounded-xl bg-stone-2 hover:bg-stone border border-line text-xs font-bold text-sand flex items-center justify-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" /> Upgrade
              </button>
            )}
            <button
              onClick={() => {
                sound.playClick();
                onMenu();
              }}
              className="btn-press py-2.5 rounded-xl bg-stone-2 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-400 hover:text-slate-200"
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
