import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Editor } from '../editor.ts';

export const closeCommand: CommandDefinition<Editor> = {
  id: 'editor.close',
  contexts: ['editor'],
  keys: ['f10'],
  label: 'Close',
  run: (editor) => editor.close(),
};
