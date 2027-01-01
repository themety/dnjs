// Which parts of a program text are what, by its language, for whoever shows the text.

/** As Dos Navigator tells them apart, and keywords. */
export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'symbol';

/** A part of a line, counted in its code units. */
export interface Token {
  readonly from: number;
  readonly to: number;
  readonly kind: TokenKind;
}

/** A part of line `line`, from `from` to `to` in its code units; `to` may be past its end. */
export interface Slice {
  readonly line: number;
  readonly from: number;
  readonly to: number;
}

/**
 * A text while it is shown. It is read a slice at a time, so that typing goes on: what is not read yet has no
 * tokens.
 */
export interface HighlightedText {
  /**
   * The tokens in each of `slices`, which are in order and apart, cut at their ends. One request for all
   * that is shown, and no more than that: a line may be very long, and each request walks to where it begins.
   */
  tokens(slices: readonly Slice[]): readonly (readonly Token[])[];
  /** `removed` lines from `at` on gave way to `inserted`, each with its line break. */
  replace(at: number, removed: number, inserted: readonly string[]): void;
  /** Stops reading. */
  close(): void;
}

export interface Highlighting {
  /** Whether the name of a file tells of a language that is known. */
  knows(name: string): boolean;
  /**
   * `lines` have their line breaks. `changed` says that there are tokens that were not there before;
   * `undefined` for a language that is not known.
   */
  open(name: string, lines: readonly string[], changed: () => void): HighlightedText | undefined;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    highlighting: Highlighting;
  }
}
