// "Kartu player": kartu now-playing gelap bergaya ponsel, lirik besar di atas cover.
import { t } from '../../i18n.js';
import { roundRect, wrapText, fitFont, drawArt, drawControls, drawStar, fmtTime, ellipsize, FONT_SANS } from '../draw.js';
import { hexOf, paint, rgba } from '../colors.js';
import { shiftOf } from '../placement.js';

const COLORS = [
  { key: 'lyric', label: 'color.lyric', def: '#ffffff', on: '#1b1c20' },
  { key: 'title', label: 'color.songTitle', def: '#ffffff', on: '#1b1c20' },
  { key: 'artist', label: 'field.artist', def: '#ffffff', alpha: 0.6, on: '#1b1c20' },
  { key: 'time', label: 'color.time', def: '#ffffff', alpha: 0.6, on: '#1b1c20' },
];

function cardRect(f) {
  const { w, h, u } = f;
  const portrait = h > w;
  const x = 6 * u;
  const y = h * 0.08;
  let cw = portrait ? w * 0.62 : w * 0.30;
  let ch = cw * 1.62;
  if (y + ch > h * 0.96) {
    cw = (h * 0.96 - y) / 1.62;
    ch = cw * 1.62;
  }
  return { x, y, cw, ch };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

export default {
  id: 'player-card',
  label: 'theme.player-card',
  depth: true,
  colors: COLORS,
  avoid: true,
  lyricsLayer: 'back',

  drawBack(ctx, f) {
    if (!f) return;
    const { u } = f;
    const tr = f.track || {};
    const { x, y, cw, ch } = cardRect(f);
    const p = 4 * u;
    const side = cw - 2 * p;
    const coverX = x + p;
    const coverY = y + p;
    const innerW = cw - 2 * p;

    ctx.save();
    const sh = shiftOf(f);
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);

    // badan kartu
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 6 * u;
    roundRect(ctx, x, y, cw, ch, 6 * u);
    ctx.fillStyle = 'rgba(14,15,18,0.94)';
    ctx.fill();
    ctx.restore();
    roundRect(ctx, x, y, cw, ch, 6 * u);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // cover + overlay gelap
    drawArt(ctx, f, coverX, coverY, side, 3 * u);
    roundRect(ctx, coverX, coverY, side, side, 3 * u);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();

    // lirik aktif di atas cover
    const line = f.line;
    const text = line ? String(line.text || '') : '';
    if (text) {
      const maxW = side - 6 * u;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const px = fitFont(ctx, text, 800, FONT_SANS, 9 * u, maxW, 4 * u, 3);
      const lines = wrapText(ctx, text, maxW);
      const lh = px * 1.2;
      const cx = coverX + side / 2;
      const cy = coverY + side / 2;
      const startY = cy - (lines.length * lh) / 2 + lh / 2;
      const prog = clamp01(f.progress);
      let alpha = 1;
      let scale = 1;
      if (!f.reduced && prog < 0.15) {
        const k = prog / 0.15;
        alpha = k;
        scale = 0.96 + 0.04 * k;
      }
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
      ctx.shadowColor = rgba(hexOf(f, COLORS, 'lyric'), 0.35);
      ctx.shadowBlur = 2 * u;
      ctx.fillStyle = paint(f, COLORS, 'lyric');
      lines.forEach((ln, i) => ctx.fillText(ln, cx, startY + i * lh));
      ctx.restore();
    }

    // judul, artis
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const y0 = coverY + side + 3.5 * u;
    ctx.font = `800 ${4 * u}px ${FONT_SANS}`;
    ctx.fillStyle = paint(f, COLORS, 'title');
    ctx.fillText(ellipsize(ctx, tr.title || t('track.none'), innerW), coverX, y0);
    ctx.font = `400 ${3.2 * u}px ${FONT_SANS}`;
    ctx.fillStyle = paint(f, COLORS, 'artist');
    ctx.fillText(ellipsize(ctx, tr.artist || '', innerW), coverX, y0 + 5 * u);

    // waktu + progress bar
    const duration = Number(tr.duration) || 0;
    const frac = duration > 0 ? clamp01(f.t / duration) : 0;
    const timeY = y0 + 9 * u;
    ctx.font = `400 ${2.6 * u}px ${FONT_SANS}`;
    ctx.fillStyle = paint(f, COLORS, 'time');
    ctx.fillText(fmtTime(f.t), coverX, timeY);
    if (duration > 0) {
      ctx.textAlign = 'right';
      ctx.fillText(fmtTime(duration), coverX + innerW, timeY);
      ctx.textAlign = 'left';
    }
    const barY = timeY + 3.6 * u;
    const barH = 0.8 * u;
    roundRect(ctx, coverX, barY, innerW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fill();
    if (frac > 0) {
      roundRect(ctx, coverX, barY, innerW * frac, barH, barH / 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    // baris bawah: bintang + kontrol
    const rowY = y + ch - p - 2.5 * u;
    drawStar(ctx, coverX + 2.5 * u, rowY, 2.5 * u, 'rgba(255,255,255,0.7)');
    drawControls(ctx, x + cw / 2, rowY, 5 * u, f.playing, '#ffffff');

    ctx.restore();
  },

  // kartu utuh yang bergerak: seluruh kartu adalah blok dan area tulisan = cover
  block(ctx, f) {
    if (!f) return null;
    const { x, y, cw, ch } = cardRect(f);
    const p = 4 * f.u;
    const side = cw - 2 * p;
    return {
      bounds: { x, y, w: cw, h: ch },
      focus: { x: x + p, y: y + p, w: side, h: side },
      obstacles: [],
    };
  },

  drawFront() {},
};
