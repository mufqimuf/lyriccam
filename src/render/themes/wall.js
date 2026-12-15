// "Lyrics wall": beberapa baris lirik besar di belakang orang (wrapper motion.js renderWall).
import { renderWall } from '../motion.js';
import { FONT_SANS } from '../draw.js';

const state = {
  cfg: { fontSize: 56, color: '#ffffff', karaokeColor: '#6cf2c0', opacity: 1, fontFamily: FONT_SANS },
  lines: [],
  activeIndex: -1,
  reduced: false,
};

export default {
  id: 'lyrics-wall',
  label: 'Lyrics wall',
  depth: true,

  drawBack(ctx, f) {
    if (!f) return;
    const lines = f.lines || [];
    if (!lines.length) return;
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
    state.lines = lines;
    state.activeIndex = typeof f.idx === 'number' ? f.idx : -1;
    state.reduced = !!f.reduced;
    ctx.save();
    renderWall(ctx, f.w, f.h, f.line, state, f.t);
    ctx.restore();
  },

  drawFront() {},
};
