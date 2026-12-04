# ScoreFlow 3.6.3 — Apertura preiscrizioni FAC 2027

## Preparazione operativa

- Apertura programmata per lunedì 11 gennaio 2027 alle 09:00 (Europe/Rome).
- Chiusura automatica l’8 marzo 2027 alle 23:59, o prima al raggiungimento di 80 coreografie per il cerchio e 120 per i tessuti.
- Il posto è riservato soltanto quando la scheda è stata inviata e il video entry è stato caricato correttamente.
- Il portale distingue chiaramente “posto non ancora riservato”, “posto riservato · video da verificare” e “video approvato”.
- Gli errori di capienza e di abbinamento DUO sono restituiti con messaggi comprensibili, senza lasciare file orfani.
- Il DUO continua a occupare un solo posto, ma entrambi gli atleti devono completare la propria scheda.

## Verifica

- Aggiunta regressione dedicata a orari, capienze, regola del video entry, DUO e messaggi di conflitto.
- Nessuna nuova tabella o migrazione richiesta: la protezione concorrente è già attiva su Supabase.

---

# ScoreFlow 3.6.2 — Regolamento FAC 2027 definitivo

## Allineamento

- La categoria Elite accetta performance da 3:00 a 6:00 minuti.
- Le iscrizioni registrano il numero di comparse e bloccano le schede che superano il massimo di due.
- L’importazione del regolamento riconosce in italiano, inglese, francese e spagnolo l’indicazione “massimo due comparse/extras” e la conserva nella versione approvata.
- Il preset e l’interfaccia sono aggiornati da FAC 2026 a FAC 2027; gli eventi FAC 2026 già esistenti mantengono la penalità fuori categoria prevista.
- Nessuna migrazione del database è richiesta: il nuovo dato resta nello stato JSON già sincronizzato.

## Verifica

- Regressioni aggiornate per durata Elite, limite comparse, parser del regolamento e pannello FAC.
- Versione applicativa e cache asset aggiornate a `3.6.2`.

---

# ScoreFlow 3.4.0 — Lingua al primo avvio e configurazione guidata dal regolamento

Base: ScoreFlow 3.3.0, commit `64fb670` sul ramo `feat/fac-rules-2026`.

## Novità

- La lingua si sceglie come primo campo della prima configurazione. La scelta viene applicata immediatamente, sincronizzata con la lingua predefinita dell’organizzazione e usata da account, iscrizioni e comunicazioni.
- Il primo avvio accetta il regolamento del cliente in PDF, DOCX o testo. Il documento viene archiviato, il testo estratto e trasformato in una proposta di criteri, categorie, discipline, numero di giudici, penalità, calcolo e spareggi.
- Il riconoscimento delle clausole strutturate copre italiano, inglese, francese e spagnolo.
- Nessuna proposta è applicata automaticamente: il cliente deve verificare e approvare. Iscrizioni e votazione restano bloccate mentre `rules.reviewRequired` è attivo.
- L’approvazione crea una versione conservata del regolamento e sblocca le operazioni; dopo il primo voto le regole restano immutabili.
- Il flusso di configurazione apre direttamente “Evento e regolamento” quando è necessaria una verifica.

## Compatibilità e dati

- Nessuna nuova tabella: lingua, documento, proposta, versione approvata e stato di verifica sono conservati nello stato JSON dell’organizzazione già sincronizzato con Supabase.
- Endpoint salute e metadati applicativi aggiornati alla versione `3.4.0`.
- Restano invariati QR pubblico opzionale, audit override append-only e protezione dal doppio voto.

## Verifica

- Aggiunto `first-run-regression.cjs`: ordine del selettore lingua, sincronizzazione IT/EN/FR/ES, presenza degli input regolamento, parsing francese/spagnolo, blocco pre-approvazione e sblocco dopo versionamento.
- La suite completa comprende i controlli sintattici, account, trial, QR, audit override, profilo FAC e importazione regolamento.

