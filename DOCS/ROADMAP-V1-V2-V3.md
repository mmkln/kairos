# ROADMAP V1 V2 V3

Так. Ось по версіях, без зайвого.

## V1 — некрасива, але робоча діагностика

Детальна специфікація V1:

- [V1-SPEC.md](/Users/mmikulin/Library/CloudStorage/OneDrive-DataXstream/Desktop/untitled%20folder/kairos/DOCS/V1-SPEC.md)

### Ціль

Зробити так, щоб додаток уже **допомагав мислити точніше**, а не просто показував схему.

### Що має бути у V1

#### 1. System Map

Поточна схема людини:

- вузли
- зв’язки
- статуси:
  - `OK`
  - `RISK`
  - `BOTTLENECK`
  - `INVOLVED`
  - `UNKNOWN`

#### 2. Node Inspector

По кліку на вузол:

- статус
- короткий опис
- симптоми
- нотатки
- пов’язані патерни

#### 3. Pattern

Окрема сутність:

- `title`
- `description`
- `frequency`
- `context`
- `trigger`
- `linked nodes`

Одиниця аналізу має бути **повторюваний патерн збою**, а не “я загалом”.

#### 4. Break Stage

Для кожного патерну:

- `before_start`
- `start`
- `sustain`
- `confrontation`
- `feedback`

Критично бачити, **де саме рветься цикл**, а не просто “що не так”.

#### 5. Cause Tree v1

Проста форма:

- `symptom`
- `pattern`
- `mechanism`
- `repeated cause`
- `root`
- `architectural conclusion`
- `test`

Дерево причин потрібне, щоб дійти до **точки втручання**, а не до красивого пояснення.

#### 6. One Active Bottleneck

Можливість вручну позначити:

- головний `bottleneck`
- другорядні `risk`

#### 7. Focus Cycle v1

Один активний 30-денний цикл:

- `active pattern`
- `active bottleneck`
- `hypothesis`
- `intervention`
- `signals`
- `review date`

30-денний цикл потрібен не для “всього життя”, а для перевірки **однієї сильної гіпотези**.

### Чого не має бути у V1

- AI-автоматизації
- складного скорингу
- каталогу важелів на 100 елементів
- щоденника на все
- колаборації
- складної аналітики

### Сенс V1

**Canvas перестає бути картинкою і стає маршрутом:**

`патерн -> вузли -> місце розриву -> дерево причин -> один фокус`

## V2 — справжня аналітика

### Ціль

Перейти від ручної діагностики до **підтриманої системою діагностики**.

### Що додається

#### 1. Bottleneck Scoring

Для кожного кандидата:

- `cascade`
- `centrality`
- `actionability`
- `verifiability`
- `ego-comfort-risk`

І `total score`.

Це переводить вибір bottleneck’а з інтуїції в критерії.

#### 2. Route Detection

Система вміє показати:

- головні маршрути збою
- які вузли є ядром
- які підсилювачі
- які наслідки

#### 3. Leverage Mapping

Прив’язка `bottleneck -> class leverage`:

- `base`
- `conversion`
- `trajectory`

І далі тип важеля:

- `energy`
- `attention`
- `environment`
- `reputation`
- `trust`
- `reserve`
- `multiplier skill`
- `game choice`

Важливо не плутати базові, конвертаційні і траєкторні важелі.

#### 4. Recovery Loop

Після збою:

- `failure type`
- `break stage`
- `recovery action`
- `restart condition`

Сильна система має вміти повертатися, а не просто ламатися.

#### 5. Distortion Flags

Система вміє помічати:

- `symptom instead of mechanism`
- `first diagnosis as truth`
- `hyperreflection`
- `meta-level avoidance`
- `strategic escape`
- `decorative leverage`

Це окремий антидеградаційний шар.

#### 6. History / Learning

Журнал:

- які патерни повторювались
- які гіпотези спрацювали
- які важелі працювали
- де були типові зриви

### Сенс V2

Це вже не просто інструмент розмітки.  
Це вже **діагностичний двигун**.

## V3 — операційна система перебудови

### Ціль

Зробити додаток реальною **системою керування особистою перебудовою**.

### Що додається

#### 1. Adaptive Model

Система оновлює вагу вузлів і маршрутів на основі історії:

- які проблеми повторюються
- які вузли системно ріжуть силу
- які важелі реально давали ефект

#### 2. Multi-cycle Management

Не один цикл, а:

- активний цикл
- backlog патернів
- архів завершених циклів
- карта довгих змін

#### 3. Trajectory Layer

Окремий шар:

- ігри
- шляхи
- критерії оцінки шляхів
- накопичення капіталу
- конверсія
- траєкторія

Тема тут не лише в “полагодити вузол”, а й у **виборі сильної гри**.

#### 4. AI Copilot

AI не просто відповідає, а допомагає:

- розкладати патерн по вузлах
- будувати `cause tree`
- пропонувати маршрути збою
- виявляти спотворення
- допомагати переоцінити `bottleneck`

#### 5. Scenario Mode

Можливість порівнювати шляхи:

- якщо я йду в шлях A
- якщо в шлях B
- що це дає по:
  - `leverage`
  - `conversion`
  - `trajectory`
  - `autonomy`

#### 6. Personal Knowledge Layer

Окремий шар:

- мої принципи
- мої типові петлі
- мої слабкі контури
- мої working interventions
- моя карта гри

### Сенс V3

Це вже не “додаток для самоаналізу”.  
Це вже **персональна система стратегічної навігації і перебудови**.

## Що робити зараз

Робити зараз тільки **V1**.

Не лізти одразу в `V2–V3`.

Головний ризик — побудувати складну архітектуру раніше, ніж доведено, що базовий цикл узагалі працює. Спочатку операційний контур, потім ускладнення, а не навпаки.

## Найправильніший порядок розробки

### Sprint 1

- statuses on nodes
- node inspector
- pattern entity
- link pattern to nodes

### Sprint 2

- break stage
- cause tree v1
- one active bottleneck

### Sprint 3

- focus cycle v1
- review flow
- minimal recovery loop

### Sprint 4

- scoring
- leverage mapping
- distortion flags

## Найкоротше

### V1

**Карта + патерни + дерево причин + 1 фокус**

### V2

**Скоринг + важелі + recovery + антиспотворення**

### V3

**Траєкторія + адаптивна модель + AI copilot**
