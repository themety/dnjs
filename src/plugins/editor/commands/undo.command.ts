import type { CommandDefinition } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';

export const undoCommand: CommandDefinition<Editor> = {
  id: 'editor.undo',
  run: (editor) => editor.undo(),
};
