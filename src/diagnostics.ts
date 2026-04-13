import { appDataAccessor } from "./data-access";
import {
  FOCUS_CYCLE_STATUSES,
  INITIAL_BOTTLENECK_SELECTIONS,
  INITIAL_FOCUS_CYCLES,
  INITIAL_PATTERNS,
  INITIAL_PATTERN_NODE_LINKS,
  nodesData,
  type BottleneckSelection,
  type FocusCycle,
  type FocusCycleStatus,
  type NodeId,
  type Pattern,
  type PatternNodeLink,
  type PatternNodeRole,
  type PatternStatus,
} from "./domain";

export type DiagnosticState = {
  patterns: Pattern[];
  patternNodeLinks: PatternNodeLink[];
  bottleneckSelections: BottleneckSelection[];
  focusCycles: FocusCycle[];
};

export type PatternEditorDraft = {
  patternId: string;
  title: string;
  description: string;
  frequency: string;
  context: string;
  trigger: string;
  breakStage: Pattern["breakStage"];
  status: PatternStatus;
  nodeRole: PatternNodeRole;
};

export function getInitialDiagnosticState(): DiagnosticState {
  const saved = appDataAccessor.loadDiagnosticState();
  const bottleneckSelections = Array.isArray(saved?.bottleneckSelections)
    ? (saved.bottleneckSelections as BottleneckSelection[])
    : INITIAL_BOTTLENECK_SELECTIONS;

  return {
    patterns: Array.isArray(saved?.patterns)
      ? (saved.patterns as Pattern[])
      : INITIAL_PATTERNS,
    patternNodeLinks: Array.isArray(saved?.patternNodeLinks)
      ? (saved.patternNodeLinks as PatternNodeLink[])
      : INITIAL_PATTERN_NODE_LINKS,
    bottleneckSelections,
    focusCycles: Array.isArray(saved?.focusCycles)
      ? saved.focusCycles
          .map((cycle) => normalizeFocusCycle(cycle, bottleneckSelections))
          .filter((cycle): cycle is FocusCycle => Boolean(cycle))
      : INITIAL_FOCUS_CYCLES,
  };
}

export function persistDiagnosticState(state: DiagnosticState) {
  appDataAccessor.saveDiagnosticState({
    patterns: state.patterns,
    patternNodeLinks: state.patternNodeLinks,
    bottleneckSelections: state.bottleneckSelections,
    focusCycles: state.focusCycles,
  });
}

export function getPatternLinksForNode(state: DiagnosticState, nodeId: NodeId) {
  return state.patternNodeLinks.filter((link) => link.nodeId === nodeId);
}

export function getPatternsForNode(state: DiagnosticState, nodeId: NodeId) {
  const patternIds = new Set(
    getPatternLinksForNode(state, nodeId).map((link) => link.patternId),
  );
  return state.patterns.filter((pattern) => patternIds.has(pattern.id));
}

export function findPatternById(
  state: DiagnosticState,
  id: Pattern["id"] | null,
) {
  if (!id) {
    return null;
  }

  return state.patterns.find((pattern) => pattern.id === id) ?? null;
}

export function getPatternEditorDraft(
  state: DiagnosticState,
  nodeId: NodeId,
  editingPatternId: Pattern["id"] | null,
): PatternEditorDraft {
  const editingPattern = findPatternById(state, editingPatternId);
  const nodeLink = editingPattern
    ? state.patternNodeLinks.find(
        (link) => link.patternId === editingPattern.id && link.nodeId === nodeId,
      ) ?? null
    : null;

  return {
    patternId: editingPattern?.id ?? "",
    title: editingPattern?.title ?? "",
    description: editingPattern?.rawDescription ?? "",
    frequency: editingPattern?.frequency ?? "",
    context: editingPattern?.context ?? "",
    trigger: editingPattern?.trigger ?? "",
    breakStage: editingPattern?.breakStage ?? "before_start",
    status: editingPattern?.status ?? "active",
    nodeRole: nodeLink?.role ?? "affected",
  };
}

