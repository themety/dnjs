import { inspect } from 'node:util';
import type { Plugin } from './kernel/index.ts';
import { createKernel } from './kernel/kernel.ts';

const SIGNALS = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGQUIT: 131,
  SIGTERM: 143,
} as const;

/** Runs the kernel as this process: signals, fatal errors, exit code. */
export function run(plugins: readonly Plugin[]): void {
  const errors: Error[] = [];
  // Printed at exit, when the plugins have given the terminal back.
  process.on('exit', () => {
    for (const error of errors) process.stderr.write(`${inspect(error)}\n`);
  });

  const host = createKernel(plugins, (error) => errors.push(error));
  const fail = (error: Error) => {
    errors.push(error);
    process.exitCode = 1;
    void host.shutdown();
  };
  process.on('uncaughtException', fail);

  let signalled = false;
  for (const [signal, code] of Object.entries(SIGNALS)) {
    process.on(signal, () => {
      // A child process owns the terminal: its Ctrl+C and Ctrl+\ are not ours.
      if ((signal === 'SIGINT' || signal === 'SIGQUIT') && host.interruptHeld()) {
        return;
      }
      // A second signal does not wait for a plugin that hangs. But a closed terminal sends SIGHUP twice, from
      // the system and from the shell: that is one event, and nobody being impatient.
      if (signalled && signal !== 'SIGHUP') process.exit(code);
      signalled = true;
      process.exitCode = code;
      void host.shutdown();
    });
  }

  // A failed start() rejects after `stopped` resolves, so wait for both before leaving.
  let starting = true;
  const started = host
    .start()
    .catch(fail)
    .finally(() => (starting = false));
  // Nothing is left to wait for, but the plugins are still active.
  process.once('beforeExit', () => {
    if (starting) {
      errors.push(new Error('startup did not finish: a plugin waits for something that cannot happen'));
      process.exit(1);
    } else {
      void host.shutdown();
    }
  });
  // A plugin may leave timers or handles behind.
  void Promise.all([started, host.stopped]).then(() => process.exit());
}
