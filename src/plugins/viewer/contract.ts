// A window that shows what a text file holds.

declare module 'dnjs-app/app' {
  interface Commands {
    /** Opening the file under the cursor, leaving it, and walking through it. */
    'viewer.open': void;
    'viewer.close': void;
    'viewer.up': void;
    'viewer.down': void;
    'viewer.pageUp': void;
    'viewer.pageDown': void;
    'viewer.start': void;
    'viewer.end': void;
    'viewer.left': void;
    'viewer.right': void;
  }
}

export {};
