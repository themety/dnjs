// Operations on files, started from what the panels show.

declare module 'dnjs-app/app' {
  interface Commands {
    /** Asks where to and copies what is marked or under the cursor in the active panel. */
    'file.copy': void;
    /** Asks for a name and creates the directory in the active panel. */
    'file.createDirectory': void;
    /** Asks where to and moves or renames what is marked or under the cursor in the active panel. */
    'file.move': void;
    /** Removes what is marked or under the cursor in the active panel, after asking. */
    'file.delete': void;
  }
}
