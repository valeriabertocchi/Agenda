/* Agenda — salvataggio dei dati.
   È l'unico file che sa dove stanno i dati: le schermate usano solo le funzioni di Dati.

   - Ogni modifica è salvata subito sul dispositivo, quindi l'app funziona anche senza internet.
   - Quello che non è ancora stato inviato resta in "coda" e parte appena c'è connessione.
   - Le modifiche fatte sull'altro dispositivo arrivano in tempo reale, e comunque ogni 30 secondi
     e a ogni riapertura. Se la stessa voce cambia su due dispositivi si uniscono i campi;
     se cambia lo stesso campo, vince l'ultimo inviato.

   Una voce:
     { tipo: "attivita", titolo, note, data: "AAAA-MM-GG" | null, fatta, fattaIl: "AAAA-MM-GG" | null }
     { tipo: "evento",   titolo, note, data: "AAAA-MM-GG", ora: "HH:MM" | null, fine: "HH:MM" | null }
   più "creata" (data e ora ISO). */
const Dati = (() => {
  const K = { voci: "agenda.voci.v1", coda: "agenda.coda.v1", visti: "agenda.visti.v1", dal: "agenda.dal.v1", utente: "agenda.utente.v1" };
  const leggi = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const scrivi = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  let voci = leggi(K.voci, {});    // id -> voce
  let coda = leggi(K.coda, {});    // id -> { n, campi, via }: modifiche da inviare
  let visti = leggi(K.visti, {});  // id -> ora dell'ultima versione ricevuta
  let client = null, utente = null, canale = null;
  let sospeso = false; // accesso già fatto in passato, ma ora non si può rinnovare perché manca internet
  let occupato = false, ancora = false, timer = 0, giro = 0, errore = "";
  let su = { voci() {}, stato() {}, accesso() {} };

  /* ---------- dispositivo ---------- */
  function salva() {
    try { scrivi(K.voci, voci); scrivi(K.coda, coda); scrivi(K.visti, visti); }
    catch { throw new Error("La memoria di questo dispositivo è piena: non riesco a salvare."); }
  }
  function svuota() { voci = {}; coda = {}; visti = {}; Object.values(K).forEach((k) => localStorage.removeItem(k)); }
  const elenco = () => Object.entries(voci).map(([id, v]) => ({ id, ...v }));

  function stato() {
    const daInviare = Object.keys(coda).length;
    su.stato(
      !client ? "locale" : !utente && !sospeso ? "fuori" : navigator.onLine === false || sospeso ? "offline"
      : errore ? "errore" : daInviare || occupato === "primo" ? "invio" : "salvato",
      { email: utente ? utente.email : "", errore, daInviare });
  }

  function cambia(id, campi, via) {
    const prima = { v: voci[id], c: coda[id] };
    if (via) delete voci[id]; else voci[id] = { ...voci[id], ...campi };
    const c = coda[id] || { n: 0, campi: {} };
    coda[id] = { n: c.n + 1, campi: via ? {} : { ...c.campi, ...campi }, via: !!via };
    try { salva(); }
    catch (e) { // niente di salvato a metà
      if (prima.v) voci[id] = prima.v; else delete voci[id];
      if (prima.c) coda[id] = prima.c; else delete coda[id];
      throw e;
    }
    su.voci(elenco()); stato(); presto(300);
  }

  /* ---------- modifiche fatte dalle schermate ---------- */
  const nuovoId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  function aggiungi(voce) { const id = nuovoId(); cambia(id, { note: "", ...voce, creata: new Date().toISOString() }); return id; }
  function modifica(id, campi) { if (voci[id]) cambia(id, campi); }
  function elimina(id) { if (voci[id]) cambia(id, null, true); }
  function ripristina(voce) { const { id, ...campi } = voce; cambia(id, campi); }

  /* ---------- scambio con lo spazio dati ---------- */
  const uguali = (a, b) => !!a && !!b && Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]); // il database può cambiare l'ordine dei campi
  function ricevi(righe) {
    let nuovo = false;
    for (const r of righe || []) {
      if (!r || !r.id || (visti[r.id] && Date.parse(r.updated_at) < Date.parse(visti[r.id]))) continue;
      visti[r.id] = r.updated_at;
      const c = coda[r.id];
      if (c && c.via) continue;                         // eliminata qui: lo diremo all'altro dispositivo
      if (r.eliminata) {
        if (c || !voci[r.id]) continue;                 // cambiata qui nel frattempo: resta
        delete voci[r.id];
      } else {
        const v = { ...r.dati, ...(c ? c.campi : null) };
        if (uguali(v, voci[r.id])) continue;
        voci[r.id] = v;
      }
      nuovo = true;
    }
    salva();
    if (nuovo) su.voci(elenco());
  }

  async function scarica() {
    const tutti = leggi(K.dal, {}), dal = tutti[utente.id] || "1970-01-01T00:00:00Z";
    const da = new Date(Math.max(0, Date.parse(dal) - 120000)).toISOString(); // due minuti in più: non si perde niente
    let ultimo = dal;
    for (let i = 0; ; i += 500) {
      const { data, error } = await client.from("voci").select("id,dati,eliminata,updated_at")
        .gt("updated_at", da).order("updated_at").order("id").range(i, i + 499);
      if (error) throw error;
      ricevi(data);
      for (const r of data) if (Date.parse(r.updated_at) > Date.parse(ultimo)) ultimo = r.updated_at;
      if (data.length < 500) break;
    }
    if (ultimo !== dal) scrivi(K.dal, { ...tutti, [utente.id]: ultimo });
  }

  async function invia() {
    const ids = Object.keys(coda);
    for (let i = 0; i < ids.length; i += 200) {
      const gruppo = ids.slice(i, i + 200), n = Object.fromEntries(gruppo.map((id) => [id, coda[id].n]));
      const { data, error } = await client.from("voci")
        .upsert(gruppo.map((id) => ({ user_id: utente.id, id, dati: voci[id] || {}, eliminata: !voci[id] })), { onConflict: "user_id,id" })
        .select("id,updated_at");
      if (error) throw error;
      for (const r of data) visti[r.id] = r.updated_at;
      for (const id of gruppo) if (coda[id] && coda[id].n === n[id]) delete coda[id]; // se è cambiata ancora, resta in coda
      salva();
    }
  }

  function presto(ms = 0) { clearTimeout(timer); timer = setTimeout(sincronizza, ms); }
  async function sincronizza() {
    if (!client || !utente || navigator.onLine === false) return stato();
    if (occupato) { ancora = true; return; }
    occupato = leggi(K.dal, {})[utente.id] ? true : "primo";
    stato();
    try { await scarica(); await invia(); errore = ""; }
    catch (e) { errore = spiega(e); }
    occupato = false; stato();
    if (ancora) { ancora = false; presto(300); }
  }

  /* ---------- accesso ---------- */
  function entrato(u) {
    if (utente && utente.id === u.id) return;
    const prima = leggi(K.utente, null);
    if (prima && prima.id !== u.id) { svuota(); su.voci([]); }  // un altro account: si riparte puliti
    utente = { id: u.id, email: u.email || "" }; sospeso = false;
    if (!prima) for (const id of Object.keys(voci)) coda[id] = { n: 1, campi: voci[id], via: false }; // voci scritte prima di entrare
    scrivi(K.utente, utente); scrivi(K.coda, coda);
    su.accesso(null);
    if (canale) client.removeChannel(canale);
    canale = client.channel("voci-" + u.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "voci", filter: "user_id=eq." + u.id }, (p) => { if (p.new && p.new.id) ricevi([p.new]); })
      .subscribe();
    clearInterval(giro);
    giro = setInterval(() => { if (!document.hidden) presto(); }, 30000);
    presto();
  }
  function uscito() {
    clearInterval(giro); clearTimeout(timer);
    if (canale) client.removeChannel(canale);
    canale = null; utente = null; sospeso = false; errore = "";
    su.accesso("entra"); stato();
  }

  async function avvia(funzioni) {
    su = funzioni;
    su.voci(elenco());
    const c = window.AGENDA_CONFIG || {};
    if (!c.supabaseUrl || !c.supabaseKey) return stato();
    client = window.supabase.createClient(c.supabaseUrl, c.supabaseKey, { auth: { storageKey: "agenda-accesso" } });
    client.auth.onAuthStateChange((evento, s) => setTimeout(() => {
      if (evento === "PASSWORD_RECOVERY") su.accesso("nuova");
      else if (s && s.user) entrato(s.user);
      else if (evento === "SIGNED_OUT") uscito();
    }, 0));
    sospeso = !!leggi(K.utente, null);
    stato();
    await controllaAccesso();
  }
  /* Senza internet l'accesso non si può rinnovare: chi era già entrato continua a lavorare sul dispositivo. */
  async function controllaAccesso() {
    const { data, error } = await client.auth.getSession().catch((e) => ({ data: {}, error: e }));
    if (utente) return;
    if (data.session) entrato(data.session.user);
    else if (!sospeso || (!error && navigator.onLine !== false)) uscito();
    else setTimeout(controllaAccesso, 15000);
  }

  const entra = async (email, password) => { const { error } = await client.auth.signInWithPassword({ email, password }); if (error) throw new Error(spiega(error)); };
  const qui = () => location.origin + location.pathname;
  async function crea(email, password) {
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: qui() } });
    if (error) throw new Error(spiega(error));
    return !!data.session; // false: va prima confermata l'email
  }
  const dimenticata = async (email) => { const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: qui() }); if (error) throw new Error(spiega(error)); };
  const nuovaPassword = async (password) => { const { error } = await client.auth.updateUser({ password }); if (error) throw new Error(spiega(error)); su.accesso(null); };

  /* Esce e toglie i dati da questo dispositivo. Se qualcosa non è ancora stato inviato si ferma, a meno di "comunque". */
  async function esci(comunque) {
    if (Object.keys(coda).length && !comunque) { await sincronizza(); if (Object.keys(coda).length) return false; }
    await client.auth.signOut({ scope: "local" });
    svuota(); su.voci([]);
    return true;
  }

  function spiega(e) {
    const m = String((e && e.message) || e || "");
    if (/invalid login credentials/i.test(m)) return "Email o password non corretti.";
    if (/email not confirmed/i.test(m)) return "Prima conferma l'email: apri il messaggio che hai ricevuto e tocca il link.";
    if (/already registered|already exists/i.test(m)) return "Questa email ha già un account: tocca «Entra».";
    if (/password should|weak password/i.test(m)) return "La password è troppo corta o troppo semplice.";
    if (/rate limit|too many/i.test(m)) return "Troppi tentativi: aspetta qualche minuto e riprova.";
    if (/signups? (not allowed|is disabled)/i.test(m)) return "La creazione di nuovi account è chiusa.";
    if (/fetch|network|load failed/i.test(m)) return "Non riesco a collegarmi. Riprovo da sola.";
    return m || "Qualcosa non ha funzionato. Riprovo da sola.";
  }

  addEventListener("online", () => { stato(); presto(); });
  addEventListener("offline", stato);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) presto(); else if (Object.keys(coda).length) sincronizza(); });
  addEventListener("storage", (e) => { // la stessa app aperta in un'altra finestra
    if (e.key !== K.voci && e.key !== K.coda && e.key !== K.visti) return;
    voci = leggi(K.voci, {}); coda = leggi(K.coda, {}); visti = leggi(K.visti, {});
    su.voci(elenco()); stato();
  });

  return { avvia, aggiungi, modifica, elimina, ripristina, sincronizza, entra, crea, dimenticata, nuovaPassword, esci };
})();
