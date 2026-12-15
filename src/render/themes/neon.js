// "Neon glow": kata kuning menyala, 1-2 kata per baris, di tengah layar.
import { FONT_CONDENSED } from '../draw.js';

const STEPS = [0, 0.6, 0.2, 1]; // flicker kata terbaru

export default {
  id: 'neon',
  label: 'Neon glow',
  depth: false,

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

    // kelompokkan kata: maks 2 kata atau 12 karakter per baris
    const rows = [];
    let row = [];
    shown.forEach((wd, i) => {
      const t = String(wd.text || '');
      const rowStr = row.map((r) => r.text).join(' ');
      if (row.length && (row.length >= 2 || rowStr.length + 1 + t.length > 12)) {
        rows.push(row);
        row = [];
      }
      row.push({ text: t, alpha: alphaOf(wd, i) });
    });
    if (row.length) rows.push(row);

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

    ctx.save();
    ctx.font = `700 ${px}px ${FONT_CONDENSED}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff9d2e';
    for (const blur of [3 * u, 1.5 * u, 0.5 * u]) {
      ctx.shadowBlur = blur;
      rows.forEach((r, i) => drawRow(r, top + (i + 0.5) * lh, '#ffd36b'));
    }
    ctx.shadowBlur = 0;
    rows.forEach((r, i) => drawRow(r, top + (i + 0.5) * lh, '#fff4cf'));
    ctx.restore();
  },
};
