// Tes render: warna tulisan per tema (tanpa browser, pakai ctx palsu).
import { THEMES } from '../src/render/themes/index.js';
import { sanitizeColors, resolveColors, contrastRatio, isHardToRead, rgba } from '../src/render/colors.js';
import { shiftRange, sanitizePositions, shiftFromPos, createPlacer, cover } from '../src/render/placement.js';

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

// ctx palsu: mencatat setiap panggilan dan assignment properti.
function fakeCtx(log) {
  const st = { font: '10px x' };
  return new Proxy(st, {
    get(o, k) {
      if (k === 'measureText') return (s) => ({ width: String(s).length * (parseFloat(/([\d.]+)px/.exec(o.font)[1])) * 0.5 });
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (k === 'canvas') return { width: 720, height: 1280 };
      if (k in o) return o[k];
      return (...a) => { if (k === 'save' || k === 'restore') return; log.push([k, ...a.map((v) => (typeof v === 'number' ? +v.toFixed(6) : typeof v === 'object' ? 'obj' : v))]); };
    },
    set(o, k, v) { o[k] = v; log.push(['=', k, typeof v === 'object' ? 'obj' : v]); return true; },
  });
}

const LINES = ['hello from the other side tonight', 'second line is here', 'third', 'a much longer fourth line of the song goes here', 'five', 'six']
  .map((text, i) => ({ time: i * 4, text }));

function frame(extra = {}) {
  const idx = 3, wi = 6;
  const words = LINES[idx].text.split(' ').map((x, i) => ({ text: x, start: idx * 4 + i * 0.4, end: idx * 4 + i * 0.4 + 0.4 }));
  return {
    w: 720, h: 1280, u: 7.2, t: 14, lines: LINES, idx, line: LINES[idx], progress: 0.5,
    words, wordIdx: Math.min(wi, words.length - 1),
    track: { title: 'Judul', artist: 'Artis', duration: 200, art: null, color: 'rgb(60,72,92)' },
    playing: true, reduced: false, hasSource: true, ...extra,
  };
}

function drawAll(theme, f) {
  const log = [];
  const c = fakeCtx(log);
  theme.drawBack(c, f);
  theme.drawFront(c, f);
  return JSON.stringify(log);
}

// --- sanitizeColors ---
const T0 = THEMES[0];
for (const junk of [null, undefined, 5, 'abc', [], ['x'], true]) {
  assert(Object.keys(sanitizeColors(junk, THEMES)).length === 0, `sanitizeColors junk ${JSON.stringify(junk)} -> {}`);
}
const proto = JSON.parse('{"__proto__":{"lyric":"#123456"},"player-card":{"__proto__":"#123456","lyric":"#12AB34"}}');
const clean = sanitizeColors(proto, THEMES);
assert(!Object.prototype.hasOwnProperty.call(Object.prototype, 'lyric'), '__proto__ input does not pollute Object.prototype');
assert(clean['player-card'] && clean['player-card'].lyric === '#12ab34', 'sanitizeColors lowercases valid hex');
assert(Object.keys(clean).length === 1, 'unknown theme __proto__ dropped');
const dirty = sanitizeColors({
  'player-card': { lyric: 'red', title: '#abc', artist: '#ffffff', time: '#12ab34x', bogus: '#123456' },
  'no-such-theme': { lyric: '#123456' },
  'float-3d': { lyric: '#14161C' },
}, THEMES);
assert(!('no-such-theme' in dirty), 'sanitizeColors drops unknown theme');
assert(!dirty['player-card'], 'sanitizeColors drops invalid hex and default-equal values (empty theme removed)');
assert(dirty['float-3d'] && dirty['float-3d'].lyric === '#14161c' && Object.keys(dirty['float-3d']).length === 1, 'sanitizeColors keeps valid non-default, drops unknown key');

