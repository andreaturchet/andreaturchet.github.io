# Atlas of LLM Architectures — piano di architettura

Decisioni prese nell'intervista del 2026-11-19. Il sito vive in `/llm-atlas/`, è in inglese, statico (GitHub Pages), senza build.

## 1. Cosa contiene

- **44 modelli** (lista in `data/models.json`), dal Transformer 2017 ad Amazon Ergo (dic 2026). Solo architetture documentate: paper, tech report o documento ufficiale (etichetta *official doc, no paper*). Vocabolario canonico in `GLOSSARY.md` e decisioni strutturali in `docs/adr/`.
- **12 capitoli** sui meccanismi: self-attention · posizione · condivisione KV (MHA→MQA→GQA) · MLA · sliding window · MoE · SSM/attention lineare e ibridi · multi-token prediction · sparse attention · residual stream (mHC, Attention Residuals) · profondità looped · memoria compressa ed encoder-decoder.
- **Bandiere**: ⚑ *Introduced here* (meccanismo nuovo con effetto misurato nel paper) · ◐ *Made mainstream here*. Ognuna con "adopted by".
- **Scheda modello**: dati, bandiera, una riga di sintesi, spiegazione tecnica (3-5 frasi), 2-4 punti di forza, 1-3 punti deboli. Ogni affermazione ha la sua citazione, con sezione o tabella. I punti deboli possono venire dalla sezione *Limitations* oppure da lavori successivi, e in quel caso sono etichettati così.

## 2. Struttura della pagina (`index.html`)

1. **Hero** in stile OpenAI: gradiente azzurro-pervinca, titolo, collage di 4 tavole fotografiche.
2. **Intro**: colonna stretta, indice laterale sticky.
3. **Mechanisms**: griglia di 12 card nella home (`#story`); ogni card apre il suo capitolo da solo su `#/chapter/<id>` (vedi §14). Nel capitolo il testo è a sinistra, la scena sticky a destra (3D animata oppure riquadro 2D del meccanismo), con i modelli in cui compare.
4. **Gallery**: 33 carte (torre 3D renderizzata come miniatura, oppure schema 2D) con ricerca, filtri (anno, famiglia, tipo di attention, solo scoperte) e ordinamento.
5. **Detail**: pannello laterale con link diretto `#/model/<id>`. Contiene vista 3D (torre e anatomia) o diagramma 2D completo, scheda e fonti.
6. **Compare**: `#/compare/<a>/<b>`, due torri affiancate e tabella delle differenze.
7. **Sources & credits**: tutte le fonti, crediti a Raschka (fonte secondaria, nessuna sua immagine riusata).

**Interruttore 2D/3D** unico nell'intestazione, ricordato in `localStorage`. Si parte in 3D su desktop; su mobile e con `prefers-reduced-motion` si parte in 2D.

## 3. Viste

| Vista | 3D | 2D (SVG dagli stessi dati) | Dove |
|---|---|---|---|
| A · Torre | una lastra per layer, colore = mixer, asta = KV cache in scala, griglia = esperti | — (nella galleria il 2D è lo schema completo) | gallery, compare |
| B · Anatomia | un blocco esploso, mini-torre cliccabile | diagramma completo stile figura tecnica: colonna principale + riquadri dei meccanismi + richiami + elenco layer | detail |
| C · Campo | token × layer, archi di attention, cache, stato, esperti | riquadro del meccanismo (stessi template del diagramma) | story |

Prototipi validati: `_prototype/views.html` (3D) e `_prototype/diagram.html` (2D). Sono usa-e-getta, vanno spostati su un branch di prototipo e non vanno in produzione. Jekyll ignora le cartelle con `_`.

## 4. File

```
llm-atlas/
  index.html
  css/atlas.css
  js/
    main.js            boot, router (#/model, #/compare), stato 2D/3D
    data.js            carica JSON, espande i layer, valori derivati (KV/token, ecc.)
    three/stage.js     renderer condiviso, luci, init lazy (IntersectionObserver), max 3 contesti WebGL
    three/tower.js     vista A (+ miniature della gallery renderizzate una volta in <img>)
    three/anatomy.js   vista B
    three/field.js     vista C e scene dei capitoli
    two/kit.js         primitive SVG
    two/panels.js      un template per meccanismo (~18)
    two/diagram.js     compositore del diagramma completo
    ui/story.js  ui/gallery.js  ui/detail.js  ui/compare.js
  data/models.json     33 modelli (schema §5)
  data/chapters.json   12 capitoli
  img/                 tavole WebP (hero ×4, capitoli ×12)
  _research/           output grezzi dei subagenti + report di verifica (non pubblicato)
  _prototype/          prototipi (non pubblicati)
```

