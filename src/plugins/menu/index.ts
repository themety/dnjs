import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/menu/contract';
import { registerMenu } from './contributions/menu.ts';
import { createRegistry } from './registry.ts';

export const menu: Plugin = {
  id: 'menu',
  activate(app) {
    const registry = createRegistry(() => app.events.emit('menu.changed'));
    registerMenu(registry);
    app.provide('menu', registry);
  },
};
