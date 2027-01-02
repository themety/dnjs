import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'panel',
    key: 'f3',
    command: 'viewer.open',
  });
  input.bind({
    context: 'viewer',
    key: 'f3',
    command: 'viewer.close',
  });
  input.bind({
    context: 'viewer',
    key: 'f10',
    command: 'viewer.close',
  });
  input.bind({
    context: 'viewer',
    key: 'escape',
    command: 'viewer.close',
  });
  input.bind({
    context: 'viewer',
    key: 'up',
    command: 'viewer.up',
  });
  input.bind({
    context: 'viewer',
    key: 'down',
    command: 'viewer.down',
  });
  input.bind({
    context: 'viewer',
    key: 'pageUp',
    command: 'viewer.pageUp',
  });
  input.bind({
    context: 'viewer',
    key: 'pageDown',
    command: 'viewer.pageDown',
  });
  input.bind({
    context: 'viewer',
    key: 'home',
    command: 'viewer.start',
  });
  input.bind({
    context: 'viewer',
    key: 'end',
    command: 'viewer.end',
  });
  input.bind({
    context: 'viewer',
    key: 'left',
    command: 'viewer.left',
  });
  input.bind({
    context: 'viewer',
    key: 'right',
    command: 'viewer.right',
  });
}
