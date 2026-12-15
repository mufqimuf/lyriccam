// "Kartu kaca": kartu lirik transparan bergaya Apple Music + pill dan polaroid kecil.
import { roundRect, wrapText, drawArt, drawControls, ellipsize, FONT_SANS } from '../draw.js';

// Scroll daftar lirik (dipertahankan antar frame, di-ease ke target).
let scrollY = 0;

function parseRgb(c) {
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(String(c || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [42, 47, 58];
}

export default {
  id: 'glass',
  label: 'Kartu kaca',
  depth: true,

  drawBack(ctx, f) {
    if (!f) return;
    const { w, h, u } = f;
    const tr = f.track || {};
    const lines = f.lines || [];
    const idx = typeof f.idx === 'number' ? f.idx : -1;
    const portrait = h > w;

    const cx0 = w * (portrait ? 0.46 : 0.52);
    const cy0 = h * 0.18;
    const cw = w * (portrait ? 0.5 : 0.42);
    const ch = h * 0.42;
    const [R, G, B] = parseRgb(tr.color);

    ctx.save();
    // badan kartu transparan
    roundRect(ctx, cx0, cy0, cw, ch, 4 * u);
    ctx.fillStyle = 'rgba(10,12,16,0.35)';
    ctx.fill();
    ctx.fillStyle = `rgba(${R},${G},${B},0.55)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.max(0.5, 0.25 * u);
    ctx.stroke();

    // header: cover + judul/artis + kontrol
    const pad = 3 * u;
    const artS = 7 * u;
    drawArt(ctx, f, cx0 + pad, cy0 + pad, artS, 1.5 * u);
    const textX = cx0 + pad + artS + 2 * u;
    const ctrlCx = cx0 + cw - 5 * u;
    const ctrlCy = cy0 + pad + artS / 2;
    const textW = ctrlCx - 4 * u - textX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${2.6 * u}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ellipsize(ctx, tr.title || 'Belum ada lagu', textW), textX, cy0 + pad + 0.5 * u);
    ctx.font = `400 ${2.2 * u}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(ellipsize(ctx, tr.artist || '', textW), textX, cy0 + pad + 4 * u);
    drawControls(ctx, ctrlCx, ctrlCy, 2.6 * u, f.playing, '#ffffff');

    // daftar lirik: idx-1 .. idx+4, di-clip ke area lirik
    const areaTop = cy0 + pad + artS + 4 * u;
    const areaBot = cy0 + ch - 2 * u;
    const areaH = Math.max(0, areaBot - areaTop);
    const lx = cx0 + 3 * u;
    const lw = cw - 6 * u;
    const px = 3.6 * u;
    const lh = px * 1.25;
    const gap = 1.2 * u;
    const start = Math.max(0, idx - 1);
    const end = Math.min(lines.length, idx + 5);

    ctx.font = `600 ${px}px ${FONT_SANS}`;
    const rows = [];
    let yAcc = 0;
    let yActive = 0;
    for (let i = start; i < end; i++) {
      const text = String((lines[i] && lines[i].text) || '').trim();
      if (!text) continue;
      const wl = wrapText(ctx, text, lw);
      if (!wl.length) continue;
      if (i === idx) yActive = yAcc;
      rows.push({ lines: wl, y: yAcc, active: i === idx });
      yAcc += wl.length * lh + gap;
    }

    const target = idx >= 0 ? areaH * 0.3 - yActive : 0;
    scrollY = f.reduced ? target : scrollY + (target - scrollY) * 0.18;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx0, areaTop, cw, areaH);
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const row of rows) {
      ctx.font = `600 ${px}px ${FONT_SANS}`;
      ctx.fillStyle = row.active ? '#ffffff' : 'rgba(255,255,255,0.38)';
      row.lines.forEach((ln, k) => {
        ctx.fillText(ln, lx, areaTop + scrollY + row.y + k * lh);
      });
    }
    ctx.restore();

    // pill kecil di atas
    const pillX = w * 0.30;
    const pillY = h * 0.10;
    const pillW = cw * 0.75;
    const pillH = 8 * u;
    roundRect(ctx, pillX, pillY, pillW, pillH, 4 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    drawArt(ctx, f, pillX + 1 * u, pillY + 1 * u, 6 * u, 1.5 * u);
    const pTextX = pillX + 8 * u;
    const pTextW = pillW - 11 * u;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${2.6 * u}px ${FONT_SANS}`;
    ctx.fillStyle = '#111318';
    ctx.fillText(ellipsize(ctx, tr.title || '', pTextW), pTextX, pillY + 1.2 * u);
    ctx.font = `400 ${2 * u}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(17,19,24,0.7)';
    ctx.fillText(ellipsize(ctx, tr.artist || '', pTextW), pTextX, pillY + 4.6 * u);

    // polaroid kiri bawah
    const polX = w * 0.10;
    const polY = h * 0.62;
    const polW = 18 * u;
    const polH = 22 * u;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 2 * u;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(polX, polY, polW, polH);
    ctx.restore();
    drawArt(ctx, f, polX + 1 * u, polY + 1 * u, 16 * u, 0.5 * u);
    if (tr.title) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 ${1.8 * u}px ${FONT_SANS}`;
      ctx.fillStyle = '#1b1d22';
      ctx.fillText(ellipsize(ctx, tr.title, polW - 2 * u), polX + 1 * u, polY + 17.8 * u);
    }

    ctx.restore();
  },

  drawFront() {},
};
