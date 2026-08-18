# Fonte: l'articolo sul 2>2

**A. Pagan, «Allenare i principi di tattica con il 2>2: ecco come attraverso otto
esercitazioni»** — rivista elettronica *allenatore.net*, n. 51, marzo 2008.
L'articolo è la relazione di una serata tecnica di **Mister Maurizio Viscidi**.

Serve come materiale di lavoro per costruire le prime animazioni finché non ci
sono gli schemi di papà. Le esercitazioni firma restano il contenuto vero del
sito: questo è il banco di prova del motore.

## Il principio di partenza

> L'obiettivo principale di ogni squadra in fase offensiva è riuscire a mettere
> il pallone dietro la linea difensiva.

Da lì discendono i sei sviluppi che l'articolo analizza uno per uno, e i
comportamenti difensivi che li contrastano.

## Figure dell'articolo e stato delle animazioni

### Principi offensivi

| fig. | sviluppo | scena |
|---|---|---|
| 1 | **passante** — passaggio in profondità dietro l'ultimo difensore | ✅ `passante` |
| 2 | **sovrapposizione** — il giocatore senza palla passa dietro al portatore | ✅ `sovrapposizione` |
| 3 | **dai e vai** — passaggio, cambio di passo, muro di prima | ✅ `dai-e-vai` |
| 4 | **taglio** — corsa in diagonale davanti al proprio marcatore | ✅ `taglio` |
| 5 | **dribbling** — 1>1 per creare superiorità numerica | ✅ `dribbling` |
| 6 | dribbling, soluzione B — scarico se il secondo difensore stringe | ✅ `dribbling-scarico` |
| 11 | **dai e vai dietro** — scarico sul sostegno spalle alla porta | ✅ `dai-e-vai-dietro` |
| — | tiro in porta — il compagno allarga per creare spazio | senza figura nell'articolo |

### Comportamenti difensivi

| fig. | comportamento | scena |
|---|---|---|
| 7 | **marcare** — «più marco meno copro» | ✅ `marcatura` |
| 8 | **coprire** — «più copro meno marco» | ✅ `copertura` |
| 9 | difesa sul dai e vai: chi marca cerca l'anticipo | ✅ `difesa-dai-e-vai-marcatura` |
| 10 | difesa sul dai e vai: chi copre cerca l'intercetto | ✅ `difesa-dai-e-vai-copertura` |
| 12 | difesa sulla sovrapposizione: lo scivolamento | ✅ `scivolamento` |
| 13 | difesa nel dribbling: marcare dentro, mandare fuori | ✅ `difesa-1vs1` |

### Le otto esercitazioni (fig. 14-22)

Non ancora animate. Non è una dimenticanza: sono impianti di lavoro, non
situazioni di gioco, e chiedono al motore cose che oggi non sa disegnare —
campi ridotti e mete, porticine sui quattro lati, giocatori di sponda sulle
fasce, cross ripetuti. Prima di farle va deciso se al sito servono: un
allenatore riconosce un principio da uno schema, ma un impianto di allenamento
lo capisce meglio da una descrizione e una piantina ferma.

| fig. | esercitazione |
|---|---|
| 14-15 | 2>2 per andare in meta (con variante 4 contro 2 con le sponde) |
| 16 | 2>2 per concludere a rete |
| 17 | 2>2 per l'inserimento e la conclusione |
| 18 | 2>2 per il mantenimento del possesso |
| 19 | 2>2>2 per la conquista della palla e la ripartenza |
| 20 | 2>2 per lo sfruttamento dell'ampiezza |
| 21 | 2>2 per la difesa e la conclusione in area |
| 22 | 2>2 per la conclusione sul cross |

## Note tecniche prese dall'articolo, usate nelle animazioni

- **Passante (fig. 1).** Il pallone deve arrivare *dietro* l'ultimo difensore, e
  chi riceve deve partire da dietro la linea del pallone. Sono esattamente i due
  controlli automatici `behindLine` e `checkOffside`.
- **Taglio (fig. 4).** La corsa passa *davanti* all'ultimo difensore, non dietro:
  è la differenza con il passante, e nell'animazione si vede.
- **Marcare o coprire (fig. 7-8).** Due animazioni della stessa situazione con un
  solo comportamento cambiato: messe una accanto all'altra rendono evidente il
  costo di ciascuna scelta. Nella prima il passante arriva, nella seconda il
  difensore in copertura è già nella zona pericolosa.
- **Dai e vai (fig. 9-10).** In entrambe il difensore sul portatore non cambia
  comportamento: scappa all'indietro con il suo avversario. Cambia solo l'altro.
- **Dai e vai dietro (fig. 11).** Il portatore è spalle alla porta: l'uscita a
  prendere palla porta fuori posizione il marcatore, ed è quello il vantaggio.

Nelle scene dove la difesa arriva a coprire il passaggio, lo step è marcato
`"contested": true`: la verifica geometrica lo segnala invece di bocciarlo,
perché lì la vicinanza al difensore è il punto della figura.

## Attribuzione

L'articolo è materiale altrui. La fonte è citata in ogni scena (campo `source`,
mostrato in fondo alla pagina). Le esercitazioni di papà, quando arrivano, non
hanno questo problema e sono il motivo per cui il sito esiste.
