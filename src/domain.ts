export const BREAK_STAGES = [
  "before_start",
  "start",
  "sustain",
  "confrontation",
  "feedback",
] as const;

export const PATTERN_STATUSES = ["draft", "active", "archived"] as const;
export const PATTERN_LINK_ROLES = ["origin", "affected", "consequence"] as const;
export const FOCUS_CYCLE_STATUSES = [
  "active",
  "paused",
  "completed",
  "broken",
] as const;
export const MARKER_STATES = [
  "UNKNOWN",
  "OK",
  "INVOLVED",
  "RISK",
  "BOTTLENECK",
] as const;
export const WORKFLOW_STEPS = [
  "pattern",
  "links",
  "cause_tree",
  "bottleneck",
  "cycle",
] as const;

export const STAGE_WIDTH = 4200;
export const STAGE_HEIGHT = 1680;
export const LOOP_LANE_Y = 28;
export const DEFAULT_ZOOM = 1;
export const MIN_ZOOM = 0.55;
export const MAX_ZOOM = 1.8;
export const ZOOM_STEP = 0.15;
export const WHEEL_ZOOM_SENSITIVITY = 0.0012;
export const STAGE_FIT_PADDING = 24;

export type NodeDefinition = {
  id: string;
  title: string;
  description: string;
  items: string[];
  problems: string[];
};

export const nodesData = {
  env: {
    id: "env",
    title: "СЕРЕДОВИЩЕ",
    description:
      "Зовнішній контур: простір, правила, люди і сигнали, які або підтримують ритм, або постійно розмивають його.",
    items: [],
    problems: [
      "хаос",
      "шум",
      "слабкі норми",
      "все важливе програє зовнішньому",
    ],
  },
  input: {
    id: "input",
    title: "INPUT / ВХІД",
    description:
      "Усе, що заходить у систему: інформація, можливості, вимоги і ринкові сигнали, з яких формується поле рішень.",
    items: [
      "інформація",
      "стимули",
      "люди",
      "вимоги",
      "можливості",
      "загрози",
      "ринок",
    ],
    problems: [],
  },
  energy: {
    id: "energy",
    title: "ЕНЕРГІЯ",
    description:
      "Базовий фізичний і нервовий ресурс. Якщо тут мінус, система не тримає ритм навіть при правильних рішеннях.",
    items: ["сон", "відновлення", "нервова система", "фізичний ресурс"],
    problems: ["не вивозиш", "швидко сиплешся", "ривки замість ритму"],
  },
  attention: {
    id: "attention",
    title: "УВАГА",
    description:
      "Контур відбору важливого: що стає фігурою, а що тоне в шумі. Тут вирішується, куди реально йде сила.",
    items: ["куди йде сила", "що стає фігурою", "що губиться в шумі"],
    problems: ["шум", "перемикання", "багато руху, мало просування"],
  },
  perception: {
    id: "perception",
    title: "СПРИЙНЯТТЯ / ІНТЕРПРЕТАЦІЯ",
    description:
      "Шар, у якому факти читаються як загроза, шанс або доказ. Тут реальність часто спотворюється ще до рішення.",
    items: ["як подія читається", "факт чи загроза", "можливість чи ризик"],
    problems: [
      "катастрофізація",
      "змішування фактів і трактувань",
      "хибне читання реальності",
    ],
  },
  thinking: {
    id: "thinking",
    title: "МИСЛЕННЯ",
    description:
      "Рівень моделей, пріоритетів і причинності. Саме тут симптом має перетворюватись на робочу рамку, а не на новий шум.",
    items: ["аналіз", "причинність", "пріоритезація", "моделі", "рішення"],
    problems: [
      "плутання симптомів і причин",
      "неясний пріоритет",
      "нема моделі",
    ],
  },
  emotions: {
    id: "emotions",
    title: "ЕМОЦІЇ",
    description:
      "Сигнали значущості й мобілізації. Тут народжується або контакт із напругою, або втеча від неї.",
    items: [
      "сигнал значущості",
      "напруга",
      "страх",
      "сором",
      "азарт",
      "мобілізація / уникання",
    ],
    problems: ["уникання напруги", "страх оцінки", "рішення під станом"],
  },
  identity: {
    id: "identity",
    title: "ІДЕНТИЧНІСТЬ",
    description:
      "Глибинні правила доступу до масштабу: хто я, що мені можна і який рівень гри вважається допустимим.",
    items: ['хто "я"', 'що "мені можна"', 'який масштаб "мій"', 'що "не моє"'],
    problems: ['"це не моє"', '"я не така людина"', "самозменшення масштабу"],
  },
  behavior: {
    id: "behavior",
    title: "ПОВЕДІНКА / OUTPUT",
    description:
      "Місце, де рішення стає реальною дією, ритмом або униканням. Тут видно, що система справді робить.",
    items: ["дія", "уникання", "відкладання", "ритм", "повторювані патерни"],
    problems: ["не починаєш", "не втримуєш", "не завершуєш", "немає ритму"],
  },
  result: {
    id: "result",
    title: "РЕЗУЛЬТАТ",
    description:
      "Наслідок у реальності: сигнал ринку, успіх, провал, хаос або порядок, який система створює назовні.",
    items: [
      "наслідок у реальності",
      "успіх / провал",
      "хаос / порядок",
      "сигнал ринку",
    ],
    problems: [],
  },
  feedback: {
    id: "feedback",
    title: "ФІДБЕК / НАВЧАННЯ",
    description:
      "Контур, де результат має ставати корекцією моделі. Якщо тут збій, система повторює той самий цикл.",
    items: [
      "що закріпилось",
      "який висновок зроблено",
      "який патерн посилився",
    ],
    problems: [
      "повторюєш те саме",
      "не вчишся на наслідках",
      "збій не переводиться в корекцію",
    ],
  },
  updated_self: {
    id: "updated_self",
    title: "ОНОВЛЕНА СИСТЕМА",
    description:
      "Нова норма після циклу: що закріпилось у поведінці, фокусі й самоідентифікації.",
    items: ["нова норма", "новий set point", "нова петля"],
    problems: [],
  },
} satisfies Record<string, NodeDefinition>;

