# Agenda

App personale (PWA) per iPad e iPhone: cose da fare di oggi, di domani e senza programma, con un calendario degli eventi.

- `dati.js` salva sul dispositivo e sincronizza con Supabase (`supabase/schema.sql`). È l'unico file che sa dove stanno i dati.
- `app.js` e `stile.css` sono le schermate; i colori sono tutti in cima a `stile.css`.
- `sw.js` fa aprire l'app senza internet. **A ogni pubblicazione va cambiata `VERSIONE`**, altrimenti i dispositivi restano a quella vecchia.
- `node prove/prova.js` prova l'app su un iPad e un iPhone simulati; `node prove/casi.js` prova i casi particolari.
