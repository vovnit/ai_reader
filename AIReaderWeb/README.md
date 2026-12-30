# AIReader for the web

[AIReader](../README.md) in a browser: an e-book reader for reading in a
language you are still learning. Click a word and it is looked up in an
offline dictionary, and a model turns those entries into a short
explanation of what the word means *in that sentence*.

It is a progressive web app. Opened once, it works offline — the library,
the reader, the dictionaries; only the model, sync and the first photo in a
language need the network, and without the model a clicked word shows what
the dictionaries say — and
it can be installed from the browser's menu as an app of its own, which then
opens books from the system's file manager (Chrome and Edge).

It does what the [Linux](../AIReaderQt/README.md) and [Kindle](../AIReaderKindle/README.md)
apps do, and syncs with them and the iOS app through the same WebDAV folder.

## Screens

- **Library** — the shelf, each group under its name. *Add…* picks books,
  or drop them on the window: EPUB, and PDF, FB2 (also zipped, `.fb2.zip`,
  `.fbz`), plain text and HTML, each made into an EPUB as it is added, the
  same way the other apps make one. *Group…* puts a book in a group (books
  in one are searched together); *Remove* takes it off this device, or out of
  the sync folder too. Books in the sync folder that are not here are listed
  below the shelf, with *Download*. *Photo* is for a book on paper.
- **Photo** — a printed page photographed with a finger just under a word:
  the text is read in the browser by Tesseract.js, the finger found by its
  colour and shape (as the iOS app finds one when Vision sees no hand), and
  the word explained as a clicked one is, with *Next photo* beside it. With
  no finger, the photo is shown with the text read laid over its print, to
  click a word where it is printed. On a phone *Take
  photo* opens the camera, whose flash the phone decides, and *Choose photo*
  the gallery; elsewhere both pick a picture. A page is
  read in the language the last one was in — at first, the language of the
  book read last — and again in its own when its text says otherwise. The
  first photo in a language fetches that language's model from jsDelivr, 1
  to 3 MB, which the browser keeps. The photo is not kept or sent anywhere;
  the model gets only the word and its sentence.
