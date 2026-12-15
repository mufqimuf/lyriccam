// "Subtitle": lirik besar di bawah dengan isian karaoke (wrapper motion.js renderSubtitle).
import { renderSubtitle } from '../motion.js';
import { FONT_SANS } from '../draw.js';

export default {
  id: 'subtitle',
  label: 'Subtitle',
  depth: false,

  drawBack() {},

  drawFront(ctx, f) {
    if (!f) return;
    const text = f.line ? String(f.line.text || '') : '';
    if (!text) return;
    const cfg = {
      fontSize: f.u * 7 * 1.4,
      color: '#ffffff',
      karaokeColor: '#6cf2c0',
      fontFamily: FONT_SANS,
    };
    ctx.save();
    renderSubtitle(ctx, f.w, f.h, text, f.progress, cfg, f.t, f.reduced);
    ctx.restore();
  },
};