---

## Storico 3.3.0 — Profilo regolamento FAC 2026

Base: release 3.2.0 sul ramo fix/scoreflow-2.7-control-draft. La root del repository contiene ancora la versione 1.5: questo pacchetto completo è nella presente cartella e non sostituisce automaticamente la produzione.

## Comportamento

In Evento e regolamento, “Prepara profilo FAC 2026” configura sei criteri 1–10 a peso uguale. Mantiene categorie e partecipanti esistenti, richiede l'associazione esplicita di ciascuna categoria e impedisce di cambiare profilo dopo il primo voto. Le opzioni FAC restano separate dalle gare generiche.

Il profilo include le 18 categorie/livelli del 2026 con età e tempi, quote singolo/duo, minimo tre partecipanti, rapporto pass coach e durata minima video. Quote e pass sono parametri di riferimento, non un sistema di riscossione o emissione pass.

Prima dell'approvazione roster, il server verifica disciplina, categoria associata, età alla data di iscrizione, durata musica, nome e MIME MP3 e accettazione del regolamento. La regia conferma video, precedenti vittorie/requisiti e, per i duo, entrambi i componenti. Non viene inventato uno storico vittorie: tale verifica è umana. Durata audio e MIME restano metadati del caricamento; non è inclusa una decodifica audio server-side. Nei vecchi account privi della data per atleta, si usa la data di creazione della pratica. Per i nuovi atleti viene conservata una data individuale controllata dal server.

Classifiche e CSV separano disciplina e categoria. A pari totale, lo spareggio usa la media di Performance generale, Tecnica, Coreografia, in quest'ordine. La parità residua mantiene la stessa posizione; nelle finali vengono inclusi tutti i pari merito alla soglia. Risultati incompleti e ritirati non ricevono posizione. Il voto pubblico rimane separato come nella 3.2.

Il preset applica il metodo riscontrato nel master FAC 2026: somma dei sei criteri su 60, sottrazione della penalità di ciascun giudice, media aritmetica dei tre totali; visualizzazione a due decimali. Il metodo è già confermato dalla fonte, senza richiedere una nuova scelta. Restano configurabili varianti per eventi successivi. Nel master sono presenti penalità 0,5 e 0,7: il preset usa minimo 0,5 (modificabile con passo 0,1), diversamente dal minimo 1 del PDF. Questa è una differenza documentata fra prassi e regolamento, non una modifica del PDF. Le penalità si sottraggono al totale di ogni giudice, con minimo/massimo configurabili e motivazione. Valori invalidi vengono respinti anche dal server. Regole, criteri, categorie e discipline sono bloccati dopo il primo voto sul salvataggio autenticato.

## Fonti

- Email inviata il 22 gennaio 2026: https://mail.google.com/mail/u/?authuser=freestyleaerialcompetition%40gmail.com#all/19be56439a14df85
- PDF indicato dal sito: https://www.freestyle-academy.it/_downloads/912930ddb3669e4dc35bd736e53f955a
- Canva: https://www.canva.com/d/46vknrM-A-LnOes

- Master gara, tab VOTI_GIUDICI e RISULTATI: https://docs.google.com/spreadsheets/d/1h49cuxz5Wt1nrpUBgJPZhEq0w2Rhw6z5GKzB2oxY0KI/edit
- Verifica del 27 ottobre 2026: tutti i 131 risultati numerici completi nelle righe 2–160 coincidono con la media dei tre totali a due decimali. Sono presenti righe storiche con test_mode ON e alcune incongruenze di trascrizione nei voti: nessuna importazione o correzione automatica dello storico.

## Da configurare o sviluppare separatamente

