// Fitting text into a number of columns and rows.
import { graphemes, widthOf } from './surface.ts';

type Measure = (grapheme: string) => number;

/** Breaks a text into lines of at most `columns`, at spaces where it can. */
export function wrap(text: string, columns: number, measure: Measure): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let line: string[] = [];
    for (const grapheme of graphemes(paragraph)) {
      if (line.length && widthOf(line.join('') + grapheme, measure) > columns) {
        const space = grapheme === ' ' ? line.length : line.lastIndexOf(' ');
        const end = space > 0 ? space : line.length;
        lines.push(line.slice(0, end).join(''));
        line = line.slice(line[end] === ' ' ? end + 1 : end);
        if (grapheme === ' ' && !line.length) {
          continue;
        }
      }
      line.push(grapheme);
    }
    lines.push(line.join(''));
    return lines;
  });
}

/** As many lines as there are rows; a `~` in place of the last one says that some are missing. */
export function clip(lines: readonly string[], rows: number): readonly string[] {
  if (lines.length <= rows) {
    return lines;
  }
  return rows > 0 ? [...lines.slice(0, rows - 1), '~'] : [];
}

/** A line that does not fit loses its beginning: the end of a path says what is worked on. */
export function cutStart(line: string, columns: number, measure: Measure): string {
  if (widthOf(line, measure) <= columns) {
    return line;
  }
  const kept = graphemes(line);
  while (kept.length && widthOf(kept.join(''), measure) >= columns) {
    kept.shift();
  }
  return `~${kept.join('')}`;
}
