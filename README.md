# Expo Booth Planner

Strumento web per pianificare in scala gli stand di una fiera all'aperto e verificare le distanze minime tra stand.
Funziona interamente nel browser: nessun server, nessun account, i dati restano sul tuo computer.

## Funzioni principali

- Planimetria di sfondo (PNG, JPG, WebP, SVG) con calibrazione della scala: distanze note multipunto, scala di stampa 1:N o dimensione reale.
- Stand rettangolari con misure, rotazione, codice, espositore, colore e blocco.
- Verifica in tempo reale della distanza minima tra i perimetri reali degli stand, anche ruotati.
- Segnalazione degli stand che escono, anche solo in parte, dai bordi della planimetria.
- «Distanzia da un altro stand»: posiziona uno stand a una distanza esatta, bordo-bordo, da un altro, lasciandolo scorrere attorno e ruotare finché non si conferma.
- Operazioni di gruppo: allineamento, rinumerazione, colore, blocco, duplicazione in serie.
- Pannello a schede: proprietà della selezione, verifica (con il numero di problemi sempre visibile) ed elenco degli stand.
- Ricerca e filtri, mini-mappa, righello, rotazione della vista.
- Avviso per le modifiche non salvate: pallino su «Salva progetto» e conferma alla chiusura della pagina.
- Salvataggio/apertura del progetto in JSON, esportazione CSV, stampa / PDF.
- Esportazione della mappa in JPEG (predefinito) o PNG, «pulita» (planimetria, stand e codici, barra di scala), intera o della vista attuale.
- Copia di emergenza automatica nel browser (IndexedDB).

Premi `?` nell'applicazione per la guida rapida e le scorciatoie da tastiera.

## Uso

- **Online**: aprire la pagina GitHub Pages del repository, ad es. `https://ynging.github.io/expo-booth-planner/`.
- **Offline**: scaricare il repository e aprire `index.html` con un browser recente (Chrome, Edge, Firefox, Safari).

Il file JSON salvato con «Salva progetto» è il salvataggio principale; la copia locale nel browser serve solo
come recupero d'emergenza.

## Pubblicazione su GitHub Pages

Il sito è statico e non richiede build. Una sola volta:

1. Su GitHub: **Settings → Pages**.
2. In **Build and deployment → Source** scegliere **Deploy from a branch**.
3. Selezionare il branch **main** e la cartella **/ (root)**, poi **Save**.

Dopo circa un minuto il sito è disponibile all'indirizzo mostrato nella stessa pagina. Ogni push su `main`
aggiorna automaticamente la pubblicazione.

## Struttura

```
index.html      struttura della pagina e dialoghi
css/style.css   stile
js/app.js       logica dell'applicazione (JavaScript senza dipendenze)
.nojekyll       pubblica i file così come sono, senza elaborazione Jekyll
```

## Avvertenza

Il controllo riguarda solo le distanze tra stand: non certifica la sicurezza dell'allestimento e non considera
alberi, percorsi, tiranti o altri ingombri.
