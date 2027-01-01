import type { App } from 'dnjs-app/app';
import type { InputService } from 'dnjs-app/plugins/input/contract';
import { quitCommand } from './quit.command.ts';

export function registerCommands(input: InputService, app: Pick<App, 'exit'>): void {
  input.command(quitCommand, app);
}