// --- resolveColors ---
const pc = THEMES.find((t) => t.id === 'player-card');
const r0 = resolveColors(pc, {});
assert(Object.keys(r0).length === pc.colors.length && r0.lyric === '#ffffff', 'resolveColors: default for every slot when no override');
const r1 = resolveColors(pc, { 'player-card': { lyric: '#12ab34' } });
assert(r1.lyric === '#12ab34' && r1.artist === '#ffffff', 'resolveColors: override applies, others default');
assert(resolveColors(pc, { glass: { lyric: '#12ab34' } }).lyric === '#ffffff', 'resolveColors: other theme override ignored');

// --- contrast ---
assert(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-9, 'contrast black/white = 21');
assert(Math.abs(contrastRatio('#ffffff', '#000000') - 21) < 1e-9, 'contrast symmetric');
assert(rgba('#12ab34', 0.6) === 'rgba(18,171,52,0.6)', 'rgba format');
assert(isHardToRead({ alpha: 1, on: '#ffffff' }, '#ffffff') === true, 'white on white is hard to read');
assert(isHardToRead({ alpha: 1, on: '#000000' }, '#ffffff') === false, 'white on black is readable');

// --- setiap slot bawaan terbaca ---
for (const t of THEMES) {
  for (const slot of t.colors || []) {
    assert(!isHardToRead(slot, slot.def), `${t.id}/${slot.key}: warna bawaan tidak susah dibaca`);
  }
}

// --- setiap slot ikut berubah saat diisi warna baru ---
for (const t of THEMES) {
  assert(Array.isArray(t.colors) && t.colors.length > 0, `${t.id}: punya slot warna`);
  for (const slot of t.colors) {
    const f = frame({ colors: resolveColors(t, { [t.id]: { [slot.key]: '#12ab34' } }) });
    const s = drawAll(t, f);
    assert(s.includes('#12ab34') || s.includes('rgba(18,171,52'), `${t.id}/${slot.key}: warna baru muncul di panggilan canvas`);
  }
}

// --- bawaan tidak mengubah apa-apa (f.colors kosong = bawaan) ---
for (const t of THEMES) {
  // reduced: glass menyimpan scroll antar frame, jadi dibandingkan tanpa animasi
  const bare = drawAll(t, frame({ reduced: true }));
  const withDef = drawAll(t, frame({ reduced: true, colors: resolveColors(t, {}) }));
  assert(bare === withDef, `${t.id}: f.colors bawaan sama dengan tanpa f.colors`);
}

// --- tracking wajah: konversi kotak (UNIT-003), tanpa kamera/model ---
import { toFaceRects, createFaceTracker } from '../src/render/faces.js';
{
  const r = toFaceRects([{ boundingBox: { originX: 100, originY: 50, width: 56, height: 80 } }], 256, 144, 512, 288);
  assert(r.length === 1, 'toFaceRects: 1 wajah -> 1 kotak');
  const k = r[0];
  // skala x2, lalu atas +25% tinggi, bawah +10% tinggi, samping +10% lebar
  assert(Math.abs(k.x - (200 - 11.2)) < 1e-6 && Math.abs(k.w - (112 + 22.4)) < 1e-6, 'toFaceRects: skala dan samping 10% lebar');
  assert(Math.abs(k.y - (100 - 40)) < 1e-6 && Math.abs(k.h - (160 + 40 + 16)) < 1e-6, 'toFaceRects: atas 25%, bawah 10% tinggi');
  const edge = toFaceRects([{ boundingBox: { originX: 0, originY: 0, width: 40, height: 40 } }], 256, 144, 512, 288);
  assert(edge[0].x === 0 && edge[0].y === 0, 'toFaceRects: dipotong di tepi kiri-atas');
  assert(toFaceRects([{ boundingBox: { originX: 0, originY: 0, width: 0, height: 5 } }], 256, 144, 512, 288).length === 0, 'toFaceRects: kotak kosong dibuang');
  assert(toFaceRects(null, 256, 144, 512, 288).length === 0 && toFaceRects([{}], 256, 144, 512, 288).length === 0, 'toFaceRects: junk -> []');
  const tr = createFaceTracker();
  assert(tr.ready === false && tr.update(null, 720, 1280, 0).length === 0, 'tracker belum siap -> []');
}

