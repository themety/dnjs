import type { CommandDefinition } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';

export const closeCommand: CommandDefinition<Editor> = {
  id: 'editor.close',
  run: (editor) => editor.close(),
};
