import "./styles.css";
import { appDataAccessor } from "./data-access";
import {
  getActiveFocusCycle,
  findPatternById,
  getActiveFocusCycleForPattern,
  getActivePatternForNode,
  getCauseTreeDraft,
  getCauseTreeForPattern,
  getInitialDiagnosticState,
  getLinkedNodesForPattern,
  getLinkedPatternCountForNode,
  getNodeMeta,
  getPatternEditorDraft,
  getPatternLinkRole,
  getPatternsForNode,
  getPrimaryBottleneckForPattern,
  getWorkflowStepForPattern,
  isCauseTreeComplete,
  persistDiagnosticState,
  type DiagnosticState,
} from "./diagnostics";
import {
  BREAK_STAGES,
  DEFAULT_ZOOM,
  FOCUS_CYCLE_STATUSES,
  LOOP_LANE_Y,
  MARKER_STATES,
  MAX_ZOOM,
  MIN_ZOOM,
  PATTERN_LINK_ROLES,
  PATTERN_STATUSES,
  STAGE_FIT_PADDING,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  WHEEL_ZOOM_SENSITIVITY,
  WORKFLOW_STEPS,
  ZOOM_STEP,
  breakStageLabels,
  focusCycleStatusLabels,
  markerStyles,
  nodeLayout,
  nodeOrder,
  nodesData,
  patternRoleLabels,
  patternStatusLabels,
  workflowStepLabels,
  type AnchorSide,
  type BottleneckSelection,
   type BreakStage,
  type CauseTree,
  type EdgeKind,
  type FocusCycle,
  type FocusCycleStatus,
  type IconName,
  type MarkerState,
  type NodeMeta,
  type NodeId,
  type Pattern,
  type PatternNodeLink,
  type PatternStatus,
  type Point,
  type Rect,
  type StageLayoutMap,
  type WorkflowStep,
} from "./domain";

type MarkerMap = Partial<Record<NodeId, MarkerState>>;
type ViewMode =
  | "overview"
  | "systemMap"
  | "patterns"
  | "patternWorkspace"
  | "activeCycle";
type SidebarMode = "node" | null;
type PatternFilter = PatternStatus | "all";

type NodeDomRefs = {
  stageNode: HTMLDivElement;
  card: HTMLElement;
  markerBadge: HTMLButtonElement;
};

type StageSurfaceRef = {
  stageNode: HTMLDivElement;
};

type StageMountOptions<TId extends string, TRefs extends StageSurfaceRef> = {
  host: HTMLElement;
  ids: readonly TId[];
  layout: StageLayoutMap<TId>;
  getClassName: (id: TId) => string;
  setDataset: (wrapper: HTMLDivElement, id: TId) => void;
  render: (id: TId) => string;
  resolveRefs: (wrapper: HTMLDivElement, id: TId) => TRefs;
};

type AppRefs = {
  appLayout: HTMLElement;
  canvasRoot: HTMLElement;
  canvas: HTMLCanvasElement;
  mainView: HTMLElement;
  nodesHost: HTMLElement;
  sidebar: HTMLElement;
  sidebarContent: HTMLElement;
  zoomValue: HTMLOutputElement;
  zoomInButton: HTMLButtonElement;
  zoomOutButton: HTMLButtonElement;
  nodeRefs: Record<NodeId, NodeDomRefs>;
};

const diagnosticState = getInitialDiagnosticState();

const state: DiagnosticState & {
  markers: MarkerMap;
  viewMode: ViewMode;
  sidebarMode: SidebarMode;
  selectedNodeId: NodeId | null;
  selectedPatternId: Pattern["id"] | null;
  patternFilter: PatternFilter;
  zoom: number;
  panX: number;
  panY: number;
  editingPatternId: Pattern["id"] | null;
  pendingLinkedNodeId: NodeId | null;
} = {
  markers: getInitialMarkers(),
  viewMode: "overview",
  sidebarMode: null,
  selectedNodeId: null,
  selectedPatternId: diagnosticState.patterns[0]?.id ?? null,
  patternFilter: "all",
  zoom: DEFAULT_ZOOM,
  panX: 0,
  panY: 0,
  ...diagnosticState,
  editingPatternId: null,
  pendingLinkedNodeId: null,
};

const app = getAppRoot();
const refs = initApp();
let canvasFrame = 0;
let dragPanState:
  | {
      pointerId: number;
      startX: number;
      startY: number;
      startPanX: number;
      startPanY: number;
    }
  | null = null;
const viewportResizeObserver = new ResizeObserver(() => {
  syncZoomUi();
});

app.addEventListener("click", handleClick);
app.addEventListener("change", handleChange);
app.addEventListener("submit", handleSubmit);
app.addEventListener("keydown", handleKeydown);
document.addEventListener("keydown", handleGlobalKeydown);
window.addEventListener("resize", queueCanvasRender);
refs.canvasRoot.addEventListener("wheel", handleStageWheel, {
  passive: false,
});
refs.canvasRoot.addEventListener("pointerdown", handleCanvasPointerDown);
window.addEventListener("pointermove", handleCanvasPointerMove);
window.addEventListener("pointerup", handleCanvasPointerUp);
window.addEventListener("pointercancel", handleCanvasPointerUp);
viewportResizeObserver.observe(refs.canvasRoot);

syncNodeUi();
renderAppUi();

