// A file name is any bytes. A byte that is not part of UTF-8 is kept in the string as a lone surrogate
// (U+DC80..U+DCFF), so that every name leads back to its own file. On Windows node:fs gives an unpaired half of
// a UTF-16 name as bytes that are not UTF-8 either, so the same holds there.
import { isUtf8 } from 'node:buffer';
import { fileError } from './error.ts';

const ESCAPED = /([\udc80-\udcff])/u;
/** Matches unpaired halves only. */
const SURROGATE = /\p{Surrogate}/u;

export function decodeName(bytes: Buffer): string {
  if (isUtf8(bytes)) {
    return bytes.toString();
  }
  let text = '';
  for (let at = 0; at < bytes.length;) {
    const length = [1, 2, 3, 4].find((n) => at + n <= bytes.length && isUtf8(bytes.subarray(at, at + n)));
    text += length ? bytes.toString('utf8', at, at + length) : String.fromCharCode(0xdc00 + bytes.readUInt8(at));
    at += length ?? 1;
  }
  return text;
}

/** What node:fs has to be given for `path`. */
export function encodePath(path: string): string | Buffer {
  if (!SURROGATE.test(path)) {
    return path;
  }
  // Every second part is an escaped byte.
  const parts = path.split(ESCAPED);
  const bytes = Buffer.concat(
    parts.map((part, i) => (i % 2 ? Buffer.from([part.charCodeAt(0) - 0xdc00]) : Buffer.from(part))),
  );
  // Any other half of a pair would turn into U+FFFD and name another file; so would escapes that spell text.
  if (decodeName(bytes) !== path) {
    throw fileError('invalid', path);
  }
  return bytes;
}
