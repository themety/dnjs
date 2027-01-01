import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { Editor } from '../editor.ts';

export const saveCommand: CommandDefinition<Editor> = {
  id: 'editor.save',
  contexts: ['editor'],
  keys: ['f2', 'ctrl+s'],
  label: 'Save',
  run: (editor) => editor.save(),
};