export type NodeId = keyof typeof nodesData;
export type MarkerState = (typeof MARKER_STATES)[number];
export type IconName =
  | "alert-triangle"
  | "check-circle"
  | "alert-circle"
  | "help-circle"
  | "x"
  | "info";
export type AnchorSide = "top" | "right" | "bottom" | "left";
export type EdgeKind = "main" | "influence" | "loop" | "diagnostic";
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type StageLayoutMap<TId extends string> = Record<TId, Point>;
export type BreakStage = (typeof BREAK_STAGES)[number];
export type PatternStatus = (typeof PATTERN_STATUSES)[number];
export type PatternNodeRole = (typeof PATTERN_LINK_ROLES)[number];
export type FocusCycleStatus = (typeof FOCUS_CYCLE_STATUSES)[number];
export type WorkflowStep = (typeof WORKFLOW_STEPS)[number];

export type Pattern = {
  id: string;
  title: string;
  rawDescription: string;
  frequency: string;
  context: string;
  trigger: string;
  breakStage: BreakStage;
  status: PatternStatus;
  createdAt: string;
};

export type PatternNodeLink = {
  patternId: Pattern["id"];
  nodeId: NodeId;
  role: PatternNodeRole;
};

export type CauseTree = {
  patternId: Pattern["id"];
  symptom: string;
  pattern: string;
  mechanism: string;
  repeatedCause: string;
  root: string;
  architecturalConclusion: string;
  test: string;
};

export type BottleneckSelection = {
  id: string;
  patternId: Pattern["id"];
  nodeId: NodeId;
  isPrimary: boolean;
  notes: string;
};

export type FocusCycle = {
  id: string;
  patternId: Pattern["id"];
  primaryBottleneckNodeId: NodeId;
  hypothesis: string;
  intervention: string;
  successSignals: string[];
  startDate: string;
  reviewDate: string;
  status: FocusCycleStatus;
};

export type NodeMeta = {
  nodeId: NodeId;
  note: string;
  updatedAt: string;
};

export const nodeOrder: NodeId[] = [
  "env",
  "input",
  "energy",
  "attention",
  "perception",
  "identity",
  "thinking",
  "behavior",
  "result",
  "emotions",
  "feedback",
  "updated_self",
];

export const nodeLayout: Record<NodeId, Point> = {
  env: { x: 360, y: 70 },
  input: { x: 360, y: 300 },
  energy: { x: 720, y: 300 },
  attention: { x: 1060, y: 300 },
  perception: { x: 1400, y: 300 },
  identity: { x: 1740, y: 70 },
  thinking: { x: 1740, y: 300 },
  behavior: { x: 2080, y: 300 },
  result: { x: 2420, y: 300 },
  emotions: { x: 1740, y: 600 },
  feedback: { x: 2420, y: 600 },
  updated_self: { x: 2080, y: 600 },
};

export const INITIAL_PATTERNS: Pattern[] = [
  {
    id: "pattern-choice-path",
    title: "Не можу вибрати шлях",
    rawDescription:
      "Бачу багато можливостей, не розумію що пріоритезувати і зависаю до старту.",
    frequency: "повторювано",
    context:
      "Коли треба обрати траєкторію або напрям, який має довгу ціну помилки.",
    trigger:
      "Зіткнення з багатьма можливостями, слабкою ринковою ясністю і розривами в моделі.",
    breakStage: "before_start",
    status: "active",
    createdAt: "2026-04-13",
  },
];

