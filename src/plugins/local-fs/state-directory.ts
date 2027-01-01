// Where an application keeps its state on each system.
import { homedir } from 'node:os';
import path from 'node:path';

/** Throws without an absolute home: a relative path would put the state into whatever directory is current. */
export function stateDirectory(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string {
  const system = platform === 'win32' ? path.win32 : path.posix;
  const directory = system.join(base(platform, env, home), 'dnjs');
  if (!system.isAbsolute(directory)) {
    throw new Error(`no home directory to keep the state in: ${directory}`);
  }
  return directory;
}

function base(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string {
  if (platform === 'win32') {
    return env.LOCALAPPDATA || path.win32.join(home, 'AppData', 'Local');
  }
  if (platform === 'darwin') {
    return path.posix.join(home, 'Library', 'Application Support');
  }
  // The XDG specification ignores a relative value.
  const xdg = env.XDG_STATE_HOME;
  return xdg && path.posix.isAbsolute(xdg) ? xdg : path.posix.join(home, '.local', 'state');
}