function initApp() {
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar" aria-label="Головна навігація">
        <div class="topbar__brand">
          <span class="topbar__eyebrow">Kairos V1</span>
          <strong>Системна діагностика</strong>
        </div>
        <nav class="topbar__nav">
          <button
            type="button"
            class="topbar__button"
            data-open-overview
            aria-label="Відкрити огляд"
          >
            Огляд
          </button>
          <button
            type="button"
            class="topbar__button"
            data-open-system-map
            aria-label="Відкрити карту системи"
          >
            Карта
          </button>
          <button
            type="button"
            class="topbar__button"
            data-open-patterns
            aria-label="Відкрити список патернів"
          >
            Патерни
          </button>
          <button
            type="button"
            class="topbar__button"
            data-open-active-cycle
            aria-label="Відкрити активний цикл"
          >
            Активний цикл
          </button>
        </nav>
      </header>

      <div class="app-layout" data-app-layout>
        <section class="main-view" data-main-view aria-label="Головний контент"></section>

        <main class="canvas" data-canvas-root aria-label="Канвас системи">
          <canvas
            class="system-canvas"
            data-system-canvas
            aria-label="Канвас зв’язків і контурів"
          ></canvas>
          <div class="system-nodes" data-system-nodes></div>
          <div class="system-stage-overlay" aria-hidden="false">
            <div class="canvas-toolbar" aria-label="Керування картою">
              <button
                type="button"
                class="canvas-toolbar__button"
                data-open-overview
                aria-label="Повернутися до огляду"
              >
                Огляд
              </button>
            </div>
            <div class="zoom-controls" aria-label="Керування масштабом">
              <button
                type="button"
                class="zoom-button"
                data-zoom-action="out"
                aria-label="Зменшити масштаб"
              >
                −
              </button>
              <output class="zoom-readout" data-zoom-value>100%</output>
              <button
                type="button"
                class="zoom-button"
                data-zoom-action="in"
                aria-label="Збільшити масштаб"
              >
                +
              </button>
            </div>
          </div>
        </main>

        <aside class="sidebar sidebar--hidden" data-sidebar aria-label="Бічна робоча панель">
          <div class="sidebar__content" data-sidebar-content></div>
        </aside>
      </div>
    </div>
  `;

  const appLayout = app.querySelector<HTMLElement>("[data-app-layout]");
  const canvasRoot = app.querySelector<HTMLElement>("[data-canvas-root]");
  const canvas = app.querySelector<HTMLCanvasElement>("[data-system-canvas]");
  const mainView = app.querySelector<HTMLElement>("[data-main-view]");
  const sidebar = app.querySelector<HTMLElement>("[data-sidebar]");
  const sidebarContent = app.querySelector<HTMLElement>(
    "[data-sidebar-content]",
  );
  const nodesHost = app.querySelector<HTMLElement>("[data-system-nodes]");
  const zoomValue = app.querySelector<HTMLOutputElement>("[data-zoom-value]");
  const zoomInButton = app.querySelector<HTMLButtonElement>(
    '[data-zoom-action="in"]',
  );
  const zoomOutButton = app.querySelector<HTMLButtonElement>(
    '[data-zoom-action="out"]',
  );

  if (
    !appLayout ||
    !canvasRoot ||
    !canvas ||
    !mainView ||
    !sidebar ||
    !sidebarContent ||
    !nodesHost ||
    !zoomValue ||
    !zoomInButton ||
    !zoomOutButton
  ) {
    throw new Error("Application shell did not initialize correctly.");
  }

  const nodeRefs = mountStageElements<NodeId, NodeDomRefs>({
    host: nodesHost,
    ids: nodeOrder,
    layout: nodeLayout,
    getClassName: (id) => `stage-node stage-node--${id}`,
    setDataset: (wrapper, id) => {
      wrapper.dataset.stageNodeId = id;
    },
    render: renderNode,
    resolveRefs: (wrapper, id) => {
      const card = wrapper.querySelector<HTMLElement>("[data-node-card]");
      const markerBadge = wrapper.querySelector<HTMLButtonElement>(
        "[data-cycle-marker]",
      );

      if (!card || !markerBadge) {
        throw new Error(`Node ${id} did not initialize correctly.`);
      }

      return {
        stageNode: wrapper,
        card,
        markerBadge,
      };
    },
  });

  return {
    appLayout,
    canvasRoot,
    canvas,
    mainView,
    nodesHost,
    sidebar,
    sidebarContent,
    zoomValue,
    zoomInButton,
    zoomOutButton,
    nodeRefs,
  } satisfies AppRefs;
}

function handleClick(event: Event) {
  const target = event.target as HTMLElement;
  const zoomButton = target.closest<HTMLElement>("[data-zoom-action]");

  if (zoomButton) {
    const action = zoomButton.dataset.zoomAction;

    if (action === "in") {
      setZoom(state.zoom + ZOOM_STEP);
    } else if (action === "out") {
      setZoom(state.zoom - ZOOM_STEP);
    }

    return;
  }

  if (target.closest("[data-open-overview]")) {
    openOverviewView();
    return;
  }

  if (target.closest("[data-open-system-map]")) {
    openSystemMapView();
    return;
  }

  if (target.closest("[data-open-patterns]")) {
    openPatternsView();
    return;
  }

  if (target.closest("[data-open-active-cycle]")) {
    openActiveCycleView();
    return;
  }

  const cycleButton = target.closest<HTMLElement>("[data-cycle-marker]");

  if (cycleButton) {
    const id = cycleButton.dataset.cycleMarker as NodeId;
    cycleMarker(id);
    return;
  }

  if (target.closest("[data-close-sidebar]")) {
    closeSidebar();
    return;
  }

  const selectPatternButton = target.closest<HTMLElement>("[data-select-pattern]");

  if (selectPatternButton) {
    openPatternWorkspace(selectPatternButton.dataset.selectPattern as Pattern["id"]);
    return;
  }

  const openPatternDetailButton = target.closest<HTMLElement>(
    "[data-open-pattern-detail]",
  );

  if (openPatternDetailButton) {
    openPatternWorkspace(
      openPatternDetailButton.dataset.openPatternDetail as Pattern["id"],
    );
    return;
  }

  const openLinkedNodeButton = target.closest<HTMLElement>("[data-open-linked-node]");

  if (openLinkedNodeButton) {
    selectNode(openLinkedNodeButton.dataset.openLinkedNode as NodeId);
    return;
  }

  const addPatternButton = target.closest<HTMLElement>("[data-add-pattern]");

  if (addPatternButton) {
    startPatternCreation();
    return;
  }

  const editPatternButton = target.closest<HTMLElement>("[data-edit-pattern]");

  if (editPatternButton) {
    openPatternWorkspace(editPatternButton.dataset.editPattern as Pattern["id"]);
    return;
  }

  const startPatternButton = target.closest<HTMLElement>("[data-start-pattern]");

  if (startPatternButton) {
    const linkedNodeId = (startPatternButton.dataset.startPattern as NodeId) ?? null;
    startPatternCreation(linkedNodeId);
    return;
  }

  const unlinkPatternButton = target.closest<HTMLElement>("[data-unlink-pattern]");

  if (unlinkPatternButton && state.selectedNodeId) {
    unlinkPatternFromNode(
      unlinkPatternButton.dataset.unlinkPattern as Pattern["id"],
      state.selectedNodeId,
    );
    return;
  }

  const selectBottleneckButton = target.closest<HTMLElement>(
    "[data-select-primary-bottleneck]",
  );

  if (selectBottleneckButton) {
    selectPrimaryBottleneck(
      selectBottleneckButton.dataset.patternId as Pattern["id"],
      selectBottleneckButton.dataset.selectPrimaryBottleneck as NodeId,
    );
    return;
  }

  const nodeCard = target.closest<HTMLElement>("[data-node-card]");

  if (nodeCard) {
    selectNode(nodeCard.dataset.nodeId as NodeId);
  }
}

function handleChange(event: Event) {
  const target = event.target as HTMLElement;
  const statusSelect = target.closest<HTMLSelectElement>("[data-status-select]");

  if (statusSelect) {
    const id = statusSelect.dataset.nodeId as NodeId;
    const nextState = statusSelect.value as MarkerState;
    setMarker(id, nextState);
    return;
  }

  const filterSelect = target.closest<HTMLSelectElement>("[data-pattern-filter]");

  if (!filterSelect) {
    return;
  }

  state.patternFilter = filterSelect.value as PatternFilter;

  if (
    state.selectedPatternId &&
    !getFilteredPatterns().some((pattern) => pattern.id === state.selectedPatternId)
  ) {
    state.selectedPatternId = getFilteredPatterns()[0]?.id ?? null;
  }

  renderAppUi();
}

function handleSubmit(event: Event) {
  const target = event.target as HTMLElement;
  const nodeMetaForm = target.closest<HTMLFormElement>("[data-node-note-form]");

  if (nodeMetaForm) {
    event.preventDefault();
    saveNodeMetaFromForm(nodeMetaForm);
    return;
  }

  const patternForm = target.closest<HTMLFormElement>("[data-pattern-form]");

  if (patternForm) {
    event.preventDefault();
    savePatternFromForm(patternForm);
    return;
  }

  const patternLinksForm = target.closest<HTMLFormElement>("[data-pattern-links-form]");

  if (patternLinksForm) {
    event.preventDefault();
    savePatternLinksFromForm(patternLinksForm);
    return;
  }

  const causeTreeForm = target.closest<HTMLFormElement>("[data-cause-tree-form]");

  if (causeTreeForm) {
    event.preventDefault();
    saveCauseTreeFromForm(causeTreeForm);
    return;
  }

  const focusCycleForm = target.closest<HTMLFormElement>("[data-focus-cycle-form]");

  if (focusCycleForm) {
    event.preventDefault();
    saveFocusCycleFromForm(focusCycleForm);
  }
}

function handleKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  const isActionKey = event.key === "Enter" || event.key === " ";

  if (!isActionKey) {
    return;
  }

  const cycleButton = target.closest<HTMLElement>("[data-cycle-marker]");

  if (cycleButton) {
    event.preventDefault();
    cycleMarker(cycleButton.dataset.cycleMarker as NodeId);
    return;
  }

  const nodeCard = target.closest<HTMLElement>("[data-node-card]");

  if (nodeCard) {
    event.preventDefault();
    selectNode(nodeCard.dataset.nodeId as NodeId);
  }
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey) {
    if (event.key === "=" || event.key === "+") {
      event.preventDefault();
      setZoom(state.zoom + ZOOM_STEP);
      return;
    }

    if (event.key === "-") {
      event.preventDefault();
      setZoom(state.zoom - ZOOM_STEP);
      return;
    }

    if (event.key === "0") {
      event.preventDefault();
      setZoom(DEFAULT_ZOOM);
      return;
    }
  }

  if (event.key === "Escape" && state.sidebarMode) {
    closeSidebar();
  }
}

function handleStageWheel(event: WheelEvent) {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    const delta = normalizeWheelDelta(event.deltaY, event.deltaMode);
    const nextZoom = state.zoom * Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY);

    setZoom(nextZoom, {
      clientX: event.clientX,
      clientY: event.clientY,
    });
    return;
  }

  event.preventDefault();
  const horizontalDelta =
    event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
  setPan(state.panX - horizontalDelta, state.panY - event.deltaY);
}

function handleCanvasPointerDown(event: PointerEvent) {
  if (event.button !== 0) {
    return;
  }

  const target = event.target as HTMLElement;

  if (
    target.closest("[data-node-card]") ||
    target.closest("[data-zoom-action]") ||
    target.closest(".system-stage-overlay")
  ) {
    return;
  }

  dragPanState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startPanX: state.panX,
    startPanY: state.panY,
  };

  refs.canvasRoot.classList.add("canvas--dragging");
  refs.canvasRoot.setPointerCapture(event.pointerId);
}

function handleCanvasPointerMove(event: PointerEvent) {
  if (!dragPanState || dragPanState.pointerId !== event.pointerId) {
    return;
  }

  const deltaX = event.clientX - dragPanState.startX;
  const deltaY = event.clientY - dragPanState.startY;

  setPan(dragPanState.startPanX + deltaX, dragPanState.startPanY + deltaY);
}

function handleCanvasPointerUp(event: PointerEvent) {
  if (!dragPanState || dragPanState.pointerId !== event.pointerId) {
    return;
  }

  if (refs.canvasRoot.hasPointerCapture(event.pointerId)) {
    refs.canvasRoot.releasePointerCapture(event.pointerId);
  }

  dragPanState = null;
  refs.canvasRoot.classList.remove("canvas--dragging");
}

function selectNode(id: NodeId | null) {
  if (state.selectedNodeId === id && state.sidebarMode === (id ? "node" : null)) {
    return;
  }

  state.viewMode = "systemMap";
  state.sidebarMode = id ? "node" : null;
  state.selectedNodeId = id;
  state.editingPatternId = null;
  state.pendingLinkedNodeId = null;
  syncNodeUi();
  renderAppUi();
}

function openOverviewView() {
  state.viewMode = "overview";
  state.sidebarMode = null;
  state.selectedNodeId = null;
  renderAppUi();
}

function openSystemMapView() {
  state.viewMode = "systemMap";
  renderAppUi();
}

function openPatternsView() {
  state.viewMode = "patterns";
  state.sidebarMode = null;
  state.selectedNodeId = null;
  state.pendingLinkedNodeId = null;
  renderAppUi();
}

function openPatternWorkspace(patternId?: Pattern["id"] | null) {
  state.viewMode = "patternWorkspace";
  state.sidebarMode = null;
  state.selectedNodeId = null;
  state.pendingLinkedNodeId = null;

  const explicitPattern = findPatternById(state, patternId ?? null);

  if (
    explicitPattern &&
    state.patternFilter !== "all" &&
    state.patternFilter !== explicitPattern.status
  ) {
    state.patternFilter = explicitPattern.status;
  }

  const nextPatternId =
    patternId === null
      ? null
      : patternId ?? state.selectedPatternId ?? getFilteredPatterns()[0]?.id ?? null;

  state.selectedPatternId = nextPatternId;
  state.editingPatternId = nextPatternId;
  renderAppUi();
}

function startPatternCreation(linkedNodeId: NodeId | null = null) {
  state.viewMode = "patternWorkspace";
  state.sidebarMode = null;
  state.selectedNodeId = null;
  state.selectedPatternId = null;
  state.editingPatternId = null;
  state.pendingLinkedNodeId = linkedNodeId;
  renderAppUi();
}

function openActiveCycleView() {
  state.viewMode = "activeCycle";
  state.sidebarMode = null;
  state.selectedNodeId = null;
  state.pendingLinkedNodeId = null;
  renderAppUi();
}

function closeSidebar() {
  state.sidebarMode = null;
  state.selectedNodeId = null;
  syncNodeUi();
  renderAppUi();
}

function unlinkPatternFromNode(patternId: Pattern["id"], nodeId: NodeId) {
  state.patternNodeLinks = state.patternNodeLinks.filter(
    (link) => !(link.patternId === patternId && link.nodeId === nodeId),
  );
  persistDiagnosticState(state);

  if (state.editingPatternId === patternId) {
    state.editingPatternId = null;
  }

  renderAppUi();
}

function savePatternFromForm(form: HTMLFormElement) {
  const formData = new FormData(form);
  const patternId = String(formData.get("pattern_id") || "").trim();
  const title = String(formData.get("title") || "").trim();
  const rawDescription = String(formData.get("description") || "").trim();

  if (!title || !rawDescription) {
    return;
  }

  const pattern: Pattern = {
    id: patternId || createPatternId(),
    title,
    rawDescription,
    frequency: String(formData.get("frequency") || "").trim() || "невідомо",
    context: String(formData.get("context") || "").trim() || "—",
    trigger: String(formData.get("trigger") || "").trim() || "—",
    breakStage: String(formData.get("break_stage") || "before_start") as BreakStage,
    status: String(formData.get("status") || "active") as PatternStatus,
    createdAt:
      findPatternById(state, patternId)?.createdAt ??
      new Date().toISOString().slice(0, 10),
  };
  const existingPatternIndex = state.patterns.findIndex(
    (candidate) => candidate.id === pattern.id,
  );

  if (existingPatternIndex >= 0) {
    state.patterns = state.patterns.map((candidate) =>
      candidate.id === pattern.id ? pattern : candidate,
    );
  } else {
    state.patterns = [pattern, ...state.patterns];
  }
  if (
    !patternId &&
    state.pendingLinkedNodeId &&
    !state.patternNodeLinks.some(
      (link) =>
        link.patternId === pattern.id && link.nodeId === state.pendingLinkedNodeId,
    )
  ) {
    state.patternNodeLinks = [
      ...state.patternNodeLinks,
      {
        patternId: pattern.id,
        nodeId: state.pendingLinkedNodeId,
        role: "affected",
      },
    ];
  }

  if (
    state.patternFilter !== "all" &&
    state.patternFilter !== pattern.status
  ) {
    state.patternFilter = pattern.status;
  }

  state.selectedPatternId = pattern.id;
  state.editingPatternId = pattern.id;
  state.pendingLinkedNodeId = null;
  persistDiagnosticState(state);
  renderAppUi();
}

function savePatternLinksFromForm(form: HTMLFormElement) {
  const formData = new FormData(form);
  const patternId = String(formData.get("pattern_id") || "").trim() as Pattern["id"];

  if (!patternId) {
    return;
  }

  const nextLinks: PatternNodeLink[] = [];

  for (const nodeId of nodeOrder) {
    const value = String(formData.get(`node_link_${nodeId}`) || "").trim();

    if (!value) {
      continue;
    }

    nextLinks.push({
      patternId,
      nodeId,
      role: value as (typeof PATTERN_LINK_ROLES)[number],
    });
  }

  state.patternNodeLinks = [
    ...state.patternNodeLinks.filter((link) => link.patternId !== patternId),
    ...nextLinks,
  ];

  const primarySelection = getPrimaryBottleneckForPattern(state, patternId);
  const primaryStillLinked = primarySelection
    ? nextLinks.some((link) => link.nodeId === primarySelection.nodeId)
    : true;

  if (!primaryStillLinked) {
    state.bottleneckSelections = state.bottleneckSelections.filter(
      (selection) => selection.patternId !== patternId,
    );
    state.focusCycles = state.focusCycles.filter((cycle) => cycle.patternId !== patternId);
  }

  persistDiagnosticState(state);
  renderAppUi();
}

function saveCauseTreeFromForm(form: HTMLFormElement) {
  const formData = new FormData(form);
  const patternId = String(formData.get("pattern_id") || "").trim() as Pattern["id"];

  if (!patternId) {
    return;
  }

  const nextCauseTree: CauseTree = {
    patternId,
    symptom: String(formData.get("symptom") || "").trim(),
    pattern: String(formData.get("pattern") || "").trim(),
    mechanism: String(formData.get("mechanism") || "").trim(),
    repeatedCause: String(formData.get("repeated_cause") || "").trim(),
    root: String(formData.get("root") || "").trim(),
    architecturalConclusion: String(
      formData.get("architectural_conclusion") || "",
    ).trim(),
    test: String(formData.get("test") || "").trim(),
  };

  state.causeTrees = [
    ...state.causeTrees.filter((item) => item.patternId !== patternId),
    nextCauseTree,
  ];

  persistDiagnosticState(state);
  renderAppUi();
}

function saveNodeMetaFromForm(form: HTMLFormElement) {
  const formData = new FormData(form);
  const nodeId = String(formData.get("node_id") || "").trim() as NodeId;

  if (!nodeId) {
    return;
  }

  const nextNodeMeta: NodeMeta = {
    nodeId,
    note: String(formData.get("note") || "").trim(),
    updatedAt: getTodayStamp(),
  };

  state.nodeMeta = [
    ...state.nodeMeta.filter((item) => item.nodeId !== nodeId),
    nextNodeMeta,
  ];

  persistDiagnosticState(state);
  renderAppUi();
}

function selectPrimaryBottleneck(patternId: Pattern["id"], nodeId: NodeId) {
  const nextSelection: BottleneckSelection = {
    id: `bsel-${patternId}-primary`,
    patternId,
    nodeId,
    isPrimary: true,
    notes: "",
  };

  state.bottleneckSelections = [
    ...state.bottleneckSelections.filter((selection) => selection.patternId !== patternId),
    nextSelection,
  ];
  persistDiagnosticState(state);
  renderAppUi();
}

function saveFocusCycleFromForm(form: HTMLFormElement) {
  const formData = new FormData(form);
  const cycleId = String(formData.get("cycle_id") || "").trim() || createFocusCycleId();
  const patternId = String(formData.get("pattern_id") || "").trim() as Pattern["id"];
  const primaryBottleneckNodeId = String(
    formData.get("primary_bottleneck_node_id") || "",
  ).trim() as NodeId;

  if (!patternId || !primaryBottleneckNodeId) {
    return;
  }

  const selectedStatus = String(formData.get("status") || "active") as FocusCycleStatus;
  const nextCycle: FocusCycle = {
    id: cycleId,
    patternId,
    primaryBottleneckNodeId,
    hypothesis: String(formData.get("hypothesis") || "").trim(),
    intervention: String(formData.get("intervention") || "").trim(),
    successSignals: String(formData.get("success_signals") || "")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean),
    startDate: String(formData.get("start_date") || "").trim(),
    reviewDate: String(formData.get("review_date") || "").trim(),
    status: selectedStatus,
  };

  state.focusCycles = state.focusCycles
    .filter((cycle) => cycle.patternId !== patternId)
    .map((cycle) =>
      selectedStatus === "active" && cycle.status === "active"
        ? { ...cycle, status: "paused" }
        : cycle,
    );
  state.focusCycles = [nextCycle, ...state.focusCycles];

  state.viewMode = "activeCycle";
  state.selectedPatternId = patternId;
  persistDiagnosticState(state);
  renderAppUi();
}

function cycleMarker(id: NodeId) {
  const current = state.markers[id] ?? "UNKNOWN";
  const nextIndex = (MARKER_STATES.indexOf(current) + 1) % MARKER_STATES.length;
  setMarker(id, MARKER_STATES[nextIndex]);
}

function setMarker(id: NodeId, nextState: MarkerState) {
  if (state.markers[id] === nextState) {
    return;
  }

  state.markers = { ...state.markers, [id]: nextState };
  persistMarkers(state.markers);
  syncNodeUi();
  renderAppUi();
}

function syncNodeUi() {
  for (const id of nodeOrder) {
    const refsForNode = refs.nodeRefs[id];
    const markerState = state.markers[id] ?? "UNKNOWN";
    const marker = markerStyles[markerState];
    const isSelected = state.selectedNodeId === id;

    refsForNode.card.classList.toggle("node-card--selected", isSelected);
    refsForNode.card.setAttribute("aria-pressed", String(isSelected));
    refsForNode.card.setAttribute(
      "aria-label",
      `Відкрити вузол ${nodesData[id].title}`,
    );

    refsForNode.markerBadge.className = `marker-badge ${marker.className}`;
    refsForNode.markerBadge.setAttribute(
      "aria-label",
      `Перемкнути статус ${nodesData[id].title}`,
    );
    refsForNode.markerBadge.innerHTML = `
      ${renderIcon(marker.icon, "marker-badge__icon")}
      <span>${marker.label}</span>
    `;
  }
}

function renderSidebar() {
  if (state.sidebarMode !== "node" || !state.selectedNodeId) {
    refs.sidebar.classList.add("sidebar--hidden");
    refs.sidebarContent.innerHTML = "";
    return;
  }

  refs.sidebar.classList.remove("sidebar--hidden");
  refs.sidebarContent.innerHTML = renderSidebarInner(
    state.selectedNodeId,
    nodesData[state.selectedNodeId],
  );
}

function renderMainView() {
  refs.mainView.innerHTML = (() => {
    switch (state.viewMode) {
      case "overview":
        return renderOverviewView();
      case "systemMap":
        return renderSystemMapView();
      case "patterns":
        return renderPatternsView();
      case "patternWorkspace":
        return renderPatternWorkspaceView();
      case "activeCycle":
        return renderActiveCycleView();
      default:
        return "";
    }
  })();
}

function renderAppUi() {
  renderMainView();
  renderSidebar();
  syncLayoutUi();
  syncZoomUi();
}

function syncLayoutUi() {
  const isMapView = state.viewMode === "systemMap";

  refs.appLayout.classList.toggle("app-layout--map", isMapView);
  refs.appLayout.classList.toggle("app-layout--focus", !isMapView);
  refs.canvasRoot.classList.toggle("canvas--hidden", !isMapView);

  syncTopbarButton("[data-open-overview]", state.viewMode === "overview");
  syncTopbarButton("[data-open-system-map]", isMapView);
  syncTopbarButton(
    "[data-open-patterns]",
    state.viewMode === "patterns" || state.viewMode === "patternWorkspace",
  );
  syncTopbarButton("[data-open-active-cycle]", state.viewMode === "activeCycle");
}

function syncTopbarButton(selector: string, isActive: boolean) {
  for (const button of app.querySelectorAll<HTMLElement>(selector)) {
    button.classList.toggle("topbar__button--active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }
}

function getPatternRoles(nodeId: NodeId, patternId: Pattern["id"]) {
  return state.patternNodeLinks
    .filter((link) => link.nodeId === nodeId && link.patternId === patternId)
    .map((link) => patternRoleLabels[link.role]);
}

function createPatternId() {
  return `pattern-${Date.now()}`;
}

function createFocusCycleId() {
  return `focus-cycle-${Date.now()}`;
}

function getTodayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function renderEntitySection(
  title: string,
  items: string[],
  emptyText: string,
  variant: "neutral" | "accent" = "neutral",
) {
  return `
    <section class="panel-section panel-section--${variant}">
      <h3>${escapeHtml(title)}</h3>
      ${
        items.length > 0
          ? `
            <div class="entity-stack">
              ${items.join("")}
            </div>
          `
          : `
            <div class="panel-empty">
              ${escapeHtml(emptyText)}
            </div>
          `
      }
    </section>
  `;
}

function renderPatternCard(nodeId: NodeId, pattern: Pattern) {
  const roles = getPatternRoles(nodeId, pattern.id);

  return `
    <article class="entity-card entity-card--pattern">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Пов’язаний патерн</p>
        <h4>${escapeHtml(pattern.title)}</h4>
      </div>
      <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
      <div class="entity-chip-row">
        <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
        <span class="entity-chip">${escapeHtml(pattern.frequency)}</span>
        <span class="entity-chip">${escapeHtml(patternStatusLabels[pattern.status])}</span>
        ${roles
          .map((role) => `<span class="entity-chip entity-chip--subtle">${escapeHtml(role)}</span>`)
          .join("")}
      </div>
      <dl class="entity-meta">
        <div>
          <dt>Trigger</dt>
          <dd>${escapeHtml(pattern.trigger)}</dd>
        </div>
        <div>
          <dt>Context</dt>
          <dd>${escapeHtml(pattern.context)}</dd>
        </div>
      </dl>
      <div class="entity-actions">
        <button
          type="button"
          class="mini-button"
          data-open-pattern-detail="${pattern.id}"
        >
          Відкрити маршрут
        </button>
        <button
          type="button"
          class="mini-button mini-button--danger"
          data-unlink-pattern="${pattern.id}"
        >
          Відв’язати
        </button>
      </div>
    </article>
  `;
}

function renderPatternEditor() {
  const draft = getPatternEditorDraft(state, state.editingPatternId);
  const isEditing = Boolean(draft.patternId);

  return `
    <section class="panel-section panel-section--accent">
      <div class="panel-section__split">
        <h3>${isEditing ? "Опис патерну" : "Новий патерн"}</h3>
        <button
          type="button"
          class="mini-button"
          data-add-pattern
        >
          Новий патерн
        </button>
      </div>

      <form class="editor-form" data-pattern-form>
        <input type="hidden" name="pattern_id" value="${escapeHtml(draft.patternId)}" />

        <label class="field">
          <span class="field__label">Назва патерну</span>
          <input
            class="field__input"
            type="text"
            name="title"
            value="${escapeHtml(draft.title)}"
            placeholder="Напр. Не можу вибрати шлях"
            required
          />
        </label>

        <label class="field">
          <span class="field__label">Що повторюється</span>
          <textarea
            class="field__input field__input--textarea"
            name="description"
            placeholder="Що саме повторюється"
            required
          >${escapeHtml(draft.description)}</textarea>
        </label>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Коли це повторюється</span>
            <input
              class="field__input"
              type="text"
              name="frequency"
              value="${escapeHtml(draft.frequency)}"
              placeholder="повторювано"
            />
          </label>

          <label class="field">
            <span class="field__label">Де рветься цикл</span>
            <select class="field__input" name="break_stage">
              ${BREAK_STAGES.map((stage) => `
                <option value="${stage}" ${draft.breakStage === stage ? "selected" : ""}>
                  ${escapeHtml(breakStageLabels[stage])}
                </option>
              `).join("")}
            </select>
          </label>
        </div>

        <label class="field">
          <span class="field__label">Контекст</span>
          <input
            class="field__input"
            type="text"
            name="context"
            value="${escapeHtml(draft.context)}"
            placeholder="У якому контексті це з’являється"
          />
        </label>

        <label class="field">
          <span class="field__label">Що запускає патерн</span>
          <input
            class="field__input"
            type="text"
            name="trigger"
            value="${escapeHtml(draft.trigger)}"
            placeholder="Що запускає патерн"
          />
        </label>

        <label class="field">
          <span class="field__label">Статус</span>
          <select class="field__input" name="status">
            ${PATTERN_STATUSES.map((status) => `
              <option value="${status}" ${draft.status === status ? "selected" : ""}>
                ${escapeHtml(patternStatusLabels[status])}
              </option>
            `).join("")}
          </select>
        </label>

        ${
          state.pendingLinkedNodeId
            ? `
              <div class="panel-note">
                Після збереження патерн буде одразу прив’язаний до вузла
                <strong>${escapeHtml(nodesData[state.pendingLinkedNodeId].title)}</strong>.
              </div>
            `
            : ""
        }

        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            ${isEditing ? "Оновити патерн" : "Створити патерн"}
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderPatternLinksEditor(pattern: Pattern | null) {
  if (!pattern) {
    return renderEntitySection(
      "Крок 2. Прив’язати вузли",
      [],
      "Спочатку збережи патерн, щоб прив’язати його до карти системи.",
    );
  }

  return `
    <section class="panel-section">
      <div class="panel-section__split">
        <h3>Крок 2. Прив’язати вузли</h3>
        <span class="section-hint">Які вузли реально беруть участь у цьому збої</span>
      </div>
      <form class="editor-form" data-pattern-links-form>
        <input type="hidden" name="pattern_id" value="${escapeHtml(pattern.id)}" />
        <div class="link-grid">
          ${nodeOrder
            .map((nodeId) => {
              const selectedRole = getPatternLinkRole(state, pattern.id, nodeId) ?? "";

              return `
                <label class="link-card">
                  <span class="link-card__title">${escapeHtml(nodesData[nodeId].title)}</span>
                  <span class="link-card__copy">${escapeHtml(nodesData[nodeId].description)}</span>
                  <select class="field__input" name="node_link_${nodeId}">
                    <option value="">Не прив’язано</option>
                    ${PATTERN_LINK_ROLES.map(
                      (role) => `
                        <option value="${role}" ${selectedRole === role ? "selected" : ""}>
                          ${escapeHtml(patternRoleLabels[role])}
                        </option>
                      `,
                    ).join("")}
                  </select>
                </label>
              `;
            })
            .join("")}
        </div>
        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            Зберегти прив’язки
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderCauseTreeEditor(pattern: Pattern | null) {
  if (!pattern) {
    return renderEntitySection(
      "Крок 3. Ланцюг причин",
      [],
      "Спочатку створи або відкрий патерн.",
    );
  }

  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);

  if (linkedNodes.length === 0) {
    return renderEntitySection(
      "Крок 3. Ланцюг причин",
      [],
      "Спочатку прив’яжи патерн до вузлів. Інакше ланцюг причин буде відірваний від карти.",
    );
  }

  const draft = getCauseTreeDraft(state, pattern.id);

  return `
    <section class="panel-section">
      <div class="panel-section__split">
        <h3>Крок 3. Ланцюг причин</h3>
        <span class="section-hint">Дійти не до інсайту, а до перевірки</span>
      </div>
      <form class="editor-form" data-cause-tree-form>
        <input type="hidden" name="pattern_id" value="${escapeHtml(pattern.id)}" />

        <label class="field">
          <span class="field__label">Симптом</span>
          <textarea class="field__input field__input--textarea" name="symptom">${escapeHtml(draft.symptom)}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Як саме повторюється патерн</span>
          <textarea class="field__input field__input--textarea" name="pattern">${escapeHtml(draft.pattern)}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Механізм</span>
          <textarea class="field__input field__input--textarea" name="mechanism">${escapeHtml(draft.mechanism)}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Повторювана причина</span>
          <textarea class="field__input field__input--textarea" name="repeated_cause">${escapeHtml(draft.repeatedCause)}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Корінь</span>
          <textarea class="field__input field__input--textarea" name="root">${escapeHtml(draft.root)}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Архітектурний висновок</span>
          <textarea class="field__input field__input--textarea" name="architectural_conclusion">${escapeHtml(
            draft.architecturalConclusion,
          )}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Перевірка</span>
          <textarea class="field__input field__input--textarea" name="test">${escapeHtml(draft.test)}</textarea>
        </label>

        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            Зберегти ланцюг причин
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderPrimaryBottleneckSection(activePattern: Pattern | null) {
  if (!activePattern) {
    return renderEntitySection(
      "Крок 4. Що стримує систему найбільше",
      [],
      "Спочатку обери патерн, для якого треба стиснути проблему до одного вузла.",
    );
  }

  const linkedNodes = getLinkedNodesForPattern(state, activePattern.id);
  const causeTree = getCauseTreeForPattern(state, activePattern.id);

  if (linkedNodes.length === 0) {
    return renderEntitySection(
      "Крок 4. Що стримує систему найбільше",
      [],
      "Спочатку прив’яжи вузли до патерну.",
    );
  }

  if (!isCauseTreeComplete(causeTree)) {
    return renderEntitySection(
      "Крок 4. Що стримує систему найбільше",
      [],
      "Спочатку заповни дерево причин. Інакше вибір головного обмеження буде довільним.",
    );
  }

  const selection = getPrimaryBottleneckForPattern(state, activePattern.id);

  return `
    <section class="panel-section">
      <div class="panel-section__split">
        <h3>Крок 4. Що стримує систему найбільше</h3>
        <span class="section-hint">Обери один вузол, через який збій зараз реально тримається</span>
      </div>
      <div class="bottleneck-selector">
        ${linkedNodes
          .map(
            (link) => `
              <button
                type="button"
                class="bottleneck-button ${
                  selection?.nodeId === link.nodeId ? "bottleneck-button--active" : ""
                }"
                data-select-primary-bottleneck="${link.nodeId}"
                data-pattern-id="${activePattern.id}"
              >
                <span>${escapeHtml(link.title)}</span>
                <small>${escapeHtml(patternRoleLabels[link.role])}</small>
              </button>
            `,
          )
          .join("")}
      </div>
      ${
        selection
          ? `
            <div class="panel-note">
              У фокусі зараз вузол: <strong>${escapeHtml(
                nodesData[selection.nodeId].title,
              )}</strong>
            </div>
          `
          : `
            <div class="panel-empty">Ще не вибрано вузол, який стримує систему найбільше.</div>
          `
      }
    </section>
  `;
}

function renderFocusCycleEditor(activePattern: Pattern | null) {
  if (!activePattern) {
    return renderEntitySection(
      "Крок 5. Найближча перевірка",
      [],
      "Спочатку обери патерн для створення активного циклу.",
    );
  }

  const selection = getPrimaryBottleneckForPattern(state, activePattern.id);

  if (!selection) {
    return renderEntitySection(
      "Крок 5. Найближча перевірка",
      [],
      "Спочатку вибери вузол, який стримує систему найбільше для цього патерну.",
    );
  }

  const cycle = getActiveFocusCycleForPattern(state, activePattern.id);
  const signals = cycle?.successSignals.join("\n") ?? "";
  const cycleStartDate = cycle?.startDate ?? activePattern.createdAt;

  return `
    <section class="panel-section">
      <div class="panel-section__split">
        <h3>Крок 5. Найближча перевірка</h3>
        <span class="section-hint">Одна сильна гіпотеза і одна чітка дія</span>
      </div>
      <form class="editor-form" data-focus-cycle-form>
        <input type="hidden" name="cycle_id" value="${escapeHtml(cycle?.id ?? "")}" />
        <input type="hidden" name="pattern_id" value="${escapeHtml(activePattern.id)}" />
        <input type="hidden" name="primary_bottleneck_node_id" value="${escapeHtml(selection.nodeId)}" />

        <div class="panel-note">
          У центрі перевірки зараз: <strong>${escapeHtml(nodesData[selection.nodeId].title)}</strong>
        </div>

        <label class="field">
          <span class="field__label">Гіпотеза</span>
          <textarea class="field__input field__input--textarea" name="hypothesis">${escapeHtml(cycle?.hypothesis ?? "")}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Інтервенція</span>
          <textarea class="field__input field__input--textarea" name="intervention">${escapeHtml(cycle?.intervention ?? "")}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Сигнали прогресу</span>
          <textarea class="field__input field__input--textarea" name="success_signals">${escapeHtml(signals)}</textarea>
        </label>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Дата старту</span>
            <input class="field__input" type="date" name="start_date" value="${escapeHtml(cycleStartDate)}" />
          </label>
          <label class="field">
            <span class="field__label">Дата перегляду</span>
            <input class="field__input" type="date" name="review_date" value="${escapeHtml(cycle?.reviewDate ?? "")}" />
          </label>
        </div>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Статус циклу</span>
            <select class="field__input" name="status">
              ${FOCUS_CYCLE_STATUSES
                .map(
                  (status) => `
                    <option value="${status}" ${(cycle?.status ?? "active") === status ? "selected" : ""}>
                      ${escapeHtml(focusCycleStatusLabels[status])}
                    </option>
                  `,
                )
                .join("")}
            </select>
          </label>
        </div>

        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            ${cycle ? "Оновити цикл" : "Запустити цикл"}
          </button>
        </div>
      </form>
    </section>
  `;
}

function getFilteredPatterns() {
  return state.patternFilter === "all"
    ? state.patterns
    : state.patterns.filter((pattern) => pattern.status === state.patternFilter);
}

function renderPatternListCard(pattern: Pattern, actionLabel = "Відкрити") {
  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);
  const nextStep = getWorkflowStepForPattern(state, pattern.id);

  return `
    <article class="entity-card entity-card--pattern-list">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Патерн</p>
        <h4>${escapeHtml(pattern.title)}</h4>
      </div>
      <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
      <div class="entity-chip-row">
        <span class="entity-chip">${escapeHtml(patternStatusLabels[pattern.status])}</span>
        <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
        <span class="entity-chip entity-chip--subtle">${linkedNodes.length} вузлів</span>
        <span class="entity-chip entity-chip--subtle">Далі: ${escapeHtml(workflowStepLabels[nextStep])}</span>
      </div>
      <div class="entity-actions">
        <button
          type="button"
          class="mini-button"
          data-open-pattern-detail="${pattern.id}"
        >
          ${escapeHtml(actionLabel)}
        </button>
      </div>
    </article>
  `;
}

