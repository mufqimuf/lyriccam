// Tes i18n: kamus id/en, placeholder, kunci yang dipakai kode, pickLang, setLang, t.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DICT, pickLang, setLang, getLang, onLang, t } from '../src/i18n.js';
import { THEMES } from '../src/render/themes/index.js';

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasKey = (k) => Object.prototype.hasOwnProperty.call(DICT.id, k);

// 1. id dan en punya kunci yang sama, dan tidak ada nilai kosong.
const idKeys = Object.keys(DICT.id).sort();
const enKeys = Object.keys(DICT.en).sort();
assert(JSON.stringify(idKeys) === JSON.stringify(enKeys), `id dan en punya kunci yang sama (${idKeys.length} kunci)`);
assert(Object.entries(DICT).every(([, table]) => Object.values(table).every((v) => typeof v === 'string' && v.trim() !== '')),
  'tidak ada nilai kosong');

// 2. placeholder {nama} sama di id dan en.
const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
const badPh = idKeys.filter((k) => ph(DICT.id[k]) !== ph(DICT.en[k]));
assert(badPh.length === 0, `placeholder sama per kunci${badPh.length ? ': ' + badPh.join(', ') : ''}`);

// 3. tidak ada em dash (U+2014) di teks yang tampil.
const emDash = Object.entries(DICT).flatMap(([lg, table]) => Object.entries(table)
  .filter(([, v]) => v.includes('\u2014')).map(([k]) => `${lg}:${k}`));
assert(emDash.length === 0, `tidak ada em dash${emDash.length ? ': ' + emDash.join(', ') : ''}`);

// 4. setiap t('kunci' di src, setStatus/setAutoStatus('kunci', dan data-i18n* di index.html ada di kamus.
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
const used = new Map();
const addUsed = (key, where) => { if (!used.has(key)) used.set(key, where); };
for (const file of walk(join(root, 'src'))) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/\bt\(\s*'([^']+)'/g)) addUsed(m[1], file);
  for (const m of text.matchAll(/\b(?:setStatus|setAutoStatus)\(\s*'([^']+)'/g)) addUsed(m[1], file);
}
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const m of html.matchAll(/data-i18n(?:-ph|-aria)?="([^"]+)"/g)) addUsed(m[1], 'index.html');
const missing = [...used.keys()].filter((k) => !hasKey(k));
assert(missing.length === 0, `semua kunci yang dipakai ada di kamus (${used.size} kunci)${missing.length ? ': ' + missing.join(', ') : ''}`);

// 5. tiap tema punya theme.<id>, dan tiap slot warna punya label yang ada di kamus.
const themeKeysOk = THEMES.every((th) => hasKey(th.label) && th.label === `theme.${th.id}`);
assert(themeKeysOk, 'setiap tema punya label theme.<id> di kamus');
const slotKeysOk = THEMES.every((th) => (th.colors || []).every((s) => hasKey(s.label)));
assert(slotKeysOk, 'setiap slot warna punya label yang ada di kamus');

// 6. pickLang, setLang, onLang, t.
assert(pickLang('en', 'id-ID') === 'en', 'pickLang: pilihan tersimpan menang');
assert(pickLang('id', 'en-US') === 'id', 'pickLang: pilihan tersimpan id menang');
assert(pickLang(undefined, 'id-ID') === 'id', 'pickLang: id-ID -> id');
assert(pickLang(undefined, 'ID') === 'id', 'pickLang: ID -> id');
assert(pickLang(undefined, 'en-US') === 'en', 'pickLang: en-US -> en');
assert(pickLang(undefined, undefined) === 'en', 'pickLang: tanpa navigator.language -> en');
assert(pickLang('fr', 'id') === 'id', 'pickLang: nilai tersimpan tidak valid diabaikan');

setLang('en');
assert(getLang() === 'en', 'setLang(en) berlaku');
assert(t('btn.play') === 'Play', 't: kunci di bahasa en');
let calls = 0;
const off = onLang(() => { calls++; });
setLang('en');
assert(calls === 0, 'onLang tidak dipanggil kalau bahasa sama');
setLang('xx');
assert(getLang() === 'en' && calls === 0, 'setLang nilai tidak valid diabaikan');
setLang('id');
assert(calls === 1 && t('btn.play') === 'Putar', 'onLang dipanggil saat bahasa berubah, t ikut berganti');
assert(t('status.not.a.key') === 'status.not.a.key', 't: kunci tidak ada -> kunci dikembalikan');
assert(t('st.fileFail', { msg: 'x' }) === 'Gagal memuat file: x', 't: vars mengganti {msg}');
off();
setLang('en');
assert(calls === 1, 'onLang berhenti setelah unsubscribe');
setLang('id');
assert(getLang() === 'id', 'bahasa dikembalikan ke id');
