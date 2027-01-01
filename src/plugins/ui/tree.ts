// The widget tree of one frame: drawing it, and finding who gets the pointer.
import type { InputOf } from 'dnjs-app/plugins/input/contract';
import type { Position } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Placement, Surface, Widget } from './contract.ts';

/** A widget as drawn. */
export interface Node<W extends Widget = Widget> {
  readonly widget: W;
  readonly surface: Surface;
  readonly children: readonly Node[];
}

/** Draws `widget` and then its children over it. `failed` is told about what throws; the rest is drawn. */
export function drawTree<W extends Widget>(
  widget: W,
  surface: Surface,
  failed: (error: unknown) => void,
  focused = false,
): Node<W> {
  try {
    widget.draw?.(surface, focused);
  } catch (error) {
    failed(error);
  }
  // A widget that could not draw itself may still have children to show.
  let placements: readonly Placement[] = [];
  try {
    placements = widget.layout?.(surface, focused) ?? [];
  } catch (error) {
    failed(error);
  }
  const children = placements.map((place) =>
    drawTree(
      place.widget,
      surface.region(place.x, place.y, place.width, place.height),
      failed,
      place.focused ?? focused,
    ),
  );
  return {
    widget,
    surface,
    children,
  };
}

export function contains({ surface: { origin, width, height } }: Node, { x, y }: Position): boolean {
  return x >= origin.x && x < origin.x + width && y >= origin.y && y < origin.y + height;
}

/**
 * Offers an event, in screen coordinates, to the widgets of `node` under it: the innermost first, then its
 * parents until one takes it.
 */
export function deliver(node: Node, event: InputOf<'click' | 'wheel'>): boolean {
  const child = node.children.findLast((candidate) => contains(candidate, event));
  if (child && deliver(child, event)) {
    if (event.type === 'click') {
      node.widget.childPointed?.(child.widget);
    }
    return true;
  }
  const { origin } = node.surface;
  return (
    node.widget.pointer?.({
      ...event,
      x: event.x - origin.x,
      y: event.y - origin.y,
    }) ?? false
  );
}
