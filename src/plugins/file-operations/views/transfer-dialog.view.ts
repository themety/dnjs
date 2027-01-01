// Where to copy or move, and what to do about the files that are there already.
import type { Ui } from 'dnjs-app/plugins/ui/contract';
import type { ExistingFiles } from '../operations/transfer.ts';

export interface TransferRequest {
  /** As typed. */
  readonly destination: string;
  readonly existing: ExistingFiles;
}

/** `question` asks for the destination, and `suggested` is offered as the destination. `undefined` when cancelled. */
export async function askTransfer(
  ui: Ui,
  title: string,
  question: string,
  suggested: string,
): Promise<TransferRequest | undefined> {
  const destination = ui.widgets.input({ label: question, value: suggested });
  // As in DN, but not remembered: `Overwrite all` must be chosen every time.
  const existing = ui.widgets.radio<ExistingFiles>(
    [
      { value: 'ask', label: 'Ask before overwrite' },
      { value: 'overwrite', label: 'Overwrite all' },
      { value: 'skip', label: 'Skip all' },
      { value: 'refresh', label: 'Refresh old files' },
    ],
    'ask',
  );
  const confirmed = await ui.open({
    title,
    content: [destination, ui.widgets.gap(), existing],
    buttons: [
      { value: true, label: 'OK' },
      { value: false, label: 'Cancel' },
    ],
    focus: destination,
  }).closed;
  return confirmed && destination.value ? { destination: destination.value, existing: existing.value } : undefined;
}