// --- layout blok lirik & penempatan (UNIT-002) ---
const FORMATS = [[720, 1280], [1280, 720], [1280, 960]];
const overlapArea = (a, b) => {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0;
};
const inRange = (p, r) => p.x >= r.x[0] - 1e-9 && p.x <= r.x[1] + 1e-9 && p.y >= r.y[0] - 1e-9 && p.y <= r.y[1] + 1e-9;

// shiftRange / shiftFromPos
const bnd = { x: 200, y: 300, w: 300, h: 400 };
const rng = shiftRange(bnd, 720, 1280, 20);
assert(rng.x[0] === -180 && rng.x[1] === 200 && rng.y[0] === -280 && rng.y[1] === 560, 'shiftRange: batas sesuai rumus');
const edgeL = shiftFromPos({ x: -1, y: -1 }, rng);
const edgeR = shiftFromPos({ x: 1, y: 1 }, rng);
assert(bnd.x + edgeL.x === 20 && bnd.y + edgeL.y === 20, 'pos -1/-1: blok nempel margin kiri-atas');
assert(bnd.x + bnd.w + edgeR.x === 720 - 20 && bnd.y + bnd.h + edgeR.y === 1280 - 20, 'pos 1/1: blok nempel margin kanan-bawah');
assert(JSON.stringify(shiftFromPos({ x: 0, y: 0 }, rng)) === '{"x":0,"y":0}', 'pos 0,0 = tidak bergeser');

// sanitizePositions
const sp = sanitizePositions({ 'player-card': { x: 2, y: -0.504 }, float3d: { x: 'a', y: 0 }, glass: { x: 0, y: 0 }, '__proto__': { x: 1, y: 1 }, 'lyrics-wall': null }, THEMES);
assert(sp['player-card'].x === 1 && sp['player-card'].y === -0.5, 'sanitizePositions: clamp -1..1 dan bulatkan 2 desimal');
assert(!('float-3d' in sp) && !('glass' in sp) && !('lyrics-wall' in sp), 'sanitizePositions: buang string, 0,0, dan null');
assert(Object.keys(sanitizePositions(null, THEMES)).length === 0 && Object.keys(sanitizePositions([1], THEMES)).length === 0, 'sanitizePositions: junk -> {}');

// placer: wajah di posisi awal -> pindah ke tempat kosong
const placeFrame = (x, y, w = 720, h = 1280) => ({ x, y, w: 320, h: 140 });
{
  const P = createPlacer();
  const block = { bounds: bnd, focus: { x: 200, y: 300, w: 300, h: 120 }, obstacles: [] };
  const face = [placeFrame(190, 290)];
  let s = { x: 0, y: 0 };
  for (let i = 0; i <= 300; i++) s = P.update({ block, faces: face, home: { x: 0, y: 0 }, range: rng, w: 720, h: 1280, now: i * (1000 / 60), reduced: false });
  const f2 = { x: 200 + s.x, y: 300 + s.y, w: 300, h: 120 };
  assert(overlapArea(f2, face[0]) === 0, 'wajah di posisi awal: setelah 5 s lirik tidak menutupi wajah');
  assert(inRange(s, rng), 'hasil geser di dalam rentang (wajah di home)');
}

// jitter wajah +-1% lebar tidak mengubah target
{
  const P = createPlacer();
  const block = { bounds: bnd, focus: { x: 200, y: 300, w: 300, h: 120 }, obstacles: [] };
  P.update({ block, faces: [placeFrame(190, 290)], home: { x: 0, y: 0 }, range: rng, w: 720, h: 1280, now: 0 });
  const t0 = P.target();
  let same = true;
  for (let i = 1; i <= 60; i++) {
    const jx = (i % 2 ? 1 : -1) * 0.01 * 720;
    P.update({ block, faces: [placeFrame(190 + jx, 290)], home: { x: 0, y: 0 }, range: rng, w: 720, h: 1280, now: i * 16 });
    if (JSON.stringify(P.target()) !== JSON.stringify(t0)) same = false;
  }
  assert(same, 'jitter wajah +-1% lebar: target tidak berubah');
}

