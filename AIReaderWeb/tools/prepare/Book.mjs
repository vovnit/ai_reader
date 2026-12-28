// A book being prepared: its passages, what has been answered about them so
// far, and the packing of the answers into a copy of the EPUB.
import { openAsBlob } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { loadDocument } from "../../src/Services/EpubLoader.js";
import { packBook, preparedFiles } from "./Pack.mjs";
import { passagesOf } from "./Passages.mjs";
import { Progress } from "./Progress.mjs";

export class Book {
  static async open(path, output, language) {
    const epub = await openAsBlob(path);
    const document = await loadDocument(epub, { withImages: false });
    const book = new Book();
    Object.assign(book, { epub, output, language });
    book.chapters = document.chapters.map((chapter) => chapter.text);
    book.passages = passagesOf(book.chapters, document.language);
    // Kept when the book is finished too: run again, the command asks nothing.
    book.progress = new Progress(`${output}.progress`, language);
    return book;
  }

  /** The numbers of a passage's words that have no explanation yet. */
  left(passage) {
    const explained = new Set((this.progress.entries(passage) ?? []).flatMap((entry) => entry.words));
    return new Set(passage.words.map((_, index) => index + 1).filter((number) => !explained.has(number)));
  }

  /** Keeps entries for a passage beside those it has. */
  add(passage, entries) {
    this.progress.add(passage, [...(this.progress.entries(passage) ?? []), ...entries]);
  }

  pending(passages = this.passages) {
    return passages.filter((passage) => this.left(passage).size);
  }

  get words() {
    return this.passages.reduce((sum, passage) => sum + passage.words.length, 0);
  }

  get wordsLeft() {
    return this.passages.reduce((sum, passage) => sum + this.left(passage).size, 0);
  }

  /** Writes the prepared EPUB. An unfinished one is as good to read; it only has fewer words. */
  async pack() {
    const packed = await packBook(this.epub, preparedFiles(this.chapters, this.passages, (passage) => this.progress.entries(passage), this.language));
    await writeFile(`${this.output}.part`, packed.stream());
    await rename(`${this.output}.part`, this.output);
  }
}
