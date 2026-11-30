import type { GridKind } from '@ext/messaging/protocol';

export const GRIDS: Array<{ kind: GridKind; name: string; body: string }> = [
  { kind: 'thirds', name: 'Thirds', body: 'Two lines each way. Weight goes on the crossings.' },
  { kind: 'golden', name: 'Golden', body: 'The same idea at 38.2 and 61.8 percent.' },
  { kind: 'columnar', name: 'Columnar', body: 'One to 48 columns with 16px gutters. Twelve to start.' },
  { kind: 'center', name: 'Center', body: 'A center cross with safe-action and safe-title frames.' },
];
