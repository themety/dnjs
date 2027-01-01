// The object plugins see: the kernel members and the services provided at run time.
import type { App } from '../index.ts';

/** Not available as service names: `then` is probed by await, `plugins` is kept for external plugins. */
const RESERVED = ['then', 'plugins'];

export function createApp(api: object): App {
  // Every plugin shares these objects; none may replace what another one calls.
  for (const part of Object.values(api)) Object.freeze(part);
  const members = {
    ...api,
    provide(name: string, service: unknown): void {
      if (RESERVED.includes(name) || name in members) throw new Error(`service name not available: ${name}`);
      Object.defineProperty(members, name, { value: service, enumerable: true });
    },
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- services are added at run time by provide()
  return new Proxy(members, {
    get(target, name, receiver) {
      if (typeof name === 'symbol' || name === 'then' || name in target) return Reflect.get(target, name, receiver);
      throw new Error(`service not provided: ${name}`);
    },
    // Services appear only through provide() and never change.
    set: () => false,
    defineProperty: () => false,
    deleteProperty: () => false,
    setPrototypeOf: () => false,
    preventExtensions: () => false,
  }) as unknown as App;
}
