// What the commands ask and show in the same way.
import type { App } from 'dnjs-app/app';
import type { AskFailure } from '../operations/attempt.ts';

/** The dialog about a step of an operation that failed; dismissing it ends the operation. */
export function failureQuestion(
  { filesystems, ui }: Pick<App, 'filesystems' | 'ui'>,
  title: string,
  verb: string,
): AskFailure {
  return async (location, error) => {
    // The side that failed, where it is not the one named already.
    const other =
      error instanceof Error && error.name === 'FileError' && 'path' in error && error.path !== location
        ? `\n${printable(filesystems.display(String(error.path)))}`
        : '';
    const answer = await ui.choose({
      title,
      text: `Cannot ${verb} "${printable(filesystems.display(location))}"${other}\n${filesystems.describe(error)}`,
      buttons: [
        { value: 'skip', label: 'Skip' },
        { value: 'skipAll', label: 'Skip all' },
        { value: 'retry', label: 'Retry' },
        { value: 'cancel', label: 'Cancel' },
      ] as const,
    });
    return answer ?? 'cancel';
  };
}

/** A name may hold line breaks, which would let it write lines of its own into a dialog. */
export function printable(name: string): string {
  return name.replace(/\p{Cc}/gu, '·');
}
