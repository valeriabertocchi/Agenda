/* Agenda — schermate. Per leggere e salvare usa solo Dati (vedi dati.js). */
{
  const $ = (id) => document.getElementById(id);
  const h = (tag, prop, ...figli) => { const e = Object.assign(document.createElement(tag), prop); e.append(...figli.filter((f) => f != null)); return e; };

  /* ---------- date (sempre nell'ora del dispositivo) ---------- */
  const due = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
  const daIso = (s) => { const [a, m, g] = s.split("-").map(Number); return new Date(a, m - 1, g); };
  const piu = (s, n) => { const d = daIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const formato = (o) => { const f = new Intl.DateTimeFormat("it-IT", o); return (s) => f.format(daIso(s)); };
  const fSettimana = formato({ weekday: "long" }), fBreve = formato({ weekday: "short" }), fGiorno = formato({ day: "numeric", month: "long" });
  const fCorto = formato({ day: "numeric", month: "short" }), fLungo = formato({ weekday: "long", day: "numeric", month: "long" }), fMese = formato({ month: "long", year: "numeric" });
  let oggi = iso(new Date()), domani = piu(oggi, 1);

  let voci = [];
  let mese = oggi.slice(0, 7), giorno = oggi; // mese mostrato e giorno scelto nel riquadro degli eventi

  /* ---------- quali voci vanno dove ---------- */
  const attivita = () => voci.filter((v) => v.tipo === "attivita");
  const perArrivo = (a, b) => (a.creata || "").localeCompare(b.creata || "");
  const perStato = (a, b) => !!a.fatta - !!b.fatta || (a.data || "").localeCompare(b.data || "") || perArrivo(a, b);
  const arretrata = (v) => !v.fatta && v.data && v.data < oggi; // non finita: si ripresenta oggi, la sua data non cambia
  const LISTE = {
    oggi: () => attivita().filter((v) => v.data === oggi || arretrata(v)).sort(perStato),
    domani: () => attivita().filter((v) => v.data === domani).sort(perStato),
    nessuna: () => attivita().filter((v) => !v.data && (!v.fatta || v.fattaIl === oggi)).sort(perStato), // le fatte restano visibili fino a sera
    dopo: () => attivita().filter((v) => v.data > domani && (!v.fatta || v.fattaIl === oggi)).sort(perStato),
  };
  const eventiDel = (s) => voci.filter((v) => v.tipo === "evento" && v.data === s)
    .sort((a, b) => (a.ora || "").localeCompare(b.ora || "") || perArrivo(a, b)); // prima quelli di tutto il giorno
  const daQuando = (s) => s === piu(oggi, -1) ? "da ieri" : s > piu(oggi, -7) ? "da " + fSettimana(s) : "dal " + fCorto(s);
  const orario = (v) => !v.ora ? "Tutto il giorno" : !v.fine ? v.ora : `${v.ora} – ${v.fine}${v.fine < v.ora ? " del giorno dopo" : ""}`;

  /* ---------- disegno ---------- */
  function rigaAttivita(v, lista) {
    const spunta = h("input", { type: "checkbox", checked: !!v.fatta, ariaLabel: "Fatta: " + v.titolo });
    spunta.dataset.fuoco = "spunta-" + v.id;
    spunta.onchange = () => segna(v, spunta.checked);
    const etichetta = arretrata(v) ? daQuando(v.data) : lista === "dopo" ? `${fBreve(v.data)} ${fCorto(v.data)}` : "";
    const apri = h("button", { type: "button", className: "apri", onclick: () => apriScheda(v) }, h("span", { className: "nome", textContent: v.titolo }),
      v.note ? h("small", { textContent: v.note }) : null, etichetta ? h("span", { className: "etichetta", textContent: etichetta }) : null);
    apri.dataset.fuoco = "apri-" + v.id;
    const maniglia = h("button", { type: "button", className: "maniglia", ariaLabel: "Sposta: " + v.titolo });
    maniglia.dataset.sposta = v.id; maniglia.dataset.fuoco = "sposta-" + v.id;
    const li = h("li", { className: v.fatta ? "fatta" : "" }, h("label", { className: "spunta" }, spunta), apri, v.fatta ? null : maniglia);
    return li;
  }
  function riquadro(v, breve) {
    const b = h("button", { type: "button", className: "evento" + (breve ? " breve" : ""), onclick: (e) => { e.stopPropagation(); apriScheda(v); } },
      breve && v.ora ? h("small", { textContent: v.ora }) : null, h("span", { textContent: v.titolo }),
      breve ? null : h("small", { textContent: orario(v) }), !breve && v.note ? h("small", { textContent: v.note }) : null);
    b.dataset.fuoco = (breve ? "mese-" : "evento-") + v.id;
    return b;
  }

  function disegnaMese() {
    $("titolo-mese").textContent = fMese(mese + "-01");
    const primo = daIso(mese + "-01"), inizio = piu(iso(primo), -((primo.getDay() + 6) % 7)); // la settimana parte da lunedì
    const quanti = new Date(primo.getFullYear(), primo.getMonth() + 1, 0).getDate();
    const tot = Math.ceil((((primo.getDay() + 6) % 7) + quanti) / 7) * 7;
    $("caselle").replaceChildren(...Array.from({ length: tot }, (_, i) => {
      const s = piu(inizio, i), ev = eventiDel(s);
      const numero = h("button", { type: "button", className: "numero", textContent: +s.slice(8), ariaLabel: fLungo(s) + (ev.length ? `, ${ev.length} eventi` : "") });
      numero.dataset.fuoco = "giorno-" + s;
      numero.setAttribute("aria-pressed", String(s === giorno));
      const c = h("div", { className: "casella" + (s.slice(0, 7) !== mese ? " fuori" : "") + (s === oggi ? " oggi" : "") + (s === giorno ? " scelta-di" : "") }, numero,
        ...ev.slice(0, ev.length > 3 ? 2 : 3).map((v) => riquadro(v, true)),
        ev.length > 3 ? h("span", { className: "altri", textContent: `altri ${ev.length - 2}` }) : null,
        ev.length ? h("span", { className: "punti", ariaHidden: "true", textContent: "•".repeat(Math.min(3, ev.length)) }) : null);
      c.dataset.drop = s;
      c.onclick = () => { giorno = s; mese = s.slice(0, 7); disegna(); };
      return c;
    }));
    $("titolo-del-giorno").textContent = giorno === oggi ? "Oggi" : giorno === domani ? "Domani" : fLungo(giorno);
    const ev = eventiDel(giorno);
    $("eventi-del-giorno").replaceChildren(...(ev.length ? ev.map((v) => riquadro(v)) : [h("p", { className: "vuoto", textContent: "Nessun evento." })]));
  }

  let trascino = null, inSospeso = false;
  function disegna() {
    if (trascino) { inSospeso = true; return; } // mai togliere la riga da sotto il dito
    const fuoco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fuoco : null;
    $("nome-giorno").textContent = fSettimana(oggi);
    $("data-giorno").textContent = fGiorno(oggi);
    for (const [nome, prendi] of Object.entries(LISTE)) $("ul-" + nome).replaceChildren(...prendi().map((v) => rigaAttivita(v, nome)));
    $("piu-avanti").hidden = !$("ul-dopo").children.length;
    disegnaMese();
    if (fuoco) { const e = document.querySelector(`[data-fuoco="${CSS.escape(fuoco)}"]`); if (e) e.focus({ preventScroll: true }); }
  }

  /* ---------- messaggi ---------- */
  let timerMessaggio = 0;
  function messaggio(testo, tasto, azione, fermo) {
    $("messaggio-testo").textContent = testo;
    $("messaggio-tasto").hidden = !tasto; $("messaggio-tasto").textContent = tasto || "";
    $("messaggio-tasto").onclick = () => { $("messaggio").hidden = true; if (azione) azione(); };
    $("messaggio").hidden = false;
    clearTimeout(timerMessaggio);
    if (!fermo) timerMessaggio = setTimeout(() => { $("messaggio").hidden = true; }, 7000);
  }
  function prova(f) { try { f(); return true; } catch (e) { messaggio(e.message); disegna(); return false; } }

  /* ---------- azioni ---------- */
  function segna(v, fatta) { // una cosa rimasta indietro e finita oggi conta come fatta oggi; togliendo la spunta torna com'era
    const giorni = fatta && arretrata(v) ? { data: oggi, dataPrima: v.data } : !fatta && v.dataPrima ? { data: v.dataPrima, dataPrima: null } : null;
    prova(() => Dati.modifica(v.id, { fatta, fattaIl: fatta ? oggi : null, ...giorni }));
  }
  const dataDa = (meta) => meta === "oggi" ? oggi : meta === "domani" ? domani : meta === "nessuna" ? null : meta;
  const nomeMeta = (d) => d === oggi ? "oggi" : d === domani ? "domani" : d ? fLungo(d) : "senza programma";
  function sposta(v, meta) {
    const d = dataDa(meta);
    if (d === v.data) return;
    if (prova(() => Dati.modifica(v.id, { data: d }))) messaggio(`Spostata: ${nomeMeta(d)}`, "Annulla", () => prova(() => Dati.modifica(v.id, { data: v.data })));
  }
  $("liste").addEventListener("submit", (e) => {
    e.preventDefault();
    const campo = e.target.querySelector("input"), titolo = campo.value.trim();
    if (titolo && prova(() => Dati.aggiungi({ tipo: "attivita", titolo, data: dataDa(e.target.dataset.lista), fatta: false, fattaIl: null }))) campo.value = "";
    campo.focus();
  });

  /* ---------- spostare: trascinando la maniglia, o toccandola ---------- */
  function mete() {
    const tasto = (meta, ...dentro) => { const b = h("button", { type: "button" }, ...dentro); b.dataset.drop = meta; return b; };
    return [
      h("div", { className: "grandi" }, tasto("oggi", "Oggi"), tasto("domani", "Domani"), tasto("nessuna", "Senza programma")),
      h("div", { className: "giorni" }, ...Array.from({ length: 14 }, (_, i) => piu(oggi, i + 2)).map((s) => {
        const b = tasto(s, h("small", { textContent: fBreve(s) }), String(+s.slice(8))); b.ariaLabel = fLungo(s); return b;
      })),
    ];
  }
  const trova = (id) => voci.find((v) => v.id === id);
  document.addEventListener("pointerdown", (e) => {
    const m = e.target.closest(".maniglia");
    if (!m || e.button || trascino) return;
    trascino = { v: trova(m.dataset.sposta), m, id: e.pointerId, x: e.clientX, y: e.clientY, via: false, meta: null };
    try { m.setPointerCapture(e.pointerId); } catch {}
  });
  document.addEventListener("pointermove", (e) => {
    const t = trascino;
    if (!t || e.pointerId !== t.id) return;
    if (!t.via) {
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 6) return;
      t.via = true;
      $("volante").textContent = t.v.titolo; $("volante").hidden = false;
      document.body.classList.add("trascina"); t.m.closest("li").classList.add("presa");
      $("striscia").querySelector(".mete").replaceChildren(...mete());
      $("striscia").className = t.y < innerHeight / 2 ? "sotto" : "sopra"; // dalla parte opposta al dito
      $("striscia").hidden = false; // il foglio di stile la mostra solo sul telefono
      requestAnimationFrame(scorri);
    }
    t.qx = e.clientX; t.qy = e.clientY;
    segui();
  });
  function segui() {
    const t = trascino;
    const x = Math.max(8, Math.min(t.qx - 40, innerWidth - $("volante").offsetWidth - 8)); // resta dentro lo schermo
    $("volante").style.transform = `translate(${x}px,${t.qy}px)`;
    const sotto = document.elementFromPoint(t.qx, t.qy), meta = sotto && sotto.closest("[data-drop]");
    if (meta !== t.meta) { if (t.meta) t.meta.classList.remove("bersaglio"); if (meta) meta.classList.add("bersaglio"); t.meta = meta; }
  }
  /* vicino al bordo dello schermo la pagina scorre da sola, per arrivare al calendario (sul telefono c'è già la striscia) */
  function scorri() {
    const t = trascino;
    if (!t) return;
    const bordo = 80, giu = t.qy - (innerHeight - bordo), su = bordo - t.qy;
    if (!$("striscia").offsetHeight && (giu > 0 || su > 0)) { scrollBy(0, giu > 0 ? giu / 5 : -su / 5); segui(); }
    requestAnimationFrame(scorri);
  }
  let appenaTrascinata = false;
  function lascia(e, valida) {
    const t = trascino;
    if (!t || e.pointerId !== t.id) return;
    trascino = null;
    $("volante").hidden = true; $("striscia").hidden = true;
    document.body.classList.remove("trascina"); t.m.closest("li").classList.remove("presa");
    if (t.meta) t.meta.classList.remove("bersaglio");
    if (t.via) { appenaTrascinata = true; setTimeout(() => { appenaTrascinata = false; }, 50); }
    const c = valida && t.via && t.meta, prima = trova(t.v.id);
    if (inSospeso) { inSospeso = false; disegna(); }
    if (c && prima) sposta(prima, t.meta.dataset.drop);
  }
  document.addEventListener("pointerup", (e) => lascia(e, true));
  document.addEventListener("pointercancel", (e) => lascia(e, false));
  document.addEventListener("click", (e) => {
    const m = e.target.closest(".maniglia");
    if (!m || appenaTrascinata) return;
    const v = trova(m.dataset.sposta);
    if (!v) return;
    $("sposta-cosa").textContent = v.titolo;
    const box = $("sposta").querySelector(".mete");
    box.replaceChildren(...mete());
    box.onclick = (x) => { const b = x.target.closest("[data-drop]"); if (b) { $("sposta").close(); sposta(trova(v.id) || v, b.dataset.drop); } };
    $("sposta").showModal();
  });

  /* ---------- scheda ---------- */
  let aperta = null, giorniScheda = null; // la voce com'era all'apertura, e a che giorni corrispondono le scelte
  const quando = (x) => { const r = document.querySelector(`[name=quando]${x ? `[value=${x}]` : ":checked"}`); if (x) r.checked = true; return r && r.value; };
  function regole() {
    const ev = aperta.tipo === "evento";
    $("s-quando").hidden = ev; $("s-riga-tutto").hidden = !ev;
    $("s-riga-data").hidden = !ev && quando() !== "altro";
    $("s-orari").hidden = !ev || $("s-tutto").checked;
    $("s-dopo").hidden = $("s-orari").hidden || !$("s-ora").value || !$("s-fine").value || $("s-fine").value >= $("s-ora").value;
  }
  const dataScelta = () => quando() === "altro" ? $("s-data").value || null : giorniScheda[quando()];
  function scegliData(d) {
    giorniScheda = { oggi, domani, nessuna: null };
    quando(!d ? "nessuna" : d === oggi ? "oggi" : d === domani ? "domani" : "altro");
    $("s-data").value = d || "";
  }
  function apriScheda(v) {
    aperta = v;
    const ev = v.tipo === "evento";
    $("scheda-titolo").textContent = v.id ? (ev ? "Evento" : "Da fare") : "Nuovo evento";
    $("s-cosa").textContent = ev ? "Titolo" : "Cosa";
    $("s-titolo").value = v.titolo; $("s-note").value = v.note || "";
    scegliData(v.data);
    $("s-tutto").checked = !v.ora; $("s-ora").value = v.ora || ""; $("s-fine").value = v.fine || "";
    $("s-elimina").hidden = !v.id; $("s-salva").textContent = v.id ? "Salva" : "Aggiungi evento";
    $("s-errore").hidden = true;
    regole();
    $("scheda").showModal();
    if (!v.id) $("s-titolo").focus();
  }
  $("scheda-form").addEventListener("change", regole);
  $("scheda-form").addEventListener("input", () => { $("s-errore").hidden = true; }); // l'avviso sparisce appena si corregge
  $("scheda-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const sbaglio = (t) => { $("s-errore").textContent = t; $("s-errore").hidden = false; };
    const ev = aperta.tipo === "evento";
    const c = { titolo: $("s-titolo").value.trim(), note: $("s-note").value.trim() };
    c.data = ev ? $("s-data").value || null : dataScelta();
    if (!c.titolo) return sbaglio("Scrivi un titolo.");
    if ((ev || quando() === "altro") && !c.data) return sbaglio("Scegli un giorno.");
    if (ev) {
      c.ora = $("s-tutto").checked ? null : $("s-ora").value || null;
      c.fine = c.ora ? $("s-fine").value || null : null;
      if (!$("s-tutto").checked && !c.ora) return sbaglio("Metti l'ora di inizio, oppure scegli «Tutto il giorno».");
      if (c.fine && c.fine === c.ora) return sbaglio("Inizio e fine sono uguali.");
    }
    try {
      if (aperta.id) {
        const cambiati = Object.fromEntries(Object.entries(c).filter(([k, x]) => x !== (aperta[k] ?? (k === "note" ? "" : null))));
        if ("data" in cambiati && aperta.dataPrima) cambiati.dataPrima = null;
        if (Object.keys(cambiati).length) {
          if (trova(aperta.id)) Dati.modifica(aperta.id, cambiati);
          else { Dati.ripristina({ ...aperta, ...cambiati }); messaggio("Era stata eliminata sull'altro dispositivo: l'ho rimessa con le tue modifiche."); }
        }
      } else Dati.aggiungi({ tipo: "evento", ...c });
    } catch (x) { return sbaglio(x.message); }
    if (ev) { giorno = c.data; mese = c.data.slice(0, 7); disegna(); }
    $("scheda").close();
  });
  $("s-elimina").addEventListener("click", () => {
    const v = trova(aperta.id);
    $("scheda").close();
    if (v && prova(() => Dati.elimina(v.id))) messaggio("Eliminato: " + v.titolo, "Annulla", () => prova(() => Dati.ripristina(v)));
  });
  $("nuovo-evento").addEventListener("click", () => apriScheda({ tipo: "evento", titolo: "", note: "", data: giorno.slice(0, 7) === mese ? giorno : mese + "-01", ora: null, fine: null }));
  for (const b of document.querySelectorAll("[data-chiudi]")) b.addEventListener("click", () => b.closest("dialog").close());

  /* ---------- mese ---------- */
  const cambiaMese = (n) => { const d = daIso(mese + "-01"); d.setMonth(d.getMonth() + n); mese = iso(d).slice(0, 7); disegna(); };
  $("mese-prima").addEventListener("click", () => cambiaMese(-1));
  $("mese-dopo").addEventListener("click", () => cambiaMese(1));
  $("mese-oggi").addEventListener("click", () => { giorno = oggi; mese = oggi.slice(0, 7); disegna(); });

  /* a mezzanotte, o riaprendo l'app un altro giorno, domani diventa oggi */
  function nuovoGiorno() {
    const o = iso(new Date());
    if (o === oggi) return;
    if (giorno === oggi) { giorno = o; mese = o.slice(0, 7); }
    const scelta = $("scheda").open && aperta.tipo !== "evento" && !(quando() === "altro" && !$("s-data").value) ? { d: dataScelta() } : null;
    oggi = o; domani = piu(o, 1);
    if (scelta) { scegliData(scelta.d); regole(); } // con una scheda aperta resta la stessa data, e "Domani" diventa "Oggi"
    disegna();
  }
  setInterval(nuovoGiorno, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) nuovoGiorno(); });

  /* ---------- account e salvataggio ---------- */
  const STATI = {
    locale: "Salvato solo su questo dispositivo: lo spazio dati non è ancora collegato.",
    fuori: "Accesso non fatto.",
    offline: "Senza internet. Le modifiche sono salvate qui e partono appena torna la connessione.",
    invio: "Invio le modifiche…",
    salvato: "Tutto salvato: stessi dati su iPad e iPhone.",
  };
  function mostraStato(s, info) {
    $("spia").className = s;
    $("account-email").textContent = info.email; $("account-email").hidden = !info.email;
    $("account-stato").textContent = STATI[s] || info.errore;
    $("esci").hidden = !info.email;
  }
  $("tasto-account").addEventListener("click", () => $("account").showModal());
  let forza = false;
  $("esci").addEventListener("click", async () => {
    $("esci").disabled = true;
    const ok = await Dati.esci(forza).catch(() => false);
    $("esci").disabled = false;
    if (ok) { forza = false; $("esci").textContent = "Esci da questo dispositivo"; $("account").close(); return; }
    forza = true;
    $("account-stato").textContent = "Alcune modifiche non sono ancora state inviate. Se esci adesso le perdi.";
    $("esci").textContent = "Esci e perdi le modifiche";
  });
  $("account").addEventListener("close", () => { forza = false; $("esci").textContent = "Esci da questo dispositivo"; });

  const MODI = {
    entra: ["Agenda", "Entra con la stessa email e password su iPad e iPhone.", "Entra", "Prima volta? Crea l'account"],
    crea: ["Crea il tuo account", "Lo fai una volta sola, poi entri ovunque con la stessa email.", "Crea account", "Hai già un account? Entra"],
    nuova: ["Nuova password", "Scegli la nuova password.", "Salva la password", ""],
  };
  let modo = null;
  function mostraAccesso(m) {
    modo = m;
    $("accesso").hidden = !m; $("app").hidden = !!m;
    if (!m) { disegna(); return; }
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    const [t, s, b, altro] = MODI[m];
    $("accesso-titolo").textContent = t; $("accesso-spiega").textContent = s; $("a-invia").textContent = b;
    $("a-cambia").textContent = altro; $("a-cambia").hidden = !altro;
    $("a-riga-email").hidden = m === "nuova"; $("a-dimenticata").hidden = m !== "entra";
    $("a-password").autocomplete = m === "entra" ? "current-password" : "new-password"; $("a-password").value = "";
    $("a-errore").hidden = $("a-bene").hidden = true;
  }
  const dico = (id, t) => { $("a-errore").hidden = $("a-bene").hidden = true; $(id).textContent = t; $(id).hidden = false; };
  $("a-cambia").addEventListener("click", () => mostraAccesso(modo === "entra" ? "crea" : "entra"));
  $("a-dimenticata").addEventListener("click", async () => {
    const email = $("a-email").value.trim();
    if (!email) return dico("a-errore", "Scrivi prima la tua email.");
    try { await Dati.dimenticata(email); dico("a-bene", "Ti ho mandato un'email con il link per scegliere una nuova password."); } catch (e) { dico("a-errore", e.message); }
  });
  $("accesso-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("a-email").value.trim(), password = $("a-password").value;
    if ((!email && modo !== "nuova") || !password) return dico("a-errore", "Scrivi email e password.");
    $("a-invia").disabled = true;
    try {
      if (modo === "entra") await Dati.entra(email, password);
      else if (modo === "nuova") await Dati.nuovaPassword(password);
      else if (!(await Dati.crea(email, password))) { mostraAccesso("entra"); dico("a-bene", "Account creato. Conferma l'email che hai ricevuto, poi torna qui ed entra."); }
    } catch (x) { dico("a-errore", x.message); }
    $("a-invia").disabled = false;
  });

  /* ---------- avvio ---------- */
  $("app").hidden = false;
  disegna();
  Dati.avvia({ voci: (e) => { voci = e; disegna(); }, stato: mostraStato, accesso: mostraAccesso });

  /* L'app si apre anche senza internet; quando c'è una versione nuova lo dice e si aggiorna con un tocco. */
  if ("serviceWorker" in navigator) {
    let aggiorno = false;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => {
      const pronta = () => {
        if (r.active && r.waiting) messaggio("C'è una versione nuova dell'agenda.", "Aggiorna", () => { aggiorno = true; r.waiting.postMessage("aggiorna"); }, true);
      };
      pronta();
      r.addEventListener("updatefound", () => r.installing && r.installing.addEventListener("statechange", pronta));
      document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
    }).catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (aggiorno) location.reload(); });
  }
}
