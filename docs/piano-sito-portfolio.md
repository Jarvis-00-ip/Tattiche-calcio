# Piano di realizzazione — sito portfolio animazioni tattiche

Documento di progetto. Da tenere nella cartella del repo e dare in pasto a Claude Code
come brief iniziale.

---

## 1. A cosa serve questo sito

Un solo obiettivo: **far arrivare una richiesta di contatto da una società o da un
formatore.** Non è una raccolta di esercitazioni, non è un blog, non vende abbonamenti.

Da questo discendono tre regole che non vanno violate mai:

- **Le animazioni sono il sito.** Tutto il resto è cornice. Se una sezione non aiuta a
  guardare un'animazione o a scrivere un messaggio, si taglia.
- **Il visitatore tipo arriva da un link WhatsApp, su telefono, in piedi a bordo campo.**
  Deve capire cos'è in cinque secondi e vedere un'animazione senza cercare nulla.
- **Piccolo è meglio.** Cinque o sei animazioni fatte benissimo battono venti fatte in
  fretta. Il sito è la prova di cosa sapete fare, non un catalogo.

## 2. Cosa serve prima di scrivere una riga di codice

Da raccogliere da papà. Senza questo materiale il sito non si può fare, e nessuna
quantità di codice compensa.

- **Le 5-6 esercitazioni firma.** Quelle che rifà ogni stagione perché funzionano.
  Per ciascuna: schema disegnato, obiettivo didattico in una frase, categoria d'età,
  errori tipici che corregge.
- **Bio breve.** 40 anni tra settore giovanile e prima squadra, categorie allenate,
  qualifiche/patentino, dove allena oggi. Tre o quattro righe, non un curriculum.
- **Una foto sua.** Sul campo, non in posa. Serve per la sezione credibilità.
- **Come vuole essere contattato.** Email dedicata e/o numero WhatsApp. Non il suo
  numero personale se non gli va bene ricevere chiamate a qualsiasi ora.

## 3. Struttura del sito

### Una pagina principale + una pagina per animazione

L'homepage è una singola pagina a scorrimento. In più, **ogni animazione ha il suo
indirizzo dedicato** (es. `/esercizi/passante`) perché il meccanismo di diffusione
principale è che un allenatore mandi a un collega il link di *quella* animazione,
non del sito in generale.

### Sezioni dell'homepage, nell'ordine

**1. Apertura**
Una frase che dice cosa fate, senza gergo da agenzia. Sotto, **un'animazione già in
esecuzione**: è la dimostrazione, non un'illustrazione decorativa. Nessuna foto stock,
nessun carosello, nessun video di sfondo.

**2. Galleria delle animazioni**
Le 5-6 animazioni. Ciascuna con titolo, il principio tattico in una riga, e la
categoria d'età a cui si rivolge. In anteprima si mostra **il fotogramma finale**, cioè
lo schema completo con tutte le tracce: un allenatore lo riconosce a colpo d'occhio,
esattamente come riconosce una figura su un manuale. Si tocca e parte.

**3. Chi c'è dietro**
Il blocco che decide se un direttore tecnico vi chiama. Due paragrafi: l'esperienza di
papà, e il fatto che le animazioni sono costruite su misura e verificate tecnicamente,
non generate a caso da un software. Foto a fianco.

**4. Cosa possiamo fare**
Tre proposte concrete, con verbi, senza prezzi:
- formazione agli istruttori di una scuola calcio, con il manuale animato del metodo
  che resta alla società;
- conversione delle esercitazioni di un allenatore in animazioni pronte da mostrare
  alla squadra;
- supporto visivo per serate tecniche e relazioni.

**5. Contatto**
Un modulo essenziale (nome, società o ruolo, messaggio) **e** un pulsante WhatsApp
ben visibile. Nel calcio dilettantistico il messaggio parte da WhatsApp, non da un
form. Il pulsante deve precompilare il testo del messaggio.

### Cosa NON mettere

Prezzi, testimonianze inventate, blog, newsletter, "i nostri valori", contatore di
clienti, loghi di società con cui non avete lavorato. Un portfolio giovane che finge
di essere grande si smaschera subito e in questo ambiente la voce gira.

## 4. Decisioni tecniche

**Sito statico.** Nessun framework pesante, nessun database, nessun backend. HTML, CSS
e JavaScript, con il motore di animazione già sviluppato.

