---
name: Combobox dropdown side
overview: Позиция списка сейчас зависит от предпочтительной стороны Base UI и от первой (разной) высоты попапа. Нужно всегда выбирать top/bottom по свободному месту вокруг поля — независимо от выбранного значения.
todos:
  - id: combobox-content-side
    content: В combobox.tsx считать side по свободному месту, collisionAvoidance + fallback --available-height
    status: completed
  - id: taiga-combobox-side
    content: В TaigaCombobox.tsx выбирать side при open по anchorRef; поправить fallback высоты и убрать transition max-height
    status: completed
  - id: verify-browser
    content: Проверить в браузере пустой vs выбранный combobox у верха и низа экрана
    status: completed
isProject: false
---

# Позиционирование списка Combobox

## Почему сейчас прыгает

В [`glavdetali.client/components/ui/combobox.tsx`](glavdetali.client/components/ui/combobox.tsx) `ComboboxContent` всегда передаёт в Positioner `side="bottom"` (предпочтительная сторона). Base UI **не** выбирает сторону «где больше места»: он держит preferred side и **флипает только если попап не влезает**.

Первый проход позиционирования идёт **до** того, как выставлен `--available-height`. Из‑за этого `max-h-[min(..., var(--available-height))]` в `ComboboxList` на первом кадре **невалиден**, список меряется по полной высоте контента и flip выбирает сторону с большим «сырым» местом. Когда значение не выбрано, так и выглядит «правильно».

Когда значение уже есть, Base UI подсвечивает выбранный пункт и скроллит к нему. На первом кадре высота уже **ограничена** (или список «влезает» на preferred side). Flip не срабатывает — попап остаётся снизу/сверху даже если там **меньше** места.

Рабочий combobox в приложении — [`glavdetali.client/app/TaigaCombobox.tsx`](glavdetali.client/app/TaigaCombobox.tsx) (`side={popupPreferredSide}` по умолчанию `"top"`). Он **не** использует `ComboboxContent`, поэтому правка только `combobox.tsx` в демо не проявится. Обе точки нужно привести к одной логике.

```mermaid
flowchart TD
  open[Открытие списка]
  measure[Сравнить место над и под полем]
  side{spaceAbove greater than spaceBelow?}
  top[side top]
  bottom[side bottom]
  shrink[Ограничить высоту --available-height]
  open --> measure --> side
  side -->|yes| top --> shrink
  side -->|no| bottom --> shrink
```

## Что меняем

### 1. `ComboboxContent` в [`combobox.tsx`](glavdetali.client/components/ui/combobox.tsx)

- При маунте попапа синхронно (layout) взять якорь: проп `anchor`, иначе `document.activeElement` / `[aria-expanded="true"]` внутри input-group.
- Считать сторону так:

```ts
const rect = anchor.getBoundingClientRect()
const spaceAbove = rect.top
const spaceBelow = window.innerHeight - rect.bottom
return spaceAbove > spaceBelow ? "top" : "bottom"
```

- Передавать этот `side` в `ComboboxPrimitive.Positioner`.
- Добавить `collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}`: сторона уже выбрана по месту; flip только если выбранная сторона реально не вмещает даже ужатый список.
- В `ComboboxList` / popup дать fallback, чтобы первый проход не мерял полный список:

`var(--available-height, 100vh)` вместо голого `var(--available-height)`.

Проп `side` у `ComboboxContent` оставить как override: если вызывающий передал `side` явно — не пересчитывать.

### 2. Тот же расчёт в [`TaigaCombobox.tsx`](glavdetali.client/app/TaigaCombobox.tsx)

Уже есть `anchorRef` на `Combobox.InputGroup`. В `onOpenChange(true)` выставить `popupSide` по `anchorRef.current` и передать в `Combobox.Positioner`.

`popupPreferredSide` оставить fallback, если якорь ещё нет в DOM.

Дополнительно убрать риск повторного флипа:

- fallback `--available-height` сделать `100vh`, не `100000px` (сейчас в TuiScrollbar: `var(--available-height, 100000px)` — на первом кадре высота = `25rem`, flip ведёт себя иначе, чем при пустом значении);
- в [`taiga-ui.css`](glavdetali.client/app/taiga-ui.css) убрать `transition: max-height` у `.tui-combobox__popup .tui-scrollbar` — анимация высоты после открытия заново триггерит collision и может перекинуть список.

Скролл к выбранному пункту (`ensureItemFullyVisible`) не трогать: он должен крутить **внутренний** `.tui-scrollbar`, а не решать сторону попапа.

## Проверка

В [`TaigaComboBoxDemo`](glavdetali.client/app/TaigaComboBoxDemo.tsx): поле у верхнего края и у нижнего.

1. Открыть пустой combobox — список со стороны с большим зазором.
2. Выбрать значение, открыть снова **не двигая** поле — сторона та же, не противоположная.
3. Прокрутить страницу так, чтобы поле оказалось у другого края — при следующем открытии сторона меняется под новое свободное место.
