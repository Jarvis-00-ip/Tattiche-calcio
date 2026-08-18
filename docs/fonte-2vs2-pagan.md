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

Da lì discendono i sei sviluppi che l'articolo analizza uno per uno.

## Figure dell'articolo e stato delle animazioni

| fig. | sviluppo | contenuto | scena |
|---|---|---|---|
| 1 | **passante** | passaggio in profondità dietro l'ultimo difensore | ✅ `passante` |
| 2 | sovrapposizione | il giocatore senza palla passa dietro al portatore e attacca lo spazio | da fare |
| 3 | dai e vai | passaggio, cambio di passo, muro di prima sulla corsa | da fare |
| 4 | taglio | corsa in diagonale davanti all'ultimo difensore | da fare |
| 5-6 | dribbling | 1>1; se il secondo difensore stringe, scarico per il compagno | da fare |
| — | tiro in porta | il compagno allarga per creare spazio alla conclusione | da fare |
| 7-8 | marcare o coprire | «più marco meno copro, più copro meno marco» | da fare |
| 9-10 | difesa sul dai e vai | il difensore che marca cerca l'anticipo, quello in copertura l'intercetto | da fare |
| 11 | dai e vai indietro (sostegno) | il portatore spalle alla porta scarica e attacca lo spazio | da fare |
| 12 | difesa sulla sovrapposizione | scivolamento e scambio delle marcature | da fare |
| 13 | difesa nel dribbling | marcare all'interno per mandare l'avversario fuori | da fare |
| 14-22 | otto esercitazioni | mete, porte, possesso, ripartenza, ampiezza, cross | da fare |

## Note tecniche prese dall'articolo, utili quando si animano le figure

- **Passante (fig. 1).** Il pallone deve arrivare *dietro* l'ultimo difensore, e
  chi riceve deve partire da dietro la linea del pallone. Sono esattamente i due
  controlli automatici `behindLine` e `checkOffside`.
- **Taglio (fig. 4).** La corsa passa *davanti* all'ultimo difensore, non dietro:
  è la differenza con il passante e va vista nell'animazione.
- **Marcare o coprire (fig. 7-8).** Due animazioni della stessa situazione con
  un solo comportamento cambiato: rendono evidente il costo di ciascuna scelta.
  Vanno costruite come due scene gemelle a partire dalle stesse posizioni.
- **Dai e vai indietro (fig. 11).** Il portatore è spalle alla porta: serve
  distinguerlo visivamente dal dai e vai in avanti.

## Attribuzione

L'articolo è materiale altrui. Se una di queste animazioni finisce online, la
fonte va citata come è citata nella scena `passante` (campo `source`, mostrato in
fondo alla pagina). Le esercitazioni di papà, quando arrivano, non hanno questo
problema e sono il motivo per cui il sito esiste.
