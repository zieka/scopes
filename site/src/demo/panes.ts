import type { HistogramMode } from '@ext/scopes/histogram';
import type { WaveformMode } from '@ext/scopes/waveform';

export const SCOPES = ['histogram', 'waveform', 'vectorscope'] as const;
export const PANES = [...SCOPES, 'grids'] as const;

export type Scope = (typeof SCOPES)[number];
export type Pane = (typeof PANES)[number];

export const isScope = (value: string | undefined): value is Scope => SCOPES.includes(value as Scope);
export const isPane = (value: string | undefined): value is Pane => PANES.includes(value as Pane);

// NOTE: first entry is the mode each scope starts in.
export const HISTOGRAM_MODES = [
  ['overlay', 'RGB'],
  ['parade', 'Parade'],
  ['luma', 'Luma'],
] as const satisfies readonly (readonly [HistogramMode, string])[];

export const WAVEFORM_MODES = [
  ['luma', 'Luma'],
  ['parade', 'Parade'],
  ['rgb', 'RGB'],
] as const satisfies readonly (readonly [WaveformMode, string])[];
