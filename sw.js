/* Agenda — copia dell'app sul dispositivo, così si apre anche senza internet.
   A ogni pubblicazione cambia VERSIONE: iPad e iPhone scaricano tutto insieme e propongono "Aggiorna". */
const VERSIONE = "agenda-2026-12-22-2";
const FILE = ["./", "index.html", "stile.css", "config.js", "dati.js", "app.js", "manifest.webmanifest",
  "vendor/supabase-2.118.0.js", "vendor/inter.woff2", "icone/icona-180.png", "icone/icona-192.png"];

self.addEventListener("install", (e) => e.waitUntil(
  caches.open(VERSIONE).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: "reload" }))))));

self.addEventListener("message", (e) => { if (e.data === "aggiorna") self.skipWaiting(); });

self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("agenda-") && x !== VERSIONE).map((x) => caches.delete(x))))
    .then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // lo spazio dati va sempre in rete
  e.respondWith(caches.open(VERSIONE).then(async (c) =>
    (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" && (await c.match("index.html"))) || fetch(e.request)));
});
