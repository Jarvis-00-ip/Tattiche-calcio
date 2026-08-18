# Tattiche calcio — animazioni tattiche

Motore di animazione per esercitazioni di calcio, descrittori di scena in JSON,
esportazione automatica in video e immagini, e il sito che le pubblica.

Il progetto e le sue regole sono descritti in
[`docs/piano-sito-portfolio.md`](docs/piano-sito-portfolio.md). Il formato dei
dati è in [`docs/formato-scena.md`](docs/formato-scena.md).

## A che punto siamo

| fase | stato |
|---|---|
| 0 — contenuti (esercitazioni di papà) | **da fare**: è il collo di bottiglia vero |
| 1 — motore ed esportazione | ✅ fatto |
| 2 — prima animazione vera | ✅ `passante`, **da far validare a papà** |
| 3 — le altre animazioni | ✅ 13 scene dalle figure 1-13 dell'articolo, **da validare** |
| 4 — sito (homepage, contatti) | homepage completa, **testi in bozza da riscrivere** |
| 5 — pubblicazione e prova sul campo | da fare |

Le animazioni attuali sono costruite sull'articolo del 2>2 di A. Pagan
(vedi [`docs/fonte-2vs2-pagan.md`](docs/fonte-2vs2-pagan.md)): sette principi
offensivi e sei comportamenti difensivi, cioè le figure 1-13. Servono a mettere
alla prova il motore e a far vedere com'è fatto il sito pieno. Il contenuto vero
restano le esercitazioni di papà: queste sono materiale altrui e vanno tenute
solo finché non ci sono le sue.

## Dove si vede

**Online:** https://jarvis-00-ip.github.io/Tattiche-calcio

Il sito si ripubblica da solo a ogni push su `main` (vedi
`.github/workflows/pubblica.yml`). Su GitHub, invece, si vede solo il codice:
le pagine stanno in `dist/`, che non è nel repo perché viene rigenerato.

La prima volta bisogna dire a GitHub di usare le Actions per pubblicare:
**Settings → Pages → Build and deployment → Source: GitHub Actions**. Poi
Actions → «Pubblica il sito» → Run workflow.

**In locale**, senza pubblicare niente:

```bash
npm run build && npm run anteprima     # poi apri http://127.0.0.1:4174
```

## Comandi

```bash
npm install          # una volta sola

npm run verifica     # controllo geometrico di tutte le scene
npm run esporta      # video MP4 + anteprime PNG in public/media/
npm run build        # genera il sito in dist/
npm start            # server di sviluppo su http://127.0.0.1:4173
npm run anteprima    # serve dist/ su http://127.0.0.1:4174
```

Ogni comando accetta il nome di una scena: `npm run verifica passante`.

## Come è fatto

```
content/scene/*.json    una esercitazione = un file di dati (13 scene)
content/sito.json       i testi del sito (i DA SCRIVERE vanno riempiti a mano)
src/engine/             il motore, uguale per tutte le scene
  geometry.js             percorsi, velocità, distanze punto-retta
  pitch.js                misure del campo e disegno del terreno
  scene.js                dal descrittore allo stato del campo all'istante t
  draw.js                 disegno di un fotogramma
  player.js               comandi, fasi, mobile, movimento ridotto
tools/                  verifica, esportazione, generazione del sito
public/media/           video e immagini generati (rigenerabili)
dist/                   il sito generato (non si modifica a mano)
```

Il motore sta in un modulo solo e non sa nulla delle singole esercitazioni.
Le pagine delle animazioni si generano dai dati: aggiungere la settima
esercitazione costa un file JSON e un comando.

### La modalità passo-passo

Ogni animazione si può guardare **una fase per volta**: i tasti `‹` e `›` sotto
il campo mandano avanti e indietro di un movimento, fermandosi alla fine di
ciascuno, e la riga di testo dice cosa sta succedendo. È il modo in cui un
allenatore spiega davvero: non fa partire il video, si ferma su un momento e
dice cosa guardare.

Le fasi non si scrivono: si ricavano dai tempi degli step (vedi
`docs/formato-scena.md`). Quello che si scrive è la `label` di ogni movimento.

### Scaricare e condividere

Ogni pagina ha i pulsanti per il **video MP4** e per l'**immagine dello schema**,
e sul telefono un pulsante **Condividi** che passa dal foglio di condivisione del
sistema: da lì il video finisce su WhatsApp in due tocchi, senza doverlo cercare
nei download. Nella galleria i due link sono anche sotto ogni scheda, e in cima
c'è l'archivio con tutti i video e tutti gli schemi (`animazioni-tattiche.zip`,
generato dal build, con dentro un `ELENCO.txt` che riporta anche le fonti).

### Il numero di versione

In fondo a ogni pagina — e nella barra in alto finché i testi sono in bozza —
c'è data, ora e commit della pubblicazione. Serve a rispondere a una domanda
sola: *sto guardando l'aggiornamento o la pagina vecchia rimasta in cache?*

### Il controllo geometrico

`npm run verifica` è la rete di sicurezza contro le animazioni che sembrano
giuste ma non lo sono. Controlla, campionando l'animazione ogni 4 centesimi:

- che nessuno esca dal campo o si sovrapponga a un compagno;
- che le velocità siano umane (giocatori ≤ 8,5 m/s, pallone ≤ 26 m/s);
- **la distanza punto-retta fra ogni difensore e ogni passaggio** — un passante
  che passa a mezzo metro dal difensore è un passante che in campo viene
  intercettato;
- che un passaggio dichiarato «dietro la linea» arrivi davvero dietro
  l'ultimo difensore;
- che chi riceve non sia già oltre l'ultimo difensore quando il pallone parte
  (fuorigioco);
- che pallone e ricevente si incontrino, entro mezzo secondo.

Le soglie si possono stringere scena per scena, nel campo `checks`.

### L'esportazione

`npm run esporta` apre un browser headless, avanza il tempo a passi fissi,
cattura i fotogrammi e li monta con ffmpeg. Per ogni scena produce:

- `<id>.mp4` — il video, quello che finisce nelle slide e su WhatsApp;
- `<id>-schema.png` — il fotogramma finale, cioè lo schema completo con tutte le
  tracce: è l'anteprima della galleria;
- `<id>-og.png` — la stessa immagine con il titolo, per l'anteprima dei link.

Serve un ffmpeg con H.264: il pacchetto `ffmpeg-static` lo installa da solo con
`npm install`.

## Cosa manca prima di pubblicare

1. La validazione di papà, a partire da `passante`: se il movimento non lo
   convince il problema è nel motore o nell'interpretazione, e si sistema
   adesso. Le altre dodici sono costruite con gli stessi tempi e le stesse
   distanze, quindi una correzione lì vale per tutte.
2. **I testi in `content/sito.json` sono una bozza**, scritta per far vedere la
   forma della pagina. Vanno riscritti con le vostre parole: si sente subito la
   differenza fra un allenatore che parla e un testo di marketing.
   - la parte tecnica viene dall'articolo sul 2>2 ed è verificabile;
   - **la biografia e i contatti no**: nessun documento li contiene, quindi i
     dati dentro `[PARENTESI QUADRE]` sono buchi da riempire e i blocchi in
     bozza sono segnalati in pagina finché non si mette `"bozza": false`.
3. Email e numero WhatsApp: finché sono vuoti, in pagina compare il segnaposto
   al posto dei pulsanti. Il modulo di contatto apre il programma di posta
   (sito statico, nessun backend); se in futuro serve un modulo vero, si
   aggancia a un servizio esterno senza toccare il resto.