// faces kosong -> kembali ke posisi awal
{
  const P = createPlacer();
  const block = { bounds: bnd, focus: { x: 200, y: 300, w: 300, h: 120 }, obstacles: [] };
  const home = { x: 50, y: -30 };
  let s = null;
  for (let i = 0; i <= 300; i++) s = P.update({ block, faces: [], home, range: rng, w: 720, h: 1280, now: i * 16 });
  assert(Math.abs(s.x - 50) < 0.01 && Math.abs(s.y + 30) < 0.01, 'faces kosong: kembali ke posisi awal');
}

// hasil selalu di rentang, di 3 format, dengan wajah acak
{
  let ok = true;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [w, h] of FORMATS) {
    const P = createPlacer();
    const u = Math.min(w, h) / 100;
    const r2 = shiftRange({ x: 0.3 * w, y: 0.2 * h, w: 0.4 * w, h: 0.5 * h }, w, h, 2 * u);
    const block = { bounds: { x: 0.3 * w, y: 0.2 * h, w: 0.4 * w, h: 0.5 * h }, focus: { x: 0.3 * w, y: 0.2 * h, w: 0.4 * w, h: 0.1 * h }, obstacles: [] };
    for (let i = 0; i < 400; i++) {
      const face = [{ x: rnd() * w * 0.8, y: rnd() * h * 0.8, w: w * 0.2, h: h * 0.2 }];
      const s = P.update({ block, faces: face, home: shiftFromPos({ x: 0.5, y: -0.5 }, r2), range: r2, w, h, now: i * 16 });
      if (!inRange(s, r2)) ok = false;
    }
  }
  assert(ok, 'penempatan: hasil selalu di dalam rentang (3 format, wajah acak)');
}

// block tiap tema: tidak berubah saat kata muncul, dan ikut bergeser saat f.shift
for (const t of THEMES) {
  if (typeof t.block !== 'function') { assert(false, `${t.id}: punya block()`); continue; }
  for (const [w, h] of FORMATS) {
    const base = { w, h, u: Math.min(w, h) / 100 };
    const first = t.block(fakeCtx([]), frame({ ...base, wordIdx: 0 }));
    const last = t.block(fakeCtx([]), frame({ ...base, wordIdx: 99 }));
    assert(JSON.stringify(first) === JSON.stringify(last), `${t.id} ${w}x${h}: block sama saat wordIdx 0 dan terakhir`);
    if (first) {
      for (const k of ['bounds', 'focus']) {
        const r = first[k];
        assert(r.w > 0 && r.h > 0, `${t.id} ${w}x${h}: ${k} punya ukuran`);
      }
    }
  }
  const off = drawAll(t, frame({ reduced: true }));
  const moved = drawAll(t, frame({ reduced: true, shift: { x: 50, y: -30 } }));
  assert(off !== moved, `${t.id}: f.shift {50,-30} menggeser gambar`);
}

// cover: dihitung terhadap luas wajah, jadi kartu besar tidak dianggap "cuma sedikit" menutupi
const smallFace = { x: 10, y: 10, w: 10, h: 10 };
assert(cover({ x: 0, y: 0, w: 1000, h: 1000 }, [smallFace]) === 1, 'cover: kotak besar menutupi wajah kecil penuh = 1');
assert(cover({ x: 0, y: 0, w: 15, h: 100 }, [smallFace]) === 0.5, 'cover: separuh wajah = 0.5');

const finished = process.exitCode ? 'ada yang gagal' : 'semua lolos';
console.log('render tests:', finished);
