export interface GridConfig {
  thirds: { enabled: boolean };
  golden: { enabled: boolean; includeSpiral: boolean };
  columnar: { enabled: boolean; columns: number; gutterPx: number };
  center: { enabled: boolean; safeTitle: boolean; safeAction: boolean };
}

export const defaultGridConfig: GridConfig = {
  thirds: { enabled: false },
  golden: { enabled: false, includeSpiral: false },
  columnar: { enabled: false, columns: 12, gutterPx: 16 },
  center: { enabled: false, safeTitle: false, safeAction: false },
};
