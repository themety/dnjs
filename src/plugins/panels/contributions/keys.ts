import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'panel',
    key: 'up',
    command: 'panel.up',
  });
  input.bind({
    context: 'panel',
    key: 'down',
    command: 'panel.down',
  });
  input.bind({
    context: 'panel',
    key: 'pageUp',
    command: 'panel.pageUp',
  });
  input.bind({
    context: 'panel',
    key: 'pageDown',
    command: 'panel.pageDown',
  });
  input.bind({
    context: 'panel',
    key: 'home',
    command: 'panel.first',
  });
  input.bind({
    context: 'panel',
    key: 'end',
    command: 'panel.last',
  });
  input.bind({
    context: 'panel',
    key: 'enter',
    command: 'panel.open',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+pageUp',
    command: 'panel.parent',
  });
  // With a command line, it takes Backspace while there is something to erase.
  input.bind({
    context: 'panel',
    key: 'backspace',
    command: 'panel.parent',
  });
  input.bind({
    context: 'panel',
    key: 'tab',
    command: 'panel.switch',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+r',
    command: 'panel.refresh',
  });
  // Not every keyboard has Insert.
  input.bind({
    context: 'panel',
    key: 'insert',
    command: 'panel.mark',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+t',
    command: 'panel.mark',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+f3',
    command: 'panel.sortName',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+f4',
    command: 'panel.sortExtension',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+f5',
    command: 'panel.sortDate',
  });
  input.bind({
    context: 'panel',
    key: 'ctrl+f6',
    command: 'panel.sortSize',
  });
}
