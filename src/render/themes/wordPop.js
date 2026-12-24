// "Kata per kata": kata huruf kecil muncul satu per satu di kolom kanan (di samping orang).
import { FONT_SANS, ease } from '../draw.js';
import { paint } from '../colors.js';
import { shiftOf } from '../placement.js';

const COLORS = [{ key: 'lyric', label: 'color.lyric', def: '#ffffff', on: '#2b2b2b' }];

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function lowerJoin(words, idxs) {
  return idxs.map((i) => String(words[i].text || '').toLowerCase()).join(' ');
}

// Ukuran dan posisi blok kata (sama untuk gambar dan blok penempatan).
function wordGeo(f) {
  const { w, h, u } = f;
  const portrait = h > w;
  const px = (portrait ? 7 : 5.5) * u;
  return {
    px,
    lineH: px * 1.2,
    x0: w * 0.56,
    y0: portrait ? h * 0.30 : h * 0.25,
    maxW: w * 0.40,
  };
}

// Atur semua kata lirik jadi baris (indeks kata). ctx.font sudah di-set.
function layoutWords(ctx, words, maxW) {
  const lines = [];
  let cur = [];
  words.forEach((_, i) => {
    const cand = cur.concat(i);
    if (cur.length && ctx.measureText(lowerJoin(words, cand)).width > maxW) {
      lines.push(cur);
      cur = [i];
    } else {
      cur = cand;
    }
  });
  if (cur.length) lines.push(cur);
  return lines;
}

export default {
  id: 'word-pop',
  label: 'theme.word-pop',
  depth: false,
  colors: COLORS,
  avoid: true,
  lyricsLayer: 'front',

  drawBack() {},

  drawFront(ctx, f) {
    if (!f) return;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return;
    const { px, lineH, x0, y0, maxW } = wordGeo(f);
    const { u } = f;

    const sh = shiftOf(f);
    ctx.save();
    if (sh.x || sh.y) ctx.translate(sh.x, sh.y);
    ctx.font = `500 ${px}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // tata letak semua kata lirik aktif, lalu gambar hanya words[0..wordIdx]
    const lines = layoutWords(ctx, words, maxW);

    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 1.2 * u;
    ctx.fillStyle = paint(f, COLORS, 'lyric');

    lines.forEach((idxs, li) => {
      const y = y0 + li * lineH;
      idxs.forEach((wi, k) => {
        if (wi > f.wordIdx) return;
        const text = String(words[wi].text || '').toLowerCase();
        const x = x0 + (k ? ctx.measureText(lowerJoin(words, idxs.slice(0, k)) + ' ').width : 0);
        const mw = ctx.measureText(text).width;
        let s = 1;
        let alpha = 1;
        if (!f.reduced) {
          const e = ease(clamp01((f.t - words[wi].start) / 0.15));
          s = 0.85 + 0.15 * e;
          alpha = e;
        }
        const cx = x + mw / 2;
        const cy = y + px / 2;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.scale(s, s);
        ctx.translate(-cx, -cy);
        ctx.fillText(text, x, y);
        ctx.restore();
      });
    });

    ctx.restore();
  },

  // seluruh baris lagu (semua kata), jadi tidak berubah saat kata muncul satu-satu
  block(ctx, f) {
    if (!f) return null;
    const words = f.words || [];
    if (f.wordIdx == null || f.wordIdx < 0 || !words.length) return null;
    const { px, lineH, x0, y0, maxW } = wordGeo(f);
    const u = f.u;
    ctx.save();
    ctx.font = `500 ${px}px ${FONT_SANS}`;
    const lines = layoutWords(ctx, words, maxW);
    let right = 0;
    for (const idxs of lines) right = Math.max(right, ctx.measureText(lowerJoin(words, idxs)).width);
    ctx.restore();
    const box = { x: x0 - u, y: y0 - u, w: right + 2 * u, h: (lines.length - 1) * lineH + px + 2 * u };
    return { bounds: box, focus: box, obstacles: [] };
  },
};