- Scadenze della nuova edizione: usare la sezione Iscrizioni già presente; non vengono riutilizzate le date scadute 2026.
- Accorpamenti, annullamenti e rimborsi: avviso sotto minimo, decisione manuale; nessun automatismo finanziario.
- Squalifica: non è introdotto un nuovo workflow di richiesta/confronto/decisione.
- Controllo tecnico degli attrezzi, materassi e assicurazioni: non automatizzato.
- Archivio verificato delle vittorie storiche, gestione anagrafica strutturata dei due membri, emissione pass, tariffazione automatica: non implementati in questo pacchetto.
- Il nuovo pannello usa testi italiani; la traduzione completa dei nuovi messaggi resta da aggiungere.

## Verifica e distribuzione

`npm ci --ignore-scripts && npm test` nella cartella del pacchetto. Eseguiti controlli sintattici, regressioni 3.2, health, 20 test account, 12 test UI account, test FAC funzionali e rendering del pannello con JSDOM. Nessun test end-to-end sul database reale o su Hostinger, nessuna modifica ai dati reali. Nessuna nuova migrazione SQL: opzioni e verifiche usano JSON già esistenti. Rimane necessaria la migrazione 3.2 se non applicata.

Pacchetto predisposto per revisione; non distribuito automaticamente. Prima del rilascio verificare su staging una pratica individuale e una scuola, l'approvazione roster, il salvataggio multi-dispositivo, CSV e stampa scheda.

## Configurazione generale dal regolamento (27 ottobre)

Il pannello Evento e regolamento ora offre un percorso per qualsiasi organizzatore, prima del modello FAC:

- PDF e DOCX fino a 10 MB: originale nel bucket privato esistente, estrazione testo sul server, testo consultabile anche dai giudici. Nessun servizio IA esterno e nessuna chiave API aggiuntiva.
- Analisi deterministica iniziale in italiano/inglese: riconosce indicazioni esplicite di somma/media dei criteri e giudici, numero giudici, intervallo penalità e righe etichettate di categorie, discipline e criteri. Ogni riconoscimento mostra citazione e numero di riga del testo estratto. Le righe non corrispondono necessariamente alle pagine PDF.
- Riepilogo modificabile: criteri, intervalli, pesi, decimali, aggregazione fra giudici, penalità, priorità spareggi, categorie, discipline, età alla data di iscrizione e durate in secondi. Valori non riconosciuti conservano le impostazioni esistenti e sono segnalati. Indicazioni contrastanti non vengono risolte automaticamente.
- Conferma esplicita prima dell'applicazione; blocco dopo il primo voto, anche lato server. Se cambia il testo dopo l'analisi, serve una nuova proposta. Una versione approvata conserva testo, riferimento al file e configurazione. Una configurazione di voto modificata fuori dal percorso richiede nuova approvazione.
- Applicazione alle schede giudice, calcolo e spareggi, classifiche per disciplina/categoria e controlli server di ammissione su età/durata. Gli atleti già presenti non vengono eliminati né spostati implicitamente.
- Modelli riutilizzabili via esportazione/importazione di file ScoreFlow JSON, senza atleti, risultati o testo sorgente. Importazione sempre da verificare prima di applicare.
- Caricamento del regolamento incluso nella prova; restano gli altri limiti della prova, fra cui due categorie.

### Limiti espliciti di questa prima implementazione

Non è un interprete IA universale: clausole narrative, tabelle complesse, OCR e documenti protetti non vengono interpretati automaticamente. Il testo può essere incollato e la configurazione completata manualmente. Le età/durate sono editabili ma non estratte automaticamente; altre date di riferimento per l'età non sono ancora supportate. Quote, requisiti speciali, documenti obbligatori e scadenze non vengono impostati da questo importatore: rimangono le sezioni e i controlli esistenti. Il modello generale non incorpora i controlli speciali FAC video/duo/vittorie; il pannello lo esplicita prima della conferma. Le penalità sono sottratte per giudice prima dell'aggregazione, con soglia zero; altre politiche non sono ancora disponibili. Nuovi testi in italiano, traduzioni complete da completare prima di un lancio internazionale.

