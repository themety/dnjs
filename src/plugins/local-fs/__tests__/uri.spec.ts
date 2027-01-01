import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { toPath, toUri } from '../uri.ts';

const posix = { skip: process.platform === 'win32' && 'POSIX paths' };
const windows = { skip: process.platform !== 'win32' && 'Windows paths' };

describe('file URIs', () => {
  test('encode a POSIX path', posix, () => {
    assert.equal(toUri('/'), 'file:///');
    assert.equal(toUri('/a b/#?%/я'), 'file:///a%20b/%23%3F%25/%D1%8F');
    assert.equal(toPath('file:///a%20b/%23%3F%25/%D1%8F'), '/a b/#?%/я');
    assert.equal(toPath('file://localhost/etc'), '/etc');
    // A backslash is part of a name.
    assert.equal(toPath(toUri('/a\\b')), '/a\\b');
  });

  test('encode drives and shares', windows, () => {
    assert.equal(toUri('C:\\'), 'file:///C:/');
    assert.equal(toUri('C:\\a b\\c'), 'file:///C:/a%20b/c');
    assert.equal(toPath('file:///C:/a%20b/c'), 'C:\\a b\\c');
    assert.equal(toPath('file:///C:'), 'C:\\');
    assert.equal(toUri('\\\\server\\share\\x'), 'file://server/share/x');
    assert.equal(toPath('file://server/share/x'), '\\\\server\\share\\x');
  });

  test('take .. as written', posix, () => {
    assert.equal(toPath('file:///a/link/../b/./c/'), '/a/b/c');
  });

  test('refuse a backslash and a stream name on Windows', windows, () => {
    for (const uri of ['file:///C:/a%5Cb', 'file:///C:/file:stream', 'file://server/share/file:stream']) {
      assert.throws(() => toPath(uri), { code: 'invalid' }, uri);
    }
  });

  test('refuse what is not a local location', () => {
    for (const uri of ['/plain/path', 'http://host/x', 'file:relative', 'file:///a%2Fb', 'file:///a%00']) {
      assert.throws(() => toPath(uri), { code: 'invalid' }, uri);
    }
    const elsewhere = process.platform === 'win32' ? 'file:///no-drive' : 'file://server/x';
    assert.throws(() => toPath(elsewhere), { code: 'invalid' });
  });
});