function renderFocusCycleSummary(cycle: FocusCycle) {
  return `
    <article class="entity-card entity-card--focus">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Активний цикл</p>
        <h4>${escapeHtml(focusCycleStatusLabels[cycle.status])}</h4>
      </div>
      <dl class="entity-meta entity-meta--compact">
        <div><dt>Старт</dt><dd>${escapeHtml(cycle.startDate || "—")}</dd></div>
        <div><dt>Перегляд</dt><dd>${escapeHtml(cycle.reviewDate || "—")}</dd></div>
        <div><dt>Точка стримування</dt><dd>${escapeHtml(nodesData[cycle.primaryBottleneckNodeId].title)}</dd></div>
        <div><dt>Гіпотеза</dt><dd>${escapeHtml(cycle.hypothesis || "—")}</dd></div>
      </dl>
    </article>
  `;
}

function getRiskNodeIds() {
  return nodeOrder.filter((nodeId) => {
    const markerState = state.markers[nodeId] ?? "UNKNOWN";
    return markerState === "RISK" || markerState === "BOTTLENECK";
  });
}

function getCompletedStepCount(pattern: Pattern) {
  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);
  const causeTree = getCauseTreeForPattern(state, pattern.id);
  const bottleneck = getPrimaryBottleneckForPattern(state, pattern.id);
  const cycle = getActiveFocusCycleForPattern(state, pattern.id);

  return (
    1 +
    (linkedNodes.length > 0 ? 1 : 0) +
    (isCauseTreeComplete(causeTree) ? 1 : 0) +
    (bottleneck ? 1 : 0) +
    (cycle ? 1 : 0)
  );
}

