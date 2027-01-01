// What to do about a file that is there already.
import type { App } from 'dnjs-app/app';
import type { TransferQuestions } from '../operations/transfer.ts';
import { printable } from '../utils/questions.ts';

export function conflictQuestion(
  { filesystems, ui }: Pick<App, 'filesystems' | 'ui'>,
  title: string,
): TransferQuestions['conflict'] {
  const written = (size: number | undefined) =>
    size === undefined ? '' : ui.format.size(size, Number.MAX_SAFE_INTEGER);
  const dated = (modified: Date | undefined) =>
    modified ? `${ui.format.date(modified)} ${ui.format.time(modified)}` : '';
  return async (target, incoming, existing) => {
    const name = filesystems.name(target);
    // As in DN, the sizes end in one column.
    const length = Math.max(written(incoming.size).length, written(existing.size).length);
    const facts = ({ size, modified }: typeof incoming) => `${written(size).padStart(length)}  ${dated(modified)}`;
    const about = [`"${printable(name)}" already exists`, `New: ${facts(incoming)}`, `Old: ${facts(existing)}`];
    for (;;) {
      const forAll = ui.widgets.checkbox('For all files');
      const action = await ui.open({
        title,
        content: [ui.widgets.text(about.join('\n')), ui.widgets.gap(), forAll],
        buttons: [
          { value: 'overwrite', label: 'Overwrite' },
          { value: 'rename', label: 'Rename' },
          { value: 'skip', label: 'Skip' },
          { value: 'cancel', label: 'Cancel' },
        ] as const,
      }).closed;
      if (action === undefined || action === 'cancel') {
        return { action: 'cancel' };
      }
      if (action !== 'rename') {
        return { action, all: forAll.checked };
      }
      const other = await ui.prompt({
        title: 'Rename',
        text: 'New name:',
        value: name,
      });
      // Without a name, the question is still open.
      if (other) {
        return { action, name: other };
      }
    }
  };
}
