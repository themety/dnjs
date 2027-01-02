// The entries of all menus.
import type { MenuEntry, MenuRegistry } from './contract.ts';

export function createRegistry(changed: () => void): MenuRegistry {
  const all = new Set<MenuEntry>();

  const entries = (parent?: string): MenuEntry[] =>
    Array.from(all)
      .filter((entry) => entry.parent === parent && ('command' in entry || entries(entry.id).length > 0))
      .toSorted((a, b) => a.group - b.group || a.order - b.order);

  return {
    add(entry) {
      if ('id' in entry && Array.from(all).some((other) => 'id' in other && other.id === entry.id)) {
        throw new Error(`a menu with this id is there already: ${entry.id}`);
      }
      const registration = { ...entry };
      all.add(registration);
      changed();
      return () => {
        if (all.delete(registration)) {
          changed();
        }
      };
    },
    entries,
  };
}
