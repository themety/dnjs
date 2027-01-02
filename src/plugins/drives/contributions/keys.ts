import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'panel',
    key: 'alt+f1',
    command: 'drives.chooseLeft',
  });
  input.bind({
    context: 'panel',
    key: 'alt+f2',
    command: 'drives.chooseRight',
  });
}