function renderOverviewScoreGrid() {
  const activeCycle = getActiveFocusCycle(state);
  const inProgressPatterns = state.patterns.filter(
    (pattern) => getWorkflowStepForPattern(state, pattern.id) !== "cycle",
  );
  const riskNodeIds = getRiskNodeIds();

  return `
    <section class="panel-section">
      <h3>Операційний стан</h3>
      <div class="score-grid">
        <div class="score-grid__total">
          <span>Патерни</span>
          <strong>${state.patterns.length}</strong>
        </div>
        <div>
          <span>Незавершені</span>
          <strong>${inProgressPatterns.length}</strong>
        </div>
        <div>
          <span>Ризикові вузли</span>
          <strong>${riskNodeIds.length}</strong>
        </div>
        <div>
          <span>Активний цикл</span>
          <strong>${activeCycle ? "1" : "0"}</strong>
        </div>
      </div>
    </section>
  `;
}

function renderPatternWorkspaceRail(pattern: Pattern) {
  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);
  const causeTree = getCauseTreeForPattern(state, pattern.id);
  const bottleneck = getPrimaryBottleneckForPattern(state, pattern.id);
  const cycle = getActiveFocusCycleForPattern(state, pattern.id);
  const completedSteps = getCompletedStepCount(pattern);

  return `
    <div class="workspace-rail">
      <section class="panel-section">
        <h3>Швидкі дії</h3>
        <div class="entity-actions">
          <button type="button" class="mini-button" data-open-patterns>Усі патерни</button>
          <button type="button" class="mini-button" data-open-system-map>Карта системи</button>
          ${
            cycle
              ? '<button type="button" class="mini-button" data-open-active-cycle>Поточний цикл</button>'
              : ""
          }
        </div>
      </section>

      <section class="panel-section panel-section--accent">
        <h3>Коротко</h3>
        <article class="entity-card entity-card--diagnostic">
          <div class="entity-card__header">
            <p class="entity-card__eyebrow">Патерн</p>
            <h4>${escapeHtml(pattern.title)}</h4>
          </div>
          <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
          <div class="entity-chip-row">
            <span class="entity-chip">${escapeHtml(patternStatusLabels[pattern.status])}</span>
            <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
            <span class="entity-chip entity-chip--subtle">${completedSteps}/5 кроків</span>
          </div>
        </article>
      </section>

      <section class="panel-section">
        <h3>Швидкі показники</h3>
        <div class="score-grid">
          <div>
            <span>Вузлів</span>
            <strong>${linkedNodes.length}</strong>
          </div>
          <div>
            <span>Ланцюг причин</span>
            <strong>${isCauseTreeComplete(causeTree) ? "зібрано" : "ще ні"}</strong>
          </div>
          <div>
            <span>Точка стримування</span>
            <strong>${bottleneck ? "обрана" : "ще ні"}</strong>
          </div>
          <div>
            <span>Цикл</span>
            <strong>${cycle ? focusCycleStatusLabels[cycle.status] : "не створено"}</strong>
          </div>
        </div>
      </section>

      ${renderEntitySection(
        "Пов’язані вузли",
        linkedNodes.map(
          (link) => `
            <button
              type="button"
              class="detail-link-button"
              data-open-linked-node="${link.nodeId}"
            >
              <span>${escapeHtml(link.title)}</span>
              <small>${escapeHtml(patternRoleLabels[link.role])}</small>
            </button>
          `,
        ),
        "Для цього патерну ще немає прив’язаних вузлів.",
      )}

      ${
        bottleneck
          ? renderEntitySection(
              "Що стримує систему найбільше",
              [
                `
                  <article class="entity-card">
                    <p class="entity-card__copy">
                      <strong>${escapeHtml(nodesData[bottleneck.nodeId].title)}</strong>
                    </p>
                  </article>
                `,
              ],
              "",
            )
          : renderEntitySection(
              "Що стримує систему найбільше",
              [],
              "Ще не вибрано вузол, який стримує систему найбільше.",
            )
      }

      ${
        cycle
          ? renderEntitySection("Поточний цикл", [renderFocusCycleSummary(cycle)], "")
          : renderEntitySection(
              "Поточний цикл",
              [],
              "Цикл перевірки ще не створено.",
            )
      }

      ${
        isCauseTreeComplete(causeTree)
          ? renderEntitySection(
              "Ланцюг причин",
              [
                `
                  <article class="entity-card">
                    <dl class="entity-meta entity-meta--compact">
                      <div><dt>Механізм</dt><dd>${escapeHtml(causeTree?.mechanism ?? "—")}</dd></div>
                      <div><dt>Корінь</dt><dd>${escapeHtml(causeTree?.root ?? "—")}</dd></div>
                    </dl>
                  </article>
                `,
              ],
              "",
            )
          : ""
      }
    </div>
  `;
}

