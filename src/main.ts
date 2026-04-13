import "./styles.css";
import { appDataAccessor } from "./data-access";
import {
  findPatternById,
  getActiveFocusCycleForPattern,
  getActivePatternForNode,
  getInitialDiagnosticState,
  getLinkedNodesForPattern,
  getPatternEditorDraft,
  getPatternsForNode,
  getPrimaryBottleneckForPattern,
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
  ZOOM_STEP,
  breakStageLabels,
  markerStyles,
  nodeLayout,
  nodeOrder,
  nodesData,
  patternRoleLabels,
  type AnchorSide,
  type BottleneckSelection,
  type BreakStage,
  type EdgeKind,
  type FocusCycle,
  type FocusCycleStatus,
  type IconName,
  type MarkerState,
  type NodeId,
  type Pattern,
  type PatternNodeLink,
  type PatternNodeRole,
  type PatternStatus,
  type Point,
  type Rect,
  type StageLayoutMap,
} from "./domain";

type MarkerMap = Partial<Record<NodeId, MarkerState>>;
type SidebarMode = "node" | "patterns" | null;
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
  canvasRoot: HTMLElement;
  canvas: HTMLCanvasElement;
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
  sidebarMode: SidebarMode;
  selectedNodeId: NodeId | null;
  selectedPatternId: Pattern["id"] | null;
  patternFilter: PatternFilter;
  zoom: number;
  panX: number;
  panY: number;
  editingPatternId: Pattern["id"] | null;
} = {
  markers: getInitialMarkers(),
  sidebarMode: null,
  selectedNodeId: null,
  selectedPatternId: diagnosticState.patterns[0]?.id ?? null,
  patternFilter: "all",
  zoom: DEFAULT_ZOOM,
  panX: 0,
  panY: 0,
  ...diagnosticState,
  editingPatternId: null,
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
renderSidebar();
syncZoomUi();
queueCanvasRender();

function initApp() {
  app.innerHTML = `
    <div class="app-shell">
      <main class="canvas" data-canvas-root aria-label="Канвас системи">
        <canvas
          class="system-canvas"
          data-system-canvas
          aria-label="Канвас зв’язків і контурів"
        ></canvas>
        <div class="system-nodes" data-system-nodes></div>
        <div class="system-stage-overlay" aria-hidden="false">
          <div class="canvas-toolbar" aria-label="Навігація застосунку">
            <button
              type="button"
              class="canvas-toolbar__button"
              data-open-patterns
              aria-label="Відкрити список патернів"
            >
              Patterns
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

      <aside class="sidebar sidebar--hidden" data-sidebar aria-label="Детальний перегляд вузла">
        <div class="sidebar__content" data-sidebar-content></div>
      </aside>
    </div>
  `;

  const canvasRoot = app.querySelector<HTMLElement>("[data-canvas-root]");
  const canvas = app.querySelector<HTMLCanvasElement>("[data-system-canvas]");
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
    !canvasRoot ||
    !canvas ||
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
    canvasRoot,
    canvas,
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

  if (target.closest("[data-open-patterns]")) {
    openPatternsPanel();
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
    openPatternsPanel(selectPatternButton.dataset.selectPattern as Pattern["id"]);
    return;
  }

  const openPatternDetailButton = target.closest<HTMLElement>(
    "[data-open-pattern-detail]",
  );

  if (openPatternDetailButton) {
    openPatternsPanel(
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
    state.editingPatternId = null;
    renderSidebar();
    return;
  }

  const editPatternButton = target.closest<HTMLElement>("[data-edit-pattern]");

  if (editPatternButton) {
    state.editingPatternId = editPatternButton.dataset.editPattern ?? null;
    renderSidebar();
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

  renderSidebar();
}

function handleSubmit(event: Event) {
  const target = event.target as HTMLElement;
  const patternForm = target.closest<HTMLFormElement>("[data-pattern-form]");

  if (patternForm) {
    event.preventDefault();
    savePatternFromForm(patternForm);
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

  state.sidebarMode = id ? "node" : null;
  state.selectedNodeId = id;
  state.selectedPatternId = null;
  state.editingPatternId = null;
  syncNodeUi();
  renderSidebar();
}

function openPatternsPanel(patternId?: Pattern["id"] | null) {
  state.sidebarMode = "patterns";
  state.selectedNodeId = null;
  state.selectedPatternId = patternId ?? state.selectedPatternId ?? state.patterns[0]?.id ?? null;
  state.editingPatternId = null;
  syncNodeUi();
  renderSidebar();
}

function closeSidebar() {
  state.sidebarMode = null;
  state.selectedNodeId = null;
  state.selectedPatternId = null;
  state.editingPatternId = null;
  syncNodeUi();
  renderSidebar();
}

function unlinkPatternFromNode(patternId: Pattern["id"], nodeId: NodeId) {
  state.patternNodeLinks = state.patternNodeLinks.filter(
    (link) => !(link.patternId === patternId && link.nodeId === nodeId),
  );
  persistDiagnosticState(state);

  if (state.editingPatternId === patternId) {
    state.editingPatternId = null;
  }

  renderSidebar();
}

function savePatternFromForm(form: HTMLFormElement) {
  if (!state.selectedNodeId) {
    return;
  }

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

  const role = String(formData.get("node_role") || "affected") as PatternNodeRole;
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

  const hasLink = state.patternNodeLinks.some(
    (link) => link.patternId === pattern.id && link.nodeId === state.selectedNodeId,
  );

  state.patternNodeLinks = hasLink
    ? state.patternNodeLinks.map((link) =>
        link.patternId === pattern.id && link.nodeId === state.selectedNodeId
          ? { ...link, role }
          : link,
      )
    : [
        ...state.patternNodeLinks,
        {
          patternId: pattern.id,
          nodeId: state.selectedNodeId,
          role,
        },
      ];

  state.editingPatternId = pattern.id;
  persistDiagnosticState(state);
  renderSidebar();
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
  renderSidebar();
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

  persistDiagnosticState(state);
  renderSidebar();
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

  if (state.selectedNodeId === id) {
    renderSidebar();
  }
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
  if (!state.sidebarMode) {
    refs.sidebar.classList.add("sidebar--hidden");
    refs.sidebarContent.innerHTML = "";
    return;
  }

  refs.sidebar.classList.remove("sidebar--hidden");
  refs.sidebarContent.innerHTML =
    state.sidebarMode === "patterns"
      ? renderPatternsSidebar()
      : state.selectedNodeId
        ? renderSidebarInner(state.selectedNodeId, nodesData[state.selectedNodeId])
        : "";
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
  const isEditing = state.editingPatternId === pattern.id;

  return `
    <article class="entity-card entity-card--pattern">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Pattern</p>
        <h4>${escapeHtml(pattern.title)}</h4>
      </div>
      <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
      <div class="entity-chip-row">
        <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
        <span class="entity-chip">${escapeHtml(pattern.frequency)}</span>
        <span class="entity-chip">${escapeHtml(pattern.status)}</span>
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
          Детально
        </button>
        <button
          type="button"
          class="mini-button ${isEditing ? "mini-button--active" : ""}"
          data-edit-pattern="${pattern.id}"
        >
          ${isEditing ? "Редагується" : "Редагувати"}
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

function renderPatternEditor(nodeId: NodeId) {
  const draft = getPatternEditorDraft(state, nodeId, state.editingPatternId);
  const isEditing = Boolean(draft.patternId);

  return `
    <section class="panel-section panel-section--accent">
      <div class="panel-section__split">
        <h3>Pattern Engine V1</h3>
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
          <span class="field__label">Title</span>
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
          <span class="field__label">Description</span>
          <textarea
            class="field__input field__input--textarea"
            name="description"
            placeholder="Що саме повторюється"
            required
          >${escapeHtml(draft.description)}</textarea>
        </label>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Frequency</span>
            <input
              class="field__input"
              type="text"
              name="frequency"
              value="${escapeHtml(draft.frequency)}"
              placeholder="повторювано"
            />
          </label>

          <label class="field">
            <span class="field__label">Break Stage</span>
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
          <span class="field__label">Context</span>
          <input
            class="field__input"
            type="text"
            name="context"
            value="${escapeHtml(draft.context)}"
            placeholder="У якому контексті це з’являється"
          />
        </label>

        <label class="field">
          <span class="field__label">Trigger</span>
          <input
            class="field__input"
            type="text"
            name="trigger"
            value="${escapeHtml(draft.trigger)}"
            placeholder="Що запускає патерн"
          />
        </label>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Role For Current Node</span>
            <select class="field__input" name="node_role">
              ${PATTERN_LINK_ROLES.map((role) => `
                <option value="${role}" ${draft.nodeRole === role ? "selected" : ""}>
                  ${escapeHtml(patternRoleLabels[role])}
                </option>
              `).join("")}
            </select>
          </label>

          <label class="field">
            <span class="field__label">Status</span>
            <select class="field__input" name="status">
              ${PATTERN_STATUSES.map((status) => `
                <option value="${status}" ${draft.status === status ? "selected" : ""}>
                  ${escapeHtml(status)}
                </option>
              `).join("")}
            </select>
          </label>
        </div>

        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            ${isEditing ? "Оновити патерн" : "Створити патерн"}
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderPrimaryBottleneckSection(activePattern: Pattern | null) {
  if (!activePattern) {
    return renderEntitySection(
      "Primary Bottleneck",
      [],
      "Спочатку обери патерн, для якого треба стиснути проблему до одного вузла.",
    );
  }

  const selection = getPrimaryBottleneckForPattern(state, activePattern.id);
  const linkedNodes = getLinkedNodesForPattern(state, activePattern.id);

  return `
    <section class="panel-section">
      <h3>Primary Bottleneck</h3>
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
              Головний вузол для поточного патерну: <strong>${escapeHtml(
                nodesData[selection.nodeId].title,
              )}</strong>
            </div>
          `
          : `
            <div class="panel-empty">Ще не вибрано primary bottleneck.</div>
          `
      }
    </section>
  `;
}

function renderFocusCycleEditor(activePattern: Pattern | null) {
  if (!activePattern) {
    return renderEntitySection(
      "Focus Cycle V1",
      [],
      "Спочатку обери патерн для створення активного циклу.",
    );
  }

  const selection = getPrimaryBottleneckForPattern(state, activePattern.id);

  if (!selection) {
    return renderEntitySection(
      "Focus Cycle V1",
      [],
      "Спочатку вибери primary bottleneck для цього патерну.",
    );
  }

  const cycle = getActiveFocusCycleForPattern(state, activePattern.id);
  const signals = cycle?.successSignals.join("\n") ?? "";
  const cycleStartDate = cycle?.startDate ?? activePattern.createdAt;

  return `
    <section class="panel-section">
      <h3>Focus Cycle V1</h3>
      <form class="editor-form" data-focus-cycle-form>
        <input type="hidden" name="cycle_id" value="${escapeHtml(cycle?.id ?? "")}" />
        <input type="hidden" name="pattern_id" value="${escapeHtml(activePattern.id)}" />
        <input type="hidden" name="primary_bottleneck_node_id" value="${escapeHtml(selection.nodeId)}" />

        <div class="panel-note">
          Активний bottleneck: <strong>${escapeHtml(nodesData[selection.nodeId].title)}</strong>
        </div>

        <label class="field">
          <span class="field__label">Hypothesis</span>
          <textarea class="field__input field__input--textarea" name="hypothesis">${escapeHtml(cycle?.hypothesis ?? "")}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Intervention</span>
          <textarea class="field__input field__input--textarea" name="intervention">${escapeHtml(cycle?.intervention ?? "")}</textarea>
        </label>

        <label class="field">
          <span class="field__label">Success Signals</span>
          <textarea class="field__input field__input--textarea" name="success_signals">${escapeHtml(signals)}</textarea>
        </label>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Start Date</span>
            <input class="field__input" type="date" name="start_date" value="${escapeHtml(cycleStartDate)}" />
          </label>
          <label class="field">
            <span class="field__label">Review Date</span>
            <input class="field__input" type="date" name="review_date" value="${escapeHtml(cycle?.reviewDate ?? "")}" />
          </label>
        </div>

        <div class="field-grid">
          <label class="field">
            <span class="field__label">Status</span>
            <select class="field__input" name="status">
              ${FOCUS_CYCLE_STATUSES
                .map(
                  (status) => `
                    <option value="${status}" ${(cycle?.status ?? "active") === status ? "selected" : ""}>
                      ${escapeHtml(status)}
                    </option>
                  `,
                )
                .join("")}
            </select>
          </label>
        </div>

        <div class="editor-form__actions">
          <button type="submit" class="primary-button">
            ${cycle ? "Оновити цикл" : "Створити focus cycle"}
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

function renderPatternListCard(pattern: Pattern) {
  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);
  const isSelected = state.selectedPatternId === pattern.id;

  return `
    <article class="entity-card entity-card--pattern-list ${isSelected ? "entity-card--selected" : ""}">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Pattern</p>
        <h4>${escapeHtml(pattern.title)}</h4>
      </div>
      <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
      <div class="entity-chip-row">
        <span class="entity-chip">${escapeHtml(pattern.status)}</span>
        <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
        <span class="entity-chip entity-chip--subtle">${linkedNodes.length} nodes</span>
      </div>
      <div class="entity-actions">
        <button
          type="button"
          class="mini-button ${isSelected ? "mini-button--active" : ""}"
          data-select-pattern="${pattern.id}"
        >
          ${isSelected ? "Відкрито" : "Відкрити"}
        </button>
      </div>
    </article>
  `;
}

function renderFocusCycleSummary(cycle: FocusCycle) {
  return `
    <article class="entity-card entity-card--focus">
      <div class="entity-card__header">
        <p class="entity-card__eyebrow">Focus Cycle</p>
        <h4>${escapeHtml(cycle.status)}</h4>
      </div>
      <dl class="entity-meta entity-meta--compact">
        <div><dt>Start</dt><dd>${escapeHtml(cycle.startDate || "—")}</dd></div>
        <div><dt>Review</dt><dd>${escapeHtml(cycle.reviewDate || "—")}</dd></div>
        <div><dt>Bottleneck</dt><dd>${escapeHtml(nodesData[cycle.primaryBottleneckNodeId].title)}</dd></div>
        <div><dt>Hypothesis</dt><dd>${escapeHtml(cycle.hypothesis || "—")}</dd></div>
      </dl>
    </article>
  `;
}

function renderPatternDetail(pattern: Pattern) {
  const linkedNodes = getLinkedNodesForPattern(state, pattern.id);
  const bottleneck = getPrimaryBottleneckForPattern(state, pattern.id);
  const cycle = getActiveFocusCycleForPattern(state, pattern.id);

  return `
    <section class="panel-section panel-section--accent">
      <div class="panel-section__split">
        <h3>Pattern Detail</h3>
        <span class="pattern-detail__status">${escapeHtml(pattern.status)}</span>
      </div>

      <article class="entity-card entity-card--pattern">
        <div class="entity-card__header">
          <p class="entity-card__eyebrow">Selected Pattern</p>
          <h4>${escapeHtml(pattern.title)}</h4>
        </div>
        <p class="entity-card__copy">${escapeHtml(pattern.rawDescription)}</p>
        <div class="entity-chip-row">
          <span class="entity-chip">${escapeHtml(breakStageLabels[pattern.breakStage])}</span>
          <span class="entity-chip">${escapeHtml(pattern.frequency)}</span>
        </div>
        <dl class="entity-meta">
          <div><dt>Trigger</dt><dd>${escapeHtml(pattern.trigger)}</dd></div>
          <div><dt>Context</dt><dd>${escapeHtml(pattern.context)}</dd></div>
          <div><dt>Created</dt><dd>${escapeHtml(pattern.createdAt)}</dd></div>
        </dl>
      </article>

      ${renderEntitySection(
        "Linked Nodes",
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
          ? `
            <section class="panel-section">
              <h3>Primary Bottleneck</h3>
              <div class="panel-note">
                <strong>${escapeHtml(nodesData[bottleneck.nodeId].title)}</strong>
              </div>
            </section>
          `
          : renderEntitySection(
              "Primary Bottleneck",
              [],
              "Для цього патерну ще не вибрано primary bottleneck.",
            )
      }

      ${
        cycle
          ? renderEntitySection("Active Cycle", [renderFocusCycleSummary(cycle)], "")
          : renderEntitySection(
              "Active Cycle",
              [],
              "Для цього патерну ще не створено focus cycle.",
            )
      }
    </section>
  `;
}

function renderPatternsSidebar() {
  const filteredPatterns = getFilteredPatterns();
  const selectedPattern =
    findPatternById(state, state.selectedPatternId) ?? filteredPatterns[0] ?? null;

  return `
    <div class="sidebar__header">
      <div>
        <p class="sidebar__eyebrow">V1 Diagnostics</p>
        <h2>Patterns</h2>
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
        <h3>Фільтр</h3>
        <label class="field">
          <span class="field__label">Pattern Status</span>
          <select class="field__input" data-pattern-filter>
            <option value="all" ${state.patternFilter === "all" ? "selected" : ""}>all</option>
            ${PATTERN_STATUSES.map(
              (status) => `
                <option value="${status}" ${state.patternFilter === status ? "selected" : ""}>
                  ${escapeHtml(status)}
                </option>
              `,
            ).join("")}
          </select>
        </label>
      </section>

      ${
        selectedPattern
          ? renderPatternDetail(selectedPattern)
          : renderEntitySection(
              "Pattern Detail",
              [],
              "Ще немає патернів, які відповідають поточному фільтру.",
              "accent",
            )
      }

      ${renderEntitySection(
        "Pattern List",
        filteredPatterns.map((pattern) => renderPatternListCard(pattern)),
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
  const activePattern = getActivePatternForNode(
    state,
    nodeId,
    state.editingPatternId,
  );

  return `
    <div class="sidebar__header">
      <div>
        <p class="sidebar__eyebrow">Детальний перегляд вузла</p>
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
        <h3>Статус блоку</h3>
        ${renderStatusSelect(nodeId)}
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

      ${renderPatternEditor(nodeId)}

      ${renderEntitySection(
        "Пов’язані патерни",
        linkedPatterns.map((pattern) => renderPatternCard(nodeId, pattern)),
        "Для цього вузла ще немає прив’язаних патернів.",
      )}

      ${renderPrimaryBottleneckSection(activePattern)}

      ${renderFocusCycleEditor(activePattern)}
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
      <label class="field">
        <span class="field__label">Status</span>
        <select class="field__input" data-status-select data-node-id="${nodeId}">
          ${MARKER_STATES.map(
            (markerState) => `
              <option value="${markerState}" ${current === markerState ? "selected" : ""}>
                ${markerState}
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
