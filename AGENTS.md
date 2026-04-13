# AGENTS.md

## Призначення

`kairos` — це vanilla TypeScript + Vite застосунок без фреймворків.

Головна проектна документація:

- [DOCS/PROJECT-DOC.md](/Users/mmikulin/Library/CloudStorage/OneDrive-DataXstream/Desktop/untitled%20folder/kairos/DOCS/PROJECT-DOC.md)
- [DOCS/ROADMAP-V1-V2-V3.md](/Users/mmikulin/Library/CloudStorage/OneDrive-DataXstream/Desktop/untitled%20folder/kairos/DOCS/ROADMAP-V1-V2-V3.md)
- [DOCS/V1-SPEC.md](/Users/mmikulin/Library/CloudStorage/OneDrive-DataXstream/Desktop/untitled%20folder/kairos/DOCS/V1-SPEC.md)

Перед суттєвими змінами спочатку орієнтуйся на неї.

## Короткі правила для агентів

- Не тягни `React`, UI framework або canvas/diagram library без явної потреби.
- На сторінці має лишатись один реальний `HTMLCanvasElement`.
- Canvas = фон, зв’язки, контури. HTML overlay = вузли, attached blocks, sidebar.
- Не ламай zoom, pan, sidebar scroll і єдину координатну систему сцени.
- Не дублюй scene logic: використовуй спільні helper-и, а не нові паралельні пайплайни.
- Не зводь проєкт назад до “карти з блоками”: продукт має рухатись через `Pattern -> CauseTree -> Bottleneck -> Leverage -> FocusCycle -> Recovery`.
- Не нашаровуй погану архітектуру під час імплементації. Якщо нова фіча впирається в брудну структуру, спочатку або паралельно роби потрібний рефакторинг, щоб не плодити тимчасові хаки як постійну основу.
- Перед додаванням нового шару логіки перевіряй, чи можна вбудувати його в існуючі абстракції чисто. Якщо не можна, зміни абстракції, а не обростай винятками.
- Якщо файл або модуль уже став змішувати кілька відповідальностей, нова робота має починатися з розщеплення відповідальностей, а не з дописування ще одного шару поверх моноліту.
- Бізнес-логіка не повинна знати про `localStorage`, DOM-хаки або shape технічного persistence. Працюй через accessor-и, нормалізатори і явні domain-моделі.
- Якщо під час імплементації виявляється legacy/V2-код, який більше не служить V1-маршруту, прибирай або ізолюй його одразу, а не залишай мертвим шумом у головному файлі.
- Після змін проганяй `npm run build`.
