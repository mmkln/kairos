type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type DiagnosticSnapshot = {
  patterns: unknown[];
  patternNodeLinks: unknown[];
  causeTrees?: Record<string, unknown>[] | unknown[];
  bottleneckSelections?: unknown[];
  focusCycles?: unknown[];
  nodeMeta?: unknown[];
};

export type AppDataAccessor = {
  loadMarkers(): Record<string, string> | null;
  saveMarkers(markers: Record<string, string>): void;
  loadDiagnosticState(): DiagnosticSnapshot | null;
  saveDiagnosticState(snapshot: DiagnosticSnapshot): void;
};

const MARKERS_KEY = "kairos-markers-v1";
const DIAGNOSTIC_KEY = "kairos-diagnostic-v2";
const LEGACY_DIAGNOSTIC_KEYS = ["kairos-diagnostic-v1"];

function createStorageAccessor(storage: StorageLike): AppDataAccessor {
  return {
    loadMarkers() {
      return readJson<Record<string, string>>(storage, MARKERS_KEY);
    },
    saveMarkers(markers) {
      writeJson(storage, MARKERS_KEY, markers);
    },
    loadDiagnosticState() {
      for (const key of [DIAGNOSTIC_KEY, ...LEGACY_DIAGNOSTIC_KEYS]) {
        const snapshot = readJson<DiagnosticSnapshot>(storage, key);

        if (snapshot) {
          return snapshot;
        }
      }

      return null;
    },
    saveDiagnosticState(snapshot) {
      writeJson(storage, DIAGNOSTIC_KEY, snapshot);
    },
  };
}

function readJson<T>(storage: StorageLike, key: string) {
  try {
    const raw = storage.getItem(key);

    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageLike, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore persistence failures for now. Runtime state remains authoritative.
  }
}

function createBrowserStorage(): StorageLike {
  return window.localStorage;
}

export const appDataAccessor = createStorageAccessor(createBrowserStorage());
