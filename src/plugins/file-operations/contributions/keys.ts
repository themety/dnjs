import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'panel',
    key: 'f5',
    command: 'file.copy',
  });
  input.bind({
    context: 'panel',
    key: 'f7',
    command: 'file.createDirectory',
  });
  input.bind({
    context: 'panel',
    key: 'f8',
    command: 'file.delete',
  });
  input.bind({
    context: 'panel',
    key: 'f6',
    command: 'file.move',
  });
}