- **Reader** — click a word to look it up, blank space to turn the page; the
  arrow keys, Page Up/Down, Space, the wheel and a swipe turn pages too,
  Ctrl+F (⌘F) searches. *Menu* holds contents, the book's lookups, search,
  X-ray, a conversation about the page, display, the book's offline glossary
  (see the [main README](../README.md#dictionaries)), close — and, for a
  book made from a PDF in this browser, *PDF pages*: the PDF's pages as
  printed, drawn by PDF.js, where a click on a word looks it up in its
  sentence and marks it on the page; the buttons, the arrow keys and a swipe
  turn them, and the − and + buttons, the + and − keys, a pinch or Ctrl and
  the wheel zoom them. *Words* marks every word a click there looks up. The PDF stays in this browser and is not synced. Escape — or the
  browser's Back, or a phone's back gesture — closes the top screen.
- **Lookup** — the meaning in this sentence, the dictionary form, the word
  and the sentence spoken by the system's voices, and the way on to the
  dictionary's own entry, to what the book says about the word (X-ray), and
  to a conversation about it. On a wide window it opens beside the page with
  the word marked; on a phone it covers it.
- **Words** — every word looked up, the practice game, and export for Anki.
- **Settings** — the endpoint and model (OpenAI-compatible, or Anthropic's),
  web search, and WebDAV sync; **Dictionaries** adds packs, word lists, Lingvo DSL, StarDict
  and XDXF, and removes any of them. Removing the bundled one only takes it
  off the list, since the app keeps its file; *Restore built-in dictionary*
  lists it again.

## Running it

There is no build step: the folder is the app, plain HTML, CSS and
JavaScript modules. Its two dependencies, Tesseract.js for reading photos
and PDF.js for drawing a PDF book's pages, are kept in `vendor/tesseract`
and `vendor/pdfjs` as their packages ship them.

```sh
./build.sh serve
```

serves it at <http://localhost:8080>. Open
<http://localhost:8080/?aiEndpoint=mock://ai&aiModel=mock-medium> to answer
lookups from the mock instead of a paid model; `aiEndpoint`, `aiModel`,
`syncURL` and `syncUsername` in the address win over the saved settings for
that visit, without replacing them. A service worker and installing need a
secure origin: `localhost`, or HTTPS anywhere else.

`./build.sh dist` packs `dist/AIReader-web.zip` — the folder with the
bundled dictionary in it (here it is a link to the iOS app's copy) — to
unpack on any static web server: GitHub Pages, Netlify, a NAS, a folder
served by nginx.

## Preparing a book

`./build.sh prepare book.epub --agents 8` explains every word of a book in its
place and packs the explanations into a copy of the EPUB, which every app reads;
the [main README](../README.md#preparing-a-whole-book) says what it does and
costs. `tools/prepare.mjs` is the command and `tools/prepare/` its parts:
`Passages` cuts the book, `Agents` shares it out, `Explain` and `Prompt` ask,
`Numbering` notices an answer given to the wrong words, `Progress` keeps the
answers, `Dictionary` links them to its entries, `Pack` writes the file.
With `--decide`, `Notes` gathers what is known about a passage first: `Lexicon`
looks words and expressions up, `Sources` finds what the dictionaries lack, and
`Decisions` asks the model that picks between them.
`ByHand` hands passages to agents that are a model themselves, for the
[skill](../Skill/README.md). It lives here because it reads the book with this
app's own loader, so its chapters and paragraphs are the ones the apps show.

## Hosting on Cloudflare

`wrangler.jsonc` describes a Worker that serves the files `./build.sh site`
gathers into `dist/site` (the real dictionary in place of the link), and runs
`relay.js` for servers that do not answer pages (below). Static assets are
served free; the dictionary, 17 MB, is under the 25 MiB limit per file.
Cloudflare builds it from the repository on every push:

1. Commit and push `AIReaderWeb/` to GitHub.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Workers →
   Import a repository**, connect GitHub, pick the repository.
3. Set:
   - **Project name:** `aireader` — it must match `name` in `wrangler.jsonc`.
   - **Root directory:** `AIReaderWeb`
   - **Build command:** `sh build.sh site`
   - **Deploy command:** leave `npx wrangler deploy`.
4. **Deploy.** The app is at `https://aireader.<your-subdomain>.workers.dev`;
   a domain of your own goes under the Worker's **Settings → Domains &
   Routes**. Each push to the production branch deploys again.
5. For a WebDAV server that does not answer pages, such as Nextcloud: under
   the Worker's **Settings → Variables and Secrets → Add** (not the build's
   variables, which the running Worker never sees), a variable named
   `RELAY_HOSTS` holding the server's host name alone — `cloud.example.com`,
   no `https://` or path; several a comma apart. It stays out of the
   repository, and `keep_vars` in `wrangler.jsonc` keeps it across deploys.
   `https://<your site>/relay?host=cloud.example.com` answers 204 once it is
   relayed.

By hand instead: `sh build.sh site && npx wrangler deploy` from this folder,
after `npx wrangler login`.

The hosted app is a new address, so its library starts empty; sync brings it
over.

## Talking to services from a page

A page reaches a service only when the service answers requests from other
origins (CORS). Mistral, OpenAI and OpenRouter do, and so does Anthropic, which
the app tells that the key is the reader's own. A local model server needs
telling: Ollama with `OLLAMA_ORIGINS`, LM Studio with its CORS switch.

Most WebDAV servers do not answer pages — Nextcloud and hosted services
among them — and neither does Monid, which brokers the web search. Hosted on
Cloudflare, the app sends the requests for every host named in `RELAY_HOSTS`,
and for Monid without its being named, through its own site instead:
`relay.js` makes them there and hands back the answers, so the page only ever
talks to itself. It carries the password and
the WebDAV headers over and nothing else, and reaches no host that is not
listed. The server must be reachable from the internet, not only from home.
Served elsewhere, a server must allow the page's origin itself:
`rclone serve webdav --allow-origin https://your.host`, or the CORS settings
of Apache or nginx in front of it (allow `Authorization`, `Depth` and
`Content-Type`, and the methods `PROPFIND`, `MKCOL`, `PUT`, `GET`). Monid
cannot be told to allow a page, so served anywhere but Cloudflare,
`search_web` fails in the browser — the model is told and answers without it.

For Nextcloud the WebDAV folder is
`https://cloud.example.com/remote.php/dav/files/<user name>/<folder>`, and an
app password (**Personal settings → Security**) is better kept here than the
account's own.

## What is stored where

Everything stays in this browser, for this site:

| | |
| --- | --- |
| Books (their EPUBs and covers), groups, lookups and practice, deleted lookups, the names of the books in the sync folder as last listed, what the last sync knew of each file of records there, added dictionaries | IndexedDB, `aireader` (`src/Services/Schema.js`) |
| Endpoint, model, tokens, sync folder, user name and password, reading style, what each model was found to need of a request | `localStorage` — not encrypted; a WebDAV account used only for AIReader is the sensible choice |
| The app and the bundled dictionary, for offline use | The service worker's cache |

The browser is asked to keep the library when space runs short once a book
is added. Another browser, or another site serving the app, has a library
of its own; sync brings them together.

## Layout

The same five layers as the other apps, each depending only on those
below: `Support` → `Domain` → `Services` → `Features` → `App`. Only
`Features/**/*View.js`, `Features/Common` and `App/main.js` touch the page;
everything below runs under Node, which is how it is checked.

| Folder | What lives there |
| --- | --- |
| `src/Support` | A tolerant XML scanner, ZIP reading and inflating through the browser's own `DecompressionStream`, text files in any encoding, a read-only SQLite reader, and IndexedDB with promises. |
| `src/Domain` | Books (package, navigation, chapter text, language, reading place, book key, file names, and reading PDF, FB2, plain text and HTML into chapters), the AI prompts and the mock, the dictionary shape and formats, search, cards, reading style and word boundaries, and the sync document with the files it is kept in. |
| `src/Services` | The stores over IndexedDB, settings, the dictionaries, the EPUB loader, the importer that makes other formats into EPUBs, the corpus, the chat API and the tool-calling loop, web search, speech, WebDAV and sync. |
| `src/Features` | One folder per screen: a feature holding its state and actions, and a view that renders it. |
| `src/App` | `main.js`, which opens the library and the shelf, and `Env.js`, which makes the stores. |
| `relay.js` | The Cloudflare Worker's script: relays requests to the hosts in `RELAY_HOSTS`. Not served; Cloudflare runs it. |
| `tools` | `check.mjs` and the checks it runs; `MemoryDatabase.js` answers the IndexedDB calls from memory for them. |

There is no SQLite and no ZIP library. The dictionary packs are read by
`Support/SqliteFile.js`, which walks the file's b-trees page by page out of
the Blob it is kept as, so a pack of any size is searched without loading it.
Pages are laid out by the browser: the chapter flows into CSS columns one
page wide, and every text node remembers where it starts in the chapter's
text, so clicks, page starts and places are all chapter offsets, as in the
other apps.

## Checking it

```sh
./build.sh check ["../References/Reader/Reader/Le Petit Prince (Saint-Exupéry, Antoine de).epub"]
./build.sh check book.pdf    # or .fb2, .fb2.zip, .txt, .html
```

runs the Kindle check's cases against this code under Node 22.12 or later —
the HTML reduction, places, search, the mock, the prompts, cards, the sync
document and its merge, the stores, the dictionary converters, the bundled
dictionary through the SQLite reader, removed and restored, an EPUB through
the loader, a PDF, an FB2, a text file and an HTML page made into EPUBs,
given or put together by the check —
and fails if the service worker's file list misses a file. With a WebDAV
server named:

```sh
rclone serve webdav /tmp/dav --addr 127.0.0.1:8765 --allow-origin http://localhost:8080 --user u --pass p
AIREADER_SYNC_URL=http://127.0.0.1:8765 AIREADER_SYNC_USER=u AIREADER_SYNC_PASSWORD=p ./build.sh check book.epub
```

three devices share the book through the folder and a sync round-trips. The
views are checked in a browser, against the mock.
