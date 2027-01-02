import type { KeyBar } from 'dnjs-app/plugins/ui/contract';

export function registerKeyBar(keyBar: KeyBar): void {
  keyBar.add({ command: 'file.copy', label: 'Copy' });
  keyBar.add({ command: 'file.createDirectory', label: 'MkDir' });
  keyBar.add({ command: 'file.delete', label: 'Delete' });
  keyBar.add({ command: 'file.move', label: 'RenMov' });
}