function renderOverviewView() {
  const activeCycle = getActiveFocusCycle(state);
  const activePattern = activeCycle
    ? findPatternById(state, activeCycle.patternId)
    : null;
  const nextPattern =
    state.patterns.find(
      (pattern) => getWorkflowStepForPattern(state, pattern.id) !== "cycle",
    ) ?? state.patterns[0] ?? null;
  const riskNodes = getRiskNodeIds();

  return `
    <div class="main-view__header">
      <p class="main-view__eyebrow">Операційний огляд</p>
      <h1>Де ти зараз у маршруті</h1>
      <p class="main-view__lead">
        Kairos має починатися не з карти, а з ясності: що зараз у фокусі, що незавершено і який наступний крок.
      </p>
    </div>

    <div class="main-view__body">
      ${renderOverviewScoreGrid()}

      <section class="panel-section panel-section--accent">
        <div class="panel-section__split">
          <h3>Наступна дія</h3>
          ${
            activeCycle
              ? `<button type="button" class="mini-button" data-open-active-cycle>Відкрити цикл</button>`
              : nextPattern
                ? `<button type="button" class="mini-button" data-open-pattern-detail="${nextPattern.id}">Продовжити патерн</button>`
                : `<button type="button" class="mini-button" data-add-pattern>Створити патерн</button>`
          }
        </div>
        <div class="panel-note">
          ${
            activeCycle
              ? "У тебе вже є активний цикл. Головне зараз не розмазати фокус і тримати одну сильну гіпотезу."
              : nextPattern
                ? `Незавершений маршрут зараз у патерні «${escapeHtml(nextPattern.title)}».`
                : "Ще немає робочого патерну. Почни з опису повторюваного збою, а не з карти загалом."
          }
        </div>
      </section>

      ${
        activeCycle && activePattern
          ? renderEntitySection("У фокусі зараз", [renderFocusCycleSummary(activeCycle)], "")
          : renderEntitySection(
              "Активний цикл",
              [],
              "Поки немає активного циклу перевірки.",
            )
      }

      ${renderEntitySection(
        "Останні патерни",
        state.patterns
          .slice(0, 3)
          .map((pattern) => renderPatternListCard(pattern, "Продовжити")),
        "Поки немає патернів.",
      )}

      ${renderEntitySection(
        "Ризикові вузли",
        riskNodes.map(
          (nodeId) => `
            <button type="button" class="detail-link-button" data-open-linked-node="${nodeId}">
              <span>${escapeHtml(nodesData[nodeId].title)}</span>
              <small>${escapeHtml(markerStyles[state.markers[nodeId] ?? "UNKNOWN"].label)}</small>
            </button>
          `,
        ),
        "Поки немає вузлів із явним ризиком або статусом критичного стримування.",
      )}
    </div>
  `;
}

function renderSystemMapView() {
  const activeCycle = getActiveFocusCycle(state);
  const activePattern = activeCycle
    ? findPatternById(state, activeCycle.patternId)
    : null;

  return `
    <div class="main-view__header">
      <p class="main-view__eyebrow">Карта системи</p>
      <h1>Карта системи</h1>
      <p class="main-view__lead">
        Карта потрібна для локалізації збою і швидкого переходу до потрібного вузла. Сам розбір патерну відбувається в окремому робочому просторі.
      </p>
    </div>

    <div class="main-view__body">
      <section class="panel-section panel-section--accent">
        <div class="panel-section__split">
          <h3>Що робити на карті</h3>
          <button type="button" class="mini-button" data-add-pattern>
            Новий патерн
          </button>
        </div>
        <div class="panel-note">
          Натисни вузол, щоб відкрити інспектор. Якщо бачиш повторюваний збій, запускай патерн і переходь у робочий простір.
        </div>
      </section>

      ${
        activePattern
          ? renderEntitySection(
              "Поточний фокус",
              [
                `
                  <article class="entity-card">
                    <div class="entity-card__header">
                      <p class="entity-card__eyebrow">Активний патерн</p>
                      <h4>${escapeHtml(activePattern.title)}</h4>
                    </div>
                    <p class="entity-card__copy">${escapeHtml(activePattern.rawDescription)}</p>
                    <div class="entity-actions">
                      <button type="button" class="mini-button" data-open-pattern-detail="${activePattern.id}">
                        Відкрити розбір
                      </button>
                    </div>
                  </article>
                `,
              ],
              "",
            )
          : renderEntitySection(
              "Поточний фокус",
              [],
              "Поки немає активного патерну. Карта стане корисною після першого описаного збою.",
            )
      }
    </div>
  `;
}

