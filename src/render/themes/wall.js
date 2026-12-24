// "Lyrics wall": beberapa baris lirik besar di belakang orang (wrapper motion.js renderWall).
import { renderWall, wallLayout } from '../motion.js';
import { FONT_SANS } from '../draw.js';
import { hexOf } from '../colors.js';
import { shiftOf } from '../placement.js';

const COLORS = [
  { key: 'lyric', label: 'color.activeLine', def: '#ffffff', on: '#101216' },
  { key: 'glow', label: 'color.glow', def: '#6cf2c0', on: '#101216' },
  { key: 'others', label: 'color.otherLines', def: '#ffffff', alpha: 0.5, on: '#101216' },
];

const state = {
  cfg: { fontSize: 56, color: '#ffffff', activeColor: '#ffffff', karaokeColor: '#6cf2c0', opacity: 1, fontFamily: FONT_SANS },
  lines: [],
  activeIndex: -1,
  reduced: false,
};

// Isi state dari frame. false kalau tidak ada lirik.
function prep(ctx, f) {
  const lines = f.lines || [];
  if (!lines.length) return false;
  // Fit lebar: baris terpanjang di jendela yang tampil harus muat 92% lebar canvas.
  const i0 = Math.max(0, (f.idx ?? -1) - 1);
  let widest = 1;
  ctx.save();
  ctx.font = `800 100px ${FONT_SANS}`;
  for (const l of lines.slice(i0, i0 + 5)) widest = Math.max(widest, ctx.measureText(l.text || '').width);
  ctx.restore();
  const fitPx = (100 * f.w * 0.92) / widest;
  state.cfg.fontSize = Math.min(f.u * 9, fitPx / 0.8);
  state.cfg.fontFamily = FONT_SANS;
  state.cfg.activeColor = hexOf(f, COLORS, 'lyric');
  state.cfg.karaokeColor = hexOf(f, COLORS, 'glow');
  state.cfg.color = hexOf(f, COLORS, 'others');
  state.lines = lines;
  state.activeIndex = typeof f.idx === 'number' ? f.idx : -1;
  state.reduced = !!f.reduced;
  return true;
}

export default {
  id: 'lyrics-wall',
  label: 'theme.lyrics-wall',
  depth: true,
  colors: COLORS,
  avoid: false,
  lyricsLayer: 'back',

  drawBack(ctx, f) {
    if (!f) return;
    if (!prep(ctx, f)) return;
    const sh = shiftOf(f);
    ctx.save();
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);
    renderWall(ctx, f.w, f.h, f.line, state, f.t);
    ctx.restore();
  },

  // blok = baris yang tampil di wall. Hanya bergeser vertikal lewat posisi manual.
  block(ctx, f) {
    if (!f || !prep(ctx, f)) return null;
    const L = wallLayout(f.h, f.line, state);
    if (!L) return null;
    ctx.save();
    ctx.font = `800 ${L.size}px ${FONT_SANS}`;
    let widest = 0;
    for (const e of L.window) widest = Math.max(widest, ctx.measureText(e.text).width);
    ctx.restore();
    const drift = L.size * 0.15;
    const n = L.window.length;
    const box = {
      x: f.w / 2 - widest / 2 - drift,
      y: L.startY - L.lineH / 2,
      w: widest + 2 * drift,
      h: (n - 1) * L.lineH + L.lineH,
    };
    return { bounds: box, focus: box, obstacles: [] };
  },

  drawFront() {},
};
