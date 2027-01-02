# Default Key Bindings

Each plugin binds the keys of its own commands (see [Architecture](architecture.md#input)); this is the agreed layout. Shortcuts are not configurable.

| Action | Key | Alternative |
|---|---|---|
| Move in the list | Up, Down, PgUp, PgDn, Home, End | |
| Open | Enter | |
| Parent directory | Ctrl+PgUp | Backspace, when the command line is empty |
| Other panel | Tab | |
| Select | Insert | Ctrl+T |
| View the file | F3 | Esc 3 |
| Edit the file | F4 | Esc 4 |
| Copy | F5 | Esc 5 |
| Rename or move | F6 | Esc 6 |
| Create directory | F7 | Esc 7 |
| Delete | F8 | Esc 8 |
| Menu bar | F10 | Alt+F drops the File menu down |
| Quit | Alt+X | |
| Refresh | Ctrl+R | |
| Sort by name, extension, date, size | Ctrl+F3, Ctrl+F4, Ctrl+F5, Ctrl+F6 | |
| Drive of the left, right panel (Windows) | Alt+F1, Alt+F2 | |
| Show or hide the console | Ctrl+O | |
| Previous, next command of the history | Ctrl+E, Ctrl+X | |

`Esc 5` means Esc, then the digit within a second. Alt with the digit does the same where the terminal passes it on.

F1 and F9 do nothing yet; F2 saves in the editor. The function-key bar shows only the keys of commands that have a button, function keys and other combinations alike.

## Menu

The menu bar shows on the top row only while it is in use. It has the File menu: View, Edit, Copy, Rename/Move, Delete, Exit. It behaves as in Dos Navigator.

- F10 highlights File in the bar; Enter, Down, F or Alt+F drop the menu down. A click on the top row shows the bar; on the place of File it drops the menu down at once.
- Up, Down, Home, End move in the menu, which opens on the item chosen last. Enter, a click, the highlighted letter, or the key written beside an item choose it.
- Esc, F10, and a click outside, above the function-key bar, close the menu. No other key reaches the panels meanwhile.

## Drives

On Windows only; the keys do nothing elsewhere. The drives also stand on the bottom frame of each panel, where a click on a letter goes to that drive. The list of drives takes Up and Down with Enter, a click and OK, or the letter of a drive. A panel returns to where it last was on the drive, and goes to its root the first time. The places are not kept between runs.

## Dialogs

- Enter presses the button that has the focus; in the input line it confirms. Esc dismisses the dialog, as does a click on `[×]` in its top left corner.
- Tab and Shift+Tab move between the input line and the buttons. Left, Right, Up, and Down move between the buttons; Down leaves the input line, Up returns to it.
- In the input line Left, Right, Home, End, Backspace, and Delete edit the text. A value offered by the dialog is selected: typing replaces it, moving the cursor keeps it.
- Up and Down walk the radio buttons, selecting, and leave them at either end. Space ticks a checkbox. Enter on either confirms the dialog.
- No other key works while a dialog is open, quitting included.

## Viewer

- Up, Down, PgUp, PgDn walk the file by lines and pages, Home and End go to its start and end. Left and Right move sideways by eight columns. The wheel scrolls.
- F3, F10, Esc, and a click on `[×]` close it. Alt+X quits.

## Editor

- Arrows, Home, End, PgUp, PgDn move the cursor; Ctrl+Home and Ctrl+End go to the start and end of the text. A click places it.
- Typing, Enter, Tab, Backspace, Delete, and pasting change the text. Ctrl+Z takes back the last step.
- F2 or Ctrl+S saves.
- F10, `[×]`, or Esc pressed twice leave; unsaved changes are asked about, as by Alt+X. A single Esc stays, so that Esc followed by a digit works.

## Command Line

- Typed characters, Left, Right, and Delete go to the command line; the list keys above go to the panel. In the console there is no panel: Up and Down walk the history too, Home and End move in the line, and Ctrl+C drops it.
- `cd` alone, or with one directory, moves the active panel.
- `exit` quits, as Alt+X does.
- Enter runs the command when the line is not empty, otherwise it opens the item under the cursor.
- Backspace edits the line, and goes to the parent directory when the line is empty.
- Esc pressed twice clears the line. A single Esc keeps it, so that Esc followed by a digit does not destroy it.