**Un motore, tanti descrittori.** Vale la stessa architettura decisa per le animazioni:
il motore sta in un modulo solo, ogni esercitazione è un file di dati (posizioni,
percorsi, tempi). Le pagine delle singole animazioni vanno **generate da quei dati con
uno script**, non scritte a mano: quando aggiungete la settima esercitazione deve
bastare un nuovo file di dati e un comando.

**Esportazione automatica.** Lo script di build deve produrre, per ogni scena:
- un MP4 (browser headless che cattura i fotogrammi + ffmpeg), perché è ciò che i
  clienti useranno davvero nelle slide e su WhatsApp;
- un PNG del fotogramma finale, che serve sia come anteprima nella galleria sia come
  immagine di condivisione.

**Anteprime di condivisione.** Ogni pagina deve avere i meta tag Open Graph con quel
PNG. Quando qualcuno incolla il link su WhatsApp deve comparire lo schema, non un
rettangolo vuoto: è la differenza tra un link che viene aperto e uno ignorato.

**Pubblicazione.** Hosting statico gratuito (Cloudflare Pages, Netlify o GitHub Pages),
dominio proprio quando c'è. Deploy automatico a ogni push.

**Misurazione.** Uno strumento di statistiche leggero e rispettoso della privacy, solo
per sapere quante visite arrivano e da dove. Senza numeri non saprete se il canale
funziona.

## 5. Requisiti mobile

Il telefono non è il caso secondario, è il principale.

- Il campo è orizzontale: su schermo stretto va ridimensionato mantenendo le
  proporzioni, con un **pulsante a schermo intero** per chi vuole vederlo grande.
- Comandi (riproduci, velocità) con area toccabile di almeno 44 px di lato.
- **Una sola animazione in esecuzione per volta.** Farne partire cinque insieme scalda
  il telefono e scarica la batteria: si avvia solo quella toccata, e si ferma quella
  che esce dallo schermo.
- Niente riproduzione automatica di tutta la galleria; l'unica che parte da sola è
  quella in apertura.
- Rispettare l'impostazione di sistema per il movimento ridotto: chi l'ha attiva vede
  il fotogramma finale statico e un pulsante per avviare comunque.
- Testare davvero su un telefono reale, non solo ridimensionando la finestra del
  browser.

## 6. Aspetto

Deve sembrare un attrezzo da lavoro, non un sito di marketing sportivo.

- Poche cose in pagina, molto spazio bianco, testi larghi il giusto per essere letti.
- La tavolozza è già decisa dalle animazioni: verde campo, rosso attaccanti, giallo
  difensori, nero tracce. Il sito usa quella, senza aggiungere colori nuovi.
- Un carattere solo, ben leggibile anche piccolo. Niente caratteri decorativi.
- Evitare tutto ciò che sa di modello preconfezionato: gradienti viola, icone
  generiche, frasi come "soluzioni innovative per il tuo team".

## 7. Fasi di lavoro

**Fase 0 — Contenuti.** Raccogliere il materiale del punto 2. È il collo di bottiglia
vero: il codice è veloce, gli schemi di papà no.

**Fase 1 — Motore ed esportazione.** Generalizzare il prototipo esistente, aggiungere
l'esportazione MP4 e PNG. Verificare la correttezza geometrica di ogni passaggio
(distanza punto-retta dai difensori) con lo script di controllo.

**Fase 2 — Prima animazione vera.** Una sola delle esercitazioni di papà, portata a
livello definitivo, e fatta validare da lui. Se il movimento non lo convince, il
problema è nel motore o nell'interpretazione: va risolto ora, non dopo averne fatte sei.

**Fase 3 — Le altre animazioni.** Una alla volta, con validazione a ogni pezzo.

**Fase 4 — Sito.** Homepage, pagine singole, condivisione, contatti. A questo punto è
la parte più semplice, perché i contenuti esistono già.

**Fase 5 — Pubblicazione e prova sul campo.** Online, poi papà manda il link a tre
persone della sua rete con una domanda precisa: *quanto pagheresti per averne dieci
sulle tue esercitazioni?* La risposta a quella domanda vale più di qualsiasi
miglioramento al sito.

## 8. Come far lavorare Claude Code

- Fase per fase, con conferma alla fine di ciascuna. Non chiedere tutto insieme.
- Prima di scrivere codice, farsi proporre struttura delle cartelle e formato del
  descrittore di scena, e approvarlo.
- Ogni animazione va verificata da papà prima di passare alla successiva.
- Il testo del sito scriverlo voi due, non farlo generare: si sente subito la
  differenza tra un allenatore che parla e un testo di marketing automatico.