L'estrazione usa un worker separato con limite di memoria e timeout 20 secondi; PDF oltre 100 pagine respinti. Un errore di estrazione mantiene disponibile l'originale e chiede testo leggibile. Non è stato attivato alcun nuovo servizio cloud. Richiesto Node >=20.16 <21 oppure >=22.3; dipendenze esatte pdf-parse 2.4.5 e mammoth 1.11.0.

Test aggiunti: PDF e DOCX reali sintetici, riferimenti e conflitti, mancata conferma, cambio testo dopo analisi, applicazione punteggi ponderati, ammissione generica, preservazione iscritti, versioni, blocco dopo voto, schema modelli e rendering con testo ostile neutralizzato. Restano da verificare cloud/staging, upload effettivo autenticato e più dispositivi prima della distribuzione. Nessun documento di gara o dato storico dell'utente modificato.

## Correzione collaudo cloud — 28 ottobre 2026

Nel collaudo autenticato dell’evento vuoto “Collaudo ScoreFlow”, upload PDF, estrazione, proposta, conferma e versionamento hanno funzionato. Inseriti un atleta e tre giudici fittizi. Primo voto via override 37,50 salvato; il secondo è comparso localmente e poi è stato respinto con “Regolamento bloccato dopo il primo voto”. Nessun voto da postazioni giudice o test iscrizione pubblica completato. Non completata la classifica.

Riproduzione locale: il controllo basato su JSON.stringify respinge oggetti identici con chiavi in ordine diverso. Il round-trip JSON del database può cambiare tale ordine. Il confronto ora ordina ricorsivamente le chiavi degli oggetti, preservando l’ordine degli array e le differenze di valori. La correzione copre anche il controllo della configurazione approvata e i confronti delle regole, dei criteri e delle categorie.

Regressione aggiunta: secondo voto dopo riordino delle chiavi accettato; modifica reale al testo, al criterio, alla penalità, alla categoria o all’ordine di discipline/criteri respinta; voto fuori intervallo respinto. npm test superato. Cache del modulo regole aggiornata a rules3. Da distribuire su Hostinger e ripetere il collaudo prima di considerarlo risolto in produzione.

Il PDF originale FAC al precedente URL pubblico restituisce 404. Il test ha usato il PDF sintetico del repository e poi testo esplicitamente marcato come collaudo, non il regolamento ufficiale.


## Athlete password recovery — 30 October 2026

- Athlete/coach accounts now have a separate email recovery form in IT/EN/FR/ES, including live language changes. Login failures remain visible instead of disappearing in a toast.
- Recovery uses the existing managed email transport, independently of event notification settings. The public response is generic; sending happens after the response. Delivery failure is logged without tokens or account details. No email is sent by the regression suite.
- Links expire after 30 minutes, are bound to the tenant/account/current password digest, and are consumed by an atomic conditional password update. Legacy sessions are revoked before updating; new sessions are password-bound so a concurrent login cannot retain old-password access. Profile, roster, files and scoring are unchanged.
- Tests cover tampering, expiry, wrong tenant, repeated and concurrent consumption, legacy/concurrent session revocation, old/new login, rate limiting, cross-site requests, form errors, confirmation and translations. Existing full suites pass. Database/provider behavior is mocked: real reset delivery, database triggers and post-reset login still need live verification. Existing database trial guards may reject credential updates after trial expiry; no schema or entitlement changes are included.
- Deploy only the applicable package, preserving the hosting dependency correction. The repository root is the 3.3 compatibility copy; maintenance/2026-10-30/release-3.4.0 retains the newer first-run/regulation setup. No production deployment or real password change was performed for this patch.

- Password eye controls added to athlete login, individual/school signup, new password and confirmation. Independent accessible buttons reuse the existing organizer styling and translations; toggling preserves input and does not submit.
