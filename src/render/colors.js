// Warna tulisan per tema. Murni (tanpa DOM), jadi bisa dites di Node.
// Slot warna: { key, label, def, alpha?, on }. alpha = transparansi bawaan, on = warna latar tempat tulisan tampil.

const HEX = /^#[0-9a-f]{6}$/;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function isObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

// '#12ab34' + 0.6 -> 'rgba(18,171,52,0.6)'
export function rgba(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// Warna tulisan dengan transparansi slot. Alpha 1 = hex polos.
export function tint(hex, a) {
  return a === 1 ? hex : rgba(hex, a);
}

// Buang isian yang tidak valid, sama dengan bawaan, atau tema yang tidak dikenal.
// Hasil: { themeId: { key: '#rrggbb' } }. Tidak pernah melempar error.
export function sanitizeColors(raw, themes) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const t of themes || []) {
    if (!hasOwn(raw, t.id) || !isObj(raw[t.id])) continue;
    const src = raw[t.id];
    const one = {};
    for (const slot of t.colors || []) {
      if (!hasOwn(src, slot.key)) continue;
      const v = src[slot.key];
      if (typeof v !== 'string') continue;
      const hex = v.trim().toLowerCase();
      if (!HEX.test(hex) || hex === slot.def.toLowerCase()) continue;
      one[slot.key] = hex;
    }
    if (Object.keys(one).length) out[t.id] = one;
  }
  return out;
}

// Warna final tiap slot tema: isian pengguna, atau bawaan kalau tidak ada.
// overrides = peta lengkap (semua tema).
export function resolveColors(theme, overrides) {
  const ov = isObj(overrides) && hasOwn(overrides, theme.id) && isObj(overrides[theme.id]) ? overrides[theme.id] : {};
  const out = {};
  for (const slot of theme.colors || []) {
    const v = hasOwn(ov, slot.key) ? ov[slot.key] : null;
    out[slot.key] = typeof v === 'string' && HEX.test(v) ? v : slot.def;
  }
  return out;
}

// Warna hex yang dipakai tema untuk satu slot (dari f.colors, atau bawaan).
export function hexOf(f, slots, key) {
  const v = f && f.colors ? f.colors[key] : null;
  if (typeof v === 'string' && HEX.test(v)) return v;
  const s = (slots || []).find((x) => x.key === key);
  return s ? s.def : '#ffffff';
}

// Warna siap pakai untuk fillStyle/shadowColor: hex + transparansi bawaan slot.
export function paint(f, slots, key) {
  const s = (slots || []).find((x) => x.key === key);
  return tint(hexOf(f, slots, key), s && s.alpha != null ? s.alpha : 1);
}

function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

// Rasio kontras WCAG, 1 sampai 21.
export function contrastRatio(a, b) {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function blend(fg, bg, a) {
  const f = parseInt(fg.slice(1), 16);
  const b = parseInt(bg.slice(1), 16);
  const ch = (s) => Math.round(((f >> s) & 255) * a + ((b >> s) & 255) * (1 - a));
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
}

// Tulisan dianggap susah dibaca kalau kontrasnya di bawah 3 terhadap latar slot.
export function isHardToRead(slot, hex) {
  const a = slot.alpha != null ? slot.alpha : 1;
  return contrastRatio(blend(hex, slot.on, a), slot.on) < 3;
}