function renderActiveCycleView() {
  const cycle = getActiveFocusCycle(state);
  const pattern = cycle ? findPatternById(state, cycle.patternId) : null;

  return `
    <div class="main-view__header">
      <div>
        <p class="main-view__eyebrow">Фокус зараз</p>
        <h1>Активний цикл</h1>
        <p class="main-view__lead">
          Окремий режим концентрації: один патерн, один вузол у фокусі, одна перевірка.
        </p>
      </div>
    </div>

    <div class="main-view__body">
      ${
        cycle && pattern
          ? `
            <section class="panel-section panel-section--accent">
              <div class="panel-section__split">
                <h3>Поточний фокус</h3>
                <button
                    type="button"
                    class="mini-button"
                    data-open-pattern-detail="${pattern.id}"
                  >
                    Відкрити розбір
                  </button>
                </div>
                ${renderFocusCycleSummary(cycle)}
            </section>

            <section class="panel-section">
              <h3>Пов’язаний патерн</h3>
              <article class="entity-card">
                <div class="entity-card__header">
                  <p class="entity-card__eyebrow">Патерн</p>
                  <h4>${escapeHtml(pattern.title)}</h4>
                </div>
                <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
                <div class="entity-chip-row">
                  <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
                  <span class="entity-chip entity-chip--subtle">${escapeHtml(
                    patternStatusLabels[pattern.status],
                  )}</span>
                </div>
              </article>
            </section>
          `
          : `
            ${renderEntitySection(
              "Активний цикл",
              [],
              "Поки немає активного циклу. Створи його в розборі патерну після вибору вузла, який стримує систему найбільше.",
              "accent",
            )}
          `
      }
    </div>
  `;
}

function renderWorkflowStepper(pattern: Pattern) {
  const activeStep = getWorkflowStepForPattern(state, pattern.id);
  const activeIndex = WORKFLOW_STEPS.indexOf(activeStep);

  return `
    <section class="panel-section">
      <h3>Маршрут діагностики</h3>
      <ol class="workflow-stepper">
        ${WORKFLOW_STEPS.map((step, index) => `
          <li
            class="workflow-stepper__item ${
              index < activeIndex
                ? "workflow-stepper__item--done"
                : index === activeIndex
                  ? "workflow-stepper__item--active"
                  : ""
            }"
          >
            <span class="workflow-stepper__index">${index + 1}</span>
            <span>${escapeHtml(workflowStepLabels[step])}</span>
          </li>
        `).join("")}
      </ol>
      <div class="panel-note">
        Наступний крок: <strong>${escapeHtml(workflowStepLabels[activeStep])}</strong>
      </div>
    </section>
  `;
}

function renderPatternDetail(pattern: Pattern) {
  return `
    <div class="workspace-grid">
      <div class="workspace-main">
        <section class="panel-section panel-section--accent">
          <div class="panel-section__split">
            <h3>Розбір патерну</h3>
            <span class="pattern-detail__status">${escapeHtml(patternStatusLabels[pattern.status])}</span>
          </div>

          <article class="entity-card entity-card--pattern">
            <div class="entity-card__header">
              <p class="entity-card__eyebrow">Поточний патерн</p>
              <h4>${escapeHtml(pattern.title)}</h4>
            </div>
            <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
            <div class="entity-chip-row">
              <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
              <span class="entity-chip">${escapeHtml(pattern.frequency)}</span>
            </div>
            <dl class="entity-meta">
              <div><dt>Тригер</dt><dd>${escapeHtml(pattern.trigger)}</dd></div>
              <div><dt>Контекст</dt><dd>${escapeHtml(pattern.context)}</dd></div>
              <div><dt>Створено</dt><dd>${escapeHtml(pattern.createdAt)}</dd></div>
            </dl>
          </article>
        </section>

        ${renderWorkflowStepper(pattern)}

        ${renderPatternEditor()}

        ${renderPatternLinksEditor(pattern)}

        ${renderCauseTreeEditor(pattern)}

        ${renderPrimaryBottleneckSection(pattern)}

        ${renderFocusCycleEditor(pattern)}
      </div>

      ${renderPatternWorkspaceRail(pattern)}
    </div>
  `;
}

function renderPatternWorkspaceView() {
  const selectedPattern = findPatternById(state, state.selectedPatternId);

  return `
    <div class="main-view__header">
      <p class="main-view__eyebrow">Робочий простір патерну</p>
      <h1>${selectedPattern ? escapeHtml(selectedPattern.title) : "Новий патерн"}</h1>
      <p class="main-view__lead">
        Тут відбувається основна робота: опис збою, прив’язка до вузлів, збирання ланцюга причин і підготовка найближчої перевірки.
      </p>
    </div>

    <div class="main-view__body">
      ${
        selectedPattern
          ? renderPatternDetail(selectedPattern)
          : renderPatternEditor()
      }
    </div>
  `;
}

function renderPatternsView() {
  const filteredPatterns = getFilteredPatterns();
  const activePatterns = state.patterns.filter((pattern) => pattern.status === "active");
  const draftPatterns = state.patterns.filter((pattern) => pattern.status === "draft");

  return `
    <div class="main-view__header">
      <div>
        <p class="main-view__eyebrow">Список патернів</p>
        <h1>Патерни</h1>
        <p class="main-view__lead">
          Одиниця роботи в Kairos — не “я загалом”, а повторюваний збій. Тут список усіх маршрутів, які вже описані.
        </p>
      </div>
    </div>

    <div class="main-view__body">
      <section class="panel-section">
        <h3>Що є в системі</h3>
        <div class="score-grid">
          <div class="score-grid__total">
            <span>Усього патернів</span>
            <strong>${state.patterns.length}</strong>
          </div>
          <div>
            <span>Активні</span>
            <strong>${activePatterns.length}</strong>
          </div>
          <div>
            <span>Чернетки</span>
            <strong>${draftPatterns.length}</strong>
          </div>
          <div>
            <span>Показано</span>
            <strong>${filteredPatterns.length}</strong>
          </div>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-section__split">
          <h3>Список патернів</h3>
          <button type="button" class="mini-button" data-add-pattern>
            Новий патерн
          </button>
        </div>
        <label class="field">
          <span class="field__label">Показувати</span>
          <select class="field__input" data-pattern-filter>
            <option value="all" ${state.patternFilter === "all" ? "selected" : ""}>Усі</option>
            ${PATTERN_STATUSES.map(
              (status) => `
                <option value="${status}" ${state.patternFilter === status ? "selected" : ""}>
                  ${escapeHtml(patternStatusLabels[status])}
                </option>
              `,
            ).join("")}
          </select>
        </label>
      </section>

      ${renderEntitySection(
        "Усі патерни",
        filteredPatterns.map((pattern) => renderPatternListCard(pattern, "Відкрити розбір")),
        "Список патернів поки порожній.",
      )}
    </div>
  `;
}

function renderSidebarInner(
  nodeId: NodeId,
  selectedData: (typeof nodesData)[NodeId],
) {
  const linkedPatterns = getPatternsForNode(state, nodeId);
  const nodeMeta = getNodeMeta(state, nodeId);
  const marker = markerStyles[state.markers[nodeId] ?? "UNKNOWN"];
  const activePattern = getActivePatternForNode(state, nodeId, state.selectedPatternId);
  const linkedPatternsCount = getLinkedPatternCountForNode(state, nodeId);

  return `
    <div class="sidebar__header">
      <div>
        <p class="sidebar__eyebrow">Робоча одиниця аналізу</p>
        <h2>${escapeHtml(selectedData.title)}</h2>
      </div>
      <button
        type="button"
        class="icon-button"
        data-close-sidebar
        aria-label="Закрити бічну панель"
      >
        ${renderIcon("x", "icon-button__icon")}
      </button>
    </div>

    <div class="sidebar__body">
      <section class="panel-section">
        <h3>Огляд вузла</h3>
        <article class="entity-card entity-card--diagnostic">
          <p class="entity-card__copy">${escapeHtml(selectedData.description)}</p>
          <div class="entity-chip-row">
            <span class="entity-chip">${escapeHtml(marker.label)}</span>
            <span class="entity-chip entity-chip--subtle">${linkedPatternsCount} патернів</span>
            ${
              nodeMeta?.updatedAt
                ? `<span class="entity-chip entity-chip--subtle">Оновлено ${escapeHtml(nodeMeta.updatedAt)}</span>`
                : ""
            }
          </div>
          <p class="entity-card__copy entity-card__copy--muted">${escapeHtml(marker.help)}</p>
        </article>
      </section>

      <section class="panel-section">
        <h3>Стан вузла зараз</h3>
        ${renderStatusSelect(nodeId)}
      </section>

      <section class="panel-section">
        <div class="panel-section__split">
          <h3>Робочі нотатки</h3>
          ${
            activePattern
              ? `
                <button
                  type="button"
                  class="mini-button"
                  data-open-pattern-detail="${activePattern.id}"
                >
                  Відкрити активний патерн
                </button>
              `
              : ""
          }
        </div>
        <form class="editor-form" data-node-note-form>
          <input type="hidden" name="node_id" value="${escapeHtml(nodeId)}" />
          <label class="field">
            <span class="field__label">Що тут відбувається зараз</span>
            <textarea class="field__input field__input--textarea" name="note">${escapeHtml(nodeMeta?.note ?? "")}</textarea>
          </label>
          <div class="editor-form__actions">
            <button type="submit" class="primary-button">
              Зберегти нотатку
            </button>
          </div>
        </form>
      </section>

      ${
        selectedData.items.length > 0
          ? `
            <section class="panel-section">
              <h3>Складові елементи</h3>
              <ul class="detail-list">
                ${selectedData.items
                  .map(
                    (item) => `
                      <li class="detail-list__item detail-list__item--neutral">
                        <span class="detail-list__dot"></span>
                        <span>${escapeHtml(item)}</span>
                      </li>
                    `,
                  )
                  .join("")}
              </ul>
            </section>
          `
          : ""
      }

      ${
        selectedData.problems.length > 0
          ? `
            <section class="panel-section">
              <div class="panel-section__heading panel-section__heading--risk">
                ${renderIcon("alert-triangle", "panel-section__icon")}
                <h3>Де шукати проблеми</h3>
              </div>
              <ul class="detail-list">
                ${selectedData.problems
                  .map(
                    (problem) => `
                      <li class="detail-list__item detail-list__item--risk">
                        <span class="detail-list__diamond"></span>
                        <span>${escapeHtml(problem)}</span>
                      </li>
                    `,
                  )
                  .join("")}
              </ul>
            </section>
          `
          : ""
      }

      ${renderEntitySection(
        "Пов’язані патерни",
        linkedPatterns.map((pattern) => renderPatternCard(nodeId, pattern)),
        "Для цього вузла ще немає прив’язаних патернів.",
      )}

      <section class="panel-section panel-section--accent">
        <div class="panel-section__split">
          <h3>Наступна дія</h3>
          <button
            type="button"
            class="mini-button"
            data-start-pattern="${nodeId}"
          >
            Створити патерн
          </button>
        </div>
        <div class="panel-note">
          Якщо цей вузол регулярно фігурує у збої, винеси проблему в окремий патерн і продовж розбір уже в робочому просторі патерну.
        </div>
      </section>
    </div>
  `;
}

