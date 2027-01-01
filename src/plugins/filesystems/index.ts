import type { Plugin } from 'dnjs-app/app';
import { createFileSystems } from './filesystems.ts';

export const filesystems: Plugin = {
  id: 'filesystems',
  activate(app) {
    app.provide('filesystems', createFileSystems());
  },
};
