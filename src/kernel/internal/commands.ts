// Actions executed by id.
import type { Callback, Events } from './events.ts';

export interface Commands {
  readonly register: (id: string, run: Callback) => () => void;
  /** Never rejects. */
  readonly execute: (id: string, argument?: unknown) => Promise<void>;
}

export function createCommands({ guard, report }: Events): Commands {
  const commands = new Map<string, { run: Callback }>();

  return {
    register(id, run) {
      if (commands.has(id)) throw new Error(`command already registered: ${id}`);
      const registration = { run };
      commands.set(id, registration);
      return () => {
        if (commands.get(id) === registration) commands.delete(id);
      };
    },
    async execute(id, argument) {
      const run = commands.get(id)?.run;
      if (run) await guard(() => run(argument));
      else report(new Error(`unknown command: ${id}`));
    },
  };
}
