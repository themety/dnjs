import type { KeyBar } from 'dnjs-app/plugins/ui/contract';

export function registerKeyBar(keyBar: KeyBar): void {
  keyBar.add({ command: 'viewer.open', label: 'View' });
  keyBar.add({ command: 'viewer.close', label: 'Close' });
}