export function getActivePatternForNode(
  state: DiagnosticState,
  nodeId: NodeId,
  editingPatternId: Pattern["id"] | null,
) {
  const linkedPatterns = getPatternsForNode(state, nodeId);
  const editingPattern = findPatternById(state, editingPatternId);

  if (editingPattern && linkedPatterns.some((pattern) => pattern.id === editingPattern.id)) {
    return editingPattern;
  }

  return linkedPatterns[0] ?? null;
}

export function getPrimaryBottleneckForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"] | null,
) {
  if (!patternId) {
    return null;
  }

  return (
    state.bottleneckSelections.find(
      (selection) => selection.patternId === patternId && selection.isPrimary,
    ) ?? null
  );
}

export function getLinkedNodesForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"],
) {
  return state.patternNodeLinks
    .filter((link) => link.patternId === patternId)
    .map((link) => ({
      nodeId: link.nodeId,
      title: nodesData[link.nodeId].title,
      role: link.role,
    }));
}

export function getActiveFocusCycleForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"] | null,
) {
  if (!patternId) {
    return null;
  }

  return state.focusCycles.find((cycle) => cycle.patternId === patternId) ?? null;
}

export function getLinkedPatternsForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"],
) {
  const linkedNodeIds = new Set(
    state.patternNodeLinks
      .filter((link) => link.patternId === patternId)
      .map((link) => link.nodeId),
  );

  return [...linkedNodeIds].map((nodeId) => ({
    nodeId,
    title: nodesData[nodeId].title,
  }));
}

function normalizeFocusCycle(
  rawCycle: unknown,
  bottleneckSelections: BottleneckSelection[],
) {
  if (!rawCycle || typeof rawCycle !== "object") {
    return null;
  }

  const candidate = rawCycle as Record<string, unknown>;
  const patternId = typeof candidate.patternId === "string" ? candidate.patternId : "";
  const reviewDate =
    typeof candidate.reviewDate === "string" ? candidate.reviewDate : "";
  const hypothesis =
    typeof candidate.hypothesis === "string" ? candidate.hypothesis : "";
  const intervention =
    typeof candidate.intervention === "string" ? candidate.intervention : "";
  const startDate =
    typeof candidate.startDate === "string" ? candidate.startDate : "";
  const primaryNodeId = getPrimaryNodeIdFromCycleCandidate(
    candidate,
    bottleneckSelections,
  );

  if (!patternId || !primaryNodeId) {
    return null;
  }

  return {
    id:
      typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id
        : `focus-cycle-${Date.now()}`,
    patternId,
    primaryBottleneckNodeId: primaryNodeId,
    hypothesis,
    intervention,
    successSignals: Array.isArray(candidate.successSignals)
      ? candidate.successSignals.filter(
          (signal): signal is string =>
            typeof signal === "string" && signal.trim().length > 0,
        )
      : [],
    startDate: startDate || reviewDate,
    reviewDate,
    status: isFocusCycleStatus(candidate.status) ? candidate.status : "active",
  };
}

function getPrimaryNodeIdFromCycleCandidate(
  candidate: Record<string, unknown>,
  bottleneckSelections: BottleneckSelection[],
) {
  if (
    typeof candidate.primaryBottleneckNodeId === "string" &&
    candidate.primaryBottleneckNodeId in nodesData
  ) {
    return candidate.primaryBottleneckNodeId as NodeId;
  }

  if (typeof candidate.patternId !== "string") {
    return null;
  }

  const primarySelection = bottleneckSelections.find(
    (selection) =>
      selection.patternId === candidate.patternId && selection.isPrimary,
  );

  return primarySelection?.nodeId ?? null;
}

function isFocusCycleStatus(value: unknown): value is FocusCycleStatus {
  return (
    typeof value === "string" &&
    FOCUS_CYCLE_STATUSES.includes(value as FocusCycleStatus)
  );
}
