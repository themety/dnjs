import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Editor } from '../editor.ts';

export const quitCommand: CommandDefinition<Editor> = {
  id: 'editor.quit',
  contexts: ['editor'],
  keys: ['alt+x'],
  label: 'Quit',
  run: (editor) => editor.quit(),
};
