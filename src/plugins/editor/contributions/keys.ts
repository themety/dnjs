import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'panel',
    key: 'f4',
    command: 'editor.open',
  });
  input.bind({
    context: 'editor',
    key: 'f2',
    command: 'editor.save',
  });
  input.bind({
    context: 'editor',
    key: 'ctrl+s',
    command: 'editor.save',
  });
  input.bind({
    context: 'editor',
    key: 'f10',
    command: 'editor.close',
  });
  input.bind({
    context: 'editor',
    key: 'ctrl+z',
    command: 'editor.undo',
  });
  input.bind({
    context: 'editor',
    key: 'alt+x',
    command: 'editor.quit',
  });
}