function syncZoomUi() {
  const effectiveZoom = getEffectiveZoom();
  const offset = getSceneOffset(effectiveZoom);
  const layoutOffset = getLayoutOffset();

  syncStageElements(
    nodeOrder,
    nodeLayout,
    refs.nodeRefs,
    offset,
    layoutOffset,
    effectiveZoom,
  );

  refs.zoomValue.value = `${Math.round(state.zoom * 100)}%`;
  refs.zoomValue.textContent = `${Math.round(state.zoom * 100)}%`;
  refs.zoomOutButton.disabled = state.zoom <= MIN_ZOOM;
  refs.zoomInButton.disabled = state.zoom >= MAX_ZOOM;
  queueCanvasRender();
}

function setPan(nextPanX: number, nextPanY: number) {
  state.panX = nextPanX;
  state.panY = nextPanY;
  syncZoomUi();
}

function setZoom(
  nextZoom: number,
  _anchor?: { clientX?: number; clientY?: number },
) {
  const clampedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);

  if (Math.abs(clampedZoom - state.zoom) < 0.001) {
    return;
  }

  state.zoom = clampedZoom;
  syncZoomUi();
}

function getEffectiveZoom() {
  return state.zoom;
}

function getSceneOffset(zoom: number) {
  const sceneWidth = STAGE_WIDTH * zoom;
  const sceneHeight = STAGE_HEIGHT * zoom;
  const rootWidth = refs.canvasRoot.clientWidth;
  const rootHeight = refs.canvasRoot.clientHeight;
  const centeredX = (rootWidth - sceneWidth) / 2;
  const centeredY = (rootHeight - sceneHeight) / 2;

  const x =
    sceneWidth <= rootWidth - STAGE_FIT_PADDING * 2
      ? centeredX
      : clamp(
          centeredX + state.panX,
          rootWidth - sceneWidth - STAGE_FIT_PADDING,
          STAGE_FIT_PADDING,
        );

  const y =
    sceneHeight <= rootHeight - STAGE_FIT_PADDING * 2
      ? centeredY
      : clamp(
          centeredY + state.panY,
          rootHeight - sceneHeight - STAGE_FIT_PADDING,
          STAGE_FIT_PADDING,
        );

  return {
    x,
    y,
  };
}

function getLayoutOffset() {
  const bounds = getLayoutBounds();

  return {
    x: (STAGE_WIDTH - bounds.width) / 2 - bounds.minX,
    y: (STAGE_HEIGHT - bounds.height) / 2 - bounds.minY,
  };
}

