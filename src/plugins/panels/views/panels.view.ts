// The two panels side by side.
import type { View } from 'dnjs-app/plugins/ui/contract';
import type { Panel } from '../panel.ts';
import { createPanelView, type PanelViewOptions } from './panel.view.ts';

export interface PanelsViewOptions extends PanelViewOptions {
  readonly panels: readonly [Panel, Panel];
}

export function createPanelsView(options: PanelsViewOptions): View {
  const [first, second] = options.panels;
  const left = createPanelView(first, options);
  const right = createPanelView(second, options);

  return {
    area: 'main',
    context: 'panel',
    layout({ width, height }) {
      const half = Math.floor(width / 2);
      return [
        {
          widget: left,
          x: 0,
          y: 0,
          width: half,
          height,
        },
        {
          widget: right,
          x: half,
          y: 0,
          width: width - half,
          height,
        },
      ];
    },
  };
}
