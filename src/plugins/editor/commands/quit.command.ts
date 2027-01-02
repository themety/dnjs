import type { CommandDefinition } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';

export const quitCommand: CommandDefinition<Editor> = {
  id: 'editor.quit',
  run: (editor) => editor.quit(),
};
