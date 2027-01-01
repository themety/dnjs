// A window in which a text file is edited.

declare module 'dnjs-app/app' {
  interface Commands {
    /** Editing the file under the cursor, saving it, and leaving. */
    'editor.open': void;
    'editor.save': void;
    'editor.close': void;
    'editor.undo': void;
    'editor.quit': void;
  }
}

export {};
