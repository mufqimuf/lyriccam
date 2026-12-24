// "Melayang 3D": kartu cover miring melayang + mini player, lirik tulisan tangan di kanan.
import { t } from '../../i18n.js';
import { roundRect, drawArt, drawControls, ellipsize, wrapText, FONT_SANS, FONT_HAND } from '../draw.js';
import { paint } from '../colors.js';
import { shiftOf } from '../placement.js';

const COLORS = [
  { key: 'lyric', label: 'color.lyric', def: '#ffffff', on: '#14161c' },
  { key: 'title', label: 'color.songTitle', def: '#ffffff', on: '#14161c' },
  { key: 'artist', label: 'field.artist', def: '#ffffff', alpha: 0.6, on: '#14161c' },
];

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

// Ukuran dan posisi lirik tulisan tangan (sama untuk gambar dan blok penempatan).
function lyricGeo(f) {
  const { w, h, u } = f;
  const portrait = h > w;
  const px = (portrait ? 6.5 : 5) * u;
  // blok lirik rata kanan di 0.95w, lebarnya hanya sampai tepi kanan kartu cover (+5u)
  const cardRight = w * 0.30 + (portrait ? 46 : 40) * u / 2 + 5 * u;
  return {
    px,
    lineH: px * 1.15,
    maxW: Math.min(40 * u, w * 0.95 - cardRight),
    top: h * (portrait ? 0.08 : 0.10),
    right: w * 0.95,
  };
}

// Bungkus kata (huruf besar) ke baris. words = [{text,start}], ctx.font sudah di-set.
function wrapWords(ctx, words, maxW) {
  const lines = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const item = { text: String(words[i].text || '').toUpperCase(), start: words[i].start, index: i };
    const cand = cur.map((c) => c.text).concat(item.text).join(' ');
    if (cur.length && ctx.measureText(cand).width > maxW) {
      lines.push(cur);
      cur = [];
    }
    cur.push(item);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

export default {
  id: 'float-3d',
  label: 'theme.float-3d',
  depth: true,
  colors: COLORS,
  avoid: true,
  lyricsLayer: 'front',

  drawBack(ctx, f) {
    if (!f) return;
    const { w, h, u } = f;
    const tr = f.track || {};
    const portrait = h > w;
    const bob = f.reduced ? 0 : Math.sin(f.t * 1.2) * 1.2 * u;
    const cx = w * 0.30;
    const cy = h * 0.32 + bob;
    const S = portrait ? 46 * u : 40 * u;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, -0.06, 0.12, 1, 0, 0);
    ctx.scale(0.98, 0.98);

    // bingkai kaca + cover
    roundRect(ctx, -S / 2 - 2 * u, -S / 2 - 2 * u, S + 4 * u, S + 4 * u, 6 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = Math.max(0.5, 0.3 * u);
    ctx.stroke();
    drawArt(ctx, f, -S / 2, -S / 2, S, 4 * u);

    // mini player di bawah cover
    const barX = -S / 2;
    const barY = S * 0.62;
    const barW = S;
    const barH = S * 0.36;
    roundRect(ctx, barX, barY, barW, barH, 3 * u);
    ctx.fillStyle = 'rgba(20,22,28,0.78)';
    ctx.fill();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const textW = barW - 14 * u;
    ctx.font = `700 ${3 * u}px ${FONT_SANS}`;
    ctx.fillStyle = paint(f, COLORS, 'title');
    ctx.fillText(ellipsize(ctx, tr.title || t('track.none'), textW), barX + 2 * u, barY + 2 * u);
    ctx.font = `400 ${2.4 * u}px ${FONT_SANS}`;
    ctx.fillStyle = paint(f, COLORS, 'artist');
    ctx.fillText(ellipsize(ctx, tr.artist || '', textW), barX + 2 * u, barY + 6 * u);

    const duration = Number(tr.duration) || 0;
    const frac = duration > 0 ? clamp01(f.t / duration) : 0;
    const pbW = barW - 4 * u;
    const pbY = barY + barH - 3 * u;
    roundRect(ctx, barX + 2 * u, pbY, pbW, 0.6 * u, 0.3 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fill();
    if (frac > 0) {
      roundRect(ctx, barX + 2 * u, pbY, pbW * frac, 0.6 * u, 0.3 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    drawControls(ctx, barX + barW - 6 * u, barY + barH / 2 - 1.5 * u, 3.5 * u, f.playing, '#ffffff');
    ctx.restore();

    ctx.restore();
  },

  drawFront(ctx, f) {
    if (!f) return;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return;
    const { w, h, u } = f;
    const { px, lineH, maxW, top, right } = lyricGeo(f);
    const newest = Math.min(f.wordIdx, words.length - 1);

    const sh = shiftOf(f);
    ctx.save();
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);
    ctx.translate(right, top);
    ctx.rotate(-5 * Math.PI / 180);
    ctx.font = `400 ${px}px ${FONT_HAND}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 1 * u;
    ctx.fillStyle = paint(f, COLORS, 'lyric');

    // bungkus kata yang sudah tampil (words[0..wordIdx]) ke beberapa baris
    const lines = wrapWords(ctx, words.slice(0, newest + 1), maxW);

    // rata kanan: titik (0,0) = tepi kanan blok
    lines.forEach((ln, li) => {
      const full = ln.map((c) => c.text).join(' ');
      const W = ctx.measureText(full).width;
      const y = li * lineH;
      ln.forEach((c, k) => {
        const pre = k ? ln.slice(0, k).map((q) => q.text).join(' ') + ' ' : '';
        const x = -W + (k ? ctx.measureText(pre).width : 0);
        let alpha = 1;
        if (!f.reduced && c.index === newest) {
          alpha = clamp01((f.t - c.start) / 0.18);
        }
        ctx.globalAlpha = alpha;
        ctx.fillText(c.text, x, y);
      });
    });
    ctx.restore();
  },

  // hanya lirik tulisan tangan yang bergerak. Blok = seluruh baris lagu (tidak berubah saat kata muncul).
  block(ctx, f) {
    if (!f) return null;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return null;
    const { w, h, u } = f;
    const { px, lineH, maxW, top, right } = lyricGeo(f);
    const cos = Math.cos(-5 * Math.PI / 180);
    const sin = Math.sin(-5 * Math.PI / 180);

    ctx.save();
    ctx.font = `400 ${px}px ${FONT_HAND}`;
    const lines = wrapWords(ctx, words, maxW);
    const pts = [];
    lines.forEach((ln, li) => {
      const W = ctx.measureText(ln.map((c) => c.text).join(' ')).width;
      const y0 = li * lineH;
      for (const [x, y] of [[-W, y0], [0, y0], [0, y0 + px], [-W, y0 + px]]) {
        pts.push([x * cos - y * sin + right, x * sin + y * cos + top]);
      }
    });
    ctx.restore();

    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const pad = 0.5 * u;
    const box = {
      x: Math.min(...xs) - pad,
      y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + 2 * pad,
      h: Math.max(...ys) - Math.min(...ys) + 2 * pad,
    };
    // kotak kartu cover + mini player, tanpa goyang (bob)
    const S = (h > w ? 46 : 40) * u;
    const cx = w * 0.30;
    const cy = h * 0.32;
    const obstacle = { x: cx - S / 2 - 3 * u, y: cy - S / 2 - 3 * u, w: S + 6 * u, h: 1.48 * S + 6 * u };
    return { bounds: box, focus: box, obstacles: [obstacle] };
  },
};
