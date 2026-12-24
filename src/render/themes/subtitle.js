// "Subtitle": lirik besar di bawah dengan isian karaoke (wrapper motion.js renderSubtitle).
import { renderSubtitle, subtitleLayout } from '../motion.js';
import { FONT_SANS } from '../draw.js';
import { hexOf } from '../colors.js';
import { shiftOf } from '../placement.js';

const COLORS = [
  { key: 'lyric', label: 'color.lyric', def: '#ffffff', on: '#000000' },
  { key: 'sung', label: 'color.sung', def: '#6cf2c0', on: '#000000' },
];

function cfgOf(f) {
  return {
    fontSize: f.u * 7 * 1.4,
    color: hexOf(f, COLORS, 'lyric'),
    karaokeColor: hexOf(f, COLORS, 'sung'),
    fontFamily: FONT_SANS,
  };
}

export default {
  id: 'subtitle',
  label: 'theme.subtitle',
  depth: false,
  colors: COLORS,
  avoid: true,
  lyricsLayer: 'front',

  drawBack() {},

  drawFront(ctx, f) {
    if (!f) return;
    const text = f.line ? String(f.line.text || '') : '';
    if (!text) return;
    const sh = shiftOf(f);
    ctx.save();
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);
    renderSubtitle(ctx, f.w, f.h, text, f.progress, cfgOf(f), f.t, f.reduced);
    ctx.restore();
  },

  // satu baris lagu (tidak berubah saat kata muncul). Ditambah 1u untuk garis tepi.
  block(ctx, f) {
    if (!f) return null;
    const text = f.line ? String(f.line.text || '') : '';
    if (!text) return null;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const L = subtitleLayout(ctx, f.w, f.h, text, cfgOf(f));
    ctx.restore();
    const pad = f.u;
    const box = { x: L.x0 - pad, y: L.y - L.font * 0.6 - pad, w: L.total + 2 * pad, h: L.font * 1.2 + 2 * pad };
    return { bounds: box, focus: box, obstacles: [] };
  },
};
