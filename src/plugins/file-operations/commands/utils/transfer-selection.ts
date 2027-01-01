// What F5 and F6 share: the question where to, and the window that shows how far it is.
import {
  type Amount,
  planTransfer,
  type TransferKind,
  type TransferPlan,
  type TransferQuestions,
  transferTrees,
} from '../../operations/transfer.ts';
import { failureQuestion, printable } from '../../utils/questions.ts';
import { conflictQuestion } from '../../views/conflict-dialog.view.ts';
import { askTransfer, type TransferRequest } from '../../views/transfer-dialog.view.ts';
import type { Services } from './services.ts';

const WORDS = {
  copy: {
    title: 'Copy',
    question: 'Copy',
    gerund: 'Copying',
  },
  move: {
    title: 'Move',
    question: 'Rename or move',
    gerund: 'Moving',
  },
} as const;

/** Asks where to, then copies or moves what is marked or under the cursor. */
export async function transferSelection(services: Services, kind: TransferKind): Promise<void> {
  const { title, question, gerund } = WORDS[kind];
  const { filesystems, panels, ui } = services;
  const { selection, activeLocation, otherLocation } = panels;
  const [first] = selection;
  if (first === undefined) {
    return;
  }
  let request: TransferRequest | undefined;
  let plan: TransferPlan;
  try {
    const single = selection.length === 1;
    const directory = single && (await filesystems.stat(first)).type === 'directory';
    const name = filesystems.name(first);
    const what = single ? `${directory ? 'directory' : 'file'} "${printable(name)}"` : `${selection.length} items`;
    // As in DN, one file is offered with its name, which can be changed there.
    const suggested = single && !directory ? filesystems.join(otherLocation, name) : otherLocation;
    request = await askTransfer(ui, title, `${question} ${what} to`, filesystems.display(suggested));
    if (!request) {
      return;
    }
    plan = await planTransfer(filesystems, kind, selection, activeLocation, request.destination);
  } catch (error) {
    await ui.message({ title, text: filesystems.describe(error) });
    await panels.refresh();
    return;
  }

  const progress = ui.progress({ title, text: 'Counting\n\n' });
  // The bar is there from the start, so that the window keeps its size.
  progress.update('Counting\n\n', 0);
  const questions: TransferQuestions = {
    conflict: conflictQuestion(services, title),
    failed: failureQuestion(services, title, kind),
    counting(location) {
      progress.update(`Counting\n${printable(filesystems.display(location))}\n`, 0);
    },
    progress(location, done, total) {
      const shown = `${done.files} of ${total.files} files, ${bytes(done)} of ${bytes(total)} bytes`;
      const share = total.bytes ? done.bytes / total.bytes : done.files / (total.files || 1);
      progress.update(`${gerund}\n${printable(filesystems.display(location))}\n${shown}`, share);
    },
  };
  const bytes = (amount: Amount) => ui.format.size(amount.bytes, Number.MAX_SAFE_INTEGER);
  try {
    const signal = AbortSignal.any([progress.signal, services.quitting]);
    const transferred = await transferTrees(filesystems, plan, request.existing, questions, signal);
    panels.unmark(transferred);
    await panels.refresh();
    // A renamed item keeps the cursor.
    const [item] = plan.items;
    if (kind === 'move' && plan.items.length === 1 && item && transferred.length) {
      panels.focus(item.target);
    }
  } catch (error) {
    await panels.refresh();
    throw error;
  } finally {
    progress.close();
  }
}
