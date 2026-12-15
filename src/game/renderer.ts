import { BIOMES } from './data';
import { EffectPools } from './pools';
import {
  AmbientSpec,
  BiomeTheme,
  CharacterDef,
  DecoyEntity,
  DoorEntity,
  EnemyEntity,
  InteractiveEntity,
  LevelDef,
  PlayerEntity,
  Vec2,
} from './types';

export const ISO_X = 38;
export const ISO_Y = 22.5;
export const WALL_H = 39;
export const CRATE_H = 20;

export interface CameraState {
  x: number; // world tile center X
  y: number; // world tile center Y
  zoom: number;
  shakeX: number;
  shakeY: number;
  viewW: number;
  viewH: number;
}

export interface RenderState {
  level: LevelDef;
  character: CharacterDef;
  player: PlayerEntity;
  enemies: EnemyEntity[];
  doors: DoorEntity[];
  interactives: InteractiveEntity[];
  decoy: DecoyEntity;
  pools: EffectPools;
  ambient: AmbientSpec[];
  camera: CameraState;
  time: number;
  extractionReady: boolean;
  strikeCandidateId: number | null;
  strikeBlockedId: number | null;
  alertRatio: number;
  tutorialBeacon: Vec2 | null;
  isAttractMode: boolean;
}

/** Project world tile coordinates + elevation Z (px at zoom=1) to screen pixels */
export function worldToScreen(cam: CameraState, wx: number, wy: number, z = 0): Vec2 {
  const rx = wx - cam.x;
  const ry = wy - cam.y;
  return {
    x: cam.viewW * 0.5 + (rx - ry) * ISO_X * cam.zoom + cam.shakeX,
    y: cam.viewH * 0.5 + ((rx + ry) * ISO_Y - z) * cam.zoom + cam.shakeY,
  };
}

/** Inverse-project a screen tap/click back onto the z = 0 world floor plane */
export function screenToWorld(cam: CameraState, sx: number, sy: number): Vec2 {
  const dx = (sx - cam.viewW * 0.5 - cam.shakeX) / (ISO_X * cam.zoom);
  const dy = (sy - cam.viewH * 0.5 - cam.shakeY) / (ISO_Y * cam.zoom);
  return {
    x: cam.x + (dx + dy) * 0.5,
    y: cam.y + (dy - dx) * 0.5,
  };
}

/** Convert screen-aligned input (e.g., WASD) into unit direction vector in world tile coords */
export function screenDirToWorld(ix: number, iy: number): Vec2 {
  const wx = ix / ISO_X + iy / ISO_Y;
  const wy = iy / ISO_Y - ix / ISO_X;
  const len = Math.hypot(wx, wy);
  return len > 1e-4 ? { x: wx / len, y: wy / len } : { x: 0, y: 0 };
}

