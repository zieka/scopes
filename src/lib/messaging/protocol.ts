export type GridKind = 'thirds' | 'golden' | 'columnar' | 'center';
export type HistogramMode = 'overlay' | 'parade' | 'luma';

export interface GridSetPayload {
  /** Which grid to render, or null to clear all grids. */
  kind: GridKind | null;
  /** Hex color (#rrggbb). Used for strokes on all grids and tint on columnar. */
  color: string;
  /** Columnar-only: number of columns. Ignored for other kinds. */
  columns: number;
}

/** The content script's answer to `page/info`. */
export interface PageInfo {
  url: string;
  title: string;
  scroll: [number, number];
}

export type PanelToContent =
  | { type: 'capture/start'; streamId: string }
  | { type: 'capture/stop' }
  | ({ type: 'grid/set' } & GridSetPayload)
  | { type: 'histogram/mode'; mode: HistogramMode }
  | { type: 'page/info' };

export type ContentToPanel =
  | { type: 'capture/ready'; width: number; height: number }
  | { type: 'capture/error'; reason: string };
