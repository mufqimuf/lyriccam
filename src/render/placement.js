// Penempatan lirik (pure, tanpa DOM): geser blok lirik supaya tidak menutupi wajah.
// Koordinat geser dalam px canvas. bounds = seluruh blok, focus = area tulisan, obstacles = kotak tetap.

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 100) / 100 + 0; // +0 membuang -0

// Geser dari f.shift, 0,0 kalau tidak ada.
export function shiftOf(f) {
  const s = f && isObj(f.shift) ? f.shift : {};
  return { x: Number(s.x) || 0, y: Number(s.y) || 0 };
}

// Rentang geser (px) supaya bounds tetap di layar dengan margin.
export function shiftRange(bounds, w, h, margin) {
  return {
    x: [Math.min(0, margin - bounds.x), Math.max(0, w - margin - bounds.x - bounds.w)],
    y: [Math.min(0, margin - bounds.y), Math.max(0, h - margin - bounds.y - bounds.h)],
  };
}

// Posisi manual per tema: { themeId: { x, y } } dengan nilai -1..1. Membuang sampah dan 0,0.
export function sanitizePositions(raw, themes) {
  const out = {};
  if (!isObj(raw)) return out;
  const num = (v) => {
    if (v === undefined) return 0;
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, -1, 1) : null;
  };
  for (const t of themes || []) {
    if (!hasOwn(raw, t.id) || !isObj(raw[t.id])) continue;
    const x = num(raw[t.id].x);
    const y = num(raw[t.id].y);
    if (x === null || y === null) continue;
    const pos = { x: round2(x), y: round2(y) };
    if (pos.x === 0 && pos.y === 0) continue;
    out[t.id] = pos;
  }
  return out;
}

// Posisi -1..1 jadi geser px. -1/1 = tepi layar.
export function shiftFromPos(pos, range) {
  const px = pos ? Number(pos.x) || 0 : 0;
  const py = pos ? Number(pos.y) || 0 : 0;
  return {
    x: px >= 0 ? px * range.x[1] : -px * range.x[0],
    y: py >= 0 ? py * range.y[1] : -py * range.y[0],
  };
}

const COLS = 9;
const ROWS = 13;
const EASE_S = 0.35; // detik, waktu ease ke target
const STAY = 0.15; // target lama dipertahankan kalau kandidat baru tidak jauh lebih murah
const GROW = 0.2; // wajah dibesarkan 20% tiap sisi untuk cek "menyentuh"

function area(r) {
  return Math.max(0, r.w) * Math.max(0, r.h);
}

function overlap(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0;
}

// Berapa bagian tiap rect (mis. wajah) yang tertutup kotak a, dijumlah. 1 = satu wajah tertutup penuh.
export function cover(a, rects) {
  let s = 0;
  for (const r of rects) s += area(r) ? overlap(a, r) / area(r) : 0;
  return s;
}

const moved = (r, s) => ({ x: r.x + s.x, y: r.y + s.y, w: r.w, h: r.h });
const grow = (r, k) => ({ x: r.x - r.w * k, y: r.y - r.h * k, w: r.w * (1 + 2 * k), h: r.h * (1 + 2 * k) });
const clampPt = (p, range) => ({ x: clamp(p.x, range.x[0], range.x[1]), y: clamp(p.y, range.y[0], range.y[1]) });
const lin = (lo, hi, n) => Array.from({ length: n }, (_, i) => (n === 1 ? lo : lo + ((hi - lo) * i) / (n - 1)));

export function createPlacer() {
  let st = { target: null, cur: null, last: null };

  return {
    /**
     * Satu frame. block = {bounds, focus, obstacles} atau null. faces = kotak px.
     * Mengembalikan geser {x,y} px yang sudah ease ke target.
     */
    update({ block, faces = [], home = { x: 0, y: 0 }, range, w, h, now = 0, reduced = false }) {
      const faceList = (Array.isArray(faces) ? faces : []).filter((r) => r && r.w > 0 && r.h > 0);
      const homeP = clampPt(home, range);
      if (!block) {
        return clampPt(st.cur || homeP, range);
      }
      const diag = Math.hypot(w, h) || 1;
      const obstacles = block.obstacles || [];
      const cost = (s) => {
        const f = moved(block.focus, s);
        const b = moved(block.bounds, s);
        const d = Math.hypot(s.x - homeP.x, s.y - homeP.y) / diag;
        return 10 * cover(f, faceList) + 4 * cover(b, faceList) + 3 * cover(b, obstacles) + d;
      };

      const grown = faceList.map((r) => grow(r, GROW));
      const homeClear = grown.every((g) => overlap(moved(block.bounds, homeP), g) === 0);
      let target;
      if (!faceList.length || homeClear) {
        target = homeP;
      } else {
        let best = homeP;
        let bestC = cost(homeP);
        for (const x of lin(range.x[0], range.x[1], COLS)) {
          for (const y of lin(range.y[0], range.y[1], ROWS)) {
            const s = { x, y };
            const c = cost(s);
            if (c < bestC) {
              bestC = c;
              best = s;
            }
          }
        }
        const prev = st.target ? clampPt(st.target, range) : null;
        target = prev && cost(prev) - bestC <= STAY ? prev : best;
      }

      const cur = st.cur ? clampPt(st.cur, range) : null;
      let next;
      if (!cur || st.last == null || reduced) {
        next = { x: target.x, y: target.y };
      } else {
        const dt = clamp((now - st.last) / 1000, 0, 0.1);
        const k = 1 - Math.exp(-dt / EASE_S);
        next = { x: cur.x + (target.x - cur.x) * k, y: cur.y + (target.y - cur.y) * k };
      }
      st = { target: { x: target.x, y: target.y }, cur: clampPt(next, range), last: now };
      return { x: st.cur.x, y: st.cur.y };
    },

    reset() {
      st = { target: null, cur: null, last: null };
    },

    /** Target sekarang (untuk tes). */
    target() {
      return st.target ? { ...st.target } : null;
    },
  };
}
