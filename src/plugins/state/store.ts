// The file of the state: one JSON object, a property for every key.
import type { FileSystems } from 'dnjs-app/plugins/filesystems/contract';

const FILE = 'state.json';
/** Far more than the file should ever hold. */
const LIMIT = 1024 * 1024;

/**
 * A missing file, and one that holds no such object, have nothing to lose: they give an empty store. Rejects
 * when the file cannot be read, as it may hold what must not be written over.
 */
export async function readStore(filesystems: FileSystems): Promise<Map<string, unknown>> {
  const file = filesystems.join(filesystems.stateDirectory, FILE);
  let content: Uint8Array;
  try {
    content = await filesystems.read(file, 0, LIMIT + 1);
  } catch (error) {
    if (codeOf(error) === 'not-found') {
      return new Map();
    }
    throw error;
  }
  if (content.length > LIMIT) {
    throw new Error(`the state file is too large: ${file}`);
  }
  return parse(new TextDecoder().decode(content));
}

export async function writeStore(filesystems: FileSystems, values: ReadonlyMap<string, unknown>): Promise<void> {
  await createDirectories(filesystems, filesystems.stateDirectory);
  const file = filesystems.join(filesystems.stateDirectory, FILE);
  await filesystems.write(file, new TextEncoder().encode(`${JSON.stringify(Object.fromEntries(values))}\n`));
}

function parse(text: string): Map<string, unknown> {
  try {
    const stored: unknown = JSON.parse(text);
    if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
      return new Map(Object.entries(stored));
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
  }
  return new Map();
}

async function createDirectories(filesystems: FileSystems, location: string): Promise<void> {
  try {
    await filesystems.createDirectory(location);
  } catch (error) {
    const code = codeOf(error);
    if (code === 'exists') {
      return;
    }
    const parent = filesystems.parent(location);
    if (code !== 'not-found' || parent === undefined) {
      throw error;
    }
    await createDirectories(filesystems, parent);
    await filesystems.createDirectory(location);
  }
}

function codeOf(error: unknown): unknown {
  return error instanceof Error && 'code' in error ? error.code : undefined;
}
