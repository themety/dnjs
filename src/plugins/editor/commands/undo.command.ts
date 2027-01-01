import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Editor } from '../editor.ts';

export const undoCommand: CommandDefinition<Editor> = {
  id: 'editor.undo',
  contexts: ['editor'],
  keys: ['ctrl+z'],
  label: 'Undo',
  run: (editor) => editor.undo(),
};
