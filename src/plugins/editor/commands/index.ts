import type { App } from 'dnjs-app/app';
import type { Editor } from '../editor.ts';
import { closeCommand } from './close.command.ts';
import { openCommand } from './open.command.ts';
import { quitCommand } from './quit.command.ts';
import { saveCommand } from './save.command.ts';
import { undoCommand } from './undo.command.ts';

const commands = [openCommand, saveCommand, closeCommand, undoCommand, quitCommand];

export function registerCommands(registry: App['commands'], editor: Editor): void {
  for (const { id, run } of commands) {
    registry.register(id, () => run(editor));
  }
}