export const INITIAL_PATTERN_NODE_LINKS: PatternNodeLink[] = [
  { patternId: "pattern-choice-path", nodeId: "input", role: "origin" },
  { patternId: "pattern-choice-path", nodeId: "attention", role: "affected" },
  { patternId: "pattern-choice-path", nodeId: "thinking", role: "origin" },
  { patternId: "pattern-choice-path", nodeId: "behavior", role: "consequence" },
  { patternId: "pattern-choice-path", nodeId: "result", role: "consequence" },
  { patternId: "pattern-choice-path", nodeId: "feedback", role: "consequence" },
];

export const INITIAL_CAUSE_TREES: CauseTree[] = [
  {
    patternId: "pattern-choice-path",
    symptom: "Не можу вибрати шлях і зависаю до старту.",
    pattern:
      "Коли з’являється багато можливостей, я не стискаю їх до однієї рамки і відкладаю рішення.",
    mechanism:
      "Мислення намагається уникнути хибної ставки, тому нескінченно перевідкриває список варіантів.",
    repeatedCause:
      "Кожен варіант оцінюється окремо, без єдиних критеріїв і без фінального правила вибору.",
    root: "Немає інтегрованої машини стратегічної навігації.",
    architecturalConclusion:
      "Потрібна проста система вибору шляху, а не ще більше паралельного мислення.",
    test: "Зібрати 3-5 маршрутів і прогнати їх через один набір критеріїв до одного рішення.",
  },
];

export const INITIAL_BOTTLENECK_SELECTIONS: BottleneckSelection[] = [
  {
    id: "bsel-pattern-choice-path-primary",
    patternId: "pattern-choice-path",
    nodeId: "thinking",
    isPrimary: true,
    notes: "Головне вузьке місце сидить у рамці мислення, а не в кількості варіантів.",
  },
];

export const INITIAL_FOCUS_CYCLES: FocusCycle[] = [
  {
    id: "focus-choice-path-30d",
    patternId: "pattern-choice-path",
    primaryBottleneckNodeId: "thinking",
    hypothesis:
      "Якщо звести вибір шляху до одного вузла і одного bottleneck, хаос на вході перестане паралізувати старт.",
    intervention:
      "Працювати 30 днів навколо одного патерну і одного рішення по грі, а не змішувати весь простір можливостей.",
    successSignals: [
      "є один активний маршрут без розмазування на паралельні ідеї",
      "вибір пояснюється критеріями, а не настроєм",
      "замість зависання з’являється конкретний наступний крок",
    ],
    startDate: "2026-04-13",
    reviewDate: "2026-05-13",
    status: "active",
  },
];

export const INITIAL_NODE_META: NodeMeta[] = [
  {
    nodeId: "thinking",
    note: "Тут часто плутаються критерії вибору й саме через це патерн розмазується.",
    updatedAt: "2026-04-13",
  },
];

export const breakStageLabels: Record<BreakStage, string> = {
  before_start: "До старту",
  start: "На старті",
  sustain: "На етапі утримання",
  confrontation: "У зіткненні з ризиком",
  feedback: "На етапі фідбеку",
};

export const patternRoleLabels: Record<PatternNodeRole, string> = {
  origin: "Джерело",
  affected: "Залучений вузол",
  consequence: "Наслідок",
};

export const patternStatusLabels: Record<PatternStatus, string> = {
  draft: "Чернетка",
  active: "Активний",
  archived: "Архів",
};

export const focusCycleStatusLabels: Record<FocusCycleStatus, string> = {
  active: "Активний",
  paused: "Пауза",
  completed: "Завершено",
  broken: "Зірвано",
};

export const workflowStepLabels: Record<WorkflowStep, string> = {
  pattern: "Патерн",
  links: "Вузли",
  cause_tree: "Причини",
  bottleneck: "Вузьке місце",
  cycle: "Цикл",
};

export const markerStyles: Record<
  MarkerState,
  {
    className: string;
    icon: IconName;
    label: string;
    help: string;
  }
> = {
  UNKNOWN: {
    className: "marker--unknown",
    icon: "help-circle",
    label: "Не оцінено",
    help: "Вузол ще не проходив явну оцінку.",
  },
  OK: {
    className: "marker--ok",
    icon: "check-circle",
    label: "Стабільно",
    help: "Зараз не виглядає проблемною точкою.",
  },
  INVOLVED: {
    className: "marker--involved",
    icon: "info",
    label: "Залучено",
    help: "Вузол впливає на патерн, але не є головним обмеженням.",
  },
  RISK: {
    className: "marker--risk",
    icon: "alert-triangle",
    label: "Ризик",
    help: "Вузол може підсилювати збій або зривати цикл.",
  },
  BOTTLENECK: {
    className: "marker--bottleneck",
    icon: "alert-circle",
    label: "Вузьке місце",
    help: "Це основна точка втручання для поточного циклу.",
  },
};
