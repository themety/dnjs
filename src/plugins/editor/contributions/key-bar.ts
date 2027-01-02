import type { KeyBar } from 'dnjs-app/plugins/ui/contract';

export function registerKeyBar(keyBar: KeyBar): void {
  keyBar.add({ command: 'editor.open', label: 'Edit' });
  keyBar.add({ command: 'editor.save', label: 'Save' });
  keyBar.add({ command: 'editor.close', label: 'Close' });
  keyBar.add({ command: 'editor.undo', label: 'Undo' });
}
