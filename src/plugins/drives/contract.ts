// The drives of Windows: a list for each panel. Not part of the application elsewhere.

declare module 'dnjs/app' {
  interface Commands {
    'drives.chooseLeft': void;
    'drives.chooseRight': void;
  }
}
