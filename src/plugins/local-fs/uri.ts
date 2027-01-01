// `file:` URIs of local paths. Unlike `pathToFileURL` this keeps every name: a URI is made of bytes, so a
// name that is not valid text survives the round trip.
import path from 'node:path';
import { fileError } from './error.ts';
import { decodeName, encodePath } from './names.ts';

const windows = process.platform === 'win32';
/** What a URI path may hold as it is. */
const UNSAFE = /[^A-Za-z0-9\-._~!$&'()*+,;=:@/]/;

export function toUri(of: string): string {
  const absolute = path.resolve(of);
  if (!windows) {
    return `file://${percentEncode(absolute)}`;
  }
  const slashed = absolute.replaceAll('\\', '/');
  // `\\server\share` puts the server where a URI has its host.
  return slashed.startsWith('//') ? `file:${percentEncode(slashed)}` : `file:///${percentEncode(slashed)}`;
}

/** `..` is taken as written, as a shell does, so an operation and `resolve` agree on the place. */
export function toPath(uri: string): string {
  const match = /^file:\/\/([^/]*)(\/.*)$/i.exec(uri);
  const host = percentDecode(match?.[1] ?? '', uri);
  const rest = percentDecode(match?.[2] ?? '', uri);
  const remote = host !== '' && host.toLowerCase() !== 'localhost';
  if (!match) {
    throw fileError('invalid', uri);
  }
  if (!windows) {
    if (remote) {
      throw fileError('invalid', uri);
    }
    return path.resolve(rest);
  }
  const drive = /^\/([A-Za-z]:)(\/.*)?$/.exec(rest);
  const inside = remote ? rest : (drive?.[2] ?? '/');
  // A colon past the drive names a stream inside another file.
  if ((!remote && !drive) || inside.includes(':')) {
    throw fileError('invalid', uri);
  }
  return path.resolve(remote ? `\\\\${host}${inside}` : `${drive?.[1]}${inside}`);
}

function percentEncode(text: string): string {
  return Array.from(Buffer.from(encodePath(text)), (byte) => {
    const char = String.fromCharCode(byte);
    return byte < 128 && !UNSAFE.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }).join('');
}

/** Characters that were not encoded pass, so a URI typed by hand is accepted. */
function percentDecode(text: string, uri: string): string {
  // Every second part is an encoded byte.
  const parts = text.split(/%([0-9A-Fa-f]{2})/);
  const bytes = parts.map((part, i) => {
    if (i % 2 === 0) {
      return Buffer.from(encodePath(part));
    }
    const byte = Number.parseInt(part, 16);
    // An encoded separator would change which directory is meant.
    if (byte === 0 || byte === 0x2f || (windows && byte === 0x5c)) {
      throw fileError('invalid', uri);
    }
    return Buffer.from([byte]);
  });
  return decodeName(Buffer.concat(bytes));
}
