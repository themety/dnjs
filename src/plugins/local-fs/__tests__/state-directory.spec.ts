import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createLocalFileSystem } from '../filesystem.ts';
import { stateDirectory } from '../state-directory.ts';

describe('state directory', () => {
  test('follows XDG on Linux, and ignores a relative value', () => {
    assert.equal(stateDirectory('linux', {}, '/home/u'), '/home/u/.local/state/dnjs');
    assert.equal(stateDirectory('linux', { XDG_STATE_HOME: '/var/state' }, '/home/u'), '/var/state/dnjs');
    assert.equal(stateDirectory('linux', { XDG_STATE_HOME: 'state' }, '/home/u'), '/home/u/.local/state/dnjs');
  });

  test('is nowhere without a home directory, and asked for only when it is needed', () => {
    assert.throws(() => stateDirectory('linux', {}, ''), /no home directory/);
    assert.throws(() => stateDirectory('darwin', {}, ''), /no home directory/);
    assert.equal(stateDirectory('linux', { XDG_STATE_HOME: '/var/state' }, ''), '/var/state/dnjs');
    const { HOME, XDG_STATE_HOME, LOCALAPPDATA, USERPROFILE } = process.env;
    try {
      Object.assign(process.env, {
        HOME: '',
        XDG_STATE_HOME: '',
        LOCALAPPDATA: 'relative',
        USERPROFILE: '',
      });
      const local = createLocalFileSystem();
      // On Windows homedir() itself refuses an empty profile.
      assert.throws(() => local.stateDirectory, /no home directory|uv_os_homedir/);
    } finally {
      for (const [name, value] of Object.entries({
        HOME,
        XDG_STATE_HOME,
        LOCALAPPDATA,
        USERPROFILE,
      })) {
        if (value === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }
  });

  test('is the local application data on Windows and macOS', () => {
    assert.equal(stateDirectory('win32', { LOCALAPPDATA: 'D:\\data' }, 'C:\\Users\\u'), 'D:\\data\\dnjs');
    assert.equal(stateDirectory('win32', {}, 'C:\\Users\\u'), 'C:\\Users\\u\\AppData\\Local\\dnjs');
    assert.equal(stateDirectory('darwin', {}, '/Users/u'), '/Users/u/Library/Application Support/dnjs');
  });
});
