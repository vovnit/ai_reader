# AIReader

An EPUB reader for reading in a language you are still learning. Tap any word
and it is looked up in an offline dictionary, and a model turns those entries
into a short explanation of what the word means *in that sentence* — with the
dictionary form, how the form in front of you relates to it, and a translation
of the sentence as a whole.

SwiftUI, with Point-Free's [Composable Architecture][tca] and
[sqlite-data][sqlite-data]. The same reader runs on a
[Kindle](AIReaderKindle/README.md), on [Linux](AIReaderQt/README.md), and in a
browser as an [installable web app](AIReaderWeb/README.md) that works offline.

[tca]: https://github.com/pointfreeco/swift-composable-architecture
[sqlite-data]: https://github.com/pointfreeco/sqlite-data

## What it does

**Library.** Add an `.epub` and it is unpacked into its own folder; the shelf
shows covers, newest first. Long-press a book to remove it — from this device,
or from the sync folder too — or to put it in a group. Books in the sync
folder that are not on this device are listed below the shelf; tap one to
download it.

**PDF.** A `.pdf` is added the same way, and made into an EPUB as it is: its
text laid out again as paragraphs, with running heads and page numbers
dropped, a word hyphenated at a line's end mended, and a paragraph a page
break cut joined again. Its bookmarks become chapters; without them, its
headings do. From then on it is an EPUB like any other — read, searched,
looked up, and sent to the other devices as one. A scanned PDF has no text
to take; [`ScanTool/`](ScanTool/README.md) is for those. The text comes from
PDFKit here, and from the apps' own reader on the Kindle, on Linux and on the
web, which take PDFs too; the rules that make it a book are the same in all.
The PDF itself is kept on the device that added it, for *PDF pages* in the
reader's menu: its pages as printed, a figure or a table as it was, a swipe
to turn them and a pinch to zoom, and a word tapped there explained in its
sentence, the way a photographed page's is — every such word marked, if you
ask. On the iPhone, the iPad and the web; the PDF is not sent to other
devices, so a book that came through sync reads as text only.

**FB2, text, HTML.** An FB2 — bare, or zipped as `.fb2.zip`, `.fbz` or any
`.zip` holding one — a `.txt` and an HTML page (`.html`, `.htm`, `.xhtml`)
are made into an EPUB the same way, in whatever encoding they came in: an
FB2's sections, a text's chapter headings and a page's `<h1>` and `<h2>`
become its chapters. Every app reads them by the same rules, so a file
makes the same book on each.

**Groups.** A group is for books that belong together, a series or a course:
the shelf lists each group under its name, and a search from any of its
books, the reader's or the model's, covers them all. The group's menu
dissolves it; the books stay.

**Reading.** The book is laid out as swipeable pages with its illustrations in
place. Where you stopped is remembered per book.

**Word lookup.** Tapping a word resolves it through the dictionary's form table
to its lemma, collects the articles, and sends them with the surrounding
sentence to the model. The answer gives the lemma, a note on the form in the
text, the meaning that fits *here*, and a translation of the sentence. If the
entries do not fit, the model can call the dictionary again for another form;
if nothing fits at all, or three rounds of looking have turned up nothing,
it guesses, says so, and reports its confidence. Answers
are cached, so the same word in the same sentence is paid for once.
*Dictionary entry* opens the article the answer was drawn from, as the
dictionary has it — every sense, and which dictionary it came from. It is
there only when the dictionary really has the lemma; a guess has no entry to
show. *X-ray* asks what the book, rather than the dictionary, makes of the
word (below). *Ask AI* opens a conversation that starts from the explanation —
for another example, a nuance, how the word differs from one like it.

**Search.** *Search*, in the menu, finds a word or phrase anywhere in the
book, or in every book of its group, case-insensitively, and lists the
sentences it occurs in, with the chapter. Tapping one turns the reader to
it — opening the other book, there, when it is in another book of the group.

**X-ray.** A name, a place, a word the author uses their own way: *X-ray*
gathers the passages where it has appeared and asks the model who or what it
is *in this book*, from those passages alone — not the dictionary, not what
the model knows of the book from elsewhere. Only the pages read so far are
searched, so nothing is given away; the other books of the group are searched
in full, since a series is read in order. The passages are listed under the
answer, each a tap from its place in the book. From the menu, X-ray asks for
a term; from a lookup, it takes the tapped word.

