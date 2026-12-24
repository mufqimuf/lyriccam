// "Neon glow": kata kuning menyala, 1-2 kata per baris, di tengah layar.
import { FONT_CONDENSED } from '../draw.js';
import { hexOf, paint } from '../colors.js';
import { shiftOf } from '../placement.js';

const STEPS = [0, 0.6, 0.2, 1]; // flicker kata terbaru

// kelompokkan kata: maks 2 kata atau 12 karakter per baris. list = [{text, alpha}]
function groupRows(list) {
  const rows = [];
  let row = [];
  list.forEach((item) => {
    const rowStr = row.map((r) => r.text).join(' ');
    if (row.length && (row.length >= 2 || rowStr.length + 1 + item.text.length > 12)) {
      rows.push(row);
      row = [];
    }
    row.push(item);
  });
  if (row.length) rows.push(row);
  return rows;
}

const COLORS = [
  { key: 'lyric', label: 'color.lyric', def: '#fff4cf', on: '#2b2b2b' },
  { key: 'glow', label: 'color.glow', def: '#ff9d2e', on: '#2b2b2b' },
];

export default {
  id: 'neon',
  label: 'theme.neon',
  depth: false,
  colors: COLORS,
  avoid: true,
  lyricsLayer: 'front',

  drawBack() {},

  drawFront(ctx, f) {
    if (!f) return;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return;
    const { w, h, u } = f;
    const portrait = h > w;
    const px = (portrait ? 11 : 9) * u;
    const lh = px * 1.05;
    const shown = words.slice(0, Math.min(f.wordIdx, words.length - 1) + 1);
    const newest = shown.length - 1;

    const alphaOf = (wd, i) => {
      if (f.reduced || i !== newest) return 1;
      const age = (f.t - wd.start) / 0.2;
      if (age >= 1) return 1;
      return STEPS[Math.min(3, Math.max(0, Math.floor(age * 4)))];
    };

    const rows = groupRows(shown.map((wd, i) => ({ text: String(wd.text || ''), alpha: alphaOf(wd, i) })));

    const top = h * 0.45 - (rows.length * lh) / 2;

    // gambar satu baris, rata tengah di w/2
    const drawRow = (r, cy, fill) => {
      const full = r.map((q) => q.text).join(' ');
      const W = ctx.measureText(full).width;
      const left = w / 2 - W / 2;
      ctx.fillStyle = fill;
      r.forEach((q, k) => {
        const pre = k ? r.slice(0, k).map((z) => z.text).join(' ') + ' ' : '';
        const x = left + (k ? ctx.measureText(pre).width : 0);
        ctx.globalAlpha = q.alpha;
        ctx.fillText(q.text, x, cy);
      });
    };

    const sh = shiftOf(f);
    ctx.save();
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);
    ctx.font = `700 ${px}px ${FONT_CONDENSED}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // cahaya bawaan tetap kuning (#ffd36b), cahaya lain ikut warna yang dipilih
    const glow = hexOf(f, COLORS, 'glow');
    const glowFill = glow === '#ff9d2e' ? '#ffd36b' : glow;
    ctx.shadowColor = glow;
    for (const blur of [3 * u, 1.5 * u, 0.5 * u]) {
      ctx.shadowBlur = blur;
      rows.forEach((r, i) => drawRow(r, top + (i + 0.5) * lh, glowFill));
    }
    ctx.shadowBlur = 0;
    rows.forEach((r, i) => drawRow(r, top + (i + 0.5) * lh, paint(f, COLORS, 'lyric')));
    ctx.restore();
  },

  // seluruh baris lagu, jadi kotaknya tetap saat kata muncul satu-satu
  block(ctx, f) {
    if (!f) return null;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return null;
    const { w, h, u } = f;
    const portrait = h > w;
    const px = (portrait ? 11 : 9) * u;
    const lh = px * 1.05;
    const rows = groupRows(words.map((wd) => ({ text: String(wd.text || ''), alpha: 1 })));
    ctx.save();
    ctx.font = `700 ${px}px ${FONT_CONDENSED}`;
    let W = 0;
    for (const r of rows) W = Math.max(W, ctx.measureText(r.map((q) => q.text).join(' ')).width);
    ctx.restore();
    const top = h * 0.45 - (rows.length * lh) / 2;
    const box = { x: w / 2 - W / 2 - u, y: top - u, w: W + 2 * u, h: rows.length * lh + 2 * u };
    return { bounds: box, focus: box, obstacles: [] };
  },
};
