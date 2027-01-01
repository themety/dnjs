import type { InputService } from 'dnjs-app/plugins/input/contract';
import type { Editor } from '../editor.ts';
import { closeCommand } from './close.command.ts';
import { openCommand } from './open.command.ts';
import { quitCommand } from './quit.command.ts';
import { saveCommand } from './save.command.ts';
import { undoCommand } from './undo.command.ts';

const commands = [openCommand, saveCommand, closeCommand, undoCommand, quitCommand];

export function registerCommands(input: InputService, editor: Editor): void {
  for (const command of commands) {
    input.command(command, editor);
  }
}