**The model reads the book too.** Whatever it is asked — a lookup, an X-ray,
a question in chat — the model has a `search_book` tool: the same search,
kept to the pages read so far. It uses it when a word looks like a name or an
invented term, or when a question is about what happened earlier.
In a conversation it also has the dictionary, `lookup_dictionary`, the same
tool a lookup gives it: asked what a word means or how two words differ, it
answers from the article rather than from memory.

**The model can read on.** A lookup gives the model one sentence, a chat one
page; when that is not enough — a pronoun whose noun came earlier, a reply
whose question is on the page before — it calls `expand_context` for the text
just before or just after it, about a thousand characters at a time and
within the chapter.

**The model can search the web.** With a [Monid](https://monid.ai) token in
Settings, every prompt also offers `search_web`: for a name, a place, an
event, a piece of slang — the things neither the dictionary nor the book
explain. The model gets a few pages back, each with its address and a
snippet, in the book's language. Monid brokers many providers' search
endpoints behind one key; which endpoint answers, and the input it is sent,
are settings too, and the default is TinyFish's search. The tool is not
offered until a token is given, since most endpoints are paid per call. The
same settings as the Kindle app, kept in the shared suite so the Explain
extension searches the same way; the token lives in the keychain.

**A printed page.** For a book on paper, *Photo of a page*, in the library's
toolbar, opens the camera. Photograph the page with a finger just under the
word you mean: the text is read off the photo on the device, the finger found
in it, and the word it points at explained in its sentence, like a word tapped
in a book. A hand in view is found by Vision; a single finger coming in from
the edge of the picture, or the thumb of the hand holding the book, with no
hand to recognise, by its colour against the
page's own white and its shape — a band wider than the lines that ends in a
round tip below a word — so a ribbon, a pen or a coloured box is not taken for
one, though something as round and as warm in colour, an eraser or a wooden
spoon, can be. The screen then shows only the explanation, with *Next photo*
beside *Pronounce* and *Done* at its foot, within reach of the hand holding the
phone, as the library's controls are. Where no finger points at a word, the
photo is shown instead with the text read laid over its print, to tap a word
where it is printed. *Choose photo* reads one from
the library rather than the camera, whose flash starts off, a flash glaring on
paper. The photo itself is not kept or sent
anywhere; the model gets only the word and its sentence. On the iPhone and
iPad, and in the [web app](AIReaderWeb/README.md), which reads the text with
Tesseract.js and, with no Vision to recognise a hand, looks for the finger by
its colour and shape alone; there the first photo in a language fetches that
language's model, 1 to 3 MB, once.

**Hearing it.** The word or the whole sentence can be spoken, in the language
the EPUB declares. On-device, free.

**The reader's menu.** A handle at the foot of the page opens:

- *Contents* — the book's own table of contents, from its navigation document
  (EPUB 3) or NCX (EPUB 2), nested entries indented and the one being read
  marked; a tap turns to it, to the very anchor when the entry points inside a
  file. A book without one lists its chapters by their first heading; a PDF's
  bookmarks are its contents.
- *Lookups* — every word met in this book, with the sentence it came from.
- *Search* and *X-ray* — above.
- *Ask about this page* — a conversation about the page in front of you. The
  page's text is sent once, with the first question, so follow-ups cost only the
  thread so far. A conversation opened from a lookup or an X-ray starts from
  that instead.
- *Display* — type size, face, line spacing and margins. Changes re-render and
  repaginate immediately, without re-reading the EPUB.
- *Offline glossary* — [below](#dictionaries).
- *PDF pages* — for a book made from a PDF on this device, its pages as
  printed (above).

**Words.** From the library, the same list across every book — the vocabulary
actually encountered, rather than one somebody else chose.

**Practice.** Every word looked up is also a flash card, the way Anki keeps
one: the word on the front, the meaning it had on the back, and the sentence
it was met in with the word blanked out. *Practice*, on the Words and Lookups
screens, deals five of them — words down one column, meanings with their
sentences down the other, shuffled apart. Tap a word, then a meaning; a pair
that belongs together is put aside, one that does not is a miss. Each round
takes the cards that need it most — never practised first, then the most
missed, then the longest unseen — so a word that keeps getting confused keeps
coming back.

**Export.** Beside *Practice*, *Export* writes the words listed as the text
file Anki imports — the word with its lemma and the sentence on the front,
the meaning on the back, in a deck named `AIReader`, or `AIReader::<book>`
from one book's lookups — and hands it to the Files app to save.

**Sync.** *Settings → Sync* takes a WebDAV folder and an account. From then
on, reading positions, groups, looked-up words and how each has fared in
practice are shared through the files in that folder's `aireader-sync` — with
the [Kindle app](AIReaderKindle/README.md), the [Linux app](AIReaderQt/README.md)
and the [web app](AIReaderWeb/README.md), which read and write the same files.
Each record is kept in the file its title or word falls in, one of up to 256,
so a sync reads only the files another device has changed and sends only the
ones its own changes fall in, however large the library grows. The app
syncs when it opens and when a book is closed, and on *Sync now*. Books are
matched by title and author, since neither the file nor the row is the same on
two devices; a position travels as the chapter, how far into it, and the words
at that point, so it is found again whatever the other device's rendering.
Where both devices changed one thing, the later change wins; a word deleted on
one device is deleted on the other rather than coming back.

Earlier versions kept everything in the one file `aireader-sync.json`. The
first sync after an update moves it over, and the file is read again whenever
it changes, so a device not yet updated still passes its changes on — though
it sees the others' only once it is updated too. It is never written or
deleted.

The books themselves travel too, as EPUB files in the folder's `Books`: a
book added on one device is sent there, and the ones there that a device
does not have are listed under its shelf, each downloaded when chosen.
Removing a book that is there asks whether to remove it from this device
only — it is listed again, to download later — or to delete its file from
the folder too; devices that already have it keep their copy. Web pages
saved with the [browser extension](BrowserExtension/README.md) land in the
same folder and are listed the same way. A scanned book becomes an EPUB with [`ScanTool/`](ScanTool/README.md),
from what Mistral's OCR made of it.

## Layout

Logic stays out of the views: only `*View.swift` files are SwiftUI-specific, and
the rest would port to another UI layer unchanged.

| Folder | What lives there |
| --- | --- |
| `App` | The entry point: prepares the database and the root store. |
| `Database` | `appDatabase()` — connection, configuration, migrations. |
| `Support` | Inflate and deflate, an XML scanner, a ZIP reader, text files, image loading, a small RGB image for looking at pixels, and the keychain. |
| `Domain` | The material and pure logic over it: books (the package, the document with its chapters, the reading place, the book key, groups, and reading PDF, FB2, plain text and HTML into chapters), the dictionary shape and formats, search (a phrase in a text, and the sentence around it), the AI prompts — explanation, chat, X-ray — the tools the model may call and the mock, cards (a flash card from a lookup, a round of the matching game, the Anki file), a photographed page (its lines, the finger in it when Vision sees no hand, and the word it points at) and the sync document with its merge and the files it is kept in. |
| `Services` | Anything reaching disk, network, database or keychain: the library, groups and cards in SQLite, the importers that make PDF, FB2, text and HTML files into EPUBs, the lookup cache, the corpus (the open book and its group, searched from any task), the chat API and the tool-calling loop, the dictionary packs, speech, reading a photo's text and fingers with Vision, and sync (the WebDAV client, the store that turns the database into a document and back, and the exchange of the books themselves). |
| `Features` | One folder per screen: a reducer and its views — library and group picker, reader, lookup with the dictionary entry, menu, search, X-ray, chat, words and practice, photo of a page, settings, dictionaries. |
| `App` | The entry point: prepares the database and the root store. |

There is no third-party EPUB or ZIP dependency: `EPUB/ZIPArchive.swift` reads
the archive directly, and `Support/Inflate.swift` wraps the system `Compression`
framework — which also decodes the dictionaries' zlib payloads.

## Dictionaries

A dictionary is a read-only `.sqlite3` pack from the [`DictionaryTool/`](DictionaryTool/README.md) pipeline:
`forms` maps every inflected form to a lemma and carries its grammar, `entries`
holds one zlib-compressed JSON article per lemma, and `metadata` states the
schema version and the language pair.

One pack ships inside the app — **French words with Russian definitions**,
selected and converted from [Lexique 4](http://www.lexique.org) (Boris New,
Christophe Pallier and others) and the [Russian Wiktionary](https://ru.wiktionary.org)
(its contributors, by way of [kaikki.org](https://kaikki.org)). Both are
licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and
so is the pack; every app names them on its Dictionaries screen. More
can be added under *Settings → Dictionaries*: pick a `.sqlite3` file and it is
copied in, its metadata read, and its languages shown. A pack whose
`schema_version` is not `2` is rejected rather than half-imported. Every enabled
pack is searched and the results are merged; when more than one answers, each
article says which pack it came from. Any pack can be switched off or removed,
the bundled one too: removing it takes only its record off the list, since the
app still ships the file, and while it is missing the Dictionaries screen offers
*Restore built-in dictionary*, which lists it again, switched on.

[`DictionaryTool/`](DictionaryTool/README.md) builds the other packs to add —
French–French, English–Russian and English–English, and the French–Russian
one itself — a download and a command each; its README has them, with what
each needs. It downloads its sources (Lexique 4, Wiktionary extracts from
kaikki.org) next to itself, several gigabytes that git ignores.

The language the *answers* are written in is the one named under **Explain in**
in Settings (Russian until changed), not the dictionary's.

When the model cannot be reached — offline, or with no endpoint set up — a
tapped word shows what the enabled dictionaries say about it instead. To have
an answer for every word of one book without a network, write its glossary
ahead of time: *Offline glossary*, in the reader's menu, asks the model once
what each word form in the book means where it first appears, fifty at a
time, and files the answers in the dictionary “<title> glossary” as they
arrive — so lookups use it while it fills, a run that stops keeps what it paid
for, and the next asks only about the rest. Before it starts it says how many
words there are and roughly how many tokens they will take.
[`DictionaryTool/book_glossary.py`](DictionaryTool/README.md#book-glossaries)
writes the same glossary on a computer, as a word list to add like any other.

### Preparing a whole book

A glossary has one definition per word form for the whole book. Preparing a
book goes further: every word is explained *where it stands*, so the same word
can mean one thing on page 10 and another on page 200, and words that only make
sense together — *avoir l'air*, *a mangé*, *ne … pas* — are one entry of two to
four words, found from any of them. The explanations are packed into a copy of
the EPUB, so there is one file to move, and it syncs like any other book. It
runs on a computer with Node 22.12 or later:

```bash
MISTRAL_API_KEY=... AIReaderWeb/build.sh prepare book.epub --agents 8
```

writes `book.prepared.epub` beside the book. `--agents` (4 unless given) is
how many work at once. Each begins with its own stretch, spread evenly from the
first page to the last, and goes through it in order; one that finishes takes
half of the longest stretch left. No passage is ever asked about twice, however
many there are. More agents finish sooner but cost the same; when the service
limits the rate, they wait and go on.

Ctrl-C stops it, with what is answered so far already packed and readable; the
same command continues. The answers are kept in `book.prepared.epub.progress`:
delete it only when done with the book, or running the command again pays for
everything again. `--language`, `--endpoint`, `--model` and `--output` are there
too, and `--endpoint mock://ai` tries it all for free.

Words of a French book are also linked to the bundled dictionary, without asking
the model: the entry whose sense is worded most like the explanation is the one.
*Dictionary entry* then opens the right headword, *tromper* for *se tromper*,
with that sense in bold: *son*, "sound", rather than *son*, "his". A sense
matched by its wording can now and then be the wrong one. The prepared book
quotes the senses, so passing one on means crediting the dictionary, as
[below](#dictionaries). For a book in another language, name a pack built with
[DictionaryTool](DictionaryTool/README.md): `--dictionary
DictionaryTool/English-Russian.sqlite3`; add the same pack in the app, or there
is no entry to open. A book prepared before this gets the links by running the
same command again; explanations already there are not asked for anew.

A server of your own can do the whole book for nothing, in one call. If it also
has a decision model — one that picks from a list instead of writing, answering
at `/systemone` beside `/chat/completions` — `--decide` lets a small writing
model do well:

```bash
AIReaderWeb/build.sh prepare book.epub --endpoint http://hub.local/v1 \
  --model gemma-4 --key-file ~/.config/ai-hub/key --decide --no-thinking \
  --agents 6 --dictionary DictionaryTool/English-Russian.sqlite3 \
  --dictionary DictionaryTool/English-English.sqlite3
```

Every word is then looked up first. The decision model says which neighbouring
words are an expression the dictionary has, and which sense fits the sentence;
for a word no dictionary has, it picks from the book's own earlier sentences and
Wiktionary, which is sent that word alone, and never a name. The writing model
gets the passage with what was picked. The first `--dictionary` is the one words
are linked to; the others only fill its gaps. `--no-thinking` is for models that
would think about every word before answering. On two home graphics cards this
took about 3 seconds for 60 words, so 3 to 4 hours for a novel of 200,000.

Claude Code, Codex and other AI harnesses can do it without an API key, their
own agents writing the explanations: [`Skill/`](Skill/README.md) is a skill to
install in them.

This costs far more than a glossary, since every word is asked about rather
than every form: very roughly 60 tokens a word — an estimate, not yet measured
against a real model — so about 900,000 for a book of 14,000 words. It says
its estimate as it starts.

Add the prepared book in place of the original; on the Kindle, copy it over the
old file under the same name to keep the place in it. A tapped word then shows
its prepared explanation at once, without a network, before the cache or the
model is asked. Words it lacks are looked up as before, and so are words tapped
in *PDF pages*, whose text is the PDF's own.

## The model

*Settings* (the gear in the library toolbar) holds the endpoint, the token and
the model. Any OpenAI-compatible service works: the base URL is extended with
`/chat/completions` and `/models`, and **Load models** fills the picker from
whatever that endpoint offers. Changes save as they are made.

Anthropic's API works too. An endpoint whose address names Anthropic —
`https://api.anthropic.com/v1`, or a gateway's address for it — is spoken to in
its own Messages API: the token goes as its `x-api-key`, and each reply,
thinking included, is sent back unchanged while the model is still using
tools, as that API requires. Its models think before answering, and the
thinking counts against the answer's length, so lookups ask for low effort.

The endpoint and model are kept in `UserDefaults`; the token is a secret, so it
lives in the keychain instead — one left in preferences by an earlier build is
migrated on first read. Clearing the token is respected rather than treated as
unset, since a locally run endpoint usually wants no authorization at all.

### Parameter negotiation

Services disagree about request parameters. Newer OpenAI reasoning models reject
`max_tokens` in favour of `max_completion_tokens`, accept only their default
temperature, and refuse function tools unless `reasoning_effort` is `none`.
Anthropic's older models refuse `effort`. Rather than special-casing a
provider, a rejected request is read for the parameter it names, adjusted, and
sent again. The adjustment is remembered for that endpoint and model across
launches, in the suite the app shares with the Explain extension, so only the
first request ever made to a model pays for the discovery — not every launch,
nor every Explain, which starts afresh each time.
Should the service later refuse something already adjusted, what was remembered
is forgotten and the next request finds out again. See `AI/RequestQuirks.swift`
and `Services/AI/RequestQuirkStore.swift`.

### The mock endpoint

Setting the endpoint to **`mock://ai`** answers lookups from `AI/MockAI.swift`
instead of the network. The mock reads the same conversation a real model would
and answers from the dictionary material in it, so a mocked run still exercises
the prompt, the tool-calling loop and the JSON parsing: it asks the dictionary
for another form when the first entries are empty, and marks an answer guessed
when nothing turns up. Use it for development instead of spending requests.

A test run can be pointed at it without touching the UI. Launch arguments land
in the argument domain, which outranks anything saved in Settings and lasts only
for that run:

```bash
xcrun simctl launch <device-udid> dev.nitochkin.AIReader \
  -aiEndpoint "mock://ai" -aiModel "mock-medium"
```

The sync folder can be given the same way (`-syncURL`, `-syncUsername`); the
password lives in the keychain and cannot.

(`xcrun simctl spawn <device> defaults write …` writes the *device-wide* domain,
which the app reads only until it saves settings of its own — after that its
container copy shadows it. Prefer the launch arguments above. The token is in
the keychain and is not reachable this way at all.)

## What is stored where

| | |
| --- | --- |
| Books and their groups, lookups and how each has fared in practice, deleted lookups (kept by name so a sync deletes them elsewhere too), dictionary packs | SQLite, via sqlite-data, in Application Support |
| Unpacked EPUBs, added dictionaries | Application Support, addressed by folder name so the container path can change |
| Endpoint, model, sync folder and user name; what each model was found to need of a request | `UserDefaults` |
| API token, sync password | Keychain |
| Reading style | A JSON file, shared through `@Shared(.fileStorage)` |
| Synced records | `aireader-sync/00.json` to `ff.json` in the WebDAV folder; what this device last knew of each — the server's version, a fingerprint of its own records there — in SQLite |
| Shared books | `Books/*.epub` in the WebDAV folder; their names as last listed, in SQLite |

Schema changes are additive migrations, so an existing library survives an
update.

## Building

Xcode 27 or later, iOS 26 or later. Swift packages resolve on first build.

```bash
xcodebuild -project AIReader/AIReader.xcodeproj -scheme AIReader \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
```

Two project settings are deliberate:

- `SWIFT_DEFAULT_ACTOR_ISOLATION = nonisolated`. Under the template's `MainActor`
  default every `@Reducer` fails to compile with "circular reference".
- sqlite-data is pinned to 1.12.0 or later. Earlier versions declare iOS 13 while
  their own dependency requires 16, which Xcode 27 rejects.
