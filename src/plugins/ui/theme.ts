// The default palette of Dos Navigator (RIT Research Labs): DNAPP.PAS, `CColor`, in the 16 colors of VGA.
import type { Theme } from './contract.ts';

const BLACK = '#000000';
const BLUE = '#0000aa';
const CYAN = '#00aaaa';
const GREEN = '#00aa00';
const RED = '#aa0000';
const LIGHT_GRAY = '#aaaaaa';
const DARK_GRAY = '#555555';
const LIGHT_BLUE = '#5555ff';
const LIGHT_CYAN = '#55ffff';
const LIGHT_RED = '#ff5555';
const LIGHT_MAGENTA = '#ff55ff';
const LIGHT_GREEN = '#55ff55';
const YELLOW = '#ffff55';
const WHITE = '#ffffff';

export const theme: Theme = {
  desktop: { fg: BLUE, bg: LIGHT_GRAY },
  frame: { fg: LIGHT_GRAY, bg: DARK_GRAY },
  frameActive: { fg: WHITE, bg: DARK_GRAY },
  title: { fg: WHITE, bg: DARK_GRAY },
  titleActive: { fg: WHITE, bg: CYAN },
  text: { fg: LIGHT_GRAY, bg: DARK_GRAY },
  separator: { fg: WHITE, bg: DARK_GRAY },
  marked: { fg: YELLOW, bg: DARK_GRAY },
  // The highlighting of the editor, DN's palette entries 164 and 189-191; keywords, which DN leaves plain.
  comment: { fg: CYAN, bg: DARK_GRAY },
  string: { fg: LIGHT_MAGENTA, bg: DARK_GRAY },
  number: { fg: LIGHT_CYAN, bg: DARK_GRAY },
  keyword: { fg: YELLOW, bg: DARK_GRAY },
  symbol: { fg: WHITE, bg: DARK_GRAY },
  // The highlight groups of the file panel: DN's palette entries 172-181.
  directory: { fg: WHITE, bg: DARK_GRAY },
  executable: { fg: LIGHT_CYAN, bg: DARK_GRAY },
  archive: { fg: LIGHT_GREEN, bg: DARK_GRAY },
  source: { fg: CYAN, bg: DARK_GRAY },
  document: { fg: GREEN, bg: DARK_GRAY },
  data: { fg: LIGHT_MAGENTA, bg: DARK_GRAY },
  temporary: { fg: LIGHT_RED, bg: DARK_GRAY },
  image: { fg: LIGHT_BLUE, bg: DARK_GRAY },
  cursor: { fg: BLACK, bg: CYAN },
  cursorMarked: { fg: YELLOW, bg: CYAN },
  drive: { fg: WHITE, bg: DARK_GRAY },
  driveCurrent: { fg: YELLOW, bg: DARK_GRAY },
  bar: { fg: BLACK, bg: LIGHT_GRAY },
  barKey: { fg: RED, bg: LIGHT_GRAY },
  barSelected: { fg: BLACK, bg: GREEN },
  barSelectedKey: { fg: RED, bg: GREEN },
  // The gray dialog.
  dialog: { fg: BLACK, bg: LIGHT_GRAY },
  dialogFrame: { fg: WHITE, bg: LIGHT_GRAY },
  dialogIcon: { fg: LIGHT_GREEN, bg: LIGHT_GRAY },
  button: { fg: WHITE, bg: DARK_GRAY },
  buttonDefault: { fg: LIGHT_CYAN, bg: DARK_GRAY },
  buttonFocused: { fg: WHITE, bg: LIGHT_BLUE },
  buttonShadow: { fg: BLACK, bg: LIGHT_GRAY },
  input: { fg: WHITE, bg: BLACK },
  inputSelected: { fg: WHITE, bg: LIGHT_BLUE },
  labelFocused: { fg: WHITE, bg: LIGHT_GRAY },
  option: { fg: DARK_GRAY, bg: LIGHT_GRAY },
  optionFocused: { fg: WHITE, bg: LIGHT_GRAY },
  progress: { fg: BLUE, bg: LIGHT_GRAY },
  commandLine: { fg: LIGHT_GRAY, bg: BLACK },
  shadow: { fg: DARK_GRAY, bg: BLACK },
};
