import { appDataAccessor } from "./data-access";
import {
  FOCUS_CYCLE_STATUSES,
  INITIAL_BOTTLENECK_SELECTIONS,
  INITIAL_CAUSE_TREES,
  INITIAL_FOCUS_CYCLES,
  INITIAL_NODE_META,
  INITIAL_PATTERNS,
  INITIAL_PATTERN_NODE_LINKS,
  nodesData,
  type BottleneckSelection,
  type CauseTree,
  type FocusCycle,
  type FocusCycleStatus,
  type NodeId,
  type NodeMeta,
  type Pattern,
  type PatternNodeLink,
  type PatternStatus,
  type WorkflowStep,
} from "./domain";

export type DiagnosticState = {
  patterns: Pattern[];
  patternNodeLinks: PatternNodeLink[];
  causeTrees: CauseTree[];
  bottleneckSelections: BottleneckSelection[];
  focusCycles: FocusCycle[];
  nodeMeta: NodeMeta[];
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
};

export type CauseTreeDraft = {
  symptom: string;
  pattern: string;
  mechanism: string;
  repeatedCause: string;
  root: string;
  architecturalConclusion: string;
  test: string;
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
    causeTrees: Array.isArray(saved?.causeTrees)
      ? saved.causeTrees
          .map((causeTree) => normalizeCauseTree(causeTree))
          .filter((causeTree): causeTree is CauseTree => Boolean(causeTree))
      : INITIAL_CAUSE_TREES,
    bottleneckSelections,
    focusCycles: Array.isArray(saved?.focusCycles)
      ? saved.focusCycles
          .map((cycle) => normalizeFocusCycle(cycle, bottleneckSelections))
          .filter((cycle): cycle is FocusCycle => Boolean(cycle))
      : INITIAL_FOCUS_CYCLES,
    nodeMeta: Array.isArray(saved?.nodeMeta)
      ? saved.nodeMeta
          .map((item) => normalizeNodeMeta(item))
          .filter((item): item is NodeMeta => Boolean(item))
      : INITIAL_NODE_META,
  };
}

export function persistDiagnosticState(state: DiagnosticState) {
  appDataAccessor.saveDiagnosticState({
    patterns: state.patterns,
    patternNodeLinks: state.patternNodeLinks,
    causeTrees: state.causeTrees,
    bottleneckSelections: state.bottleneckSelections,
    focusCycles: state.focusCycles,
    nodeMeta: state.nodeMeta,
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

export function getLinkedPatternCountForNode(
  state: DiagnosticState,
  nodeId: NodeId,
) {
  return getPatternsForNode(state, nodeId).length;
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
  editingPatternId: Pattern["id"] | null,
): PatternEditorDraft {
  const editingPattern = findPatternById(state, editingPatternId);

  return {
    patternId: editingPattern?.id ?? "",
    title: editingPattern?.title ?? "",
    description: editingPattern?.rawDescription ?? "",
    frequency: editingPattern?.frequency ?? "",
    context: editingPattern?.context ?? "",
    trigger: editingPattern?.trigger ?? "",
    breakStage: editingPattern?.breakStage ?? "before_start",
    status: editingPattern?.status ?? "active",
  };
}

export function getActivePatternForNode(
  state: DiagnosticState,
  nodeId: NodeId,
  selectedPatternId: Pattern["id"] | null,
) {
  const linkedPatterns = getPatternsForNode(state, nodeId);
  const selectedPattern = findPatternById(state, selectedPatternId);

  if (selectedPattern && linkedPatterns.some((pattern) => pattern.id === selectedPattern.id)) {
    return selectedPattern;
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

export function getPatternLinkRole(
  state: DiagnosticState,
  patternId: Pattern["id"],
  nodeId: NodeId,
) {
  return (
    state.patternNodeLinks.find(
      (link) => link.patternId === patternId && link.nodeId === nodeId,
    )?.role ?? null
  );
}

export function getCauseTreeForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"] | null,
) {
  if (!patternId) {
    return null;
  }

  return state.causeTrees.find((causeTree) => causeTree.patternId === patternId) ?? null;
}

export function getCauseTreeDraft(
  state: DiagnosticState,
  patternId: Pattern["id"] | null,
): CauseTreeDraft {
  const causeTree = getCauseTreeForPattern(state, patternId);

  return {
    symptom: causeTree?.symptom ?? "",
    pattern: causeTree?.pattern ?? "",
    mechanism: causeTree?.mechanism ?? "",
    repeatedCause: causeTree?.repeatedCause ?? "",
    root: causeTree?.root ?? "",
    architecturalConclusion: causeTree?.architecturalConclusion ?? "",
    test: causeTree?.test ?? "",
  };
}

export function isCauseTreeComplete(causeTree: CauseTree | null) {
  if (!causeTree) {
    return false;
  }

  return [
    causeTree.symptom,
    causeTree.pattern,
    causeTree.mechanism,
    causeTree.repeatedCause,
    causeTree.root,
    causeTree.architecturalConclusion,
    causeTree.test,
  ].every((field) => field.trim().length > 0);
}

export function getWorkflowStepForPattern(
  state: DiagnosticState,
  patternId: Pattern["id"] | null,
): WorkflowStep {
  if (!patternId) {
    return "pattern";
  }

  const linkedNodes = getLinkedNodesForPattern(state, patternId);
  const causeTree = getCauseTreeForPattern(state, patternId);
  const bottleneck = getPrimaryBottleneckForPattern(state, patternId);
  const cycle = getActiveFocusCycleForPattern(state, patternId);

  if (linkedNodes.length === 0) {
    return "links";
  }

  if (!isCauseTreeComplete(causeTree)) {
    return "cause_tree";
  }

  if (!bottleneck) {
    return "bottleneck";
  }

  if (!cycle) {
    return "cycle";
  }

  return "cycle";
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

export function getActiveFocusCycle(state: DiagnosticState) {
  return (
    state.focusCycles.find((cycle) => cycle.status === "active") ??
    state.focusCycles[0] ??
    null
  );
}

export function getNodeMeta(state: DiagnosticState, nodeId: NodeId) {
  return state.nodeMeta.find((item) => item.nodeId === nodeId) ?? null;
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

function normalizeCauseTree(rawCauseTree: unknown) {
  if (!rawCauseTree || typeof rawCauseTree !== "object") {
    return null;
  }

  const candidate = rawCauseTree as Record<string, unknown>;
  const patternId =
    typeof candidate.patternId === "string" ? candidate.patternId.trim() : "";

  if (!patternId) {
    return null;
  }

  return {
    patternId,
    symptom: getStringField(candidate.symptom),
    pattern: getStringField(candidate.pattern),
    mechanism: getStringField(candidate.mechanism),
    repeatedCause: getStringField(candidate.repeatedCause),
    root: getStringField(candidate.root),
    architecturalConclusion: getStringField(candidate.architecturalConclusion),
    test: getStringField(candidate.test),
  };
}

function normalizeNodeMeta(rawNodeMeta: unknown) {
  if (!rawNodeMeta || typeof rawNodeMeta !== "object") {
    return null;
  }

  const candidate = rawNodeMeta as Record<string, unknown>;
  const nodeId =
    typeof candidate.nodeId === "string" && candidate.nodeId in nodesData
      ? (candidate.nodeId as NodeId)
      : null;

  if (!nodeId) {
    return null;
  }

  return {
    nodeId,
    note: getStringField(candidate.note),
    updatedAt: getStringField(candidate.updatedAt),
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

function getStringField(value: unknown) {
  return typeof value === "string" ? value : "";
}
