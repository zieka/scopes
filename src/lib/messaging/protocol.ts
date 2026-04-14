export type GridKind = 'thirds' | 'golden' | 'columnar' | 'center';
export type HistogramMode = 'overlay' | 'parade' | 'luma';

export type PanelToContent =
  | { type: 'capture/start'; streamId: string }
  | { type: 'capture/stop' }
  | { type: 'grid/toggle'; kind: GridKind; enabled: boolean }
  | { type: 'histogram/mode'; mode: HistogramMode };

export type ContentToPanel =
  | { type: 'capture/ready'; width: number; height: number }
  | { type: 'capture/error'; reason: string };
