// What the function-key bar shows for which command; plugins add it, the bar finds the keys.
import type { VoidCommand } from 'dnjs-app/app';
import type { KeyBar } from './contract.ts';

export interface KeyBarButtons extends KeyBar {
  label(command: VoidCommand): string | undefined;
}

export function createKeyBarButtons(changed: () => void): KeyBarButtons {
  const labels = new Map<VoidCommand, { readonly label: string }>();
  return {
    add({ command, label }) {
      if (labels.has(command)) {
        throw new Error(`the command has a button already: ${command}`);
      }
      const registration = { label };
      labels.set(command, registration);
      changed();
      return () => {
        if (labels.get(command) === registration) {
          labels.delete(command);
          changed();
        }
      };
    },
    label: (command) => labels.get(command)?.label,
  };
}
