// The explanations a prepared book carries in its EPUB, read a chapter at a
// time: `Domain/Reading/PreparedChapter.js` says how.
import { preparedExplanation, preparedPath } from "../Domain/Reading/PreparedChapter.js";
import { ZipArchive } from "../Support/ZipArchive.js";

export class PreparedWords {
  #library;
  /** The chapter last asked about, so only its first word waits for the file. */
  #last = { key: "", file: null };

  constructor(library) {
    this.#library = library;
  }

  /** The explanation for a lookup's `{ bookId, place: { chapter, text, start, end } }`, or null when the book was not prepared or skips the word. */
  async explanation({ bookId, place }) {
    if (!place) return null;
    const key = `${bookId}/${place.chapter}`;
    if (this.#last.key !== key) this.#last = { key, file: this.#read(bookId, place.chapter) };
    return preparedExplanation(await this.#last.file, place.text, place.start, place.end);
  }

  async #read(bookId, chapter) {
    try {
      const archive = await ZipArchive.open(await this.#library.file(bookId));
      return JSON.parse((await archive.text(preparedPath(chapter))) ?? "null");
    } catch {
      return null;
    }
  }
}
