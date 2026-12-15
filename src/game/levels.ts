import { BIOME_ORDER } from './data';
import {
  BiomeId,
  DoorDef,
  EnemyKind,
  EnemySpawn,
  InteractiveDef,
  LevelDef,
  ObjectiveKind,
  TileType,
  Vec2,
} from './types';

function c(x: number, y: number): Vec2 {
  return { x: x + 0.5, y: y + 0.5 };
}

function parseLayout(
  rows: string[],
  meta: {
    id: number;
    name: string;
    subtitle: string;
    biome: BiomeId;
    objective: ObjectiveKind;
    objectiveLabel: string;
    ghostBonus?: boolean;
    isTutorial?: boolean;
    rewardCoins: number;
    rewardGems: number;
    parTime: number;
    star2Score: number;
    star3Score: number;
  },
  enemies: EnemySpawn[]
): LevelDef {
  const height = rows.length;
  const width = rows[0].length;
  const tiles: TileType[][] = [];
  const doors: DoorDef[] = [];
  const interactives: InteractiveDef[] = [];
  let spawn: Vec2 = { x: 1.5, y: 1.5 };
  let extraction: Vec2 = { x: width - 1.5, y: height - 1.5 };
  let itemSeq = 0;

  for (let y = 0; y < height; y++) {
    const row: TileType[] = [];
    for (let x = 0; x < width; x++) {
      const ch = rows[y][x] ?? '#';
      if (ch === '#') {
        row.push(1);
      } else if (ch === 'C') {
        row.push(2);
      } else if (ch === 'H') {
        row.push(3);
      } else if (ch === 'D' || ch === 'B') {
        row.push(4);
        const leftWall = x > 0 && (rows[y][x - 1] === '#' || rows[y][x - 1] === 'C');
        const rightWall = x < width - 1 && (rows[y][x + 1] === '#' || rows[y][x + 1] === 'C');
        doors.push({
          x,
          y,
          group: ch === 'D' ? 'a' : 'b',
          orientation: leftWall || rightWall ? 'h' : 'v',
        });
      } else {
        row.push(0);
        if (ch === 'P') spawn = c(x, y);
        else if (ch === 'E') extraction = c(x, y);
        else if (ch === 'K')
          interactives.push({ id: `key_${itemSeq++}`, kind: 'keycard', x: x + 0.5, y: y + 0.5, doorGroup: 'a' });
        else if (ch === 'k')
          interactives.push({ id: `key_${itemSeq++}`, kind: 'keycard', x: x + 0.5, y: y + 0.5, doorGroup: 'b' });
        else if (ch === 'T')
          interactives.push({ id: `term_${itemSeq++}`, kind: 'terminal', x: x + 0.5, y: y + 0.5, doorGroup: 'a' });
        else if (ch === 'I')
          interactives.push({ id: `intel_${itemSeq++}`, kind: 'intel', x: x + 0.5, y: y + 0.5 });
        else if (ch === '$')
          interactives.push({ id: `coin_${itemSeq++}`, kind: 'coin_cache', x: x + 0.5, y: y + 0.5 });
        else if (ch === 'G')
          interactives.push({ id: `gem_${itemSeq++}`, kind: 'gem_cache', x: x + 0.5, y: y + 0.5 });
        else if (ch === '+')
          interactives.push({ id: `med_${itemSeq++}`, kind: 'medkit', x: x + 0.5, y: y + 0.5 });
      }
    }
    tiles.push(row);
  }

  return sanitizeLevel({
    ...meta,
    width,
    height,
    tiles,
    spawn,
    extraction,
    doors,
    interactives,
    enemies,
  });
}

function sanitizePoint(tiles: TileType[][], pt: Vec2): Vec2 {
  const h = tiles.length;
  const w = tiles[0].length;
  const gx = Math.max(1, Math.min(w - 2, Math.floor(pt.x)));
  const gy = Math.max(1, Math.min(h - 2, Math.floor(pt.y)));
  if (tiles[gy][gx] === 0 || tiles[gy][gx] === 3) {
    return { x: gx + 0.5, y: gy + 0.5 };
  }
  for (let r = 1; r <= 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1) {
          if (tiles[ny][nx] === 0 || tiles[ny][nx] === 3) {
            return { x: nx + 0.5, y: ny + 0.5 };
          }
        }
      }
    }
  }
  return { x: 1.5, y: 1.5 };
}

function sanitizeLevel(level: LevelDef): LevelDef {
  level.spawn = sanitizePoint(level.tiles, level.spawn);
  level.extraction = sanitizePoint(level.tiles, level.extraction);
  level.enemies = level.enemies.map((e) => {
    const pos = sanitizePoint(level.tiles, { x: e.x, y: e.y });
    const patrol = e.patrol.map((p) => sanitizePoint(level.tiles, p));
    return { ...e, x: pos.x, y: pos.y, patrol: patrol.length > 0 ? patrol : [pos] };
  });
  return level;
}

export const TUTORIAL_LEVEL: LevelDef = parseLayout(
  [
    '###########',
    '#E.......G#',
    '#.##.D.##.#',
    '#.........#',
    '###C...C###',
    '#...H.H...#',
    '#..#...#..#',
    '#..#...#..#',
    '#.$..K..$.#',
    '###.....###',
    '#....P....#',
    '###########',
  ],
  {
    id: 0,
    name: 'Ash Trial',
    subtitle: 'Quiet courtyard',
    biome: 'cyber',
    objective: 'eliminate',
    objectiveLabel: 'Complete Training',
    isTutorial: true,
    rewardCoins: 110,
    rewardGems: 6,
    parTime: 45,
    star2Score: 700,
    star3Score: 1000,
  },
  [
    {
      kind: 'scout',
      x: 5.5,
      y: 3.5,
      facing: Math.PI / 2,
      patrol: [c(2, 3), c(8, 3)],
    },
  ]
);