function getLayoutBounds() {
  const entries = [...getStageLayoutEntries(nodeOrder, nodeLayout, refs.nodeRefs)];

  const minX = Math.min(...entries.map((entry) => entry.x));
  const minY = Math.min(...entries.map((entry) => entry.y));
  const maxX = Math.max(...entries.map((entry) => entry.x + entry.width));
  const maxY = Math.max(...entries.map((entry) => entry.y + entry.height));

  return {
    minX,
    minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function getAppRoot() {
  const root = document.querySelector<HTMLDivElement>("#app");

  if (!root) {
    throw new Error("Root element #app was not found.");
  }

  return root;
}

function renderNode(id: NodeId) {
  const data = nodesData[id];
  const previewItems = data.items.slice(0, 3);

  return `
    <article
      class="node-card"
      data-node-card
      data-node-id="${id}"
      tabindex="0"
      role="button"
      aria-label="Відкрити вузол ${escapeHtml(data.title)}"
      aria-pressed="false"
    >
      <button
        type="button"
        class="marker-badge"
        data-cycle-marker="${id}"
        aria-label="Перемкнути статус ${escapeHtml(data.title)}"
      ></button>

      <h3>${escapeHtml(data.title)}</h3>

      <ul class="node-card__list">
        ${previewItems
          .map(
            (item) => `
              <li>
                <span class="node-card__bullet">■</span>
                <span>${escapeHtml(item)}</span>
              </li>
            `,
          )
          .join("")}

        ${
          data.items.length > 3
            ? `
              <li class="node-card__meta">
                ${renderIcon("info", "node-card__meta-icon")}
                <span>+${data.items.length - 3} елементів</span>
              </li>
            `
            : ""
        }

        ${
          data.items.length === 0 && data.problems.length > 0
            ? `
              <li class="node-card__warning">
                Містить потенційні ризики
              </li>
            `
            : ""
        }
      </ul>
    </article>
  `;
}

function renderStatusSelect(nodeId: NodeId) {
  const current = state.markers[nodeId] ?? "UNKNOWN";
  const marker = markerStyles[current];

  return `
    <div class="status-select">
      <div class="status-select__current ${marker.className}">
        ${renderIcon(marker.icon, "status-button__icon")}
        <span>${marker.label}</span>
      </div>
      <div class="panel-note">${escapeHtml(marker.help)}</div>
      <label class="field">
        <span class="field__label">Оцінка вузла</span>
        <select class="field__input" data-status-select data-node-id="${nodeId}">
          ${MARKER_STATES.map(
            (markerState) => `
              <option value="${markerState}" ${current === markerState ? "selected" : ""}>
                ${escapeHtml(markerStyles[markerState].label)}
              </option>
            `,
          ).join("")}
        </select>
      </label>
    </div>
  `;
}

function renderIcon(name: IconName, className = "") {
  const shared =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

  const paths: Record<IconName, string> = {
    "alert-triangle":
      '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>',
    "check-circle":
      '<circle cx="12" cy="12" r="9"></circle><path d="m9 12 2 2 4-4"></path>',
    "alert-circle":
      '<circle cx="12" cy="12" r="9"></circle><path d="M12 8v4"></path><path d="M12 16h.01"></path>',
    "help-circle":
      '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.6-2.5 2.1-2.5 4"></path><path d="M12 17h.01"></path>',
    x: '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
    info: '<circle cx="12" cy="12" r="9"></circle><path d="M12 10v6"></path><path d="M12 7h.01"></path>',
  };

  return `<svg class="${className}" ${shared} aria-hidden="true">${paths[name]}</svg>`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeWheelDelta(delta: number, deltaMode: number) {
  switch (deltaMode) {
    case WheelEvent.DOM_DELTA_LINE:
      return delta * 16;
    case WheelEvent.DOM_DELTA_PAGE:
      return delta * 120;
    default:
      return delta;
  }
}

function mountStageElements<TId extends string, TRefs extends StageSurfaceRef>({
  host,
  ids,
  layout,
  getClassName,
  setDataset,
  render,
  resolveRefs,
}: StageMountOptions<TId, TRefs>) {
  const refsMap = {} as Record<TId, TRefs>;

  for (const id of ids) {
    const wrapper = document.createElement("div");
    const position = layout[id];
    wrapper.className = getClassName(id);
    setDataset(wrapper, id);
    wrapper.style.left = `${position.x}px`;
    wrapper.style.top = `${position.y}px`;
    wrapper.innerHTML = render(id);
    host.append(wrapper);
    refsMap[id] = resolveRefs(wrapper, id);
  }

  return refsMap;
}

function syncStageElements<TId extends string, TRefs extends StageSurfaceRef>(
  ids: readonly TId[],
  layout: StageLayoutMap<TId>,
  refsMap: Record<TId, TRefs>,
  offset: Point,
  layoutOffset: Point,
  zoom: number,
) {
  for (const id of ids) {
    const position = layout[id];
    const stageNode = refsMap[id].stageNode;
    stageNode.style.left = `${offset.x + (layoutOffset.x + position.x) * zoom}px`;
    stageNode.style.top = `${offset.y + (layoutOffset.y + position.y) * zoom}px`;
    stageNode.style.transform = `scale(${zoom})`;
  }
}

function getStageLayoutEntries<TId extends string, TRefs extends StageSurfaceRef>(
  ids: readonly TId[],
  layout: StageLayoutMap<TId>,
  refsMap: Record<TId, TRefs>,
) {
  return ids.map((id) => {
    const position = layout[id];
    const stageNode = refsMap[id].stageNode;

    return {
      x: position.x,
      y: position.y,
      width: stageNode.offsetWidth,
      height: stageNode.offsetHeight,
    };
  });
}

function getStageWorldRects<TId extends string, TRefs extends StageSurfaceRef>(
  ids: readonly TId[],
  layout: StageLayoutMap<TId>,
  refsMap: Record<TId, TRefs>,
  layoutOffset: Point,
) {
  return Object.fromEntries(
    ids.map((id) => {
      const position = layout[id];
      const stageNode = refsMap[id].stageNode;

      return [
        id,
        {
          x: layoutOffset.x + position.x,
          y: layoutOffset.y + position.y,
          width: stageNode.offsetWidth,
          height: stageNode.offsetHeight,
        },
      ];
    }),
  ) as Record<TId, Rect>;
}

function queueCanvasRender() {
  if (canvasFrame !== 0) {
    window.cancelAnimationFrame(canvasFrame);
  }

  canvasFrame = window.requestAnimationFrame(() => {
    canvasFrame = 0;
    drawSystemCanvas();
  });
}

function drawSystemCanvas() {
  const context = refs.canvas.getContext("2d");

  if (!context) {
    return;
  }

  const width = refs.canvasRoot.clientWidth;
  const height = refs.canvasRoot.clientHeight;
  const dpr = window.devicePixelRatio || 1;

  refs.canvas.width = Math.round(width * dpr);
  refs.canvas.height = Math.round(height * dpr);
  refs.canvas.style.width = `${width}px`;
  refs.canvas.style.height = `${height}px`;

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  const scale = getEffectiveZoom();
  const sceneOffset = getSceneOffset(scale);
  const layoutOffset = getLayoutOffset();
  const rects = getStageWorldRects(nodeOrder, nodeLayout, refs.nodeRefs, layoutOffset);

  drawCanvasBackdrop(context, width, height, scale, sceneOffset);
  context.save();
  context.translate(sceneOffset.x, sceneOffset.y);
  context.scale(scale, scale);
  drawZone(
    context,
    [rects.identity, rects.thinking, rects.emotions],
    "ВНУТРІШНІЙ КОНТУР",
    "rgba(255,255,255,0.74)",
    "#c1cddd",
  );
  drawZone(
    context,
    [rects.result, rects.feedback, rects.updated_self],
    "ЦИКЛ НАВЧАННЯ",
    "rgba(239,245,255,0.62)",
    "#9eb9ef",
  );

  const envBottom = anchor(rects.env, "bottom");
  const envRight = anchor(rects.env, "right");
  const inputTop = anchor(rects.input, "top");
  const inputRight = anchor(rects.input, "right");
  const energyLeft = anchor(rects.energy, "left");
  const energyRight = anchor(rects.energy, "right");
  const energyTop = anchor(rects.energy, "top");
  const attentionLeft = anchor(rects.attention, "left");
  const attentionRight = anchor(rects.attention, "right");
  const attentionTop = anchor(rects.attention, "top");
  const perceptionLeft = anchor(rects.perception, "left");
  const perceptionRight = anchor(rects.perception, "right");
  const perceptionTop = anchor(rects.perception, "top");
  const thinkingLeft = anchor(rects.thinking, "left");
  const thinkingRight = anchor(rects.thinking, "right");
  const thinkingTop = anchor(rects.thinking, "top");
  const thinkingBottom = anchor(rects.thinking, "bottom");
  const identityLeft = anchor(rects.identity, "left");
  const identityRight = anchor(rects.identity, "right");
  const identityBottom = anchor(rects.identity, "bottom");
  const behaviorLeft = anchor(rects.behavior, "left");
  const behaviorRight = anchor(rects.behavior, "right");
  const behaviorTop = anchor(rects.behavior, "top");
  const resultLeft = anchor(rects.result, "left");
  const resultRight = anchor(rects.result, "right");
  const resultBottom = anchor(rects.result, "bottom");
  const emotionsTop = anchor(rects.emotions, "top");
  const emotionsRight = anchor(rects.emotions, "right");
  const feedbackTop = anchor(rects.feedback, "top");
  const feedbackLeft = anchor(rects.feedback, "left");
  const updatedSelfTop = anchor(rects.updated_self, "top");
  const updatedSelfRight = anchor(rects.updated_self, "right");

  const envInfluenceLaneY = inputTop.y - 42;
  const envBehaviorLaneY = inputTop.y - 68;
  const identityEmotionRailX = identityRight.x + 34;
  const resultInfluenceRailX = resultRight.x + 86;
  const loopLaneY = LOOP_LANE_Y;

  // Core flow
  drawPolyline(
    context,
    [envBottom, inputTop],
    "main",
  );
  drawPolyline(
    context,
    [inputRight, energyLeft],
    "main",
  );
  drawPolyline(
    context,
    [energyRight, attentionLeft],
    "main",
  );
  drawPolyline(
    context,
    [attentionRight, perceptionLeft],
    "main",
  );
  drawPolyline(
    context,
    [perceptionRight, thinkingLeft],
    "main",
  );
  drawPolyline(
    context,
    [thinkingRight, behaviorLeft],
    "main",
  );
  drawPolyline(
    context,
    [behaviorRight, resultLeft],
    "main",
  );
  drawPolyline(
    context,
    [resultBottom, feedbackTop],
    "main",
  );
  drawPolyline(
    context,
    [feedbackLeft, updatedSelfRight],
    "main",
  );

  // Thinking, emotions, identity, behavior
  drawPolyline(
    context,
    [thinkingBottom, emotionsTop],
    "influence",
  );
  drawPolyline(
    context,
    [emotionsTop, thinkingBottom],
    "influence",
  );
  drawPolyline(
    context,
    [
      identityRight,
      { x: identityEmotionRailX, y: identityRight.y },
      { x: identityEmotionRailX, y: emotionsRight.y },
      emotionsRight,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [
      emotionsRight,
      { x: identityEmotionRailX, y: emotionsRight.y },
      { x: identityEmotionRailX, y: identityRight.y },
      identityRight,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [
      emotionsRight,
      { x: behaviorTop.x, y: emotionsRight.y },
      behaviorTop,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [
      identityRight,
      { x: behaviorTop.x, y: identityRight.y },
      behaviorTop,
    ],
    "influence",
  );

  // Direct environment effects
  drawPolyline(
    context,
    [
      envBottom,
      { x: envBottom.x, y: envInfluenceLaneY },
      { x: attentionTop.x, y: envInfluenceLaneY },
      attentionTop,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [
      envBottom,
      { x: envBottom.x, y: envBehaviorLaneY },
      { x: behaviorTop.x, y: envBehaviorLaneY },
      behaviorTop,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [envRight, identityLeft],
    "influence",
  );

  // Result feeds back into state, emotions, identity
  drawPolyline(
    context,
    [
      resultRight,
      { x: resultInfluenceRailX, y: resultRight.y },
      { x: resultInfluenceRailX, y: emotionsRight.y },
      emotionsRight,
    ],
    "influence",
  );
  drawPolyline(
    context,
    [
      resultRight,
      { x: resultInfluenceRailX, y: resultRight.y },
      { x: resultInfluenceRailX, y: identityRight.y },
      identityRight,
    ],
    "influence",
  );

  // Updated self shapes the next cycle
  drawPolyline(
    context,
    [
      updatedSelfTop,
      { x: updatedSelfTop.x, y: loopLaneY },
      { x: energyTop.x, y: loopLaneY },
      energyTop,
    ],
    "loop",
  );
  drawPolyline(
    context,
    [{ x: attentionTop.x, y: loopLaneY }, attentionTop],
    "loop",
  );
  drawPolyline(
    context,
    [{ x: perceptionTop.x, y: loopLaneY }, perceptionTop],
    "loop",
  );
  drawPolyline(
    context,
    [{ x: thinkingTop.x, y: loopLaneY }, thinkingTop],
    "loop",
  );
  drawPolyline(
    context,
    [{ x: behaviorTop.x, y: loopLaneY }, behaviorTop],
    "loop",
  );
  drawCanvasLabel(
    context,
    {
      x: (updatedSelfTop.x + energyTop.x) / 2 - 112,
      y: loopLaneY + 22,
    },
    "вплив на наступний цикл",
    "#2e6bff",
  );
  context.restore();
}

function anchor(rect: Rect, side: AnchorSide): Point {
  switch (side) {
    case "top":
      return { x: rect.x + rect.width / 2, y: rect.y };
    case "right":
      return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
    case "bottom":
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
    case "left":
      return { x: rect.x, y: rect.y + rect.height / 2 };
  }
}

function drawCanvasBackdrop(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  sceneOffset: Point,
) {
  context.save();
  context.fillStyle = "rgba(188, 200, 219, 0.34)";
  const step = 24 * scale;
  const radius = Math.max(1.1, 1.6 * scale);
  const startX = ((sceneOffset.x % step) + step) % step;
  const startY = ((sceneOffset.y % step) + step) % step;

  for (let x = startX; x < width; x += step) {
    for (let y = startY; y < height; y += step) {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.restore();
}

function drawZone(
  context: CanvasRenderingContext2D,
  rects: Rect[],
  label: string,
  fill: string,
  stroke: string,
) {
  const bounds = expandRectBySides(combineRects(rects), {
    top: 52,
    right: 26,
    bottom: 30,
    left: 26,
  });

  context.save();
  context.setLineDash([9, 9]);
  context.lineWidth = 2;
  context.strokeStyle = stroke;
  context.fillStyle = fill;
  drawRoundedRect(
    context,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    32,
  );
  context.fill();
  context.stroke();
  context.restore();

  drawCanvasLabel(
    context,
    { x: bounds.x + 18, y: bounds.y + 18 },
    label,
    stroke,
  );
}

function drawCanvasLabel(
  context: CanvasRenderingContext2D,
  point: Point,
  label: string,
  color: string,
) {
  context.save();
  context.font =
    "700 11px 'Space Grotesk', 'Avenir Next', 'Segoe UI', sans-serif";
  const metrics = context.measureText(label.toUpperCase());
  const width = metrics.width + 18;
  const height = 24;

  context.fillStyle = "rgba(244,247,251,0.96)";
  drawRoundedRect(context, point.x, point.y, width, height, 999);
  context.fill();

  context.fillStyle = color;
  context.textBaseline = "middle";
  context.fillText(label.toUpperCase(), point.x + 9, point.y + height / 2);
  context.restore();
}

function drawPolyline(
  context: CanvasRenderingContext2D,
  points: Point[],
  kind: EdgeKind,
) {
  if (points.length < 2) {
    return;
  }

  const color = getEdgeColor(kind);

  context.save();
  context.strokeStyle = color;
  context.lineWidth =
    kind === "influence" ? 2 : kind === "diagnostic" ? 2.5 : 3;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash(
    kind === "influence"
      ? [10, 8]
      : kind === "diagnostic"
        ? [12, 8]
      : kind === "loop"
        ? [14, 9]
        : [],
  );
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);

  for (const point of points.slice(1)) {
    context.lineTo(point.x, point.y);
  }

  context.stroke();
  context.restore();

  drawArrowHead(
    context,
    points[points.length - 2],
    points[points.length - 1],
    color,
  );
}

function drawArrowHead(
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  color: string,
) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const size = 9;

  context.save();
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(to.x, to.y);
  context.lineTo(
    to.x - Math.cos(angle - Math.PI / 6) * size,
    to.y - Math.sin(angle - Math.PI / 6) * size,
  );
  context.lineTo(
    to.x - Math.cos(angle + Math.PI / 6) * size,
    to.y - Math.sin(angle + Math.PI / 6) * size,
  );
  context.closePath();
  context.fill();
  context.restore();
}

function getEdgeColor(kind: EdgeKind) {
  switch (kind) {
    case "main":
      return "#91a3be";
    case "influence":
      return "#c98926";
    case "loop":
      return "#2e6bff";
    case "diagnostic":
      return "#5c7cff";
  }
}

function combineRects(rects: Rect[]) {
  const minX = Math.min(...rects.map((rect) => rect.x));
  const minY = Math.min(...rects.map((rect) => rect.y));
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.width));
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.height));

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function expandRectBySides(
  rect: Rect,
  sides: { top: number; right: number; bottom: number; left: number },
) {
  return {
    x: rect.x - sides.left,
    y: rect.y - sides.top,
    width: rect.width + sides.left + sides.right,
    height: rect.height + sides.top + sides.bottom,
  };
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const corner = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + corner, y);
  context.lineTo(x + width - corner, y);
  context.quadraticCurveTo(x + width, y, x + width, y + corner);
  context.lineTo(x + width, y + height - corner);
  context.quadraticCurveTo(
    x + width,
    y + height,
    x + width - corner,
    y + height,
  );
  context.lineTo(x + corner, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - corner);
  context.lineTo(x, y + corner);
  context.quadraticCurveTo(x, y, x + corner, y);
  context.closePath();
}

function getInitialMarkers(): MarkerMap {
  const saved = appDataAccessor.loadMarkers();
  const sanitized: MarkerMap = {};

  if (!saved) {
    return sanitized;
  }

  for (const key of Object.keys(saved)) {
    if (key in nodesData && MARKER_STATES.includes(saved[key] as MarkerState)) {
      sanitized[key as NodeId] = saved[key] as MarkerState;
    }
  }

  return sanitized;
}

function persistMarkers(markers: MarkerMap) {
  appDataAccessor.saveMarkers(markers);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
