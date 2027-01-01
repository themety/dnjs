// The list of drives: one row each, chosen with the arrows, the pointer, or the letter of the drive.
import type { Choice, Ui } from 'dnjs-app/plugins/ui/contract';

/** The chosen value, `undefined` when dismissed; `current` is selected at first. */
export async function askDrive(
  ui: Ui,
  drives: readonly [Choice<string>, ...Choice<string>[]],
  current: string,
): Promise<string | undefined> {
  let typed: string | undefined;
  const radio = ui.widgets.radio(drives, current);
  const list = Object.assign(radio, {
    // The letter is all it takes, as in DN.
    type(text: string) {
      const drive = drives.find(({ label }) => /\p{L}/u.exec(label)?.[0].toLowerCase() === text.toLowerCase());
      if (drive) {
        typed = drive.value;
        dialog.close();
      }
      return Boolean(drive);
    },
  });
  const dialog = ui.open({
    title: 'Drive',
    content: [list],
    buttons: [
      { value: true, label: 'OK' },
      { value: false, label: 'Cancel' },
    ],
    focus: list,
  });
  const confirmed = await dialog.closed;
  return typed ?? (confirmed ? list.value : undefined);
}
