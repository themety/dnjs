// Running a command line in the shell of the user, on the terminal of the application.
import { spawn } from 'node:child_process';

/**
 * Resolves when the command is done, with what is to be said about an end that was not a success. Aborting
 * `signal` ends the command: the application is quitting.
 */
export type RunCommand = (command: string, directory: string, signal: AbortSignal) => Promise<string | undefined>;

export const runShell: RunCommand = (command, directory, signal) => {
  const { promise, resolve } = Promise.withResolvers<string | undefined>();
  // Ctrl+\ is meant for the program; it must not end the application with it.
  process.on('SIGQUIT', ignore);
  const end = (said?: string) => {
    process.off('SIGQUIT', ignore);
    resolve(said);
  };
  try {
    // With its `-c`: quick, without the aliases of an interactive shell. On Windows it is `cmd.exe`.
    const child = spawn(command, {
      shell: process.platform === 'win32' ? true : (process.env['SHELL'] ?? '/bin/sh'),
      cwd: directory,
      stdio: 'inherit',
      // The shell only: the application shares its process group with what it starts.
      signal,
    });
    child.on('error', (error) => end(error.message));
    child.on('exit', (code, killedBy) => {
      // Ctrl+C is how a user stops a command: nothing to add.
      if (killedBy) {
        end(killedBy === 'SIGINT' ? undefined : `Terminated by ${killedBy}`);
      } else {
        end(code ? `Exit code ${code}` : undefined);
      }
    });
  } catch (error) {
    end(error instanceof Error ? error.message : String(error));
  }
  return promise;
};

/** A listener for a signal, so that it does nothing. */
function ignore(): void {}
