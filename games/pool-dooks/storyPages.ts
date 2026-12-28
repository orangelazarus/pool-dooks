// Cuts a finished story into pages short enough to read out from a big screen.

/** A run of plain story, or a word a player gave. */
export interface StoryPart {
  text: string;
  given: boolean;
}

/** A page is closed at the first sentence end past this many characters. */
const PAGE_CHARS = 90;

/** `resultText` is the story with every given word wrapped in ** (see buildResult). */
export function storyPages(resultText: string): StoryPart[][] {
  const pages: StoryPart[][] = [];
  let page: StoryPart[] = [];
  const length = () => page.reduce((n, p) => n + p.text.length, 0);
  const close = () => {
    if (page.some((p) => p.text.trim())) pages.push(page);
    page = [];
  };

  for (const piece of resultText.split(/(\*\*[^*]+\*\*)/g)) {
    if (piece.startsWith("**") && piece.endsWith("**") && piece.length > 4) {
      page.push({ text: piece.slice(2, -2), given: true });
      continue;
    }
    // Sentence by sentence; a given word is never cut, whatever it contains.
    for (const sentence of piece.split(/(?<=[.!?]["'”’]?\s)|\n+/)) {
      if (!sentence) continue;
      page.push({ text: sentence, given: false });
      if (/[.!?]["'”’]?\s*$/.test(sentence) && length() >= PAGE_CHARS) close();
    }
  }
  close();
  return pages;
}
