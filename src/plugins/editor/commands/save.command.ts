import type { CommandDefinition } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';

export const saveCommand: CommandDefinition<Editor> = {
  id: 'editor.save',
  run: (editor) => editor.save(),
};
