import type { KeyBar } from 'dnjs-app/plugins/ui/contract';

export function registerKeyBar(keyBar: KeyBar): void {
  keyBar.add({ command: 'menu.open', label: 'Menu' });
}
