import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Editor } from '../editor.ts';

export const openCommand: CommandDefinition<Editor> = {
  id: 'editor.open',
  contexts: ['panel'],
  keys: ['f4'],
  label: 'Edit',
  run: (editor) => editor.open(),
};