Three.js `0.170.0` da jsDelivr con importmap. Font: sans di sistema (stack Inter / -apple-system). Nessuna dipendenza oltre Three.js.

## 5. Schema dati (modello)

```jsonc
{
  "id": "qwen3-next", "name": "Qwen3-Next 80B-A3B", "org": "Alibaba Qwen", "date": "2025-09-09",
  "family": "hybrid",                       // dense | moe | hybrid | recurrent | looped | encdec
  "params": { "total": "80B", "active": "3B" },
  "arch": {
    "d": 2048, "vocab": 151936, "ctx": 262144, "norm": "rmsnorm", "pos": "partial-rope",
    "tied": false, "mtp": 1, "residual": "standard",
    "layers": [ { "repeat": 12, "unit": [ { "n": 3, "mix": "deltanet", "ffn": "moe" }, { "n": 1, "mix": "gated", "ffn": "moe" } ] } ],
    "mixers": { "deltanet": { "qkHeads": 16, "vHeads": 32, "headDim": 128 }, "gated": { "heads": 16, "kvHeads": 2, "headDim": 256 } },
    "ffn": { "moe": { "experts": 512, "active": 10, "shared": 1, "expertHidden": 512, "act": "swiglu" } }
  },
  "flag": { "kind": "mainstream", "what": "…", "adoptedBy": ["qwen3.5", "…"] },
  "summary": "…",
  "explanation": [ { "text": "…", "cite": "s1" } ],
  "strengths":   [ { "text": "…", "cite": "s2" } ],
  "weaknesses":  [ { "text": "…", "cite": "s3", "origin": "paper-limitations | later-work" } ],
  "sources": { "s1": { "title": "…", "url": "…", "loc": "Sec. 3.2", "quote": "verbatim", "type": "paper | tech-report | official-doc | later-work" } },
  "links": { "paper": "…", "config": "…" },
  "chapters": ["kv-sharing", "linear-hybrid", "moe"]
}
```

Tipi di mixer (= template 2D e colori 3D): `mha mqa gqa swa mla gated deltanet kda mamba2 ssm lightning mlstm dsa csa xsa …`. Tipi di FFN: `dense moe`.

## 6. Pipeline dei contenuti

1. **Ricerca**: un job `opencode run -m opencode-go/deepseek-v4.1-flash` per ogni modello e per ogni capitolo, 6 in parallelo. Ognuno scrive `_research/<id>.json` con fatti, fonti e **citazioni testuali** dal paper.
2. **Verifica automatica** (`_research/verify.py`):
   - i numeri dell'architettura vengono confrontati con il `config.json` ufficiale su Hugging Face;
   - ogni `quote` deve comparire nel testo della fonte (HTML arXiv o PDF convertito in testo), altrimenti l'affermazione viene scartata;
   - il risultato va in `_research/report.md`.