export const CAMPAIGN_LEVELS: LevelDef[] = [
  // LEVEL 1 — Cyber City (Fast, thrilling instant win!)
  parseLayout(
    [
      '###########',
      '#....E....#',
      '#.##...##.#',
      '#.$..H..$.#',
      '#..C...C..#',
      '#....#....#',
      '#H..###..H#',
      '#....#....#',
      '#..C...C..#',
      '#....P....#',
      '###########',
    ],
    {
      id: 1,
      name: 'Courtyard Gate',
      subtitle: 'Ash Court · Entry',
      biome: 'cyber',
      objective: 'eliminate',
      objectiveLabel: 'Neutralize Guards',
      rewardCoins: 95,
      rewardGems: 5,
      parTime: 28,
      star2Score: 1200,
      star3Score: 1800,
    },
    [
      { kind: 'scout', x: 2.5, y: 5.5, facing: -Math.PI / 2, patrol: [c(2, 7), c(2, 3)] },
      { kind: 'scout', x: 8.5, y: 5.5, facing: -Math.PI / 2, patrol: [c(8, 3), c(8, 7)] },
      { kind: 'scout', x: 5.5, y: 2.5, facing: 0, patrol: [c(4, 2), c(6, 2), c(6, 3), c(4, 3)] },
    ]
  ),

  // LEVEL 2 — Cyber City (Intel Heist)
  parseLayout(
    [
      '############',
      '#I...##...E#',
      '#.##....##.#',
      '#..H.CC.H..#',
      '####....####',
      '#.$..##..$.#',
      '#..C....C..#',
      '#I...H....I#',
      '#.##.##.##.#',
      '#....P....G#',
      '############',
    ],
    {
      id: 2,
      name: 'Relay Archive',
      subtitle: 'Ash Court · Papers',
      biome: 'cyber',
      objective: 'intel',
      objectiveLabel: 'Collect Data Cores',
      rewardCoins: 120,
      rewardGems: 6,
      parTime: 34,
      star2Score: 1500,
      star3Score: 2200,
    },
    [
      { kind: 'scout', x: 5.5, y: 2.5, facing: Math.PI, patrol: [c(4, 2), c(7, 2)] },
      { kind: 'scout', x: 2.5, y: 6.5, facing: 0, patrol: [c(1, 6), c(5, 6), c(5, 7)] },
      { kind: 'scout', x: 9.5, y: 6.5, facing: Math.PI, patrol: [c(10, 6), c(6, 6), c(6, 7)] },
      { kind: 'sentry', x: 6.5, y: 3.5, facing: Math.PI / 2, patrol: [c(6, 4)], sweepArc: 1.05, sweepSpeed: 1.2 },
    ]
  ),

  // LEVEL 3 — Underground Lab (Keycard & Blast Door)
  parseLayout(
    [
      '############',
      '#E..#..G..$#',
      '#...D..###.#',
      '###.#..H...#',
      '#...#..#C..#',
      '#.H....#...#',
      '#..CC..#..H#',
      '#......#...#',
      '#.###..#K..#',
      '#P..$......#',
      '############',
    ],
    {
      id: 3,
      name: 'Bunker Vault',
      subtitle: 'Olive Bunker · Key',
      biome: 'lab',
      objective: 'keycard',
      objectiveLabel: 'Unlock & Clear Vault',
      rewardCoins: 145,
      rewardGems: 7,
      parTime: 38,
      star2Score: 1700,
      star3Score: 2450,
    },
    [
      { kind: 'scout', x: 5.5, y: 7.5, facing: Math.PI, patrol: [c(2, 7), c(6, 7), c(6, 4), c(4, 4)] },
      { kind: 'sentry', x: 3.5, y: 4.5, facing: Math.PI / 2, patrol: [c(3, 5)], sweepArc: 1.15, sweepSpeed: 1.3 },
      { kind: 'scout', x: 9.5, y: 5.5, facing: -Math.PI / 2, patrol: [c(9, 8), c(9, 4), c(10, 4)] },
      { kind: 'scout', x: 6.5, y: 1.5, facing: 0, patrol: [c(5, 1), c(10, 1), c(10, 3)] },
      { kind: 'sentry', x: 2.5, y: 2.5, facing: 0, patrol: [c(2, 1)], sweepArc: 0.9, sweepSpeed: 1.1 },
    ]
  ),

  // LEVEL 4 — Underground Lab (Terminal Sabotage + Recon Drone)
  parseLayout(
    [
      '#############',
      '#T..#...#..T#',
      '#...#E.G#...#',
      '#.##.#D#.##.#',
      '#..H.....H..#',
      '#..C.###.C..#',
      '#....#.#....#',
      '#.H..C.C..H.#',
      '#.$.......$.#',
      '#..##.P.##..#',
      '#############',
    ],
    {
      id: 4,
      name: 'Blackout Bunker',
      subtitle: 'Olive Bunker · Lamps',
      biome: 'lab',
      objective: 'sabotage',
      objectiveLabel: 'Hack Security Terminals',
      rewardCoins: 165,
      rewardGems: 8,
      parTime: 42,
      star2Score: 1850,
      star3Score: 2650,
    },
    [
      { kind: 'drone', x: 6.5, y: 4.5, facing: 0, patrol: [c(4, 4), c(8, 4)] },
      { kind: 'scout', x: 2.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(1, 7), c(1, 2), c(2, 2)] },
      { kind: 'scout', x: 10.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(11, 7), c(11, 2), c(10, 2)] },
      { kind: 'scout', x: 6.5, y: 8.5, facing: 0, patrol: [c(3, 8), c(9, 8)] },
    ]
  ),

  // LEVEL 5 — Ancient Temple (Pillar Ambush)
  parseLayout(
    [
      '#############',
      '#G....E....$#',
      '#.###...###.#',
      '#.#H.....H#.#',
      '#...C.#.C...#',
      '##..#.#.#..##',
      '#H....+....H#',
      '##..C.#.C..##',
      '#.#.......#.#',
      '#.###.P.###.#',
      '#############',
    ],
    {
      id: 5,
      name: 'Sand Gate',
      subtitle: 'Sanctum · Procession',
      biome: 'temple',
      objective: 'eliminate',
      objectiveLabel: 'Clear Temple Guards',
      rewardCoins: 185,
      rewardGems: 9,
      parTime: 42,
      star2Score: 2200,
      star3Score: 3100,
    },
    [
      { kind: 'scout', x: 3.5, y: 1.5, facing: 0, patrol: [c(1, 1), c(5, 1), c(5, 3)] },
      { kind: 'scout', x: 9.5, y: 1.5, facing: Math.PI, patrol: [c(11, 1), c(7, 1), c(7, 3)] },
      { kind: 'sentry', x: 6.5, y: 3.5, facing: Math.PI / 2, patrol: [c(6, 3)], sweepArc: 1.35, sweepSpeed: 1.4 },
      { kind: 'scout', x: 3.5, y: 6.5, facing: 0, patrol: [c(2, 6), c(5, 6), c(5, 8)] },
      { kind: 'scout', x: 9.5, y: 6.5, facing: Math.PI, patrol: [c(10, 6), c(7, 6), c(7, 8)] },
    ]
  ),

  // LEVEL 6 — Ancient Temple (Introduces Fast Hunter + Relic Heist)
  parseLayout(
    [
      '#############',
      '#I...#E#...I#',
      '#.##.....##.#',
      '#.$..H#H..$.#',
      '#.#C..#..C#.#',
      '#....###....#',
      '#.H.......H.#',
      '#.#C.##.C#..#',
      '#I...#.#...I#',
      '#.##..P..##G#',
      '#############',
    ],
    {
      id: 6,
      name: 'Sunken Court',
      subtitle: 'Sanctum · Relics',
      biome: 'temple',
      objective: 'intel',
      objectiveLabel: 'Recover 4 Relics',
      ghostBonus: true,
      rewardCoins: 215,
      rewardGems: 10,
      parTime: 48,
      star2Score: 2400,
      star3Score: 3400,
    },
    [
      { kind: 'hunter', x: 6.5, y: 2.5, facing: 0, patrol: [c(4, 2), c(8, 2), c(8, 5), c(10, 5)] },
      { kind: 'hunter', x: 5.5, y: 6.5, facing: Math.PI, patrol: [c(3, 6), c(9, 6)] },
      { kind: 'scout', x: 1.5, y: 4.5, facing: Math.PI / 2, patrol: [c(1, 2), c(1, 7)] },
      { kind: 'scout', x: 11.5, y: 4.5, facing: Math.PI / 2, patrol: [c(11, 7), c(11, 2)] },
      { kind: 'sentry', x: 6.5, y: 6.5, facing: Math.PI / 2, patrol: [c(5, 8)], sweepArc: 1.1, sweepSpeed: 1.3 },
    ]
  ),

  // LEVEL 7 — Industrial Complex (Introduces Armored Heavy!)
  parseLayout(
    [
      '#############',
      '#....#E#...G#',
      '#.##.#D#.##.#',
      '#..H.....H..#',
      '#..C..#..C..#',
      '#K...#.#...$#',
      '###.......###',
      '#.H..CCC..H.#',
      '#..+.....$..#',
      '#..##.P.##..#',
      '#############',
    ],
    {
      id: 7,
      name: 'Foundry Yard',
      subtitle: 'Grid 01 · Heavy Armor',
      biome: 'industrial',
      objective: 'eliminate',
      objectiveLabel: 'Flank & Clear Squad',
      rewardCoins: 240,
      rewardGems: 12,
      parTime: 48,
      star2Score: 2600,
      star3Score: 3650,
    },
    [
      { kind: 'heavy', x: 6.5, y: 6.5, facing: Math.PI, patrol: [c(4, 6), c(8, 6)] },
      { kind: 'scout', x: 2.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(1, 5), c(1, 1), c(4, 1)] },
      { kind: 'scout', x: 10.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(11, 5), c(11, 1), c(8, 1)] },
      { kind: 'sentry', x: 4.5, y: 3.5, facing: 0, patrol: [c(4, 3)], sweepArc: 1.25, sweepSpeed: 1.2 },
      { kind: 'hunter', x: 8.5, y: 3.5, facing: Math.PI / 2, patrol: [c(8, 2), c(8, 5)] },
      { kind: 'scout', x: 6.5, y: 8.5, facing: 0, patrol: [c(4, 8), c(9, 8)] },
    ]
  ),

  // LEVEL 8 — Industrial Complex (Reactor Meltdown Sabotage)
  parseLayout(
    [
      '##############',
      '#T...#..E#..T#',
      '#.##.#...#.#.#',
      '#..H.#D###...#',
      '#.##.......#.#',
      '#.$..C.#.C..+#',
      '#..H...#...H.#',
      '###.##.#.##.##',
      '#K..$..T..G..#',
      '#.##..###.##.#',
      '#.....P......#',
      '##############',
    ],
    {
      id: 8,
      name: 'Iron Core',
      subtitle: 'Foundry · Three locks',
      biome: 'industrial',
      objective: 'sabotage',
      objectiveLabel: 'Disable 3 Terminals',
      rewardCoins: 270,
      rewardGems: 13,
      parTime: 56,
      star2Score: 2800,
      star3Score: 3950,
    },
    [
      { kind: 'drone', x: 6.5, y: 4.5, facing: 0, patrol: [c(4, 4), c(10, 4)] },
      { kind: 'heavy', x: 3.5, y: 8.5, facing: 0, patrol: [c(2, 8), c(6, 8)] },
      { kind: 'hunter', x: 10.5, y: 8.5, facing: Math.PI, patrol: [c(8, 8), c(12, 8)] },
      { kind: 'scout', x: 1.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(1, 6), c(1, 2)] },
      { kind: 'scout', x: 12.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(12, 6), c(12, 2)] },
      { kind: 'sentry', x: 7.5, y: 1.5, facing: Math.PI / 2, patrol: [c(6, 2)], sweepArc: 1.0, sweepSpeed: 1.35 },
    ]
  ),

  // LEVEL 9 — Neon Night City (Vertical Boulevard Ambush)
  parseLayout(
    [
      '##############',
      '#G....E.....$#',
      '#.##.###.###.#',
      '#..H..#..H...#',
      '#C...###...C.#',
      '#..#..+..#...#',
      '#H.#.C.C.#..H#',
      '#..#.....#...#',
      '#C...###...C.#',
      '#.$..H.H...G.#',
      '#.##..P..###.#',
      '##############',
    ],
    {
      id: 9,
      name: 'Dusk Spire',
      subtitle: 'Lamp ward · Street',
      biome: 'neon',
      objective: 'eliminate',
      objectiveLabel: 'Eliminate Patrols',
      rewardCoins: 300,
      rewardGems: 15,
      parTime: 56,
      star2Score: 3200,
      star3Score: 4500,
    },
    [
      { kind: 'hunter', x: 3.5, y: 1.5, facing: 0, patrol: [c(1, 1), c(6, 1)] },
      { kind: 'hunter', x: 10.5, y: 1.5, facing: Math.PI, patrol: [c(12, 1), c(7, 1)] },
      { kind: 'heavy', x: 6.5, y: 5.5, facing: Math.PI / 2, patrol: [c(4, 5), c(8, 5)] },
      { kind: 'scout', x: 1.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(1, 8), c(1, 3)] },
      { kind: 'scout', x: 11.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(11, 3), c(11, 8)] },
      { kind: 'drone', x: 6.5, y: 7.5, facing: 0, patrol: [c(4, 7), c(8, 7)] },
      { kind: 'sentry', x: 5.5, y: 9.5, facing: 0, patrol: [c(4, 9)], sweepArc: 1.25, sweepSpeed: 1.45 },
    ]
  ),

  // LEVEL 10 — Neon Night City (Dual Gate Arcade Heist)
  parseLayout(
    [
      '##############',
      '#I..#..E.#..I#',
      '#.#.D..#.B.#.#',
      '#...#..H.#...#',
      '###C..###..C##',
      '#.$..H...H..$#',
      '#..#..CCC..#.#',
      '#K.#...+...#k#',
      '#..##.....##.#',
      '#I...#.#.#..I#',
      '#.##...P..##G#',
      '##############',
    ],
    {
      id: 10,
      name: 'Twin Locks',
      subtitle: 'Lamp ward · Two gates',
      biome: 'neon',
      objective: 'intel',
      objectiveLabel: 'Steal 4 Cipher Chips',
      ghostBonus: true,
      rewardCoins: 340,
      rewardGems: 17,
      parTime: 62,
      star2Score: 3400,
      star3Score: 4800,
    },
    [
      { kind: 'drone', x: 6.5, y: 5.5, facing: 0, patrol: [c(4, 5), c(9, 5)] },
      { kind: 'hunter', x: 2.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(2, 8), c(2, 5), c(4, 5)] },
      { kind: 'hunter', x: 11.5, y: 6.5, facing: -Math.PI / 2, patrol: [c(10, 8), c(10, 5), c(8, 5)] },
      { kind: 'heavy', x: 6.5, y: 8.5, facing: Math.PI, patrol: [c(4, 8), c(8, 8)] },
      { kind: 'sentry', x: 5.5, y: 1.5, facing: 0, patrol: [c(5, 2)], sweepArc: 1.15, sweepSpeed: 1.4 },
      { kind: 'scout', x: 8.5, y: 1.5, facing: Math.PI / 2, patrol: [c(8, 1), c(8, 3)] },
    ]
  ),

  // LEVEL 11 — Underground Lab (Elite Vault Sweep)
  parseLayout(
    [
      '##############',
      '#G..T.#E#.$..#',
      '#.##..#D#.##.#',
      '#..H..#.#..H.#',
      '#.C.#.....#.C#',
      '#...#.H.H.#..#',
      '#.###..C..##.#',
      '#.$..+...$...#',
      '#.C.##.#.##C.#',
      '#..H...#...H.#',
      '#.##...P..##G#',
      '##############',
    ],
    {
      id: 11,
      name: 'High Vault',
      subtitle: 'Bunker · Last watch',
      biome: 'lab',
      objective: 'eliminate',
      objectiveLabel: 'Neutralize Elite Guard',
      rewardCoins: 380,
      rewardGems: 20,
      parTime: 64,
      star2Score: 3800,
      star3Score: 5300,
    },
    [
      { kind: 'heavy', x: 3.5, y: 3.5, facing: 0, patrol: [c(2, 3), c(5, 3)] },
      { kind: 'heavy', x: 10.5, y: 3.5, facing: Math.PI, patrol: [c(8, 3), c(11, 3)] },
      { kind: 'hunter', x: 6.5, y: 4.5, facing: 0, patrol: [c(5, 4), c(8, 4), c(8, 5), c(5, 5)] },
      { kind: 'drone', x: 6.5, y: 7.5, facing: 0, patrol: [c(2, 7), c(11, 7)] },
      { kind: 'scout', x: 1.5, y: 5.5, facing: Math.PI / 2, patrol: [c(1, 2), c(1, 8)] },
      { kind: 'scout', x: 12.5, y: 5.5, facing: Math.PI / 2, patrol: [c(12, 8), c(12, 2)] },
      { kind: 'hunter', x: 4.5, y: 9.5, facing: 0, patrol: [c(2, 9), c(6, 9)] },
      { kind: 'sentry', x: 9.5, y: 9.5, facing: Math.PI, patrol: [c(9, 9)], sweepArc: 1.35, sweepSpeed: 1.5 },
    ]
  ),

  // LEVEL 12 — Neon Night City (Grand Finale Citadel)
  parseLayout(
    [
      '###############',
      '#T..G.#E#.G..T#',
      '#.###.#D#.###.#',
      '#..H.......H..#',
      '#C..#.#.#.#..C#',
      '#...#.H.H.#...#',
      '###...CCC...###',
      '#.$..+...$...+#',
      '#.##.#.#.#.##.#',
      '#H...#.T.#...H#',
      '#.C..#...#..C.#',
      '#.....#P#.....#',
      '###############',
    ].map((r, i) => (i === 11 ? '#......P......#' : r)),
    {
      id: 12,
      name: 'Last Ward',
      subtitle: 'Final approach',
      biome: 'neon',
      objective: 'sabotage',
      objectiveLabel: 'Breach Citadel & Escape',
      rewardCoins: 520,
      rewardGems: 32,
      parTime: 78,
      star2Score: 4400,
      star3Score: 6200,
    },
    [
      { kind: 'heavy', x: 4.5, y: 1.5, facing: 0, patrol: [c(2, 1), c(5, 1)] },
      { kind: 'heavy', x: 10.5, y: 1.5, facing: Math.PI, patrol: [c(12, 1), c(9, 1)] },
      { kind: 'drone', x: 7.5, y: 5.5, facing: 0, patrol: [c(5, 5), c(9, 5)] },
      { kind: 'hunter', x: 2.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(2, 5), c(2, 3), c(4, 3)] },
      { kind: 'hunter', x: 12.5, y: 4.5, facing: -Math.PI / 2, patrol: [c(12, 5), c(12, 3), c(10, 3)] },
      { kind: 'hunter', x: 7.5, y: 7.5, facing: 0, patrol: [c(3, 7), c(11, 7)] },
      { kind: 'sentry', x: 3.5, y: 9.5, facing: 0, patrol: [c(3, 9)], sweepArc: 1.25, sweepSpeed: 1.5 },
      { kind: 'sentry', x: 11.5, y: 9.5, facing: Math.PI, patrol: [c(11, 9)], sweepArc: 1.25, sweepSpeed: 1.5 },
      { kind: 'scout', x: 7.5, y: 10.5, facing: Math.PI / 2, patrol: [c(5, 10), c(9, 10)] },
    ]
  ),

  // LEVEL 13 — Flooded Transit (Keycard route with split lanes)
  parseLayout(
    [
      '#############',
      '#E...#...G..#',
      '#.#..#..##..#',
      '#.#H....#...#',
      '#...##..#...#',
      '###..D..#...#',
      '#K...#..H...#',
      '#..C....#...#',
      '#....$..#...#',
      '#..P.......+#',
      '#############',
    ],
    {
      id: 13,
      name: 'Undertow Station',
      subtitle: 'Floodline · Split route',
      biome: 'lab',
      objective: 'keycard',
      objectiveLabel: 'Recover the Transit Key & Escape',
      rewardCoins: 560,
      rewardGems: 22,
      parTime: 70,
      star2Score: 4700,
      star3Score: 6500,
    },
    [
      { kind: 'hunter', x: 3.5, y: 3.5, facing: Math.PI / 2, patrol: [c(2, 2), c(2, 5), c(4, 5)] },
      { kind: 'drone', x: 8.5, y: 3.5, facing: Math.PI, patrol: [c(7, 3), c(10, 3)] },
      { kind: 'sentry', x: 9.5, y: 6.5, facing: Math.PI, patrol: [c(9, 6)], sweepArc: 1.3, sweepSpeed: 1.5 },
      { kind: 'scout', x: 5.5, y: 8.5, facing: 0, patrol: [c(3, 8), c(7, 8)] },
    ]
  ),

  // LEVEL 14 — Glass Market (multi-route intel recovery)
  parseLayout(
    [
      '#############',
      '#I...#....E.#',
      '#.#..##..#..#',
      '#..H....H...#',
      '#...C##C....#',
      '#..#....#...#',
      '#I...##...I.#',
      '#..H....H...#',
      '#.$..+...$..#',
      '#...#P#.....#',
      '#############',
    ],
    {
      id: 14,
      name: 'Glass Market',
      subtitle: 'Dusk Ward · Data run',
      biome: 'neon',
      objective: 'intel',
      objectiveLabel: 'Recover 3 Market Cipher Shards',
      ghostBonus: true,
      rewardCoins: 610,
      rewardGems: 24,
      parTime: 74,
      star2Score: 5000,
      star3Score: 6900,
    },
    [
      { kind: 'hunter', x: 3.5, y: 3.5, facing: 0, patrol: [c(2, 3), c(5, 3)] },
      { kind: 'hunter', x: 9.5, y: 3.5, facing: Math.PI, patrol: [c(7, 3), c(10, 3)] },
      { kind: 'drone', x: 6.5, y: 5.5, facing: Math.PI / 2, patrol: [c(5, 5), c(8, 5)] },
      { kind: 'sentry', x: 2.5, y: 7.5, facing: 0, patrol: [c(2, 7)], sweepArc: 1.25, sweepSpeed: 1.45 },
      { kind: 'scout', x: 9.5, y: 7.5, facing: Math.PI, patrol: [c(8, 7), c(10, 7)] },
    ]
  ),

  // LEVEL 15 — Ember Foundry (three-terminal sabotage)
  parseLayout(
    [
      '#############',
      '#T..#...E..T#',
      '#...#.#.....#',
      '#H..C...C..H#',
      '##..#...#..##',
      '#....T......#',
      '#.##...##...#',
      '#..H.....H..#',
      '#.$..+...$..#',
      '#....P......#',
      '#############',
    ],
    {
      id: 15,
      name: 'Ember Foundry',
      subtitle: 'Iron Yard · Power grid',
      biome: 'industrial',
      objective: 'sabotage',
      objectiveLabel: 'Overload 3 Foundry Terminals',
      rewardCoins: 660,
      rewardGems: 26,
      parTime: 78,
      star2Score: 5300,
      star3Score: 7300,
    },
    [
      { kind: 'heavy', x: 2.5, y: 3.5, facing: 0, patrol: [c(1, 3), c(4, 3)] },
      { kind: 'heavy', x: 10.5, y: 3.5, facing: Math.PI, patrol: [c(8, 3), c(11, 3)] },
      { kind: 'drone', x: 6.5, y: 6.5, facing: 0, patrol: [c(4, 6), c(8, 6)] },
      { kind: 'hunter', x: 4.5, y: 8.5, facing: 0, patrol: [c(2, 8), c(6, 8)] },
      { kind: 'sentry', x: 9.5, y: 8.5, facing: Math.PI, patrol: [c(9, 8)], sweepArc: 1.35, sweepSpeed: 1.55 },
    ]
  ),

  // LEVEL 16 — Thornwood Reserve (large patrol loops and cover)
  parseLayout(
    [
      '#############',
      '#G...H....E.#',
      '#.##...##...#',
      '#...C...C...#',
      '#H....#....H#',
      '###...#...###',
      '#...+...+...#',
      '#H....#....H#',
      '#...C...C...#',
      '#....P......#',
      '#############',
    ],
    {
      id: 16,
      name: 'Thornwood Reserve',
      subtitle: 'Greenfall · Ranger sweep',
      biome: 'temple',
      objective: 'eliminate',
      objectiveLabel: 'Clear the Ranger Patrol',
      rewardCoins: 710,
      rewardGems: 28,
      parTime: 82,
      star2Score: 5600,
      star3Score: 7700,
    },
    [
      { kind: 'hunter', x: 2.5, y: 4.5, facing: 0, patrol: [c(1, 4), c(4, 4), c(4, 6)] },
      { kind: 'hunter', x: 10.5, y: 4.5, facing: Math.PI, patrol: [c(11, 4), c(8, 4), c(8, 6)] },
      { kind: 'heavy', x: 6.5, y: 5.5, facing: Math.PI / 2, patrol: [c(6, 3), c(6, 7)] },
      { kind: 'scout', x: 3.5, y: 7.5, facing: 0, patrol: [c(2, 7), c(5, 7)] },
      { kind: 'scout', x: 9.5, y: 7.5, facing: Math.PI, patrol: [c(8, 7), c(10, 7)] },
      { kind: 'sentry', x: 6.5, y: 2.5, facing: Math.PI / 2, patrol: [c(6, 2)], sweepArc: 1.45, sweepSpeed: 1.6 },
    ]
  ),

  // LEVEL 17 — Blacksite Zero (two-key infiltration)
  parseLayout(
    [
      '#############',
      '#E..#...#..G#',
      '#...D...B...#',
      '#H..#...#..H#',
      '#...#...#...#',
      '###.....#####',
      '#K..#.#..k..#',
      '#...#.#.....#',
      '#..H...H....#',
      '#..P........#',
      '#############',
    ],
    {
      id: 17,
      name: 'Blacksite Zero',
      subtitle: 'Null Sector · Dual access',
      biome: 'cyber',
      objective: 'keycard',
      objectiveLabel: 'Find Both Access Cards & Escape',
      ghostBonus: true,
      rewardCoins: 780,
      rewardGems: 31,
      parTime: 88,
      star2Score: 6000,
      star3Score: 8200,
    },
    [
      { kind: 'heavy', x: 2.5, y: 3.5, facing: 0, patrol: [c(1, 3), c(3, 3)] },
      { kind: 'heavy', x: 10.5, y: 3.5, facing: Math.PI, patrol: [c(9, 3), c(11, 3)] },
      { kind: 'drone', x: 6.5, y: 4.5, facing: Math.PI / 2, patrol: [c(5, 4), c(7, 4)] },
      { kind: 'hunter', x: 4.5, y: 8.5, facing: 0, patrol: [c(2, 8), c(6, 8)] },
      { kind: 'hunter', x: 8.5, y: 8.5, facing: Math.PI, patrol: [c(7, 8), c(10, 8)] },
    ]
  ),

  // LEVEL 18 — Eclipse Citadel (final multi-stage terminal gauntlet)
  parseLayout(
    [
      '#############',
      '#T..G.#E#..T#',
      '#.##..#D#..##',
      '#H....#....H#',
      '#C.#..#..#.C#',
      '#...H...H...#',
      '###..CCC..###',
      '#.$..T...$..#',
      '#.##..#..##.#',
      '#....P......#',
      '#############',
    ],
    {
      id: 18,
      name: 'Eclipse Citadel',
      subtitle: 'Last Light · Final operation',
      biome: 'neon',
      objective: 'sabotage',
      objectiveLabel: 'Disable the Citadel Grid & Escape',
      rewardCoins: 900,
      rewardGems: 38,
      parTime: 96,
      star2Score: 6800,
      star3Score: 9400,
    },
    [
      { kind: 'heavy', x: 2.5, y: 3.5, facing: 0, patrol: [c(1, 3), c(4, 3)] },
      { kind: 'heavy', x: 10.5, y: 3.5, facing: Math.PI, patrol: [c(8, 3), c(11, 3)] },
      { kind: 'drone', x: 6.5, y: 5.5, facing: Math.PI / 2, patrol: [c(4, 5), c(8, 5)] },
      { kind: 'hunter', x: 3.5, y: 7.5, facing: 0, patrol: [c(2, 7), c(5, 7)] },
      { kind: 'hunter', x: 9.5, y: 7.5, facing: Math.PI, patrol: [c(7, 7), c(10, 7)] },
      { kind: 'sentry', x: 6.5, y: 2.5, facing: Math.PI / 2, patrol: [c(6, 2)], sweepArc: 1.5, sweepSpeed: 1.65 },
    ]
  ),
];

