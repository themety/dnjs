import type { FileError, FileErrorCode } from 'dnjs-app/plugins/filesystems/contract';

export function fileError(code: FileErrorCode, path: string, options?: ErrorOptions): FileError {
  return Object.assign(new Error(`${code}: ${path}`, options), {
    name: 'FileError' as const,
    code,
    path,
  });
}

export function isFileError(error: unknown): error is FileError {
  return error instanceof Error && error.name === 'FileError';
}
