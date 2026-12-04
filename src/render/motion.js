/**
 * motion.js — LyricCam motion graphic overlay renderer (canvas 2D).
 *
 * Two themes:
 *  - 'subtitle'   : large lyric line at the bottom, progressive karaoke fill color
 *  - 'lyrics-wall': several lyric lines as a full-canvas background with glow/blur;
 *                   the camera person appears in front of it.
 *
 * API:
 *   const motion = createMotion({ theme: 'subtitle' });
 *   motion.setStyle('lyrics-wall');
 *   motion.configure({ fontSize: 64, color: '#ff2d55', opacity: 0.9 });  // partial ok
 *   motion.render(ctx, activeLine, progress, timeSec);   // call from rAF loop
 *   motion.setLines([ {t:0,text:'...'},{...} ], activeIndex);
 *
 * All drawing is additive on top of whatever the caller already painted
 * (camera video, dummy background, etc.). Caller owns the canvas & loop.
 */

const DEFAULTS = {
  fontSize: 56,
  color: '#ffffff',
  karaokeColor: '#ffd400', // fill color used for the sung portion
  opacity: 1,
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

// Shared canvas used to pre-blur text for the lyrics-wall glow effect
let glowCanvas = null;

function createMotion(initial = {}) {
  const state = {
    style: initial.theme || initial.style || 'subtitle',
    cfg: { ...DEFAULTS, ...(initial.config || {}) },
    lines: [],       // [{t, text}]
    activeIndex: -1,
  };

  const motion = {
    /** 'subtitle' | 'lyrics-wall' */
    setStyle(name) {
      if (name !== 'subtitle' && name !== 'lyrics-wall') {
        throw new Error(`Unknown motion style: ${name}`);
      }
      state.style = name;
    },
    getStyle() { return state.style; },

    /** Set the (already parsed) lyric lines + index of the active line. */
    setLines(lines, activeIndex = -1) {
      state.lines = Array.isArray(lines) ? lines : [];
      state.activeIndex = activeIndex;
    },

    /** Partial config update: fontSize, color, karaokeColor, opacity, fontFamily. */
    configure(patch) {
      Object.assign(state.cfg, patch || {});
    },

    /**
     * Render one frame.
     * @param ctx canvas 2d context (caller has already drawn camera/bg layers)
     * @param activeLine string | {text} | null  text of current line
     * @param progress 0..1 karaoke progress within the active line
     * @param timeSec seconds (used for animation)
     */
    render(ctx, activeLine, progress, timeSec) {
      const w = ctx.canvas.width, h = ctx.canvas.height;
      ctx.save();
      ctx.globalAlpha = state.cfg.opacity;
      try {
        if (state.style === 'subtitle') renderSubtitle(ctx, w, h, textOf(activeLine), progress, state.cfg, timeSec);
        else renderWall(ctx, w, h, activeLine, state, timeSec);
      } finally {
        ctx.restore();
      }
    },
  };

  if (Array.isArray(initial.lines)) motion.setLines(initial.lines, initial.activeIndex ?? -1);
  return motion;
}

function textOf(line) {
  if (line == null) return '';
  return typeof line === 'string' ? line : (line.text || '');
}

/* ------------------------------------------------------------------ */
/* Theme 1: subtitle — big bottom line with progressive karaoke fill  */
/* ------------------------------------------------------------------ */

function renderSubtitle(ctx, w, h, text, progress, cfg, timeSec) {
  if (!text) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const size = Math.min(cfg.fontSize, h * 0.1);
  const maxW = w * 0.86;
  // Shrink until it fits one line
  let font = size;
  for (;;) {
    ctx.font = `700 ${font}px ${cfg.fontFamily}`;
    if (ctx.measureText(text).width <= maxW || font <= 16) break;
    font = Math.floor(font * 0.92);
  }

  const y = h - font * 1.5;
  const total = ctx.measureText(text).width;
  const x0 = w / 2 - total / 2;
  const cut = x0 + total * clamp01(progress);

  // Entrance pop: scale slightly in first 0.25s of a line (progress-based)
  const pop = Math.min(1, progress * 12);

  // Base outline+shadow
  ctx.save();
  ctx.translate(w / 2, y);
  ctx.scale(pop, pop);
  ctx.translate(-w / 2, -y);

  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = Math.max(3, font * 0.09);
  ctx.strokeText(text, w / 2, y);

  // Un-sung portion
  ctx.fillStyle = cfg.color;
  ctx.fillText(text, w / 2, y);

  // Sung portion: clip to progress and draw in karaoke color
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y - font * 1.2, cut, font * 2.4);
  ctx.clip();
  ctx.fillStyle = cfg.karaokeColor;
  ctx.fillText(text, w / 2, y);
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Theme 2: lyrics-wall — full-canvas lines behind the camera person   */
/* ------------------------------------------------------------------ */

function renderWall(ctx, w, h, activeLine, state, timeSec) {
  const cfg = state.cfg;
  const lines = state.lines.map(l => textOf(l)).filter(Boolean);
  // Build a window of visible lines around the active one
  const activeIdx = state.activeIndex;
  let window;
  if (activeIdx >= 0 && lines.length) {
    window = lines.slice(Math.max(0, activeIdx - 1), Math.max(0, activeIdx - 1) + 5);
    window = window.slice(0, Math.max(3, Math.min(5, lines.length)));
  } else {
    window = lines.slice(0, 5);
  }
  if (!window.length) {
    window = [textOf(activeLine)].filter(Boolean);
    if (!window.length) return;
  }

  const size = Math.min(cfg.fontSize * 0.8, h / (window.length + 1));
  const lineH = size * 1.35;
  const startY = h / 2 - (window.length - 1) * lineH / 2;

  window.forEach((text, i) => {
    const isGlow = text === textOf(activeLine);
    const x = w / 2;
    const y = startY + i * lineH;
    // Off-center big text, slight per-line drift animation
    const drift = Math.sin(timeSec * 0.8 + i * 1.7) * size * 0.15;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px ${cfg.fontFamily}`;
    ctx.translate(x + drift, y);

    if (isGlow) {
      // Glow: draw the text several times with increasing blur (poor-man's blur glow;
      // a real filter:blur would smear all layers, so use shadowBlur passes)
      ctx.globalCompositeOperation = 'source-over';
      for (const [blur, alpha] of [[28, 0.55], [16, 0.7], [6, 0.85]]) {
        ctx.save();
        ctx.shadowColor = cfg.karaokeColor;
        ctx.shadowBlur = blur;
        ctx.globalAlpha *= alpha;
        ctx.fillStyle = cfg.karaokeColor;
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, 0, 0);
    } else {
      // Dim, blurred-ish background lines: low-alpha white with soft shadow
      ctx.shadowColor = 'rgba(255,255,255,0.6)';
      ctx.shadowBlur = size * 0.35;
      ctx.globalAlpha *= 0.28;
      ctx.fillStyle = cfg.color;
      ctx.fillText(text, 0, 0);
    }
    ctx.restore();
  });
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

/* UMD-ish export: ESM default + browser global */
const motionAPI = { createMotion };
export { createMotion };
export default motionAPI;
if (typeof window !== 'undefined') window.LyricCamMotion = motionAPI;