3. **Verifica mia**: controllo a mano ogni bandiera (chi l'ha introdotto per primo) e ogni numero segnalato dal report. Il testo lo controllo a campione e lo riscrivo per voce e chiarezza.
4. Unione in `data/models.json` e `data/chapters.json`.

## 7. Tavole

16 foto still life generate con Codex (`gpt-6.1-terra`), tutte nello stile di `hero-slabs` (scelto dopo una prima serie con oggetti tech retrò): parete a tinta unita con colore diverso per capitolo, pavimento di cemento, **piedistallo bianco con una scultura astratta di plexiglass colorato** che rappresenta il meccanismo, molto spazio vuoto a sinistra. I colori del plexiglass seguono la palette dei diagrammi (blu attention, viola latent, verde stato fisso, arancio esperti, oro cache). Prompt in `tmp/llm-atlas-gen/prompts-plexi/`, generazione con `run-plexi.sh`, poi conversione in WebP (≤ 200 KB l'una).

## 8. Stato al 2026-11-19

- Sito completo in `llm-atlas/`: 31 modelli, 12 capitoli, 16 tavole, viste 3D (torre, blocco, campo, 8 scene) e 2D (diagramma completo, pannelli, striscia), galleria, dettaglio, confronto, link dalla homepage (sezione Work).
- **Verifica citazioni** (`_research/verify.py`): 441 fonti nei dati; tengo solo le citazioni trovate nel testo della fonte (circa il 97% di quelle raccolte). Report in `_research/report-models.md` e `report-chapters.md`.
- **Verifica numeri** (`_research/check_config.py`): tutti i numeri dell'architettura coincidono con i `config.json` ufficiali dove esistono (`report-config.md`). Le uniche differenze attese sono i conteggi dei layer per LongCat (14 layer = 28 blocchi), Nemotron 3 Super (88 layer disegnati come 48 blocchi) e DeepSeek V4.1 (20 + 20 encoder-decoder), dichiarate nelle schede. Transformer, GPT-3 e Llama 3 non hanno un config pubblico accessibile: i numeri vengono dal paper.
- **Bandiere corrette dalla ricerca** rispetto alla lista iniziale: Jamba, MiniMax-01, DeepSeek-V3, GPT-3, Kimi K2, Nemotron 3 Super, Ouro e GLM-5.2 passano a "reso mainstream" perché esistevano lavori precedenti. LongCat-Flash-Lite passa a "reso mainstream" perché l'Engram di DeepSeek (12 gen 2026) lo precede di 17 giorni. DeepSeek V4.1-Flash passa a "reso mainstream" perché il suo report dichiara di ispirarsi a YOCO (2024).
- Rigenerare i dati: `cd _research && python3 -I verify.py models && python3 -I verify.py chapters && python3 -I merge.py`.

## 9. Fasi

1. Piano (questo file) ✔
2. Ricerca + tavole in background
3. Motore: dati → 2D (template) → 3D (A, B, C) → UI (story, gallery, detail, compare)
4. Verifica dei contenuti, unione dei dati
5. Verifica nel browser: desktop, mobile, reduced-motion, nessun errore in console
6. Link dalla homepage (sezione Work, finestra Win98). Commit e push solo su tua conferma.

## 10. Revisione del 2026-11-19 (grafica e visualizzazioni)

Campi nuovi nello schema (`_research/arch.json`):

- `normPlacement`: `pre` · `reordered` (norm sull'uscita del sub-layer, prima della somma: OLMo 2) · `post` (norm sullo stream dopo la somma: Transformer, MiniMax con DeepNorm) · `sandwich` (prima e dopo: Gemma). Diagramma 2D e blocco 3D la disegnano di conseguenza.
- `finalNorm: false` quando non c'è una norm finale separata (Transformer 2017); `normNote` per una nota nella scheda (Ouro: il paper la chiama "sandwich" ma descrive una pre-norm).
- `mixers.<k>.tag`: nome corto che distingue due mixer dello stesso tipo nel layout (CSA / HCA, DSA / DSA·reuse, XSA·local / XSA·global).

Regole delle viste 3D:

- Le aste della cache KV sono in scala lineare e uguale per tutti i modelli (`kvLen` in `data.js`: 1 unità = 8 KiB), senza tetto.
- `Stage.fit()` inquadra il box esatto e poi arretra finché tutte le etichette HTML stanno nel riquadro. I bounds si prendono una volta sola in `show()`; una scena animata può dichiararli con `bounds`.
- `Stage.dispose()` rilascia subito il contesto WebGL (`forceContextLoss`), altrimenti dopo ~16 schede aperte il browser spegne lo stage più vecchio.

## 11. Controllo finale del 2026-11-19 (testi e figure)

Testi (31 schede e 12 capitoli riletti contro le citazioni e le fonti in cache):

- Corretti: Kimi K2 (384 esperti sono 1,5× i 256 di DeepSeek-V3, non il triplo; guadagno 0,5–1,2% dal raddoppio delle teste), DeepSeek-V2 (cache MLA pari a GQA con 2,25 gruppi, non "un quarto" di MHA), Jamba (bandiera: 4 GB di cache KV a 256K), Qwen3.8 (nessun QK-clip / SwiGLU-clip, non "loss clipping"), Marin (XSA: niente "dimezza"), Kimi K3 (ultimo blocco di attention residuals parziale), DeepSeek V4.1, LLaMA, Mistral 7B, Mamba, OLMo 2, MiniMax, Qwen3, Qwen3-Next, Nemotron 3 Super (120.6B), Gemma 4 (chiavi e valori unificati, p-RoPE).
- I testi delle schede si modificano in `_research/verified/models/<id>.json` (e in copia in `_research/models/`), poi `python3 -I merge.py`. Rilanciare `verify.py` riscrive `verified/` a partire dai file grezzi: va fatto solo se i due sono allineati.

Figure:

- Diagramma 2D: i richiami a sinistra vanno a capo da soli (`wrapCall`, 22 caratteri) e non entrano più nel riquadro; nei modelli encoder-decoder il decoder è 20 px più a destra; il ramo "Shortcut MoE" sta nel margine tra cornice e blocchi; nei modelli looped il conteggio è su tre righe (`48×` · layers · `× 4 passes`) e la linea guida del pannello parte da lì; la pillola "cached" dei pannelli CSA sta a destra della freccia dell'indexer.
- 3D: nel confronto le due torri si allontanano finché le etichette non si toccano più; l'etichetta MTP sta sopra il modulo (classe `.lab3.above`; `.t` è già usata dagli SVG).
- Verifica nel browser: script che misura i bounding box di tutti i testi dei 31 diagrammi (fuori viewBox, sovrapposti, oltre il proprio riquadro) e delle etichette `.lab3` nelle tre viste 3D di ogni modello. Esito finale: nessuna segnalazione.

### Secondo passaggio (2026-11-20): correttezza delle spiegazioni

- Spiegazioni tecniche delle 31 schede, tooltip 2D/3D e paragrafi dei capitoli ricontrollati sulle fonti. Dove la cache non bastava, il materiale è stato aperto nel browser: `modeling_ouro.py` (quattro RMSNorm per blocco, quindi "sandwich" è giusto anche se il paper descrive una pre-norm), `config.json` di Gemma 4 E2B (per-layer embeddings da 256) e di LongCat-Flash-Lite (4 ordini × 4 sotto-tabelle, cioè 12 tabelle n-gram con ordini 2–4; zero-expert di tipo identity).
- Layout dei layer confrontato voce per voce con i `config.json` ufficiali per i 13 modelli che lo dichiarano (DeepSeek V4 e V4.1, GLM-5.2, Kimi K3, Kimi Linear, Nemotron 3 Super, Jamba, MiniMax, Gemma 3 e 4, gpt-oss, Qwen3.8, Marin): tutti coincidono. `check_config.py` non copre questi campi (ordine dei layer, top-k, rapporti di compressione).
- Unica modifica: tolta dal sommario di DeepSeek-V3 la frase "it set the open-weight efficiency bar", che non ha una fonte.

## 12. Passaggio didattico di Gemini e revisione (2026-11-20 / 21)

Gemini ha aggiunto gli aiuti allo studio (20 nov) e una mappa lineage (21 nov). La revisione del 21 nov ne ha tenuto i contenuti utili e ha rifatto testi e aspetto.

Contenuti:

- Capitoli: campi `idea`, `pitfall`, `tag` in `_research/chapters-meta.json`, oltre a corpo, passi, domanda/risposta, guida ed evidenza. I testi dei capitoli si modificano lì, poi `python3 -I merge.py` (`verified/chapters/` non è più letto). Dopo ogni rigenerazione va aggiornato il `?v=` delle due `fetch` in `js/data.js`.
- Testi riportati al tono delle schede e dentro le fonti citate: niente esclamativi, maiuscole enfatiche, iperboli o affermazioni empiriche senza fonte. Corretti in particolare cap. 6 (Qwen3-235B: 128 esperti, nessuno condiviso; GShard: 37.5B → 600B per 3.6× di calcolo) e cap. 11 (i FLOP del modello recurrent-depth valgono per il pretraining).
- `tag` di ogni capitolo = il limite a cui risponde, con gli stessi nomi della sezione "What the mechanisms are for": Attention cost, Cache size, Weights versus work, Order and signal flow.

Aspetto (regola: le parti aggiunte parlano la lingua dell'articolo, cioè colonna di testo, filetti sottili, titoli in peso 500, frasi in minuscolo; niente schede con ombra, etichette in maiuscolo spaziato, chip decorativi, frecce nei titoli):

- "What the mechanisms are for" (`index.html`, `.map-sec`): elenco di definizioni nella colonna dell'articolo, più una tabella di confronto apribile. È HTML scritto a mano: va aggiornato insieme ai capitoli.
- Capitoli (`js/ui/story.js`): riga meta "4 of 12 · Cache size", `idea` come attacco in corpo 20, poi "Step by step", "Easy to get wrong", "Check your understanding", "What the study found" come semplici titoli e paragrafi.
- Lineage (`js/ui/lineage.js`): figura "What each model passed on". Righe = famiglie (le stesse del filtro della galleria), colonne = anni, una linea per ogni `flag.adoptedBy`. Solo etichette e linee sottili, disposte misurando il testo e disegnate 1:1 (a 1180px entra senza scorrere; sotto scorre in orizzontale). Il modello sotto il puntatore prende il blocco blu del collage dell'hero. Tolti i preset e gli archi "heritage", che erano un elenco scritto a mano senza fonte.
- Filtri della galleria (`js/ui/gallery.js`): una sola frase in corpo grande ("Models from every family with any attention, released in any year. Show all of them, newest first."). Le parole fisse sono in grigio, le scelte in nero sottolineate; ogni scelta è un `<select>` nativo invisibile steso sopra il testo, quindi menu, tastiera e selettori del telefono sono quelli del browser. Una scelta diversa dal default prende il blocco blu dell'hero. Sotto, una riga con ricerca, conteggio e "Clear filters".
- Ritocchi del 22 nov: tolte dall'hero la riga data e la barra "12 mechanisms · 2017–2026"; "Compare two models" sceglie i due modelli dentro una frase come i filtri (`.pick`, con `pickFallback` in `js/ui/common.js`); card della galleria senza cornice (miniatura con angoli da 12px, nome sottolineato al passaggio, niente testo alternativo mentre la miniatura 3D è in attesa); schede della vista nella scheda modello come voci di testo.
- Fonti (`renderSources` in `js/main.js`): un documento compare una volta sola anche se citato con due indirizzi (chiave = id arXiv, percorso del file o titolo); i titoli grezzi si correggono in `_research/titles.json`, poi `merge.py`.
- Etichette: l'unico pill rimasto è l'interruttore 2D/3D, che ora è uno solo: quello della barra in alto. La testata della scheda modello non lo ripete più, e la barra resta attiva a scheda aperta (i suoi link la chiudono).
- Approfondimenti (22 nov) nei capitoli 7, 9, 10 e 12: due campi facoltativi in `chapters-meta.json`. `example` = `{ text: [paragrafi], cite }`, mostrato come "With numbers" sotto i passi; `deeper` = `[{ text, cite }]`, dentro il blocco apribile "Going deeper". Le nuove fonti hanno id `d1…` e ogni citazione è stata cercata nel testo in cache della fonte con la stessa normalizzazione di `verify.py`; i conti degli esempi sono ricalcolati nello script. Gli altri otto capitoli non hanno questi campi. Tipo di attention, bandiera e link ai modelli sono testo semplice con un puntino colorato (`.key`, `.flag`); niente glifi ⚑ ◐. Nella scheda il riquadro arancione della scoperta è un blocco tra due filetti e i titoli di sezione sono in minuscolo.
- Scheda modello: elenco "Explained in" con i capitoli collegati (`chaptersForModel` in `js/data.js`), prima delle fonti; testo "KV cache / token" unico per scheda e confronto (`kvPerTokenText`).

Verifica del 21 nov: console pulita; nessun testo fuori riquadro o sovrapposto nei 31 diagrammi 2D e nelle 12 figure; nessuna sovrapposizione tra le etichette della lineage a 1440px; nessuno scorrimento orizzontale di pagina a 375px. Non ricontrollate una per una le viste 3D.

## 13. Inkling 2 Mini e GLM-5.4 (2026-11-24)

Aggiunti i due modelli looped usciti il 20 e il 23 novembre (33 modelli in tutto). Entrambi ripetono solo i layer centrali, quindi il campo `loop` è stato esteso.

- `arch.loop`: `passes`, più `start` e `end` (indici da zero, `end` escluso, come nei config) quando si ripete solo un intervallo; senza intervallo si ripete tutto lo stack (Ouro). `kvWindow` quando i passaggi successivi al primo tengono in cache solo una finestra (GLM-5.4: 128 token). `loopSpan(m)` in `js/data.js` dà intervallo, passaggi e applicazioni totali; ogni layer espanso ha `visits`.
- Cache KV: un passaggio che tiene la propria cache conta per intero (Ouro, Inkling 2 Mini); con `kvWindow` il costo per token è quello di un passaggio e `cacheAt` aggiunge la finestra.
- Viste: nella torre 3D il tubo di ritorno e il percorso del token coprono solo l'intervallo ripetuto; nel diagramma 2D il conteggio è su quattro righe (`24×` · layers · `7–18 run` · `3 times`) e il pannello "Looped depth" disegna prima, dentro e dopo il loop; la striscia disegna l'arco solo sui layer ripetuti.
- Famiglia: `looped` per entrambi, anche se sono MoE. È la stessa regola già usata per Kimi K3 (`hybrid`) e DeepSeek V4.1-Flash (`encdec`): vale il tratto strutturale più distintivo.
- Inkling 2 Mini: numeri dal `config.json` ufficiale (`check_config.py`: 15 campi coincidono, compresi intervallo del loop, posizioni delle finestre e gruppi dei residual; il `loop_config` annidato viene appiattito con prefisso `loop_`). Posizione della norm, embedding non legati e cache per passaggio letti in `modeling_inkling2_loop.py` di Transformers. Nessun paper: fonti = post di Thinking Machines, model card, blog di Hugging Face.
- GLM-5.4: esiste solo il post di Z.ai con una figura. Intervalli dei layer (1–26, 27–54 × 2, 55–78), gate e finestra da 128 token vengono dalla figura; larghezza, teste, esperti, vocabolario e contesto sono quelli della base GLM-5 nella scheda GLM-5.2, e la scheda lo dichiara. Da ricontrollare quando escono pesi e config. GLM-5.2 ora ha GLM-5.4 in `adoptedBy`.
- Il post di Z.ai è renderizzato in JavaScript e `verify.py` non lo scarica: il testo della pagina, letto dal browser, è stato salvato a mano in `_research/cache/5094532b4e2e63d2.txt` (chiave = sha1 dell'URL). Il job di ricerca ha letto quel file.
- Testi corretti a mano dopo la ricerca: Inkling 2 Mini (il modello looped è costato di più in training, non di meno) e tre frasi di GLM-5.4. Capitolo 11: due paragrafi nuovi, evidenze e passi aggiornati, fonti `s7`–`s15` controllate con `verify.check`.
- Verifica nel browser: console pulita; nessun testo fuori riquadro o sovrapposto nei 33 diagrammi 2D; etichette 3D dei due modelli dentro lo stage nelle tre viste; nessuno scorrimento orizzontale a 375px.

## 14. Capitoli come pagine separate (2026-11-24)

La home non contiene più i 12 capitoli in sequenza. Al loro posto c'è la sezione "The mechanisms" con 12 card; ogni capitolo si apre da solo.

- Card (`.card.ch-card` in `#story .grid`): la card della galleria (senza cornice, miniatura con angoli da 12px, titolo sottolineato al passaggio) con la tavola fotografica del capitolo, la riga "11 of 12 · Weights versus work", il titolo e la didascalia della tavola.
- Rotta `#/chapter/<id>` (`route` in `js/main.js`): `html[data-view="chapter"]` nasconde le sezioni della home e mostra `#chapter-view`, che contiene un solo `<article class="chapter">`. `renderStory` in `js/ui/story.js` costruisce l'articolo alla prima apertura e restituisce `open(id, fromHash)` e `close()`. Lo stage WebGL resta uno solo e si sposta nel capitolo aperto.
- In alto "All mechanisms" (torna a `#story`); in fondo precedente, "All mechanisms" e successivo. Il titolo della scheda del browser prende il nome del capitolo.
- Ritorno: tornando all'indirizzo da cui si era partiti la pagina riprende la posizione di scorrimento di prima; con un link di sezione (`#gallery`, `#story`…) si va a quella sezione.
- Scheda modello: si apre sopra il capitolo e alla chiusura torna a `#/chapter/<id>`; l'elenco "Explained in" punta a `#/chapter/<id>`.
- I vecchi indirizzi `#ch-<id>` vengono riscritti in `#/chapter/<id>`. Aggiornati i 24 link nella sezione "What the mechanisms are for", nella tabella e nell'indice laterale.
- Verifica nel browser: apertura da card, precedente/successivo, avanti e indietro del browser, scheda modello dal capitolo, cambio 2D/3D nel capitolo, link vecchi, 375px senza scorrimento orizzontale, console pulita.

## 15. Spiegazioni lunghe in parole semplici (2026-11-25, pilota sul capitolo 11)

Richiesta: spiegazioni più approfondite, che facciano capire di cosa si parla senza troppa matematica, sul modello di https://www.k-a.in/loop-transformer.html; il codice, se c'è, in una sezione a comparsa.

- Nuovo campo opzionale `explain` in `_research/chapters-meta.json`: `[{h, paras: [{text, cite}]}]`. Quando c'è, `js/ui/story.js` lo mostra nella colonna di testo al posto di `body`, come sezioni con titolo (`.ch-text h3`). La figura resta fissa a destra mentre si legge.
- Nuovo campo opzionale `code`: `{summary, intro, lang, text, note: {text, cite}, link: {label, url}}`, mostrato sotto "Step by step" dentro `<details class="ch-more ch-code">`. I commenti stanno su righe proprie (massimo 45 caratteri per riga) così il blocco entra nella colonna senza scorrere.
- `evidence` è ora opzionale: nel capitolo 11 `body` ed `evidence` sono confluiti nelle sezioni e sono stati tolti dal JSON.
- Capitolo 11: 7 sezioni, circa 1.450 parole (profondità come numero di passi, stessi layer ripercorsi, perché solo il centro, cosa passa da un giro all'altro, cosa si guadagna, cosa costa, cosa resta aperto). `idea` e `steps` riscritti senza formule. 24 nuove fonti `s16`–`s39`, tutte verificate con `verify.check` sulla cache; 36 fonti in totale, nessuna inutilizzata.
- Il codice è uno schizzo scritto per l'atlante, non copiato dalla pagina di riferimento. Provato con layer finti: 48 applicazioni su 24 layer distinti. Semplifica il modello vero (un solo gate all'ingresso del loop); la nota sotto il codice lo dice e rimanda all'implementazione in transformers.
- Estensione agli altri 11 capitoli (2026-11-25, dopo l'ok dell'utente): stesso formato per tutti, 6 o 7 sezioni e fra 925 e 1.250 parole per capitolo, circa 13.100 parole in tutto. Ogni capitolo ha `explain`, `idea` e `steps` riscritti senza formule e uno schizzo `code` in Python puro (niente numpy). `body` ed `evidence` sono confluiti nelle sezioni e sono stati tolti da tutti i capitoli; `example` e `deeper` dei capitoli 7, 9, 10 e 12 restano com'erano. Le nuove fonti hanno chiavi `e1`, `e2`…; tutte le citazioni vengono da testi già in cache e sono state verificate con `verify.check`.
- Scritti da quattro copie del modello principale in parallelo (non da opencode), ciascuna su 2 o 3 capitoli, come file di patch; applicati con un controllo comune (citazioni trovate, chiavi citate esistenti, niente lineette lunghe o punti esclamativi, righe di codice entro 45 caratteri, codice compilabile). Ogni schizzo ha un test che lo esegue con parti finte e verifica una proprietà del meccanismo (per esempio: 8 esperti su 256 eseguiti, cache della finestra sempre di 4 voci, 48 applicazioni su 24 layer). I test sono stati eseguiti ma non sono salvati nel repository.
- Numeri sui modelli ricontrollati su `arch.json` (esperti, teste, finestre). Verifica nel browser dei 12 capitoli: sezioni, note che puntano a una fonte esistente, codice dentro la colonna, 375px senza scorrimento orizzontale, console pulita.
- Lasciato fuori perché non sostenuto da una fonte: la divisione 64/4 delle teste di Qwen3-235B, il milione di token di Mamba (il passaggio parla di DNA), il degrado di Gemma 3 oltre 128K (il paper lo lega a RoPE). La citazione diretta del paper Attention Residuals è caduta dal capitolo 10: la pagina HTML di arXiv è vuota e la chiave `attnres` non aveva un passaggio.
- Scena 3D del capitolo 11 rifatta sul loop parziale (`loopScene(m)` in `js/three/scenes.js`, ora riceve il modello e usa `loopSpan`): con Inkling 2 Mini mostra 2 lastre per i layer 1–6, 4 per i layer 7–18 e 2 per i layer 19–24 (una lastra = tre layer), il cavo chiuso solo attorno alle lastre centrali, un anello per il gate all'ingresso del loop e tre etichette su due righe ("layers 7–18 / pass 1 of 3"). Il token entra dal basso, fa tre giri e esce dall'alto. Le etichette lunghe su una riga facevano arretrare la camera (`Stage.fit` allontana finché le etichette non entrano): per questo sono su due righe. Con un modello che ripete tutto lo stack la funzione disegna solo le lastre centrali, senza anello. Anche la figura 2D del capitolo usa ora Inkling 2 Mini; `stageNote` e `guide` riscritti.
- Il paragrafo iniziale (`.ch-idea`) è ora un elemento della griglia a sé: su schermo stretto l'ordine è paragrafo iniziale, figura, testo lungo, studio. Prima la figura arrivava dopo tutto il testo, cioè dopo 1.000 parole e più.
- Resta: nel capitolo 1 l'esempio del testo ("The cat slept") non è la frase della scena 3D ("The cat sat on the mat").

## 16. Revisione della UI dei capitoli (2026-11-25)

Analisi fatta con la guida `frontend-design` letta dal disco (la skill non è installata nella sessione), su 1440px e 375px. Sette punti, tutti applicati su richiesta dell'utente, più un difetto trovato durante il lavoro.

- Note numerate per documento (`docCiter` in `js/ui/common.js`, usato solo dai capitoli): un numero per paper, in ordine di prima citazione, e dentro un paragrafo i numeri sono ordinati. Prima c'era un numero per passaggio e si arrivava a nove note di fila; ora 142 paragrafi hanno una nota, 36 due, 6 tre e 5 fra quattro e sei (il massimo, sei, è il paragrafo che confronta sei modelli). Il tooltip della nota mostra i passaggi citati in quel punto (`data-q` = `posizione<TAB>citazione`, uno per riga; `citeTip` in `initTip`). Area di tocco delle note portata a circa 11×29px.
- Elenco delle fonti raggruppato: ogni documento una volta, con sotto i passaggi (posizione e citazione). Il passaggio a cui porta la nota cliccata viene messo in evidenza (`.hit`). Le schede dei modelli usano ancora `citer`, un numero per passaggio.
- Difetto corretto: nei capitoli il clic su una nota cambiava l'indirizzo in `#src-…`, che il router leggeva come uscita dal capitolo e riportava alla home. C'era dal passaggio ai capitoli come pagine separate (§14). Ora il clic non tocca l'indirizzo: apre l'elenco, scorre al passaggio e sposta il fuoco.
- Indice del capitolo (`nav.ch-toc`) in cima alla colonna di testo: le sezioni, poi "Step by step" e "Check your understanding". Elenco numerato fra due filetti, senza etichetta sopra. I link non cambiano l'indirizzo; il fuoco va al titolo raggiunto (`h3[data-sec]`, `tabindex="-1"`).
- Animazione a riposo: `rest()` in `js/ui/story.js` mette in pausa la scena 3D quando il titolo della seconda sezione supera il 40% dell'altezza della finestra e la riavvia tornando su. Dopo un clic sul pulsante la scelta resta al lettore per quel capitolo (`data-manual`). Con `prefers-reduced-motion` non fa nulla.
- Misure del testo nella pagina del capitolo ridotte a una scala: 46 titolo, 22 titoli di sezione e di studio (peso 500), 20 paragrafo iniziale, 17 testo (anche passi e parte di studio, ora in nero), 15 didascalie, indice e controlli, 13.5 righe di servizio e fonti, 13 codice, 11 note.
- Testo sopra le card in home: "Each explains its mechanism in plain words, with a figure, a short piece of code and a question to try."
- Scena del loop: lastre dei layer percorsi una volta più scure (`tint` .64 al posto di .72; quelle del loop .38).
- Lasciati come sono, perché già scelti e approvati: il carattere monospazio delle etichette 3D e i punti mediani nelle righe "6 of 12 · Weights versus work".

## 17. Undici modelli aggiunti da Astra e revisione (2026-12-01 / 02)

- Astra (GPT-6.2 Astra in Codex) ha aggiunto Amazon Ergo e poi Gemma 4 E2B, LFM2.5 1.2B Base, Dory1.0 4B, ZAYA1-8B, Llama 4 Maverick, Olala v1.0 Mini 7A1B, Mistral Large 4, Olmicro 2.7B, Hy4 e MiMo-V2.6-Flash-RL (44 modelli). Le strutture in `arch.json` corrispondono ai config.json ufficiali; il codice delle viste ha nuove forme (passi del mixer, drafter, PLE, attenzione a blocchi, residuo GeoNorm/nGPT/iHC).
- Ergo era entrato a mano in `data/models.json` e poi in `_research/curated/`, che `merge.py` aggiungeva senza `verify.py`; ogni fonte aveva una sola citazione riusata per affermazioni diverse. Ora Ergo segue la pipeline normale (`arch.json` + `models/amazon-ergo.json`) e il ramo `curated` è stato tolto da `merge.py`.
- Le undici schede sono state completate a 4–5 spiegazioni, 2–3 punti di forza e 1–3 debolezze, con citazioni letterali (non solo la tolleranza a finestre di `verify.check`) da schede dei modelli, report tecnici, documentazione e codice di Transformers. Gli undici modelli sono ora in `models.tsv`; le fonti sono nella cache.
- Correzioni di contenuto: gli esperti di Olala usano ReLU al quadrato (non SwiGLU) e lo shared expert è largo 1.536; MiMo ha tre layer MTP di pre-training oltre al drafter DFlash separato (`mtp: 3`); DSpark (Mistral) e DFly2 (Hy4) sono drafter forniti con i pesi, non moduli MTP; nuovo campo `drafterMTP` per i drafter che la fonte chiama MTP.
- UI: un drafter separato non collega più la scheda al capitolo MTP; con MTP e drafter insieme, in 2D il drafter scende di una riga; in 3D il drafter è più in alto e non copre "N blocks"; etichette dei mixer di Gemma (Local / Global / … · shared KV) e di Mistral (RoPE / NoPE · new index …); la galleria cita la data di rilascio più recente.
- Lo schema di Ergo che Astra aveva copiato nel sito (`img/amazon-ergo-architecture.jpg`) veniva da X, autore sconosciuto: tolti il file e il link. Quello che mostrava e che le fonti confermano è ora nella figura generata: barretta RMSNorm sull'uscita di ogni esperto (`ffn.moe.expertNorm`), "Sigmoid router" con bias di bilanciamento e scala √8 (`routerBias`, `routedScale`), pannello "Learned residual blend" per `residual: 'learned blend'` (g = σ(s) per dimensione, g × b + √(1 − g²) × h) e stream in FP32 (`residualFP32`). L'etichetta "Sigmoid router" vale per tutti i modelli con `router: 'sigmoid'`.
