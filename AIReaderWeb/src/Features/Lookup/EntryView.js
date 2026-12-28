// The article a lookup was drawn from, as the dictionary has it: every
// sense, the one the word has here in bold when a prepared book says which,
// and which dictionary it came from.
import { Screen } from "../Common/Screen.js";
import { h } from "../Common/Ui.js";

export class EntryView extends Screen {
  constructor(navigator, lemma, articles, sense) {
    super(navigator, lemma);
    this.setBody(articleSections(articles, sense));
  }
}

/** The articles alone, for a screen that shows them among other things. */
export function articleSections(articles, here) {
  return articles.map((article) => h("section", { class: "article" },
    h("h2", {}, article.lemma, article.partOfSpeech ? h("small", {}, ` ${article.partOfSpeech}`) : null),
    h("ol", {}, article.senses.map((sense) => h("li", {}, sense === here ? h("strong", {}, sense) : sense))),
    article.source ? h("p", { class: "note" }, article.source) : null));
}
