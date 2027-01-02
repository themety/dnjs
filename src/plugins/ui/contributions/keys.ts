import type { InputService } from 'dnjs-app/plugins/input/contract';
import { TOO_SMALL } from '../views/too-small.view.ts';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'global',
    key: 'alt+x',
    command: 'app.quit',
  });
  input.bind({
    context: TOO_SMALL,
    key: 'alt+x',
    command: 'app.quit',
  });
  input.bind({
    context: 'panel',
    key: 'f10',
    command: 'menu.open',
  });
}
