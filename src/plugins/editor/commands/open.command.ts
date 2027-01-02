import type { CommandDefinition } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';

export const openCommand: CommandDefinition<Editor> = {
  id: 'editor.open',
  run: (editor) => editor.open(),
};
