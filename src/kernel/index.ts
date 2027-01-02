// What the kernel offers to plugins, imported by them as "dnjs-app/app". Types only.

/** Augmented by the contract of every plugin that provides a service. */
export interface BuiltinServices {}

export interface Events {
  'app.started': void; // every plugin is activated
  'app.error': Error; // caught by the kernel
  'app.log': LogRecord; // written through app.log
}

export interface Commands {}

/** A command without an argument, so that a key or a menu can run it. */
export type VoidCommand = {
  [K in keyof Commands]: [Commands[K]] extends [void] ? K : never;
}[keyof Commands];

/** A command and what it does: what a `commands/<name>.command.ts` file exports. */
export interface CommandDefinition<T> {
  readonly id: VoidCommand;
  /** `target` is what it works with. */
  readonly run: (target: T) => void | Promise<void>;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogRecord {
  readonly level: LogLevel;
  readonly message: string;
  readonly error?: Error | undefined;
}

export type Logger = Readonly<Record<LogLevel, (message: string, error?: Error) => void>>;

/** No argument for `void` payloads and commands, exactly one otherwise. */
export type Arguments<T> = [T] extends [void] ? [] : [NoInfer<T>];

export interface App extends Readonly<BuiltinServices> {
  provide<K extends keyof BuiltinServices>(name: K, service: NoInfer<BuiltinServices[K]>): void;
  readonly events: {
    on<K extends keyof Events>(name: K, listener: (payload: Events[K]) => void | Promise<void>): () => void;
    /** `app.started` belongs to the kernel. */
    emit<K extends Exclude<keyof Events, 'app.started'>>(name: K, ...payload: Arguments<Events[K]>): void;
  };
  readonly commands: {
    register<K extends keyof Commands>(id: K, run: (argument: Commands[K]) => void | Promise<void>): () => void;
    /** Never rejects: failures are reported as `app.error`. */
    execute<K extends keyof Commands>(id: K, ...argument: Arguments<Commands[K]>): Promise<void>;
  };
  readonly log: Logger;
  /** A child process is about to own the terminal, so SIGINT is meant for it. Returns the release. */
  holdInterrupt(): () => void;
  /** Asks every plugin, then shuts down. Ignored while activation is already being undone. */
  exit(): Promise<void>;
}

export interface Plugin {
  readonly id: string;
  activate(app: App): void | Promise<void>;
  canExit?(): boolean | Promise<boolean>;
  deactivate?(): void | Promise<void>;
}
