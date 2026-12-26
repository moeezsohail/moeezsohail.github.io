// Matching for the site search. No imports, so the unit tests can load it.

export type SearchType = 'Project' | 'Film' | 'Photo' | 'About' | 'Résumé';

export type Cue = { start: number; text: string };

export type SearchEntry = {
  type: SearchType;
  title: string;
  url: string;
  /** Shown under the title: a location or a short description. */
  context: string;
  /** Matched but not necessarily shown: technology, category, other names. */
  keywords: string[];
  /** The entry's published text, one passage per item. */
  text: string[];
  /** Film captions and chapters, for linking to a moment. */
  cues?: Cue[];
  /** A file offered alongside this result. */
  download?: { title: string; url: string };
};

export type SearchResult = {
  type: SearchType;
  title: string;
  url: string;
  context: string;
  snippet?: string;
  /** Seconds into a film where the match was found. */
  time?: number;
  download?: boolean;
};

/** Lower case, without accents or punctuation, so “resume” finds “Résumé”. */
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Cues of a WebVTT file, with markup removed. */
export function parseCues(vtt: string): Cue[] {
  return vtt
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block.split('\n');
      const at = lines.findIndex((line) => line.includes('-->'));
      const stamp = /(?:(\d+):)?(\d\d):(\d\d)\.(\d{3})/.exec(lines[at] ?? '');
      const text = lines
        .slice(at + 1)
        .join(' ')
        .replace(/<[^>]*>/g, '')
        .trim();
      if (at < 0 || !stamp || !text) return [];
      const [, h = '0', m, s, ms] = stamp;
      const start = +h * 3600 + +m * 60 + +s + +ms / 1000;
      return [{ start, text }];
    });
}

// Padded with spaces, so a term can be matched at the start of a word only:
// “aws” must not find “laws”.
const pad = (values: string[]) => ` ${normalize(values.join(' '))} `;
const has = (haystack: string, term: string) => haystack.includes(` ${term}`);

/** About 18 words around the first matched term. */
function excerpt(passage: string, terms: string[]) {
  const words = passage.split(/\s+/);
  const found = words.findIndex((word) =>
    terms.some((term) => has(pad([word]), term))
  );
  const from = Math.max(0, found - 6);
  const to = Math.min(words.length, from + 18);
  return `${from > 0 ? '… ' : ''}${words.slice(from, to).join(' ')}${to < words.length ? ' …' : ''}`;
}

/** The passage that matches best: the whole phrase, then the most terms. */
function best<T>(
  items: T[],
  textOf: (item: T) => string,
  phrase: string,
  terms: string[]
) {
  let winner: T | undefined;
  let top = 0;
  for (const item of items) {
    const text = pad([textOf(item)]);
    const score =
      terms.filter((term) => has(text, term)).length +
      (has(text, phrase) ? terms.length : 0);
    if (score > top) [winner, top] = [item, score];
  }
  return winner;
}

/** Every term must appear; title matches come first. */
export function search(entries: SearchEntry[], query: string): SearchResult[] {
  const phrase = normalize(query);
  if (!phrase) return [];
  const terms = phrase.split(' ');

  const scored = entries.flatMap((entry, order) => {
    const title = pad([entry.title]);
    const keywords = pad(entry.keywords);
    const context = pad([entry.context]);
    const body = pad([
      ...entry.text,
      ...(entry.cues ?? []).map((cue) => cue.text)
    ]);
    const all = `${title}${keywords}${context}${body}`;
    if (!terms.every((term) => has(all, term))) return [];

    const word = (haystack: string, term: string) =>
      haystack.includes(` ${term} `);
    let score = 0;
    for (const term of terms) {
      if (has(title, term)) score += word(title, term) ? 100 : 60;
      if (word(keywords, term)) score += 30;
      if (has(context, term)) score += 20;
      if (has(body, term)) score += word(body, term) ? 10 : 4;
    }
    if (title === ` ${phrase} `) score += 1000;
    else if (has(title, phrase)) score += 500;
    else if (has(all, phrase)) score += 200;

    const inTitle = terms.every((term) => has(title, term));
    const cue = inTitle
      ? undefined
      : best(entry.cues ?? [], (item) => item.text, phrase, terms);
    const passage = inTitle
      ? undefined
      : best(entry.text, (item) => item, phrase, terms);
    const inContext = terms.every((term) => has(context, term));
    const time = cue && Math.floor(cue.start);

    const result: SearchResult = {
      type: entry.type,
      title: entry.title,
      context: entry.context,
      url: time === undefined ? entry.url : `${entry.url}?t=${time}`,
      ...(time !== undefined && { time }),
      ...(cue
        ? { snippet: `${clock(cue.start)} · ${excerpt(cue.text, terms)}` }
        : passage && !inContext && { snippet: excerpt(passage, terms) })
    };
    return [{ result, score, order, download: entry.download }];
  });

  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .flatMap(({ result, download }) =>
      download
        ? [
            result,
            {
              type: result.type,
              title: download.title,
              url: download.url,
              context: 'One-page PDF',
              download: true
            }
          ]
        : [result]
    );
}
