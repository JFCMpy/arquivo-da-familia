// Abre os arquivos cifrados do site: busca data/<id>.bin, decifra com a chave guardada no aparelho e entrega ao navegador.
const BASE = new URL('./', self.location).pathname;
let manifest = null, keyCache = null;
const cache = new Map();          // id -> ArrayBuffer decifrado (poucos itens)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'reset') { manifest = null; keyCache = null; cache.clear(); } });

function idbKey() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('arquivo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('k', 'readonly').objectStore('k').get('key');
      tx.onsuccess = () => res(tx.result || null); tx.onerror = () => rej(tx.error);
    };
  });
}
async function getKey() { if (!keyCache) keyCache = await idbKey(); return keyCache; }
async function decrypt(buf) {
  const key = await getKey(); if (!key) throw new Error('sem chave');
  const b = new Uint8Array(buf);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
}
async function getManifest() {
  if (!manifest) {
    const r = await fetch(BASE + 'data/manifest.bin', { cache: 'no-cache' });
    manifest = JSON.parse(new TextDecoder().decode(await decrypt(await r.arrayBuffer())));
  }
  return manifest;
}
async function getFile(id) {
  if (cache.has(id)) return cache.get(id);
  const r = await fetch(BASE + 'data/' + id + '.bin');
  if (!r.ok) throw new Error('arquivo não encontrado');
  const data = await decrypt(await r.arrayBuffer());
  cache.set(id, data);
  while (cache.size > 6) cache.delete(cache.keys().next().value);
  return data;
}
const page = (msg) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:22px system-ui;padding:30px;line-height:1.5">${msg}<p><a href="${BASE}index.html">Voltar ao início</a></p>`, { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE + 'f/')) return;
  e.respondWith((async () => {
    try {
      const rel = decodeURIComponent(url.pathname.slice((BASE + 'f/').length));
      const m = await getManifest();
      const ent = m.files[rel];
      if (!ent) return new Response('Arquivo não encontrado', { status: 404 });
      const [id, mime] = ent;
      const data = await getFile(id);
      const size = data.byteLength;
      const range = e.request.headers.get('range');
      if (range) {
        const mm = /bytes=(\d*)-(\d*)/.exec(range);
        let start = mm[1] ? +mm[1] : size - (+mm[2]);
        let end = mm[1] && mm[2] ? Math.min(+mm[2], size - 1) : size - 1;
        if (!mm[1]) end = size - 1;
        return new Response(data.slice(start, end + 1), { status: 206, headers: {
          'Content-Type': mime, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
      }
      return new Response(data, { status: 200, headers: { 'Content-Type': mime, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
    } catch (err) {
      return page('Para ver este arquivo, abra primeiro o site pelo link que você recebeu.');
    }
  })());
});