// Deterministic fast mulberry32 PRNG for reproducible procedural maze variations
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Procedurally generates a compact, connected, stealth-friendly maze with cover loops, hiding zones & patrol routes */
export function generateProceduralLevel(
  tier: number,
  forcedBiome?: BiomeId,
  seed = Date.now() & 0xfffff,
  baseLevelId?: number
): LevelDef {
  const rng = mulberry32(seed + tier * 997);
  const w = Math.min(15, 11 + Math.floor(tier / 3));
  const h = Math.min(13, 10 + Math.floor(tier / 4));
  const biome = forcedBiome ?? BIOME_ORDER[(tier - 1 + Math.floor(rng() * 2)) % BIOME_ORDER.length];

  const tiles: TileType[][] = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 1 : 0))
  );

  const spawnGx = Math.floor(w / 2);
  const spawnGy = h - 2;
  const exitGx = Math.max(2, Math.min(w - 3, Math.floor(w / 2) + Math.floor((rng() - 0.5) * 4)));
  const exitGy = 1;

  const isReserved = (x: number, y: number) =>
    (Math.abs(x - spawnGx) <= 1 && Math.abs(y - spawnGy) <= 1) ||
    (Math.abs(x - exitGx) <= 1 && Math.abs(y - exitGy) <= 1);

  // Place sculpted symmetrical-ish + asymmetric pillar clusters for clean stealth flanking loops
  const wallBudget = Math.floor((w - 2) * (h - 2) * 0.24);
  let placed = 0;
  for (let tries = 0; tries < wallBudget * 4 && placed < wallBudget; tries++) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (tiles[y][x] !== 0 || isReserved(x, y)) continue;
    // Keep outer perimeter corridor largely navigable so flanking is always crisp
    if ((x === 1 || x === w - 2) && rng() < 0.72) continue;
    if ((y === 1 || y === h - 2) && rng() < 0.72) continue;

    tiles[y][x] = rng() < 0.68 ? 1 : 2;
    if (isFullyConnected(tiles, w, h, spawnGx, spawnGy)) {
      placed++;
    } else {
      tiles[y][x] = 0;
    }
  }

  // Collect all reachable interior open cells sorted by distance from spawn
  const distMap = bfsDistances(tiles, w, h, spawnGx, spawnGy);
  const openCells: { x: number; y: number; d: number }[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const d = distMap[y * w + x];
      if (d >= 0 && tiles[y][x] === 0) {
        openCells.push({ x, y, d });
      }
    }
  }

  // Place hiding zones spaced nicely across corridors
  const hideCount = Math.min(7, 4 + Math.floor(tier / 2));
  const hides: Vec2[] = [];
  for (let tries = 0; tries < 80 && hides.length < hideCount; tries++) {
    const pick = openCells[Math.floor(rng() * openCells.length)];
    if (!pick || pick.d < 2 || isReserved(pick.x, pick.y)) continue;
    if (hides.some((p) => Math.hypot(p.x - pick.x, p.y - pick.y) < 2.6)) continue;
    tiles[pick.y][pick.x] = 3;
    hides.push({ x: pick.x, y: pick.y });
  }

  // Objective rotation
  const objPool: ObjectiveKind[] = ['eliminate', 'intel', 'sabotage'];
  const objective = objPool[(tier + seed) % objPool.length];
  const interactives: InteractiveDef[] = [];
  const usedKey = new Set<string>([`${spawnGx},${spawnGy}`, `${exitGx},${exitGy}`]);

  const placeItem = (kind: InteractiveDef['kind'], minDist: number) => {
    const candidates = openCells.filter(
      (cell) => cell.d >= minDist && !usedKey.has(`${cell.x},${cell.y}`) && tiles[cell.y][cell.x] === 0
    );
    if (candidates.length === 0) return;
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    usedKey.add(`${chosen.x},${chosen.y}`);
    interactives.push({
      id: `${kind}_${interactives.length}`,
      kind,
      x: chosen.x + 0.5,
      y: chosen.y + 0.5,
    });
  };

  if (objective === 'intel') {
    const count = Math.min(4, 3 + Math.floor(tier / 5));
    for (let i = 0; i < count; i++) placeItem('intel', 4);
  } else if (objective === 'sabotage') {
    const count = Math.min(3, 2 + Math.floor(tier / 4));
    for (let i = 0; i < count; i++) placeItem('terminal', 4);
  }
  placeItem('coin_cache', 3);
  placeItem('coin_cache', 5);
  placeItem('gem_cache', 6);
  if (tier >= 4) placeItem('medkit', 5);

  // Spawn varied guards with multi-node patrol segments
  const enemyCount = Math.min(9, 3 + Math.floor(tier * 0.65));
  const enemies: EnemySpawn[] = [];
  const enemyCoords: Vec2[] = [];

  for (let i = 0; i < enemyCount; i++) {
    const pool = openCells.filter(
      (cell) =>
        cell.d >= 4 &&
        tiles[cell.y][cell.x] === 0 &&
        !enemyCoords.some((e) => Math.hypot(e.x - cell.x, e.y - cell.y) < 2.2)
    );
    if (pool.length === 0) break;
    const home = pool[Math.floor(rng() * pool.length)];
    enemyCoords.push({ x: home.x, y: home.y });

    const r = rng();
    let kind: EnemyKind = 'scout';
    if (tier >= 6 && r > 0.78) kind = 'heavy';
    else if (tier >= 4 && r > 0.62) kind = 'drone';
    else if (tier >= 3 && r > 0.42) kind = 'hunter';
    else if (tier >= 2 && r > 0.25) kind = 'sentry';

    // Pick a reachable nearby waypoint along a clean straight corridor if possible
    const patrol: Vec2[] = [c(home.x, home.y)];
    if (kind !== 'sentry') {
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].sort(() => rng() - 0.5);
      for (const [dx, dy] of dirs) {
        let len = 0;
        let nx = home.x;
        let ny = home.y;
        while (len < 4) {
          const tx = nx + dx;
          const ty = ny + dy;
          if (tx <= 0 || ty <= 0 || tx >= w - 1 || ty >= h - 1) break;
          if (tiles[ty][tx] === 1 || tiles[ty][tx] === 2) break;
          nx = tx;
          ny = ty;
          len++;
        }
        if (len >= 2) {
          patrol.push(c(nx, ny));
          break;
        }
      }
    }

    const facing =
      patrol.length > 1
        ? Math.atan2(patrol[1].y - patrol[0].y, patrol[1].x - patrol[0].x)
        : rng() * Math.PI * 2;

    enemies.push({
      kind,
      x: home.x + 0.5,
      y: home.y + 0.5,
      facing,
      patrol,
      sweepArc: 1.15,
      sweepSpeed: 1.2 + rng() * 0.4,
    });
  }

  const labelMap: Record<ObjectiveKind, string> = {
    eliminate: 'Neutralize Guards',
    intel: 'Collect Data Cores',
    sabotage: 'Hack Terminals',
    keycard: 'Unlock & Escape',
  };

  const baseId = baseLevelId ?? 100 + tier;
  return {
    id: baseId,
    name: baseLevelId ? `Sector ${String(baseLevelId).padStart(2, '0')} Remix` : `Endless Floor ${tier}`,
    subtitle: `Seed #${String(seed % 9999).padStart(4, '0')} · Procedural`,
    biome,
    objective,
    objectiveLabel: labelMap[objective],
    isProcedural: true,
    seed,
    width: w,
    height: h,
    tiles,
    spawn: c(spawnGx, spawnGy),
    extraction: c(exitGx, exitGy),
    doors: [],
    interactives,
    enemies,
    rewardCoins: 110 + tier * 28,
    rewardGems: 5 + Math.floor(tier * 1.4),
    parTime: 34 + tier * 4,
    star2Score: 1400 + tier * 260,
    star3Score: 2100 + tier * 360,
  };
}

