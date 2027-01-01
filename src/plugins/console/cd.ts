// `cd` on the command line moves the panel: a shell of its own would forget the directory when it ends.
import { homedir } from 'node:os';

/** What only a shell can make sense of. */
const SHELL_SYNTAX = /[;&|<>$`()*?]/;

/** The directory a command line that is nothing but `cd` asks for; `undefined` for any other line. */
export function cdTarget(command: string): string | undefined {
  const windows = process.platform === 'win32';
  const match = /^cd(?:\s+(.*))?$/.exec(command);
  if (!match || SHELL_SYNTAX.test(match[1] ?? '')) {
    return undefined;
  }
  const argument = windows ? (match[1] ?? '').replace(/^\/d\s+/i, '') : (match[1] ?? '');
  const quoted = /^"([^"]*)"$|^'([^']*)'$/.exec(argument);
  // To a POSIX shell these are several words, and an error: it can say so itself. `cmd.exe` takes them as one.
  if (!quoted && !windows && /\s/.test(argument.replace(/\\./g, ''))) {
    return undefined;
  }
  // A backslash is a separator on Windows, and escapes the next character elsewhere.
  const directory = quoted?.[1] ?? quoted?.[2] ?? (windows ? argument : argument.replace(/\\(.)/g, '$1'));
  if (!directory) {
    return homedir();
  }
  return directory === '~' || directory.startsWith('~/') ? homedir() + directory.slice(1) : directory;
}
