export type GridKind = 'thirds' | 'golden' | 'columnar' | 'center';
export type HistogramMode = 'overlay' | 'parade' | 'luma';

export type SidePanelToContent =
  | { type: 'capture/start'; streamId: string }
  | { type: 'capture/stop' }
  | { type: 'grid/toggle'; kind: GridKind; enabled: boolean }
  | { type: 'histogram/mode'; mode: HistogramMode };

export type ContentToSidePanel =
  | { type: 'capture/ready' }
  | { type: 'capture/error'; reason: string };
