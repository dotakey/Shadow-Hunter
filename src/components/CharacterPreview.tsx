import React, { useEffect, useRef } from 'react';
import { drawHunterFigure } from '../game/renderer';
import { CharacterDef, Vec2 } from '../game/types';

interface Props {
  character: CharacterDef;
  size?: number;
  locked?: boolean;
}

export const CharacterPreview: React.FC<Props> = ({ character, size = 156, locked = false }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);

      const cx = size * 0.5;
      const cy = size * 0.72;
      const scale = size / 68;

      ctx.fillStyle = '#2a2622';
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.fillStyle = 'rgba(12, 10, 8, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, size * 0.28, size * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const facing = Math.PI * 0.48 + Math.sin(t * 1.15) * 0.55;
      const scarf: Vec2[] = Array.from({ length: 6 }, (_, i) => ({
        x: cx - Math.cos(facing) * (i * 5.2 * scale) + Math.sin(t * 4.2 + i * 0.7) * (2.1 * i),
        y: cy - (21 - i * 2.1) * scale + Math.cos(t * 3.4 + i * 0.5) * 1.6,
      }));

      ctx.save();
      if (locked) {
        ctx.filter = 'brightness(0.55) saturate(0.75)';
      }
      drawHunterFigure(ctx, cx, cy + 2, scale, character, facing, {
        walkCycle: t * 2.4,
        speedRatio: 0.18,
        idleTime: t,
        hidden: false,
        cloaked: false,
        overdrive: false,
        hurtFlash: 0,
        actionTimer: 0,
        scarfScreen: scarf,
      });
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [character, size, locked]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="pointer-events-none select-none shrink-0"
    />
  );
};
