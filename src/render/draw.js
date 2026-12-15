// draw.js — helper gambar bersama untuk semua tema. Tidak menyentuh DOM.
// Semua fungsi menggambar memakai ctx yang sudah diberikan; state ctx dikembalikan (save/restore).

export const FONT_SANS = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, Arial, sans-serif';
export const FONT_HAND = '"Ink Free", "Segoe Print", "Bradley Hand", "Comic Neue", cursive';
export const FONT_CONDENSED = '"Bahnschrift SemiBold Condensed", "Bahnschrift", "Arial Narrow", "Roboto Condensed", Impact, sans-serif';

// Path persegi panjang membulat (hanya path, tanpa fill/stroke).
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

// Pecah teks per kata sesuai maxW memakai font yang sudah di-set di ctx.
// Teks kosong -> []. Kata yang lebih lebar dari maxW tetap ditaruh di barisnya sendiri.
export function wrapText(ctx, text, maxW) {
  const words = String(text == null ? '' : text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const word of words) {
    const cand = cur ? `${cur} ${word}` : word;
    if (!cur || ctx.measureText(cand).width <= maxW) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Ukuran font terbesar (px) dari startPx sampai minPx agar teks muat di maxLines baris (default 1).
export function fitFont(ctx, text, weight, family, startPx, maxW, minPx, maxLines = 1) {
  let px = Math.max(minPx, startPx);
  for (;;) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (px <= minPx || wrapText(ctx, text, maxW).length <= maxLines) return px;
    px = Math.max(minPx, Math.min(px - 1, Math.floor(px * 0.94)));
  }
}

// Potong teks dengan elipsis (...) agar muat di maxW, memakai font yang sudah di-set di ctx.
export function ellipsize(ctx, text, maxW) {
  const s = String(text == null ? '' : text);
  if (!s || ctx.measureText(s).width <= maxW) return s;
  const ell = '…';
  let cut = s;
  while (cut.length && ctx.measureText(cut + ell).width > maxW) cut = cut.slice(0, -1);
  return cut ? cut.trimEnd() + ell : '';
}

// Cover-fit gambar/video ke kotak (x,y,w,h) dengan crop di tengah.
export function drawCover(ctx, img, x, y, w, h) {
  if (!img) return;
  const iw = img.videoWidth || img.naturalWidth || img.width || 0;
  const ih = img.videoHeight || img.naturalHeight || img.height || 0;
  if (!iw || !ih || !w || !h) return;
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

// Format waktu m:ss.
export function fmtTime(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// Tombol kontrol: prev | play/pause | next, berpusat di (cx,cy), lebar sekitar 2.2*size.
export function drawControls(ctx, cx, cy, size, playing, color) {
  const s = size;
  ctx.save();
  ctx.fillStyle = color;
  // prev / next berdiri sendiri di kiri-kanan, jarak `gap` dari tengah, tidak menumpuk play
  const gap = s * 1.1;
  for (const dir of [-1, 1]) {
    const gx = cx + dir * gap;
    ctx.beginPath();
    ctx.moveTo(gx + dir * s * 0.22, cy);
    ctx.lineTo(gx - dir * s * 0.22, cy - s * 0.28);
    ctx.lineTo(gx - dir * s * 0.22, cy + s * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(dir < 0 ? gx - s * 0.34 : gx + s * 0.24, cy - s * 0.28, s * 0.1, s * 0.56);
  }
  // play (segitiga) atau pause (dua bar)
  if (playing) {
    ctx.fillRect(cx - s * 0.2, cy - s * 0.3, s * 0.12, s * 0.6);
    ctx.fillRect(cx + s * 0.08, cy - s * 0.3, s * 0.12, s * 0.6);
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.18, cy - s * 0.32);
    ctx.lineTo(cx - s * 0.18, cy + s * 0.32);
    ctx.lineTo(cx + s * 0.22, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Bintang outline (lima sudut).
export function drawStar(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(ang) * rad;
    const y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

// Cover album rounded-square. Fallback: gradien dari warna lagu ke #0b0d11 + inisial judul.
export function drawArt(ctx, f, x, y, s, r) {
  const track = (f && f.track) || {};
  ctx.save();
  roundRect(ctx, x, y, s, s, r);
  ctx.clip();
  if (track.art) {
    drawCover(ctx, track.art, x, y, s, s);
  } else {
    const g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, track.color || '#2a2f3a');
    g.addColorStop(1, '#0b0d11');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, s, s);
    const initial = String(track.title || '').trim().charAt(0).toUpperCase();
    if (initial) {
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${s * 0.45}px ${FONT_SANS}`;
      ctx.fillText(initial, x + s / 2, y + s / 2);
    }
  }
  ctx.restore();
}

// Easing easeOutCubic, t di-clamp ke 0..1.
export function ease(t) {
  const c = Math.max(0, Math.min(1, Number(t) || 0));
  return 1 - Math.pow(1 - c, 3);
}
