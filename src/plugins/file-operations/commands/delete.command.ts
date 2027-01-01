import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import { type RemovalQuestions, removeTree } from '../operations/remove.ts';
import { failureQuestion, printable } from '../utils/questions.ts';
import type { Services } from './utils/services.ts';

const TITLE = 'Delete';

export const deleteCommand: CommandDefinition<Services> = {
  id: 'file.delete',
  contexts: ['panel'],
  keys: ['f8'],
  label: 'Delete',
  run: deleteSelection,
};

/** Asks once for what is marked or under the cursor, then removes it for good. */
async function deleteSelection(services: Services): Promise<void> {
  const { filesystems, panels, ui } = services;
  const { selection } = panels;
  const [first] = selection;
  if (first === undefined) {
    return;
  }
  const what = selection.length === 1 ? `"${printable(filesystems.name(first))}"` : `${selection.length} items`;
  const confirmed = await ui.choose({
    title: TITLE,
    text: `Delete ${what}?`,
    buttons: [
      { value: true, label: 'Delete' },
      { value: false, label: 'Cancel' },
    ],
  });
  if (!confirmed) {
    return;
  }

  const progress = ui.progress({ title: TITLE, text: 'Deleting' });
  const questions: RemovalQuestions = {
    async confirmDirectory(location) {
      const answer = await ui.choose({
        title: TITLE,
        text: `Directory "${printable(filesystems.name(location))}" is not empty. Delete it with everything in it?`,
        buttons: [
          { value: 'yes', label: 'Yes' },
          { value: 'all', label: 'All' },
          { value: 'no', label: 'No' },
          { value: 'cancel', label: 'Cancel' },
        ] as const,
        initial: 'no',
      });
      return answer ?? 'cancel';
    },
    failed: failureQuestion(services, TITLE, 'delete'),
    progress(location, removed) {
      progress.update(`Deleting\n${printable(filesystems.display(location))}\nDeleted: ${removed}`);
    },
  };
  try {
    await removeTree(filesystems, selection, questions, AbortSignal.any([progress.signal, services.quitting]));
  } finally {
    // The window stays until the panels show what is left, so that nothing is started on what is gone.
    await panels.refresh();
    progress.close();
  }
}
