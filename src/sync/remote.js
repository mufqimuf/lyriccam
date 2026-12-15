// remote.js - relay pengaturan (Chrome -> output OBS) dan status (output OBS -> Chrome)
// lewat helper lokal di localhost:8771. Tanpa dependensi. Setiap panggilan dibatasi waktu
// dan tidak pernah melempar error: gagal berarti null (pull) atau false (push).

const TIMEOUT_MS = 800;

export function createRemote({ base = 'http://localhost:8771', fetchImpl = fetch } = {}) {
  // Jalankan fn dengan timer abort. Error apa pun menjadi null. Timer selalu dibersihkan.
  async function run(fn) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      return await fn(ctrl.signal);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // text/plain supaya browser tidak mengirim preflight CORS.
  async function post(path, obj) {
    const ok = await run(async (signal) => {
      const res = await fetchImpl(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(obj),
        signal,
        cache: 'no-store',
      });
      return Boolean(res && res.ok);
    });
    return ok === true;
  }

  async function pull(path) {
    return run(async (signal) => {
      const res = await fetchImpl(base + path, { signal, cache: 'no-store' });
      if (!res || !res.ok) return null;
      const body = await res.json();
      if (!body || body.ok !== true || !body.data || typeof body.data !== 'object') return null;
      return body;
    });
  }

  return {
    pushSettings: (obj) => post('/settings', obj),
    async pullSettings() {
      const body = await pull('/settings');
      return body ? body.data : null;
    },
    pushStatus: (obj) => post('/output-status', obj),
    async pullStatus() {
      const body = await pull('/output-status');
      return body ? { at: Number(body.at) || 0, data: body.data } : null;
    },
  };
}
