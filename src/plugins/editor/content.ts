// What of a file can be edited without damaging it, between its bytes and its text.

/** The editor holds the whole file, and redraws from it. */
export const MAX_SIZE = 4 * 1024 * 1024;
/** A longer line would be measured with every key. */
export const MAX_LINE = 64 * 1024;
export const TOO_LARGE = `Too large to edit: the limit is ${MAX_SIZE / 1024 / 1024} MB`;

const BOM = '\ufeff';

export interface Decoded {
  readonly text: string;
  /** The file began with a byte order mark, which `text` is without. */
  readonly marked: boolean;
}

/** The text of a file, or why it is not to be edited. */
export function decode(bytes: Uint8Array): Decoded | { readonly refused: string } {
  if (bytes.length > MAX_SIZE) {
    return { refused: TOO_LARGE };
  }
  if (bytes.includes(0)) {
    return { refused: 'Not a text file' };
  }
  let text: string;
  try {
    // Anything that is not UTF-8 would be written back as something else.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { refused: 'Not UTF-8 text' };
  }
  if (text.split('\n').some((line) => line.length > MAX_LINE)) {
    return { refused: 'A line is too long to edit' };
  }
  const marked = text.startsWith(BOM);
  return { text: marked ? text.slice(BOM.length) : text, marked };
}

/** The bytes of a file that holds `text`. */
export function encode({ text, marked }: Decoded): Uint8Array {
  return new TextEncoder().encode(marked ? BOM + text : text);
}
