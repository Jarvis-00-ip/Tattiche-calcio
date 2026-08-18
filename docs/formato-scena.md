# Formato del descrittore di scena

Ogni esercitazione è **un file JSON** in `content/scene/`. Il motore sta in
`src/engine/` e non sa nulla delle singole esercitazioni: aggiungerne una
significa aggiungere un file di dati, non scrivere codice.

Questo documento è la parte da approvare prima di produrre le altre animazioni:
se il formato cambia dopo, cambiano tutte le scene.

---

## Sistema di coordinate

Metri veri, non pixel. Il campo è quello del regolamento (105 × 68 m).

```
  x = larghezza:  0 al centro, negativo a sinistra, ±34 le linee laterali
  y = profondità: 0 sulla linea di porta attaccata, cresce allontanandosi
                  16,5 = limite dell'area · 52,5 = metà campo
  si attacca verso y che diminuisce.
```

Riferimenti utili quando si posizionano i giocatori:

| punto | coordinate |
|---|---|
| centro della porta | `[0, 0]` |
| pali | `[±3.66, 0]` |
| vertici dell'area di rigore | `[±20.16, 16.5]` |
| dischetto | `[0, 11]` |
| vertice dell'arco | `[0, 20.15]` |
| centro del cerchio di centrocampo | `[0, 52.5]` |

Le distanze sono vere: se due giocatori sono a 3 m nel descrittore, sono a 3 m
anche nell'animazione. Il disegno non viene mai schiacciato su un asse.

## Struttura del file

```jsonc
{
  "id": "passante",                  // nome del file, dell'URL e dei media
  "title": "2 contro 2 con passante",
  "principle": "Una riga: il principio tattico.",
  "category": "Esordienti, Giovanissimi, Allievi",
  "description": "Due righe su cosa succede.",
  "source": "Da dove arriva lo schema.",
  "coachingPoints": ["...", "..."],  // punti chiave
  "commonErrors": ["...", "..."],    // errori tipici che l'esercizio corregge

  "view": "attacking-half",          // inquadratura (vedi sotto)
  "hold": 1.6,                       // secondi di fermo sullo schema completo
  "checks": { "minSpacing": 2.5 },   // soglie per `npm run verifica`

  "actors": [...],
  "props":  [...],
  "ball":   { "with": "S" },
  "steps":  [...]
}
```

### `view` — inquadratura

| nome | cosa mostra |
|---|---|
| `attacking-half` | metà campo d'attacco, con il cerchio di centrocampo in basso (è l'inquadratura dei manuali) |
| `final-third` | solo l'ultimo terzo, per le situazioni dentro e attorno all'area |

Le inquadrature sono definite in `src/engine/pitch.js`.

### `actors` — chi c'è in campo

```jsonc
{ "id": "A", "role": "attacker", "label": "A", "at": [6, 27] }
```

- `id` — sigla interna, usata dagli step.
- `role` — `attacker` (rosso), `defender` (giallo), `keeper` (bianco).
- `label` — la lettera stampata dentro il cerchio; `""` per un giocatore senza sigla.
- `at` — posizione di partenza.

### `props` — materiale

```jsonc
{ "type": "cone", "at": [-12, 23] }
{ "type": "gate", "from": [-8, 4], "to": [-3, 4] }   // porticina o meta
```

### `ball` — dov'è il pallone all'inizio

`{ "with": "S" }` se lo ha un giocatore, `{ "at": [0, 40] }` se è fermo a terra.

### `steps` — cosa succede

Ogni step ha `at` (secondo d'inizio), `dur` (durata in secondi) e `label`, la
riga che compare nella barra delle fasi. I tempi sono espliciti: si leggono e si
correggono senza far girare niente.

| `kind` | significato | traccia lasciata |
|---|---|---|
| `run` | corsa senza palla | tratteggio rosso (attaccante) o giallo (difensore) |
| `carry` | conduzione | linea nera ondulata |
| `pass` | passaggio | freccia nera continua |
| `shot` | conclusione | freccia nera continua |

```jsonc
// corsa: "to" è dove si arriva, "via" curva il percorso
{ "id": "attacco-spazio", "label": "B parte da dietro la linea del pallone",
  "kind": "run", "actor": "B", "to": [-5.6, 12.2], "via": [-8.4, 16.2], "at": 2.6, "dur": 2.0 }

// conduzione: il pallone segue chi conduce
{ "kind": "carry", "actor": "A", "to": [2, 23], "at": 1.95, "dur": 1.5 }

// passaggio: "to" può essere un punto dello spazio o l'id di un compagno
{ "kind": "pass", "from": "A", "to": [-4, 10], "at": 3.3, "dur": 1.1,
  "receiver": "B", "behindLine": true, "checkOffside": true }
```

Il punto di partenza di un movimento non si scrive: è dove il giocatore è
arrivato con il movimento precedente. Si scrive solo dove si va.

Campi facoltativi sui passaggi, che servono alla verifica:

- `receiver` — chi riceve. Il pallone gli resta al piede dopo l'arrivo.
- `behindLine` — dichiara che è un passante: la verifica controlla che il
  pallone arrivi davvero dietro l'ultimo difensore.
- `checkOffside` — controlla che il ricevente non sia già oltre l'ultimo
  difensore quando il pallone parte.
- `minClearance` — metri minimi fra il passaggio e i difensori (default 1,5).

### Le fasi

Non si dichiarano: si ricavano dai tempi degli step. Movimenti che partono entro
**0,45 s** l'uno dall'altro sono una fase sola — la conduzione di A e l'uscita in
pressione di C sono un momento, non due — e il testo della fase è l'unione delle
loro `label`.

Sulla pagina la barra delle fasi manda avanti e indietro di un movimento per
volta, fermandosi alla fine di ciascuno. È il modo in cui un allenatore spiega:
non fa partire il video, si ferma su un momento e dice cosa guardare. Per questo
la `label` va scritta come la direbbe lui — «B parte da dietro la linea del
pallone», non «corsa di B».

Se manca, la `label` viene ricavata dall'`id`: leggibile ma povera. Scrivetela.

### Durata

Non si dichiara: è l'ultimo step che finisce, più `hold`. Il fermo finale serve
perché **l'ultimo fotogramma è lo schema completo**, quello che va in anteprima
nella galleria e nell'anteprima dei link.

---

## Le tre regole che il formato impone

1. **I tempi sono espliciti.** Niente "dopo il passaggio precedente": si scrive
   il secondo. Così un tempo sbagliato si vede leggendo il file.
2. **Le posizioni sono in metri veri.** Un passaggio di 40 m non può durare
   mezzo secondo, e la verifica lo dice.
3. **Le tracce sono un effetto degli step, non un disegno a parte.** Non si può
   disegnare una freccia che non corrisponde a un movimento: lo schema finale è
   sempre coerente con l'animazione.

## Aggiungere un'esercitazione

```bash
cp content/scene/passante.json content/scene/sovrapposizione.json
# si modificano id, testi, attori e step
npm run verifica sovrapposizione   # controllo geometrico
npm run esporta   sovrapposizione  # video + anteprime
npm run build                      # la pagina si genera da sola
```
