// Terminal input sequences, as pi-tui delivers them, to events of the contract.
import { decodePrintableKey, matchesKey, parseKey } from '@earendil-works/pi-tui';
import type { InputEvent } from './contract.ts';

/** Returns a decoder; it keeps the first half of a character that arrives in two parts. */
export function createDecoder(): (data: string) => InputEvent | undefined {
  let highSurrogate = '';

  return (data) => {
    // pi-tui splits plain input into UTF-16 units; emoji arrive as two halves.
    if (/^[\uD800-\uDBFF]$/.test(data)) {
      highSurrogate = data;
      return undefined;
    }
    // A first half that is not followed by its second one is dropped.
    const input = /^[\uDC00-\uDFFF]$/.test(data) ? highSurrogate + data : data;
    highSurrogate = '';
    // oxlint-disable-next-line no-control-regex -- the paste markers are escape sequences
    const paste = /^\x1b\[200~([\s\S]*)\x1b\[201~$/.exec(input)?.[1];
    if (paste !== undefined) {
      // Pasted line breaks must not execute anything.
      const text = paste.replace(/\p{Cc}+/gu, ' ');
      const original = paste.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '');
      return text
        ? {
            type: 'text',
            text,
            pasted: true,
            ...(original === text ? {} : { original }),
          }
        : undefined;
    }
    const text = typedText(input);
    if (text) {
      return { type: 'text', text };
    }
    // pi-tui 1.11.0 parseKey misses ESC[1~ / ESC[4~ (Home and End under tmux); matchesKey knows them.
    const id = modifiedF3(input) ?? parseKey(input) ?? (['home', 'end'] as const).find((key) => matchesKey(input, key));
    return id === undefined ? undefined : keyEvent(id);
  };
}

/** The character a key press puts into a text field, if it does. */
function typedText(data: string): string | undefined {
  return decodePrintableKey(data) ?? (/\p{Cc}/u.test(data) ? undefined : data);
}

/**
 * F3 with modifiers as xterm sends it, `ESC[1;5R` for Ctrl. pi-tui leaves it out because a cursor position
 * report looks the same, and nothing here asks for one.
 */
function modifiedF3(data: string): string | undefined {
  // oxlint-disable-next-line no-control-regex -- an escape sequence
  const code = /^\x1b\[1;([2-8])R$/.exec(data)?.[1];
  if (code === undefined) {
    return undefined;
  }
  const bits = Number(code) - 1;
  return `${bits & 4 ? 'ctrl+' : ''}${bits & 2 ? 'alt+' : ''}${bits & 1 ? 'shift+' : ''}f3`;
}

/** `ctrl+shift+f5` to an event; combinations with the Super key are not reported. */
function keyEvent(id: string): InputEvent | undefined {
  const [, prefix = '', key = id] = /^((?:(?:ctrl|shift|alt|super)\+)*)(.+)$/.exec(id) ?? [];
  const modifiers = new Set(prefix.split('+'));
  if (modifiers.has('super')) {
    return undefined;
  }
  return {
    type: 'key',
    key,
    ctrl: modifiers.has('ctrl'),
    alt: modifiers.has('alt'),
    shift: modifiers.has('shift'),
  };
}
