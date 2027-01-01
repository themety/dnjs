// The command line under the panels, and the console behind them.

declare module 'dnjs-app/app' {
  interface Commands {
    /** Runs what the command line holds. */
    'console.run': void;
    /** Hides the panels and shows the console, or the other way round. */
    'console.toggle': void;
    /** Puts an earlier or a later command of the history on the command line. */
    'console.previous': void;
    'console.next': void;
  }
}

export {};
