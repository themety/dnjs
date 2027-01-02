import type { InputService } from 'dnjs-app/plugins/input/contract';

export function registerKeys(input: InputService): void {
  input.bind({
    context: 'commandLine',
    key: 'ctrl+o',
    command: 'console.toggle',
  });
  input.bind({
    context: 'commandLine',
    key: 'ctrl+e',
    command: 'console.previous',
  });
  input.bind({
    context: 'commandLine',
    key: 'ctrl+x',
    command: 'console.next',
  });
}