function hash2(x: number, y: number): number {
  let n = x * 374761393 + y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

interface DrawItem {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

/** Grounded tactical operative. Same silhouette language as the guards. */
export function drawHunterFigure(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  def: CharacterDef,
  facingScreenAngle: number,
  opts: {
    walkCycle: number;
    speedRatio: number;
    idleTime: number;
    hidden: boolean;
    cloaked: boolean;
    overdrive: boolean;
    hurtFlash: number;
    actionTimer: number;
    scarfScreen?: Vec2[];
    silhouetteOnly?: boolean;
  }
): void {
  const {
    walkCycle,
    speedRatio,
    idleTime,
    hidden,
    cloaked,
    overdrive,
    hurtFlash,
    actionTimer,
    scarfScreen,
    silhouetteOnly,
  } = opts;

  ctx.save();

  const crouch = hidden ? 0.9 : 1;
  const breathe = Math.sin(idleTime * 1.7) * 0.7 * scale;
  const bob = Math.abs(Math.sin(walkCycle)) * 2.4 * speedRatio * scale;
  const lean = speedRatio * 2.2 * scale;

  const bodyX = sx + Math.cos(facingScreenAngle) * lean;
  const bodyY = sy - bob + breathe + Math.sin(facingScreenAngle) * lean * 0.35;

  const baseAlpha = silhouetteOnly ? 0.42 : cloaked ? 0.34 : hidden ? 0.62 : 1;
  ctx.globalAlpha = baseAlpha;

  const cloth = silhouetteOnly ? '#1a1714' : hurtFlash > 0 ? '#f4e6d4' : def.cloakColor;
  const shade = silhouetteOnly ? '#12100e' : hurtFlash > 0 ? '#ffffff' : def.cloakShadow;
  const trim = silhouetteOnly ? '#c4a574' : overdrive ? '#e6d3b0' : def.trimColor;
  const skin = '#c4a88a';
  const visualStyle = def.visualStyle ?? 'hooded';
  const shoulderWidth = visualStyle === 'brute' ? 13.5 : visualStyle === 'armored' ? 10.5 : visualStyle === 'engineer' || visualStyle === 'scavenger' ? 10 : visualStyle === 'recon' || visualStyle === 'assassin' ? 5.4 : visualStyle === 'specter' ? 7 : 8.2;
  const torsoBottom = visualStyle === 'ronin' ? 4 : visualStyle === 'medic' ? -2 : 1;

  if (!silhouetteOnly) {
    ctx.fillStyle = 'rgba(12, 10, 8, 0.48)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * scale, 11 * scale, 5.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (scarfScreen && scarfScreen.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = def.scarfColor;
      for (let i = 0; i < scarfScreen.length - 1; i++) {
        const tt = i / (scarfScreen.length - 1);
        const p0 = scarfScreen[i];
        const p1 = scarfScreen[i + 1];
        ctx.globalAlpha = baseAlpha * (0.85 - tt * 0.6);
        ctx.lineWidth = (4.2 - tt * 2.6) * scale;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = baseAlpha;
    }
  }

  const stride = Math.sin(walkCycle) * 4.6 * speedRatio * scale;
  const sideX = -Math.sin(facingScreenAngle) * 3.6 * scale;
  const fwdX = Math.cos(facingScreenAngle) * stride;
  const fwdY = Math.sin(facingScreenAngle) * stride * 0.5;

  // Boots planted on the ground plane
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(sx - sideX + fwdX, sy + fwdY * 0.35, 3.4 * scale, 2.1 * scale, facingScreenAngle * 0.2, 0, Math.PI * 2);
  ctx.ellipse(sx + sideX - fwdX, sy - fwdY * 0.35, 3.4 * scale, 2.1 * scale, facingScreenAngle * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Trousers
  ctx.strokeStyle = shade;
  ctx.lineWidth = 3.1 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bodyX - sideX * 0.35, bodyY - 6 * crouch * scale);
  ctx.lineTo(sx - sideX + fwdX, sy + fwdY * 0.15);
  ctx.moveTo(bodyX + sideX * 0.35, bodyY - 6 * crouch * scale);
  ctx.lineTo(sx + sideX - fwdX, sy - fwdY * 0.15);
  ctx.stroke();

  const hTorso = 20 * crouch * scale;
  // Character-specific body silhouettes: armour, fitted recon suit, split coat and utility jacket.
  ctx.fillStyle = cloth;
  ctx.beginPath();
  if (visualStyle === 'ronin') {
    ctx.moveTo(bodyX - 7.2 * scale, bodyY - torsoBottom * scale);
    ctx.lineTo(bodyX - 6.2 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 6.2 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 7.2 * scale, bodyY - torsoBottom * scale);
    ctx.lineTo(bodyX + 3.2 * scale, bodyY + 5 * scale);
    ctx.lineTo(bodyX, bodyY - 1 * scale);
    ctx.lineTo(bodyX - 3.2 * scale, bodyY + 5 * scale);
  } else if (visualStyle === 'armored' || visualStyle === 'brute') {
    ctx.moveTo(bodyX - shoulderWidth * scale, bodyY - 5 * scale);
    ctx.lineTo(bodyX - 8.5 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 8.5 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + shoulderWidth * scale, bodyY - 5 * scale);
    ctx.lineTo(bodyX + 6.5 * scale, bodyY + 1 * scale);
    ctx.lineTo(bodyX - 6.5 * scale, bodyY + 1 * scale);
  } else if (visualStyle === 'recon' || visualStyle === 'assassin') {
    ctx.moveTo(bodyX - 6 * scale, bodyY);
    ctx.lineTo(bodyX - 5.7 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 5.7 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 6 * scale, bodyY);
    ctx.closePath();
  } else {
    ctx.moveTo(bodyX - shoulderWidth * scale, bodyY - 1 * scale);
    ctx.lineTo(bodyX - 7.2 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + 7.2 * scale, bodyY - hTorso);
    ctx.lineTo(bodyX + shoulderWidth * scale, bodyY - 1 * scale);
    ctx.quadraticCurveTo(bodyX + 1 * scale, bodyY + 3.2 * scale, bodyX - shoulderWidth * scale, bodyY - 1 * scale);
  }
  ctx.closePath();
  ctx.fill();

  if (visualStyle === 'armored' || visualStyle === 'engineer' || visualStyle === 'brute' || visualStyle === 'scavenger') {
    ctx.fillStyle = shade;
    ctx.fillRect(bodyX - 10 * scale, bodyY - hTorso + 3 * scale, 5 * scale, 8 * scale);
    ctx.fillRect(bodyX + 5 * scale, bodyY - hTorso + 3 * scale, 5 * scale, 8 * scale);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.4 * scale;
    ctx.strokeRect(bodyX - 5 * scale, bodyY - 13 * scale, 10 * scale, 7 * scale);
  } else if (visualStyle === 'medic') {
    ctx.fillStyle = trim;
    ctx.fillRect(bodyX - 1.2 * scale, bodyY - 15 * scale, 2.4 * scale, 9 * scale);
    ctx.fillRect(bodyX - 4.5 * scale, bodyY - 11.5 * scale, 9 * scale, 2.4 * scale);
  }

  // Signature silhouette gear remains readable at the game's small isometric scale.
  if (visualStyle === 'brute') {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(bodyX - 14 * scale, bodyY - 17 * scale);
    ctx.lineTo(bodyX - 19 * scale, bodyY - 10 * scale);
    ctx.lineTo(bodyX - 13 * scale, bodyY - 4 * scale);
    ctx.lineTo(bodyX - 9 * scale, bodyY - 11 * scale);
    ctx.moveTo(bodyX + 14 * scale, bodyY - 17 * scale);
    ctx.lineTo(bodyX + 19 * scale, bodyY - 10 * scale);
    ctx.lineTo(bodyX + 13 * scale, bodyY - 4 * scale);
    ctx.lineTo(bodyX + 9 * scale, bodyY - 11 * scale);
    ctx.fill();
  } else if (visualStyle === 'specter') {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(bodyX - 5 * scale, bodyY - 15 * scale);
    ctx.lineTo(bodyX - 11 * scale, bodyY + 8 * scale);
    ctx.lineTo(bodyX, bodyY + 3 * scale);
    ctx.lineTo(bodyX + 11 * scale, bodyY + 8 * scale);
    ctx.lineTo(bodyX + 5 * scale, bodyY - 15 * scale);
    ctx.closePath();
    ctx.fill();
  } else if (visualStyle === 'scavenger') {
    ctx.fillStyle = shade;
    ctx.fillRect(bodyX - 12 * scale, bodyY - 17 * scale, 5 * scale, 13 * scale);
    ctx.fillRect(bodyX + 7 * scale, bodyY - 14 * scale, 6 * scale, 10 * scale);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(bodyX - 10 * scale, bodyY - 16 * scale);
    ctx.lineTo(bodyX - 10 * scale, bodyY - 22 * scale);
    ctx.lineTo(bodyX - 3 * scale, bodyY - 22 * scale);
    ctx.stroke();
  }

  // Shade fold
  if (!silhouetteOnly) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(bodyX - 1.2 * scale, bodyY - hTorso + 2 * scale);
    ctx.lineTo(bodyX + 3.4 * scale, bodyY - 2 * scale);
    ctx.lineTo(bodyX + 6.4 * scale, bodyY - hTorso + 3 * scale);
    ctx.closePath();
    ctx.fill();
  }

  // Belt and shoulder seam — cloth, not a glow rim
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.35 * scale;
  ctx.beginPath();
  ctx.moveTo(bodyX - 7.4 * scale, bodyY - 5.5 * scale);
  ctx.lineTo(bodyX + 7.6 * scale, bodyY - 5.5 * scale);
  ctx.moveTo(bodyX - 6.6 * scale, bodyY - hTorso + 1.5 * scale);
  ctx.lineTo(bodyX + 6.6 * scale, bodyY - hTorso + 1.5 * scale);
  ctx.stroke();

  // Arms
  const armSwing = Math.sin(walkCycle + Math.PI) * 3.2 * speedRatio * scale;
  ctx.strokeStyle = cloth;
  ctx.lineWidth = 2.6 * scale;
  ctx.beginPath();
  ctx.moveTo(bodyX - 6.5 * scale, bodyY - hTorso + 4 * scale);
  ctx.lineTo(bodyX - 8.5 * scale + fwdX * 0.3, bodyY - 6 * scale + armSwing);
  ctx.moveTo(bodyX + 6.5 * scale, bodyY - hTorso + 4 * scale);
  ctx.lineTo(bodyX + 8.2 * scale - fwdX * 0.3, bodyY - 7 * scale - armSwing);
  ctx.stroke();

  // Knife only while striking — sheathed otherwise
  const handAngle = facingScreenAngle + 0.55;
  const hx = bodyX + Math.cos(handAngle) * 8 * scale;
  const hy = bodyY - 8 * crouch * scale + Math.sin(handAngle) * 3.5 * scale;
  if (actionTimer > 0.04) {
    const weaponScale = def.bladeStyle === 'eclipse' ? 1.34 : def.bladeStyle === 'arc' ? 1.12 : 1;
    const bladeLen = (7 + actionTimer * 14) * scale * weaponScale;
    const bx = hx + Math.cos(facingScreenAngle) * bladeLen;
    const by = hy + Math.sin(facingScreenAngle) * bladeLen * 0.62;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#d9d2c5';
    ctx.lineWidth = (def.bladeStyle === 'emerald' ? 3.1 : 1.7) * scale;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    if (def.bladeStyle === 'arc') {
      const cx = (hx + bx) * 0.5 - Math.sin(facingScreenAngle) * 4.5 * scale;
      const cy = (hy + by) * 0.5 + Math.cos(facingScreenAngle) * 3 * scale;
      ctx.quadraticCurveTo(cx, cy, bx, by);
    } else {
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    if (def.bladeStyle === 'violet') {
      const offsetX = -Math.sin(facingScreenAngle) * 4.2 * scale;
      const offsetY = Math.cos(facingScreenAngle) * 2.6 * scale;
      ctx.strokeStyle = def.accentGlow;
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.moveTo(hx + offsetX, hy + offsetY);
      ctx.lineTo(bx + offsetX * 0.65, by + offsetY * 0.65);
      ctx.stroke();
    } else if (def.bladeStyle === 'eclipse') {
      ctx.strokeStyle = def.accentGlow;
      ctx.lineWidth = 2.2 * scale;
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(facingScreenAngle) * 3 * scale, hy + Math.sin(facingScreenAngle) * 1.8 * scale);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(facingScreenAngle) * 2.2 * scale, hy + Math.sin(facingScreenAngle) * 1.4 * scale);
    ctx.stroke();
    ctx.restore();
  } else if (!silhouetteOnly) {
    ctx.fillStyle = shade;
    ctx.fillRect(bodyX + 4.2 * scale, bodyY - 7 * scale, 1.6 * scale, 5.5 * scale);
  }

  // Head and soft hood
  const headY = bodyY - hTorso - 6.2 * crouch * scale;
  ctx.fillStyle = cloth;
  ctx.beginPath();
  if (visualStyle === 'armored') {
    ctx.roundRect(bodyX - 6.8 * scale, headY - 5.5 * scale, 13.6 * scale, 13 * scale, 2.5 * scale);
  } else if (visualStyle === 'recon') {
    ctx.ellipse(bodyX, headY, 5.8 * scale, 7.2 * scale, 0, 0, Math.PI * 2);
  } else if (visualStyle === 'ronin') {
    ctx.arc(bodyX, headY + 1 * scale, 5.8 * scale, Math.PI, Math.PI * 2);
    ctx.lineTo(bodyX + 5.8 * scale, headY + 3 * scale);
    ctx.lineTo(bodyX - 5.8 * scale, headY + 3 * scale);
  } else {
    ctx.arc(bodyX, headY, 6.4 * scale, 0, Math.PI * 2);
  }
  ctx.fill();
  if (visualStyle === 'ronin') {
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(bodyX - 8 * scale, headY - 3 * scale);
    ctx.lineTo(bodyX, headY - 10 * scale);
    ctx.lineTo(bodyX + 8 * scale, headY - 3 * scale);
    ctx.closePath();
    ctx.fill();
  } else if (visualStyle === 'engineer' || visualStyle === 'scavenger') {
    ctx.fillStyle = shade;
    ctx.fillRect(bodyX - 8 * scale, headY - 7 * scale, 16 * scale, 3 * scale);
    ctx.fillRect(bodyX - 5 * scale, headY - 10 * scale, 10 * scale, 4 * scale);
  } else if (visualStyle === 'medic') {
    ctx.fillStyle = trim;
    ctx.fillRect(bodyX - 5 * scale, headY - 9 * scale, 10 * scale, 3 * scale);
  } else if (visualStyle === 'armored') {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6 * scale;
    ctx.strokeRect(bodyX - 6.8 * scale, headY - 5.5 * scale, 13.6 * scale, 13 * scale);
  }

  if (!silhouetteOnly) {
    const faceShiftX = Math.cos(facingScreenAngle) * 2.6 * scale;
    const faceShiftY = Math.sin(facingScreenAngle) * 1.5 * scale;
    const facingForward = Math.sin(facingScreenAngle) > -0.72;
    if (facingForward) {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(bodyX + faceShiftX, headY + 1.1 * scale + faceShiftY, 4.2 * scale, 3.1 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      // Narrow visor slit — readable, not luminous
      ctx.fillStyle = hurtFlash > 0 ? '#fffaf3' : def.visorColor;
      ctx.fillRect(
        bodyX + faceShiftX - 3.1 * scale,
        headY + 0.3 * scale + faceShiftY,
        6.2 * scale,
        1.15 * scale
      );
      ctx.fillStyle = skin;
      ctx.fillRect(
        bodyX + faceShiftX - 1.1 * scale,
        headY + 2.3 * scale + faceShiftY,
        2.2 * scale,
        1.1 * scale
      );
    }
    // Small rank tab, not a crown sparkle
    if (def.id === 'nyx' || def.id === 'aegis') {
      ctx.fillStyle = trim;
      ctx.fillRect(bodyX - 1.1 * scale, headY - 10.2 * scale, 2.2 * scale, 3.2 * scale);
    }
  }

  ctx.restore();
}

export class IsometricRenderer {
  private floorCache: HTMLCanvasElement | null = null;
  private floorOriginX = 0;
  private floorOriginY = 0;
  private cachedLevelKey = '';
  private drawQueue: DrawItem[] = [];

  invalidateCache(): void {
    this.cachedLevelKey = '';
    this.floorCache = null;
  }

  private ensureFloorCache(level: LevelDef, theme: BiomeTheme): void {
    const key = `${level.id}_${level.biome}_${level.seed ?? 0}_${level.width}x${level.height}`;
    if (this.cachedLevelKey === key && this.floorCache) return;

    const pad = 90;
    const minX = -level.height * ISO_X;
    const maxX = level.width * ISO_X;
    const minY = -20;
    const maxY = (level.width + level.height) * ISO_Y + 40;

    const cw = Math.ceil(maxX - minX + pad * 2);
    const ch = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = (gx: number, gy: number) => ({
      x: ox + (gx - gy) * ISO_X,
      y: oy + (gx + gy) * ISO_Y,
    });

    // Soft exterior perimeter slab drop underside (makes arena float like an illuminated diorama platform!)
    const pTop = pt(0, 0);
    const pRight = pt(level.width, 0);
    const pBot = pt(level.width, level.height);
    const pLeft = pt(0, level.height);
    const slabDepth = 30;

    ctx.fillStyle = '#1a1714';
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.lineTo(pBot.x, pBot.y + slabDepth);
    ctx.lineTo(pLeft.x, pLeft.y + slabDepth);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#12100e';
    ctx.beginPath();
    ctx.moveTo(pRight.x, pRight.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.lineTo(pBot.x, pBot.y + slabDepth);
    ctx.lineTo(pRight.x, pRight.y + slabDepth);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2a2622';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y + 1);
    ctx.lineTo(pBot.x, pBot.y + 1);
    ctx.lineTo(pRight.x, pRight.y + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Ground floor tile diamonds
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.tiles[y][x];
        const a = pt(x, y);
        const b = pt(x + 1, y);
        const c = pt(x + 1, y + 1);
        const d = pt(x, y + 1);

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();

        if (tile === 3) {
          ctx.fillStyle = theme.hideBase;
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
        }
        ctx.fill();

        ctx.strokeStyle = theme.floorSeam;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Subtle procedural surface micro-detail tailored to each biome
        const h = hash2(x, y);
        const cx = (a.x + c.x) * 0.5;
        const cy = (a.y + c.y) * 0.5;

        if (tile === 0) {
          // Hand-varied surface wear. Same grammar, different material per precinct.
          if (theme.id === 'cyber') {
            if (h > 0.72) {
              ctx.fillStyle = 'rgba(20, 16, 12, 0.28)';
              ctx.beginPath();
              ctx.ellipse(cx - 4, cy + 1, 7, 3.2, 0.4, 0, Math.PI * 2);
              ctx.fill();
            } else if (h < 0.18) {
              ctx.fillStyle = theme.floorAccent;
              ctx.globalAlpha = 0.16;
              ctx.fillRect(cx - 2, cy - 1, 3, 2);
              ctx.globalAlpha = 1;
            }
          } else if (theme.id === 'lab') {
            ctx.strokeStyle = 'rgba(20, 24, 18, 0.35)';
            ctx.lineWidth = 1;
            if ((x + y) % 2 === 0) {
              ctx.beginPath();
              ctx.moveTo(cx - 14, cy);
              ctx.lineTo(cx + 14, cy);
              ctx.stroke();
            }
          } else if (theme.id === 'temple') {
            if (h > 0.4) {
              ctx.strokeStyle = 'rgba(90, 60, 30, 0.28)';
              ctx.beginPath();
              ctx.moveTo(a.x + 8, a.y + 4);
              ctx.lineTo(c.x - 10, c.y - 3);
              ctx.stroke();
            }
          } else if (theme.id === 'industrial') {
            if (h > 0.55) {
              ctx.fillStyle = 'rgba(20, 20, 22, 0.45)';
              ctx.beginPath();
              ctx.arc(cx - 6, cy, 1.3, 0, Math.PI * 2);
              ctx.arc(cx + 6, cy - 1, 1.3, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (h > 0.82) {
            ctx.fillStyle = theme.floorAccent;
            ctx.globalAlpha = 0.14;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 10, 5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }

          // Contact ambient shadow cast from adjacent upper walls (x-1 or y-1)
          const wallN = y > 0 && (level.tiles[y - 1][x] === 1 || level.tiles[y - 1][x] === 2);
          const wallW = x > 0 && (level.tiles[y][x - 1] === 1 || level.tiles[y][x - 1] === 2);
          if (wallN) {
            const heavy = level.tiles[y - 1][x] === 1;
            const sh = heavy ? 0.42 : 0.25;
            ctx.fillStyle = `rgba(3, 6, 16, ${heavy ? 0.36 : 0.22})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.lineTo(b.x + (c.x - b.x) * sh, b.y + (c.y - b.y) * sh);
            ctx.lineTo(a.x + (d.x - a.x) * sh, a.y + (d.y - a.y) * sh);
            ctx.closePath();
            ctx.fill();
          }
          if (wallW) {
            const heavy = level.tiles[y][x - 1] === 1;
            const sh = heavy ? 0.38 : 0.22;
            ctx.fillStyle = `rgba(3, 6, 16, ${heavy ? 0.32 : 0.18})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(d.x, d.y);
            ctx.lineTo(d.x + (c.x - d.x) * sh, d.y + (c.y - d.y) * sh);
            ctx.lineTo(a.x + (b.x - a.x) * sh, a.y + (b.y - a.y) * sh);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Crisp outer border highlight frame
    ctx.strokeStyle = theme.wallTopBevel;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.moveTo(pTop.x, pTop.y);
    ctx.lineTo(pRight.x, pRight.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.lineTo(pLeft.x, pLeft.y);
    ctx.closePath();
    ctx.stroke();

    this.floorCache = canvas;
    this.floorOriginX = ox;
    this.floorOriginY = oy;
    this.cachedLevelKey = key;
  }

  render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { level, camera, time, pools } = state;
    const theme = BIOMES[level.biome];
    this.ensureFloorCache(level, theme);

    const w = camera.viewW;
    const h = camera.viewH;

    // 1. Atmospheric nocturnal radial backdrop
    const bg = ctx.createRadialGradient(
      w * 0.5,
      h * 0.44,
      Math.min(w, h) * 0.08,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    bg.addColorStop(0, theme.bgInner);
    bg.addColorStop(1, theme.bgOuter);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft dusk wash — no tech grid
    const dusk = ctx.createRadialGradient(w * 0.5, h * 0.42, Math.min(w, h) * 0.2, w * 0.5, h * 0.55, Math.max(w, h) * 0.72);
    dusk.addColorStop(0, 'rgba(0,0,0,0)');
    dusk.addColorStop(1, 'rgba(8, 6, 5, 0.45)');
    ctx.fillStyle = dusk;
    ctx.fillRect(0, 0, w, h);

    // 2. Blit cached isometric ground floor layer
    if (this.floorCache) {
      const origin = worldToScreen(camera, 0, 0, 0);
      ctx.drawImage(
        this.floorCache,
        origin.x - this.floorOriginX * camera.zoom,
        origin.y - this.floorOriginY * camera.zoom,
        this.floorCache.width * camera.zoom,
        this.floorCache.height * camera.zoom
      );
    }

    // 3. Animated hiding zone grates & shadow mist
    this.drawHideZones(ctx, level, theme, camera, time);

    // 4. Extraction portal pad & whisper-faint patrol route breadcrumbs
    this.drawPatrolGuides(ctx, state.enemies, camera);
    this.drawExtractionPad(ctx, level.extraction, state.extractionReady, camera, time);

    // 5. Raycasted volumetric vision cones on the ground plane
    for (const enemy of state.enemies) {
      if (!enemy.alive || enemy.state === 'stunned') continue;
      this.drawVisionCone(ctx, enemy, camera, time);
    }

    // 6. Tap-to-move A* path ribbon & animated beacon
    if (!state.isAttractMode) {
      this.drawMovePath(ctx, state.player, state.character, camera, time);
    }

    // 7. Tutorial glowing objective waypoint beacon
    if (state.tutorialBeacon) {
      this.drawTutorialBeacon(ctx, state.tutorialBeacon, camera, time);
    }

    // 8. Expanding floor shockwave / ping rings
    for (const r of pools.rings) {
      if (!r.active) continue;
      const p = worldToScreen(camera, r.x, r.y, r.z);
      const t = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.lineWidth = r.lineWidth * camera.zoom * (1 - t * 0.45);
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y,
        r.radius * ISO_X * 1.32 * camera.zoom,
        r.radius * ISO_Y * 1.32 * camera.zoom,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // 9. Ghost last-known markers & mirage decoy rings
    for (const enemy of state.enemies) {
      if (!enemy.alive || !enemy.lastSeen || (enemy.state !== 'search' && enemy.state !== 'suspicious')) {
        continue;
      }
      const lp = worldToScreen(camera, enemy.lastSeen.x, enemy.lastSeen.y, 0);
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6 * camera.zoom;
      ctx.beginPath();
      ctx.ellipse(lp.x, lp.y, 13 * camera.zoom, 7.6 * camera.zoom, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.24)';
      ctx.beginPath();
      ctx.arc(lp.x, lp.y - 18 * camera.zoom, 7 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Shadow afterimage trails
    for (const a of pools.afterimages) {
      if (!a.active) continue;
      const p = worldToScreen(camera, a.x, a.y, 0);
      const alpha = (a.life / a.maxLife) * 0.45;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 16 * camera.zoom, 9 * camera.zoom, 17 * camera.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 11. Build depth-sorted queue for 3D walls, crates, doors, interactives, pickups, enemies, player & decoy
    const queue = this.drawQueue;
    queue.length = 0;

    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.tiles[y][x];
        if (tile === 1 || tile === 2) {
          const tx = x;
          const ty = y;
          const isTall = tile === 1;
          queue.push({
            depth: tx + ty + 1.0,
            draw: (c) => this.drawBlock(c, level, theme, tx, ty, isTall, camera),
          });
        }
      }
    }

    for (const door of state.doors) {
      queue.push({
        depth: door.x + door.y + 1.0,
        draw: (c) => this.drawDoor(c, door, theme, camera, time),
      });
    }

    for (const item of state.interactives) {
      if (item.collected) continue;
      queue.push({
        depth: item.x + item.y - 0.1,
        draw: (c) => this.drawInteractive(c, item, camera, time),
      });
    }

    for (const pk of pools.pickups) {
      if (!pk.active) continue;
      queue.push({
        depth: pk.x + pk.y,
        draw: (c) => this.drawPickup(c, pk, camera, time),
      });
    }

    if (state.decoy.active) {
      queue.push({
        depth: state.decoy.x + state.decoy.y,
        draw: (c) => this.drawDecoy(c, state.decoy, state.character, camera, time),
      });
    }

    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      queue.push({
        depth: enemy.x + enemy.y,
        draw: (c) =>
          this.drawEnemy(
            c,
            enemy,
            camera,
            time,
            enemy.id === state.strikeCandidateId,
            enemy.id === state.strikeBlockedId,
            enemy.id === state.player.lockedEnemyId
          ),
      });
    }

    // Player depth entry
    const pScarfScreen = state.player.scarf.map((pt, i) =>
      worldToScreen(camera, pt.x, pt.y, Math.max(8, 22 - i * 2.6))
    );
    const pFacingScreen = Math.atan2(
      (Math.cos(state.player.facing) + Math.sin(state.player.facing)) * ISO_Y,
      (Math.cos(state.player.facing) - Math.sin(state.player.facing)) * ISO_X
    );
    const pSpeed = Math.hypot(state.player.vx, state.player.vy);
    const pSpeedRatio = Math.min(1, pSpeed / Math.max(0.1, state.player.speed));
    const isCloaked =
      state.character.abilityId === 'cloak' && state.player.abilityActiveTimer > 0;
    const isOverdrive =
      state.character.abilityId === 'overdrive' && state.player.abilityActiveTimer > 0;

    queue.push({
      depth: state.player.x + state.player.y,
      draw: (c) => {
        const sp = worldToScreen(camera, state.player.x, state.player.y, 0);
        drawHunterFigure(c, sp.x, sp.y, camera.zoom, state.character, pFacingScreen, {
          walkCycle: state.player.walkCycle,
          speedRatio: pSpeedRatio,
          idleTime: state.player.idleTime,
          hidden: state.player.hidden,
          cloaked: isCloaked,
          overdrive: isOverdrive,
          hurtFlash: state.player.hurtFlash,
          actionTimer: state.player.actionTimer,
          scarfScreen: pScarfScreen,
        });
      },
    });

    queue.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < queue.length; i++) {
      queue[i].draw(ctx);
    }

    // 12. Crisp holographic silhouette outline whenever the hunter ducks behind a tall front wall
    if (state.player.occluded) {
      const sp = worldToScreen(camera, state.player.x, state.player.y, 0);
      drawHunterFigure(ctx, sp.x, sp.y, camera.zoom, state.character, pFacingScreen, {
        walkCycle: state.player.walkCycle,
        speedRatio: pSpeedRatio,
        idleTime: state.player.idleTime,
        hidden: state.player.hidden,
        cloaked: isCloaked,
        overdrive: isOverdrive,
        hurtFlash: 0,
        actionTimer: state.player.actionTimer,
        silhouetteOnly: true,
      });
    }

    // 13. Enemy alert gauges rendered crisp above wall heights so never obstructed
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      this.drawEnemyOverheadUI(ctx, enemy, camera, time);
    }

    // 14. Glowing arcade energy projectiles
    for (const pr of pools.projectiles) {
      if (!pr.active) continue;
      const head = worldToScreen(camera, pr.x, pr.y, 17);
      const tail = worldToScreen(camera, pr.x - pr.vx * 0.045, pr.y - pr.vy * 0.045, 17);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 2.4 * camera.zoom;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 244, 230, 0.7)';
      ctx.lineWidth = 1 * camera.zoom;
      ctx.stroke();
      ctx.restore();
    }

    // 15. Stylized twin-ribbon non-graphic energy slashes
    for (const s of pools.slashes) {
      if (!s.active) continue;
      const sp = worldToScreen(camera, s.x, s.y, 18);
      const t = 1 - s.life / s.maxLife;
      const rad = s.radius * 44 * camera.zoom * (0.72 + t * 0.55);
      const sa = Math.atan2(
        (Math.cos(s.angle) + Math.sin(s.angle)) * ISO_Y,
        (Math.cos(s.angle) - Math.sin(s.angle)) * ISO_X
      );
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sa);
      ctx.scale(1.15, 0.72);
      ctx.globalAlpha = 1 - t;

      // Primary glowing crescent
      ctx.strokeStyle = s.color;
      ctx.lineWidth = (11 * (1 - t) + 1.5) * camera.zoom;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rad, -1.35 + t * 0.5, 1.35 + t * 0.3);
      ctx.stroke();

      // Secondary counter arc
      ctx.strokeStyle = s.colorAlt;
      ctx.lineWidth = (6 * (1 - t) + 1) * camera.zoom;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.78, Math.PI - 1.1, Math.PI + 1.1);
      ctx.stroke();

      // White-hot center streak
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * (1 - t) * camera.zoom;
      ctx.beginPath();
      ctx.moveTo(-rad * 1.1, 0);
      ctx.lineTo(rad * 1.1, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 16. Pooled burst particles
    for (const p of pools.particles) {
      if (!p.active) continue;
      const sp = worldToScreen(camera, p.x, p.y, p.z);
      const t = p.life / p.maxLife;
      const sz = p.size * camera.zoom * (p.shape === 'smoke' ? 1.5 - t * 0.5 : 0.35 + t * 0.65);
      ctx.save();
      ctx.globalAlpha = t * p.alpha;
      ctx.fillStyle = p.color;
      ctx.translate(sp.x, sp.y);
      if (p.shape === 'cube') {
        ctx.rotate(p.rotation);
        ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      } else if (p.shape === 'spark') {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-sz * 1.2, -sz * 0.25, sz * 2.4, sz * 0.5);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 17. Atmospheric biome particles
    this.drawAmbient(ctx, state.ambient, theme, w, h, time);

    // 18. Crisp floating combat / score callout popups
    for (const ft of pools.texts) {
      if (!ft.active) continue;
      const sp = worldToScreen(camera, ft.x, ft.y, ft.z);
      const t = 1 - ft.life / ft.maxLife;
      const pop = t < 0.16 ? 0.65 + (t / 0.16) * 0.52 : 1.17 - Math.min(0.17, (t - 0.16) * 0.5);
      ctx.save();
      ctx.globalAlpha = t > 0.65 ? Math.max(0, (1 - t) / 0.35) : 1;
      const fontSize = Math.round(13.5 * ft.scale * pop * Math.max(0.85, camera.zoom));
      ctx.font = `800 ${fontSize}px "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(4, 7, 18, 0.9)';
      ctx.strokeText(ft.text, sp.x, sp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sp.x, sp.y);
      ctx.restore();
    }

    // 19. Off-screen directional cue arrow toward Extraction or nearest primary target
    if (!state.isAttractMode) {
      if (state.extractionReady) {
        this.drawOffscreenIndicator(ctx, camera, level.extraction, '#c4a574', 'EXIT', time);
      } else {
        const cue = this.findNearestObjectiveCue(state);
        if (cue) {
          this.drawOffscreenIndicator(ctx, camera, cue.pos, cue.color, cue.label, time);
        }
      }
    }

    // 20. Subtle edge danger vignette when spotted or hurt
    const danger = Math.max(state.alertRatio * 0.42, state.player.hurtFlash * 0.65);
    if (!state.isAttractMode && danger > 0.02) {
      const pulse = 0.8 + Math.sin(time * 9) * 0.2;
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.3,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      vig.addColorStop(0, 'rgba(244, 63, 94, 0)');
      vig.addColorStop(1, `rgba(244, 63, 94, ${Math.min(0.52, danger * pulse)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawPatrolGuides(
    ctx: CanvasRenderingContext2D,
    enemies: EnemyEntity[],
    cam: CameraState
  ): void {
    const z = cam.zoom;
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.lineWidth = 1.6 * z;
    ctx.setLineDash([4 * z, 7 * z]);
    for (const e of enemies) {
      if (!e.alive || e.patrol.length < 2) continue;
      ctx.beginPath();
      const p0 = worldToScreen(cam, e.patrol[0].x, e.patrol[0].y, 1);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < e.patrol.length; i++) {
        const pi = worldToScreen(cam, e.patrol[i].x, e.patrol[i].y, 1);
        ctx.lineTo(pi.x, pi.y);
      }
      if (e.patrol.length > 2) ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
      for (const wp of e.patrol) {
        const p = worldToScreen(cam, wp.x, wp.y, 1);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.3 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private findNearestObjectiveCue(
    state: RenderState
  ): { pos: Vec2; color: string; label: string } | null {
    const { level, player, interactives, enemies } = state;
    const candidates: { pos: Vec2; color: string; label: string }[] = [];

    if (level.objective === 'intel') {
      for (const it of interactives) {
        if (it.kind === 'intel' && !it.collected) {
          candidates.push({ pos: { x: it.x, y: it.y }, color: '#d4b483', label: 'CORE' });
        }
      }
    } else if (level.objective === 'sabotage') {
      for (const it of interactives) {
        if (it.kind === 'terminal' && !it.activated) {
          candidates.push({ pos: { x: it.x, y: it.y }, color: '#c4a574', label: 'HACK' });
        }
      }
    } else if (level.objective === 'keycard' && state.doors.some((d) => !d.open)) {
      for (const it of interactives) {
        if (it.kind === 'keycard' && !it.collected) {
          candidates.push({ pos: { x: it.x, y: it.y }, color: '#d4b483', label: 'KEY' });
        }
      }
    } else {
      for (const e of enemies) {
        if (e.alive) {
          candidates.push({ pos: { x: e.x, y: e.y }, color: '#fb7185', label: 'FOE' });
        }
      }
    }

    let best: { pos: Vec2; color: string; label: string } | null = null;
    let bestD = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(c.pos.x - player.x, c.pos.y - player.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private drawHideZones(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    theme: BiomeTheme,
    cam: CameraState,
    time: number
  ): void {
    const z = cam.zoom;
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        if (level.tiles[y][x] !== 3) continue;
        const center = worldToScreen(cam, x + 0.5, y + 0.5, 0);
        const pulse = 0.65 + Math.sin(time * 2.8 + x * 1.1 + y * 0.7) * 0.25;

        ctx.save();
        ctx.fillStyle = `rgba(18, 16, 12, ${0.28 + pulse * 0.18})`;
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, ISO_X * 0.42 * z, ISO_Y * 0.42 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.hideGlow;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.1 * z;
        if (theme.id === 'temple' || theme.id === 'cyber') {
          // Low cover: a pair of stone planters / reed clumps
          ctx.fillStyle = theme.hideMist;
          ctx.globalAlpha = 0.7;
          ctx.beginPath();
          ctx.ellipse(center.x - 6 * z, center.y + 1 * z, 7 * z, 4 * z, 0, 0, Math.PI * 2);
          ctx.ellipse(center.x + 5 * z, center.y - 1 * z, 6 * z, 3.4 * z, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.id === 'industrial' || theme.id === 'lab') {
          ctx.strokeStyle = 'rgba(40, 40, 36, 0.7)';
          ctx.globalAlpha = 0.8;
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(center.x - 10 * z, center.y + i * 3.2 * z);
            ctx.lineTo(center.x + 10 * z, center.y + i * 3.2 * z);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = theme.hideMist;
          ctx.beginPath();
          ctx.ellipse(center.x, center.y - 2 * z, 12 * z, 6 * z, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  private drawExtractionPad(
    ctx: CanvasRenderingContext2D,
    pos: Vec2,
    ready: boolean,
    cam: CameraState,
    time: number
  ): void {
    const p = worldToScreen(cam, pos.x, pos.y, 0);
    const z = cam.zoom;
    const primary = ready ? '#c4a574' : '#6b645c';
    const secondary = ready ? '#6e7a48' : '#4a433b';

    ctx.save();
    // Vertical soft energy cylinder glow
    if (ready) {
      const colGrad = ctx.createLinearGradient(p.x, p.y - 56 * z, p.x, p.y + 8 * z);
      colGrad.addColorStop(0, 'rgba(196, 165, 116, 0)');
      colGrad.addColorStop(1, 'rgba(196, 165, 116, 0.22)');
      ctx.fillStyle = colGrad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 24 * z, 13.5 * z, 0, 0, Math.PI);
      ctx.lineTo(p.x - 24 * z, p.y - 52 * z);
      ctx.lineTo(p.x + 24 * z, p.y - 52 * z);
      ctx.closePath();
      ctx.fill();
    }

    // Concentric base rings
    ctx.strokeStyle = primary;
    ctx.lineWidth = (ready ? 2.6 : 1.7) * z;
    ctx.globalAlpha = ready ? 0.92 : 0.45;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 22 * z, 12.8 * z, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, ISO_Y / ISO_X);
    ctx.rotate(time * (ready ? 2.1 : 0.4));
    ctx.strokeStyle = secondary;
    ctx.setLineDash([7 * z, 6 * z]);
    ctx.lineWidth = 2.2 * z;
    ctx.beginPath();
    ctx.arc(0, 0, 15.5 * z, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Label floating above portal
    const floatY = Math.sin(time * 3.6) * 3.2 * z;
    ctx.font = `800 ${Math.round(10 * z)}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = ready ? '#e6d3b0' : '#a39888';
    ctx.globalAlpha = ready ? 0.96 : 0.55;
    ctx.fillText(ready ? 'EXTRACT' : 'LOCKED', p.x, p.y - (ready ? 26 : 16) * z + floatY);
    ctx.restore();
  }

  private drawVisionCone(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyEntity,
    cam: CameraState,
    time: number
  ): void {
    const pts = enemy.conePoints;
    if (pts.length < 2) return;

    const origin = worldToScreen(cam, enemy.x, enemy.y, 3);
    const maxR = enemy.visionRange * ISO_X * 1.28 * cam.zoom;

    let innerCol = 'rgba(250, 204, 21, 0.30)';
    let outerCol = 'rgba(250, 204, 21, 0.05)';
    let edgeCol = 'rgba(253, 224, 71, 0.52)';

    if (enemy.state === 'alert') {
      const p = 0.48 + Math.sin(time * 14) * 0.09;
      innerCol = `rgba(244, 63, 94, ${p})`;
      outerCol = 'rgba(244, 63, 94, 0.12)';
      edgeCol = 'rgba(251, 113, 133, 0.88)';
    } else if (enemy.state === 'suspicious' || enemy.state === 'search') {
      innerCol = 'rgba(251, 146, 60, 0.39)';
      outerCol = 'rgba(251, 146, 60, 0.08)';
      edgeCol = 'rgba(253, 186, 116, 0.72)';
    } else if (enemy.kind === 'drone') {
      innerCol = 'rgba(196, 165, 116, 0.28)';
      outerCol = 'rgba(110, 122, 72, 0.06)';
      edgeCol = 'rgba(212, 180, 131, 0.55)';
    }

    const grad = ctx.createRadialGradient(origin.x, origin.y, 4, origin.x, origin.y, maxR);
    grad.addColorStop(0, innerCol);
    grad.addColorStop(1, outerCol);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    for (let i = 0; i < pts.length; i++) {
      const sp = worldToScreen(cam, pts[i].x, pts[i].y, 2);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner diegetic detection ramp fill growing outward as alertMeter increases
    if (enemy.alertMeter > 0.04 && enemy.state !== 'alert') {
      const m = Math.min(1, enemy.alertMeter);
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      for (let i = 0; i < pts.length; i++) {
        const wx = enemy.x + (pts[i].x - enemy.x) * m;
        const wy = enemy.y + (pts[i].y - enemy.y) * m;
        const sp = worldToScreen(cam, wx, wy, 2.5);
        ctx.lineTo(sp.x, sp.y);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(244, 63, 94, ${0.22 + m * 0.36})`;
      ctx.fill();
    }

    // Subtle crisp edge scan frame
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 1.3 * cam.zoom;
    ctx.beginPath();
    const first = worldToScreen(cam, pts[0].x, pts[0].y, 2);
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(first.x, first.y);
    for (let i = 1; i < pts.length; i++) {
      const sp = worldToScreen(cam, pts[i].x, pts[i].y, 2);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.lineTo(origin.x, origin.y);
    ctx.stroke();

    // Animated outward scanning wave ripple clipped gently along rays
    const wave = (time * 0.72 + enemy.id * 0.31) % 1;
    ctx.strokeStyle = edgeCol;
    ctx.globalAlpha = (1 - wave) * 0.42;
    ctx.lineWidth = 1.2 * cam.zoom;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const wx = enemy.x + (pts[i].x - enemy.x) * wave;
      const wy = enemy.y + (pts[i].y - enemy.y) * wave;
      const sp = worldToScreen(cam, wx, wy, 2.5);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawMovePath(
    ctx: CanvasRenderingContext2D,
    player: PlayerEntity,
    charDef: CharacterDef,
    cam: CameraState,
    time: number
  ): void {
    const z = cam.zoom;
    if (player.path.length > 0) {
      ctx.save();
      ctx.strokeStyle = charDef.accentGlow;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.4 * z;
      ctx.setLineDash([7 * z, 6 * z]);
      ctx.lineDashOffset = -time * 36 * z;
      ctx.beginPath();
      const start = worldToScreen(cam, player.x, player.y, 2);
      ctx.moveTo(start.x, start.y);
      for (const wp of player.path) {
        const sp = worldToScreen(cam, wp.x, wp.y, 2);
        ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (player.moveTarget) {
      const tp = worldToScreen(cam, player.moveTarget.x, player.moveTarget.y, 2);
      const pulse = 0.75 + Math.sin(time * 7) * 0.25;
      ctx.save();
      ctx.strokeStyle = charDef.accentGlow;
      ctx.globalAlpha = 0.85 * pulse;
      ctx.lineWidth = 2.2 * z;
      ctx.beginPath();
      ctx.ellipse(tp.x, tp.y, 12 * z * pulse, 7 * z * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = charDef.accentGlow;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 2.8 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawTutorialBeacon(
    ctx: CanvasRenderingContext2D,
    pos: Vec2,
    cam: CameraState,
    time: number
  ): void {
    const p = worldToScreen(cam, pos.x, pos.y, 2);
    const z = cam.zoom;
    const wave = (time * 1.4) % 1;
    const bob = Math.sin(time * 5) * 6 * z;
    ctx.save();
    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 2.5 * z;
    ctx.globalAlpha = 0.9 - wave * 0.7;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (14 + wave * 20) * z, (8 + wave * 12) * z, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Floating crisp downward chevron arrow
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#c4a574';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30 * z + bob);
    ctx.lineTo(p.x - 10 * z, p.y - 44 * z + bob);
    ctx.lineTo(p.x + 10 * z, p.y - 44 * z + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBlock(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    theme: BiomeTheme,
    gx: number,
    gy: number,
    isTall: boolean,
    cam: CameraState
  ): void {
    const h = isTall ? WALL_H : CRATE_H;
    const z = cam.zoom;
    const t0 = worldToScreen(cam, gx, gy, h);
    const t1 = worldToScreen(cam, gx + 1, gy, h);
    const t2 = worldToScreen(cam, gx + 1, gy + 1, h);
    const t3 = worldToScreen(cam, gx, gy + 1, h);
    const b1 = { x: t1.x, y: t1.y + h * z };
    const b2 = { x: t2.x, y: t2.y + h * z };
    const b3 = { x: t3.x, y: t3.y + h * z };

    // Left vertical face (facing +y)
    ctx.fillStyle = isTall ? theme.wallLeft : theme.crateLeft;
    ctx.beginPath();
    ctx.moveTo(t3.x, t3.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.closePath();
    ctx.fill();

    // Right vertical face (facing +x, darker shadow side)
    ctx.fillStyle = isTall ? theme.wallRight : theme.crateRight;
    ctx.beginPath();
    ctx.moveTo(t1.x, t1.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.closePath();
    ctx.fill();

    // Course joints and crate banding — material, not light strips
    const cellHash = hash2(gx, gy);
    if (isTall) {
      if (cellHash > 0.62 && gy < level.height - 1 && level.tiles[gy + 1][gx] !== 1) {
        ctx.strokeStyle = 'rgba(20, 16, 12, 0.35)';
        ctx.lineWidth = 1.2 * z;
        ctx.beginPath();
        ctx.moveTo(t3.x + 3 * z, t3.y + h * z * 0.38);
        ctx.lineTo(t2.x - 3 * z, t2.y + h * z * 0.38);
        ctx.stroke();
      }
    } else {
      // Tactical crate stripe on left & right faces
      ctx.strokeStyle = theme.crateStripe;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.4 * z;
      ctx.beginPath();
      ctx.moveTo(t3.x + 3 * z, (t3.y + b3.y) * 0.5 + 1.5 * z);
      ctx.lineTo(t2.x - 3 * z, (t2.y + b2.y) * 0.5 - 1.5 * z);
      ctx.stroke();
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(t1.x - 3 * z, (t1.y + b1.y) * 0.5 + 1.5 * z);
      ctx.lineTo(t2.x + 3 * z, (t2.y + b2.y) * 0.5 - 1.5 * z);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Top roof diamond cap
    ctx.fillStyle = isTall ? theme.wallTop : theme.crateTop;
    ctx.beginPath();
    ctx.moveTo(t0.x, t0.y);
    ctx.lineTo(t1.x, t1.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.lineTo(t3.x, t3.y);
    ctx.closePath();
    ctx.fill();

    // Inner recessed architectural cap inset
    const cx = (t0.x + t2.x) * 0.5;
    const cy = (t0.y + t2.y) * 0.5;
    const inset = isTall ? 0.68 : 0.62;
    ctx.strokeStyle = isTall ? theme.wallTopBevel : theme.crateStripe;
    ctx.globalAlpha = isTall ? 0.5 : 0.32;
    ctx.lineWidth = 1.1 * z;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ISO_Y * inset * z);
    ctx.lineTo(cx + ISO_X * inset * z, cy);
    ctx.lineTo(cx, cy + ISO_Y * inset * z);
    ctx.lineTo(cx - ISO_X * inset * z, cy);
    ctx.closePath();
    ctx.stroke();

    // Occasional sleek rooftop vent/node accent on interior tall pillars
    if (isTall && cellHash > 0.86 && gx > 0 && gy > 0 && gx < level.width - 1 && gy < level.height - 1) {
      ctx.fillStyle = 'rgba(20, 16, 12, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6 * z, 3.2 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Glowing architectural rim ONLY along open corridor boundaries
    if (isTall) {
      ctx.strokeStyle = theme.wallTopBevel;
      ctx.lineWidth = 1.35 * z;
      const isOpen = (nx: number, ny: number) =>
        nx >= 0 && ny >= 0 && nx < level.width && ny < level.height && level.tiles[ny][nx] !== 1;
      if (isOpen(gx, gy - 1)) {
        ctx.beginPath();
        ctx.moveTo(t0.x, t0.y);
        ctx.lineTo(t1.x, t1.y);
        ctx.stroke();
      }
      if (isOpen(gx - 1, gy)) {
        ctx.beginPath();
        ctx.moveTo(t0.x, t0.y);
        ctx.lineTo(t3.x, t3.y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.28)';
      ctx.globalAlpha = 0.8;
      if (isOpen(gx, gy + 1)) {
        ctx.beginPath();
        ctx.moveTo(t3.x, t3.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.stroke();
      }
      if (isOpen(gx + 1, gy)) {
        ctx.beginPath();
        ctx.moveTo(t1.x, t1.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = theme.wallTopBevel;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.1 * z;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Dark front crease line separating left & right planes cleanly
    ctx.strokeStyle = 'rgba(4, 7, 16, 0.65)';
    ctx.lineWidth = 1 * z;
    ctx.beginPath();
    ctx.moveTo(t2.x, t2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
  }

  private drawDoor(
    ctx: CanvasRenderingContext2D,
    door: DoorEntity,
    theme: BiomeTheme,
    cam: CameraState,
    time: number
  ): void {
    const z = cam.zoom;
    const color = door.group === 'b' ? '#f472b6' : theme.doorGlow;
    const closedFrac = 1 - door.openProgress;

    const a =
      door.orientation === 'h'
        ? { x: door.x + 0.08, y: door.y + 0.5 }
        : { x: door.x + 0.5, y: door.y + 0.08 };
    const b =
      door.orientation === 'h'
        ? { x: door.x + 0.92, y: door.y + 0.5 }
        : { x: door.x + 0.5, y: door.y + 0.92 };

    const pa = worldToScreen(cam, a.x, a.y, 0);
    const pb = worldToScreen(cam, b.x, b.y, 0);

    ctx.save();
    // Recessed ground laser track
    ctx.strokeStyle = color;
    ctx.globalAlpha = door.open ? 0.25 : 0.7;
    ctx.lineWidth = 3 * z;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();

    // Glowing holographic barrier panel + laser bars when closing/closed
    if (closedFrac > 0.04) {
      const h = WALL_H * 0.86 * closedFrac * z;
      ctx.globalAlpha = 0.24 * closedFrac;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.lineTo(pb.x, pb.y - h);
      ctx.lineTo(pa.x, pa.y - h);
      ctx.closePath();
      ctx.fill();

      const flick = 0.78 + Math.sin(time * 16 + door.x) * 0.22;
      ctx.globalAlpha = 0.9 * flick * closedFrac;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6 * z;
      for (let i = 1; i <= 3; i++) {
        const yOff = (h * i) / 3.2;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y - yOff);
        ctx.lineTo(pb.x, pb.y - yOff);
        ctx.stroke();
      }
    }

    // Twin heavy side gate pylons
    ctx.globalAlpha = 1;
    for (const pp of [pa, pb]) {
      ctx.fillStyle = '#2a2622';
      ctx.fillRect(pp.x - 4 * z, pp.y - 34 * z, 8 * z, 34 * z);
      ctx.fillStyle = door.open ? '#8a9a68' : color;
      ctx.fillRect(pp.x - 2.2 * z, pp.y - 32 * z, 4.4 * z, 5 * z);
    }
    ctx.restore();
  }

  private drawInteractive(
    ctx: CanvasRenderingContext2D,
    item: InteractiveEntity,
    cam: CameraState,
    time: number
  ): void {
    const z = cam.zoom;
    const base = worldToScreen(cam, item.x, item.y, 0);
    const bob = Math.sin(time * 3.8 + item.pulsePhase) * 4.5 * z;

    ctx.save();
    if (item.kind === 'terminal') {
      const activeCol = item.activated ? '#8a9a68' : '#c4a574';
      // Halo
      ctx.strokeStyle = activeCol;
      ctx.globalAlpha = item.activated ? 0.35 : 0.75;
      ctx.lineWidth = 2 * z;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 17 * z, 10 * z, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Extruded sleek terminal pedestal
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(base.x - 9 * z, base.y - 24 * z, 18 * z, 24 * z);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(base.x + 1 * z, base.y - 24 * z, 8 * z, 24 * z);

      // Glowing holo screen panel
      ctx.fillStyle = activeCol;
      ctx.globalAlpha = item.activated ? 0.65 : 0.92;
      ctx.beginPath();
      ctx.moveTo(base.x - 10 * z, base.y - 26 * z);
      ctx.lineTo(base.x + 10 * z, base.y - 29 * z);
      ctx.lineTo(base.x + 10 * z, base.y - 40 * z);
      ctx.lineTo(base.x - 10 * z, base.y - 37 * z);
      ctx.closePath();
      ctx.fill();

      // Label badge
      ctx.globalAlpha = 0.95;
      ctx.font = `800 ${Math.round(8.5 * z)}px "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#040814';
      ctx.fillText(item.activated ? 'OK' : 'HACK', base.x, base.y - 30.5 * z);

      // Progress ring if partially hacking
      if (!item.activated && item.hackProgress > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.2 * z;
        ctx.beginPath();
        ctx.arc(
          base.x,
          base.y - 33 * z,
          17 * z,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * item.hackProgress
        );
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const colorMap: Record<InteractiveEntity['kind'], string> = {
      keycard: item.doorGroup === 'b' ? '#a24b3a' : '#c4a574',
      intel: '#d4b483',
      coin_cache: '#c4a574',
      gem_cache: '#8a9a68',
      medkit: '#6e7a48',
      terminal: '#c4a574',
    };
    const col = colorMap[item.kind];

    // Soft radial floor glow
    const grad = ctx.createRadialGradient(base.x, base.y, 1, base.x, base.y, 20 * z);
    grad.addColorStop(0, `${col}55`);
    grad.addColorStop(1, `${col}00`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 20 * z, 11.5 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.6 * z;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 12.5 * z, 7.2 * z, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const fy = base.y - 19 * z + bob;
    if (item.kind === 'keycard') {
      ctx.translate(base.x, fy);
      ctx.rotate(Math.sin(time * 2.5) * 0.24);
      ctx.fillStyle = col;
      ctx.fillRect(-9.5 * z, -6 * z, 19 * z, 12 * z);
      ctx.fillStyle = '#070c1a';
      ctx.fillRect(-9.5 * z, -2 * z, 19 * z, 3.2 * z);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6.5 * z, 2.5 * z, 5 * z, 2 * z);
    } else if (item.kind === 'intel' || item.kind === 'gem_cache') {
      const wScale = 0.68 + Math.abs(Math.cos(time * 2.8 + item.pulsePhase)) * 0.35;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(base.x, fy - 12 * z);
      ctx.lineTo(base.x + 9 * z * wScale, fy);
      ctx.lineTo(base.x, fy + 10 * z);
      ctx.lineTo(base.x - 9 * z * wScale, fy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * z;
      ctx.stroke();
    } else if (item.kind === 'coin_cache') {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 2 ? '#fde047' : '#f59e0b';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.1 * z;
        ctx.beginPath();
        ctx.ellipse(base.x, fy + (4 - i * 4.2) * z, 8.2 * z, 4.8 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (item.kind === 'medkit') {
      ctx.fillStyle = '#243028';
      ctx.strokeStyle = '#6e7a48';
      ctx.lineWidth = 1.8 * z;
      ctx.fillRect(base.x - 8.5 * z, fy - 7.5 * z, 17 * z, 15 * z);
      ctx.strokeRect(base.x - 8.5 * z, fy - 7.5 * z, 17 * z, 15 * z);
      ctx.fillStyle = '#e7dcc8';
      ctx.fillRect(base.x - 2 * z, fy - 5 * z, 4 * z, 10 * z);
      ctx.fillRect(base.x - 5 * z, fy - 2 * z, 10 * z, 4 * z);
    }

    ctx.restore();
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    pk: { kind: 'coin' | 'gem'; x: number; y: number; z: number; age: number },
    cam: CameraState,
    time: number
  ): void {
    const z = cam.zoom;
    const g = worldToScreen(cam, pk.x, pk.y, 0);
    const p = worldToScreen(cam, pk.x, pk.y, pk.z + 6 + Math.sin(time * 7 + pk.age * 4) * 2.2);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, 5 * z, 2.8 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pk.kind === 'coin') {
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.3 * z;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8a9a68';
      ctx.strokeStyle = '#e7dcc8';
      ctx.lineWidth = 1.3 * z;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 6.8 * z);
      ctx.lineTo(p.x + 5.2 * z, p.y);
      ctx.lineTo(p.x, p.y + 6.8 * z);
      ctx.lineTo(p.x - 5.2 * z, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDecoy(
    ctx: CanvasRenderingContext2D,
    decoy: DecoyEntity,
    def: CharacterDef,
    cam: CameraState,
    time: number
  ): void {
    const sp = worldToScreen(cam, decoy.x, decoy.y, 0);
    const flicker = 0.55 + Math.sin(time * 24) * 0.25;
    ctx.save();
    ctx.globalAlpha = flicker * Math.min(1, decoy.life * 1.4);
    drawHunterFigure(ctx, sp.x, sp.y, cam.zoom, def, Math.PI * 0.4, {
      walkCycle: 0,
      speedRatio: 0,
      idleTime: time * 2,
      hidden: false,
      cloaked: false,
      overdrive: false,
      hurtFlash: 0,
      actionTimer: 0,
      silhouetteOnly: true,
    });
    ctx.font = `800 ${Math.round(9 * cam.zoom)}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c4a574';
    ctx.fillText('DECOY', sp.x, sp.y - 44 * cam.zoom);
    ctx.restore();
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyEntity,
    cam: CameraState,
    time: number,
    canStrike: boolean,
    blocked: boolean,
    isLockedTarget: boolean
  ): void {
    const z = cam.zoom * (enemy.isBoss ? 1.28 : 1);
    const sp = worldToScreen(cam, enemy.x, enemy.y, 0);
    const screenAngle = Math.atan2(
      (Math.cos(enemy.facing) + Math.sin(enemy.facing)) * ISO_Y,
      (Math.cos(enemy.facing) - Math.sin(enemy.facing)) * ISO_X
    );

    ctx.save();

    // Pulsing takedown target reticle ring beneath enemy
    if (canStrike || isLockedTarget || blocked) {
      const col = blocked ? '#c4a574' : canStrike ? '#e6d3b0' : '#a24b3a';
      const pulse = 1 + Math.sin(time * 12) * 0.12;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.scale(1, ISO_Y / ISO_X);
      ctx.rotate(time * 3.8);
      ctx.strokeStyle = col;
      ctx.lineWidth = (canStrike ? 3.2 : 2.3) * z;
      ctx.setLineDash([7 * z, 4 * z]);
      ctx.beginPath();
      ctx.arc(0, 0, (enemy.kind === 'heavy' ? 24 : 20) * z * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(2, 5, 16, 0.56)';
    const shR = enemy.kind === 'heavy' ? 16 : enemy.kind === 'drone' ? 12 : 12.5;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 2 * z, shR * z, shR * 0.56 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy armored front deflector arc
    if (enemy.kind === 'heavy' && enemy.state !== 'stunned') {
      ctx.save();
      ctx.translate(sp.x, sp.y - 12 * z);
      ctx.scale(1.05, 0.72);
      ctx.strokeStyle = '#8a8074';
      ctx.lineWidth = 4 * z;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(0, 0, 21 * z, screenAngle - 0.85, screenAngle + 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#c4b8a4';
      ctx.lineWidth = 1.4 * z;
      ctx.stroke();
      ctx.restore();
    }

    if (enemy.kind === 'drone') {
      const hoverY = sp.y - (23 + Math.sin(time * 5 + enemy.bobPhase) * 4.5) * z;
      // Outer metallic gyro ring
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle =
        enemy.state === 'stunned'
          ? '#c4a574'
          : enemy.state === 'alert'
            ? '#a24b3a'
            : '#8a8074';
      ctx.lineWidth = 2.4 * z;
      ctx.beginPath();
      ctx.ellipse(sp.x, hoverY, 15.5 * z, 9.6 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating inner rotor blades
      for (let i = 0; i < 4; i++) {
        const a = time * 10 + (i * Math.PI) / 2;
        const rx = sp.x + Math.cos(a) * 11.5 * z;
        const ry = hoverY + Math.sin(a) * 6.5 * z;
        ctx.fillStyle = enemy.state === 'alert' ? '#e7c4b0' : '#c4b8a4';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.3 * z, 0, Math.PI * 2);
        ctx.fill();
      }

      // Core scanner dome eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(sp.x, hoverY - 2 * z, 6.8 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        enemy.state === 'alert'
          ? '#fb7185'
          : enemy.state === 'suspicious'
            ? '#c4a574'
            : '#e6d3b0';
      ctx.beginPath();
      ctx.arc(
        sp.x + Math.cos(screenAngle) * 3.4 * z,
        hoverY - 1.4 * z + Math.sin(screenAngle) * 2.2 * z,
        2.9 * z,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else {
      const palette = {
        scout: { body: '#4a5340', dark: '#2a3126', trim: '#8a9078', visor: '#e6d3b0', w: 9.2, h: 22 },
        sentry: { body: '#4e483f', dark: '#2c2824', trim: '#a89880', visor: '#d4b483', w: 9.6, h: 23 },
        hunter: { body: '#5a4034', dark: '#2e221c', trim: '#c4a574', visor: '#e7c4b0', w: 9.2, h: 23 },
        heavy: { body: '#3a3e42', dark: '#222426', trim: '#8d6a48', visor: '#e6d3b0', w: 13.2, h: 26 },
      }[enemy.kind];

      const speed = Math.hypot(enemy.vx, enemy.vy);
      const moving = Math.min(1, speed / 2.2);
      const gaitScale = enemy.kind === 'hunter' ? 1.22 : enemy.kind === 'heavy' ? 0.72 : 1;
      const bobHeight = enemy.kind === 'heavy' ? 3.1 : enemy.kind === 'hunter' ? 2.2 : 2.6;
      const bob = Math.abs(Math.sin(enemy.walkCycle * gaitScale)) * bobHeight * moving * z;
      const stride = Math.sin(enemy.walkCycle * gaitScale) * (enemy.kind === 'heavy' ? 3.1 : 4.8) * moving * z;
      const jitter = enemy.state === 'stunned' ? Math.sin(time * 52 + enemy.id) * 2 * z : 0;

      const bx = sp.x + jitter;
      const by = sp.y - bob;
      const sideX = -Math.sin(screenAngle) * 4 * z;
      const fx = Math.cos(screenAngle) * stride;
      const fy = Math.sin(screenAngle) * stride * 0.55;

      // Boots
      ctx.fillStyle = palette.dark;
      ctx.beginPath();
      ctx.ellipse(sp.x - sideX + fx, sp.y + fy, 3.8 * z, 2.4 * z, 0, 0, Math.PI * 2);
      ctx.ellipse(sp.x + sideX - fx, sp.y - fy, 3.8 * z, 2.4 * z, 0, 0, Math.PI * 2);
      ctx.fill();

      // Torso armor
      const bw = palette.w * z;
      const bh = palette.h * z;
      ctx.fillStyle = palette.body;
      ctx.beginPath();
      ctx.roundRect(bx - bw, by - bh, bw * 2, bh - 1 * z, 4.5 * z);
      ctx.fill();

      ctx.strokeStyle = enemy.state === 'alert' ? '#fb7185' : palette.trim;
      ctx.lineWidth = 1.5 * z;
      ctx.stroke();

      // Shoulder plates for Heavy & Hunter
      if (enemy.kind === 'heavy' || enemy.kind === 'hunter') {
        ctx.fillStyle = palette.trim;
        ctx.fillRect(bx - bw - 2 * z, by - bh + 2 * z, 4.5 * z, 6.5 * z);
        ctx.fillRect(bx + bw - 2.5 * z, by - bh + 2 * z, 4.5 * z, 6.5 * z);
      }

      // Weapon barrel + telegraph muzzle flare
      const gx = bx + Math.cos(screenAngle) * (bw + 8.5 * z);
      const gy = by - bh * 0.52 + Math.sin(screenAngle) * (bw * 0.62 + 5 * z);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = (enemy.kind === 'heavy' ? 4.4 : 3.2) * z;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(screenAngle) * 4 * z, by - bh * 0.52);
      ctx.lineTo(gx, gy);
      ctx.stroke();

      if (enemy.fireTelegraph > 0.05) {
        ctx.fillStyle = '#e7c4b0';
        ctx.beginPath();
        ctx.arc(gx, gy, (2.2 + enemy.fireTelegraph * 3) * z, 0, Math.PI * 2);
        ctx.fill();
      }

      // Armored helmet
      const hy = by - bh - 6.5 * z;
      const hr = (enemy.kind === 'heavy' ? 8.8 : 7.6) * z;
      ctx.fillStyle = palette.dark;
      ctx.beginPath();
      ctx.arc(bx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.trim;
      ctx.lineWidth = 1.3 * z;
      ctx.stroke();

      // Glowing visor bar
      const visorCol =
        enemy.state === 'stunned'
          ? '#c4a574'
          : enemy.state === 'alert'
            ? '#a24b3a'
            : enemy.state === 'suspicious' || enemy.state === 'search'
              ? '#c48a58'
              : palette.visor;
      const vx = bx + Math.cos(screenAngle) * 3.8 * z;
      const vy = hy + Math.sin(screenAngle) * 2.2 * z;
      ctx.fillStyle = visorCol;
      ctx.beginPath();
      ctx.ellipse(vx, vy, enemy.kind === 'sentry' ? 4.5 * z : 3.6 * z, 1.15 * z, 0, 0, Math.PI * 2);
      ctx.fill();

      // Silhouette cues: sentries carry a high antenna; hunters have a forward
      // tracking crest. These stay readable at the small scale of the game.
      if (enemy.kind === 'sentry') {
        ctx.strokeStyle = '#b8a78d';
        ctx.lineWidth = 1.5 * z;
        ctx.beginPath();
        ctx.moveTo(bx, hy - hr + 1 * z);
        ctx.lineTo(bx - 1.5 * z, hy - hr - 7 * z);
        ctx.stroke();
        ctx.fillStyle = enemy.state === 'alert' ? '#fb7185' : '#d4b483';
        ctx.beginPath();
        ctx.arc(bx - 1.5 * z, hy - hr - 7 * z, 1.8 * z, 0, Math.PI * 2);
        ctx.fill();
      } else if (enemy.kind === 'hunter') {
        ctx.fillStyle = '#a24b3a';
        ctx.beginPath();
        ctx.moveTo(bx - 4.8 * z, hy - 5.5 * z);
        ctx.lineTo(bx, hy - 10 * z);
        ctx.lineTo(bx + 4.8 * z, hy - 5.5 * z);
        ctx.lineTo(bx, hy - 2.5 * z);
        ctx.closePath();
        ctx.fill();
      }
    }

    // EMP electric stun arcs
    if (enemy.state === 'stunned') {
      ctx.strokeStyle = '#c4a574';
      ctx.lineWidth = 1.6 * z;
      for (let i = 0; i < 2; i++) {
        const a = time * 14 + i * Math.PI;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y - 22 * z, 15 * z, a, a + 1.1);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawEnemyOverheadUI(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyEntity,
    cam: CameraState,
    time: number
  ): void {
    const damaged = enemy.health < enemy.maxHealth;
    if (enemy.state === 'patrol' && enemy.alertMeter <= 0.04 && !damaged && !enemy.isBoss) return;
    const z = cam.zoom;
    const topY = enemy.isBoss ? 68 : enemy.kind === 'heavy' ? 54 : enemy.kind === 'drone' ? 46 : 47;
    const p = worldToScreen(cam, enemy.x, enemy.y, topY);

    ctx.save();
    if (damaged || enemy.isBoss) {
      const ratio = Math.max(0, Math.min(1, enemy.health / enemy.maxHealth));
      const width = enemy.isBoss ? 58 : 30;
      const barY = enemy.isBoss ? -15 : -12;
      ctx.fillStyle = 'rgba(7, 10, 20, 0.92)';
      ctx.fillRect(p.x - (width / 2) * z, p.y + barY * z, width * z, (enemy.isBoss ? 6 : 4.5) * z);
      ctx.fillStyle = enemy.bossPhase === 2 ? '#f97316' : ratio > 0.5 ? '#d4b483' : '#fb7185';
      ctx.fillRect(p.x - (width / 2 - 0.5) * z, p.y + (barY + 0.5) * z, (width - 1) * z * ratio, (enemy.isBoss ? 5 : 3.5) * z);
    }
    if (enemy.isBoss) {
      ctx.font = `900 ${Math.round(9 * z)}px "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = enemy.bossPhase === 2 ? '#fb923c' : '#fbbf24';
      ctx.fillText(enemy.bossPhase === 2 ? 'CITADEL WARDEN · PHASE II' : 'CITADEL WARDEN', p.x, p.y - 20 * z);
    }
    if (enemy.state === 'stunned') {
      const ratio = Math.max(0, Math.min(1, enemy.stunTimer / 3.5));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(p.x - 14 * z, p.y - 4 * z, 28 * z, 5 * z);
      ctx.fillStyle = '#c4a574';
      ctx.fillRect(p.x - 13 * z, p.y - 3 * z, 26 * z * ratio, 3 * z);
      ctx.font = `700 ${Math.round(10 * z)}px "Source Sans 3", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e6d3b0';
      ctx.fillText('STUN', p.x, p.y - 8 * z);
      ctx.restore();
      return;
    }

    const isAlert = enemy.state === 'alert';
    const col = isAlert ? '#f43f5e' : '#fb923c';
    const scale = isAlert ? 1.1 + Math.sin(time * 16) * 0.14 : 1;

    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);

    // Diamond emblem badge
    const r = 10.5 * z;
    ctx.fillStyle = 'rgba(7, 10, 20, 0.9)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2 * z;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Symbol
    ctx.font = `900 ${Math.round(13 * z)}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(isAlert ? '!' : '?', 0, 0.8 * z);

    // Thin progress bar underneath while filling up
    if (!isAlert && enemy.alertMeter > 0.05) {
      ctx.fillStyle = 'rgba(7, 10, 20, 0.85)';
      ctx.fillRect(-13 * z, r + 3 * z, 26 * z, 4 * z);
      ctx.fillStyle = col;
      ctx.fillRect(-12 * z, r + 4 * z, 24 * z * Math.min(1, enemy.alertMeter), 2 * z);
    }

    ctx.restore();
  }

  private drawAmbient(
    ctx: CanvasRenderingContext2D,
    specs: AmbientSpec[],
    theme: BiomeTheme,
    w: number,
    h: number,
    time: number
  ): void {
    ctx.save();
    for (const s of specs) {
      const px = ((s.x % 1) + 1) % 1 * w;
      const py = ((s.y % 1) + 1) % 1 * h;
      ctx.globalAlpha = s.alpha;
      if (theme.ambientStyle === 'rain' || theme.ambientStyle === 'neonrain') {
        ctx.strokeStyle =
          theme.ambientStyle === 'neonrain' && s.phase > 3
            ? 'rgba(34, 211, 238, 0.34)'
            : theme.ambientParticle;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 6, py + 15 * s.size);
        ctx.stroke();
      } else {
        const pulse = 0.55 + Math.sin(time * 2.5 + s.phase) * 0.45;
        ctx.globalAlpha = s.alpha * pulse;
        ctx.fillStyle = theme.ambientParticle;
        ctx.beginPath();
        ctx.arc(px, py, s.size * (theme.ambientStyle === 'steam' ? 3.5 : 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawOffscreenIndicator(
    ctx: CanvasRenderingContext2D,
    cam: CameraState,
    worldPos: Vec2,
    color: string,
    label: string,
    time: number
  ): void {
    const sp = worldToScreen(cam, worldPos.x, worldPos.y, 18);
    const padX = 44;
    const padTop = 98;
    const padBot = 92;
    if (sp.x >= padX && sp.x <= cam.viewW - padX && sp.y >= padTop && sp.y <= cam.viewH - padBot) {
      return;
    }
    const cx = cam.viewW * 0.5;
    const cy = cam.viewH * 0.5;
    const angle = Math.atan2(sp.y - cy, sp.x - cx);
    const rx = cam.viewW * 0.5 - padX;
    const ry = cam.viewH * 0.5 - padTop;
    const tx = Math.cos(angle);
    const ty = Math.sin(angle);
    const scale = Math.min(
      Math.abs(tx) > 0.001 ? rx / Math.abs(tx) : 1e9,
      Math.abs(ty) > 0.001 ? ry / Math.abs(ty) : 1e9
    );
    const ix = cx + tx * scale;
    const iy = cy + ty * scale;

    ctx.save();
    ctx.translate(ix, iy);
    const pulse = 1 + Math.sin(time * 7) * 0.1;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(7, 12, 26, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(15, -6);
    ctx.lineTo(15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.font = '800 8.5px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e7dcc8';
    ctx.fillText(label, 0, 0.5);
    ctx.restore();
  }
}
