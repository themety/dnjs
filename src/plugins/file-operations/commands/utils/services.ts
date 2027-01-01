import type { App } from 'dnjs-app/app';

/** What the commands of this folder work with. */
export interface Services extends Pick<App, 'filesystems' | 'panels' | 'ui'> {
  /** Aborted when the application goes: a running operation stops between two files. */
  readonly quitting: AbortSignal;
}