function bfsDistances(tiles: TileType[][], w: number, h: number, sx: number, sy: number): Int16Array {
  const dist = new Int16Array(w * h);
  dist.fill(-1);
  const qx: number[] = [sx];
  const qy: number[] = [sy];
  dist[sy * w + sx] = 0;
  let head = 0;
  while (head < qx.length) {
    const cx = qx[head];
    const cy = qy[head];
    head++;
    const cd = dist[cy * w + cx];
    const nbs = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];
    for (const [nx, ny] of nbs) {
      if (nx <= 0 || ny <= 0 || nx >= w - 1 || ny >= h - 1) continue;
      if (tiles[ny][nx] === 1 || tiles[ny][nx] === 2) continue;
      const idx = ny * w + nx;
      if (dist[idx] === -1) {
        dist[idx] = cd + 1;
        qx.push(nx);
        qy.push(ny);
      }
    }
  }
  return dist;
}

function isFullyConnected(tiles: TileType[][], w: number, h: number, sx: number, sy: number): boolean {
  const dist = bfsDistances(tiles, w, h, sx, sy);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if ((tiles[y][x] === 0 || tiles[y][x] === 3) && dist[y * w + x] === -1) {
        return false;
      }
    }
  }
  return true;
}

export function getLevelById(id: number): LevelDef {
  if (id === 0) return TUTORIAL_LEVEL;
  if (id >= 100) return generateProceduralLevel(id - 100);
  return CAMPAIGN_LEVELS.find((l) => l.id === id) ?? CAMPAIGN_LEVELS[0];
}
