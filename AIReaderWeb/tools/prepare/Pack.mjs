// Puts the prepared words into the book: a copy of the EPUB with a file a
// chapter in META-INF, where the format lets an application keep its own.
// Any other reader ignores them.
import { lettersOf, preparedPath } from "../../src/Domain/Reading/PreparedChapter.js";
import { ZipArchive } from "../../src/Support/ZipArchive.js";
import { ZipWriter } from "../../src/Support/ZipWriter.js";

/** Each chapter's file, by its path. `entriesOf(passage)` gives a passage's entries, or null. */
export function preparedFiles(chapters, passages, entriesOf, language) {
  const files = chapters.map((text) => ({
    language,
    // Every paragraph is listed, explained or not: the third “— Oui.” of a
    // chapter is found by counting.
    paragraphs: text.split("\n").map((paragraph) => ({ letters: lettersOf(paragraph), entries: [] })),
  }));
  for (const passage of passages) {
    for (const { words, ...explanation } of entriesOf(passage) ?? []) {
      const places = words.map((number) => passage.words[number - 1]);
      // An expression across a line of verse is found from either line.
      for (const index of new Set(places.map((place) => place.paragraph))) {
        const at = places.filter((place) => place.paragraph === index).map((place) => place.at);
        files[passage.chapter].paragraphs[index].entries.push({ at, ...explanation });
      }
    }
  }
  return new Map(files.map((file, chapter) => [
    preparedPath(chapter),
    { ...file, paragraphs: file.paragraphs.filter((paragraph) => paragraph.letters) },
  ]));
}

/** The EPUB with `files` in it, in place of any it was prepared with before. */
export async function packBook(epub, files) {
  const archive = await ZipArchive.open(epub);
  const zip = new ZipWriter();
  await zip.add("mimetype", "application/epub+zip", { compress: false });
  const old = preparedPath(0).replace(/0\.json$/, "");
  for (const name of archive.names()) {
    if (name === "mimetype" || name.endsWith("/") || name.startsWith(old)) continue;
    const bytes = await archive.bytes(name);
    if (!bytes) throw new Error(`“${name}” in the EPUB cannot be read.`);
    await zip.add(name, bytes);
  }
  for (const [name, file] of files) await zip.add(name, JSON.stringify(file));
  return zip.finish("application/epub+zip");
}
