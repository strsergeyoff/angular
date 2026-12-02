"use client";

import * as React from "react";
import { Combobox } from "@base-ui/react/combobox";
import clsx from "clsx";
import { TuiScrollbar } from "@/components/TuiScrollbar";


export type TaigaComboboxMatcher = (item: string, search: string) => boolean;

export type TaigaComboboxLeafItem = {
  /** Value written into the combobox. */
  value: string;
  /** Primary text (first line). */
  label: string;
  /** Optional secondary text (second line), e.g. years. */
  secondaryLabel?: string;
};

export type TaigaComboboxExpandableItem = {
  /** Stable id for expand/collapse state. */
  id: string;
  /** Parent row label (not selectable). */
  label: string;
  /** Child values (selectable). */
  children: readonly TaigaComboboxLeafItem[];
};

export type TaigaComboboxListItem = string | TaigaComboboxExpandableItem;

export type TaigaComboboxGroup = {
  label: string;
  items: readonly TaigaComboboxListItem[];
  /**
   * Prominent vehicle / catalog section shown above `label` (e.g. Легковые, Грузовые).
   * Use with a shorter `label` ("Популярные", "Все") instead of one long combined title.
   */
  sectionTitle?: string;
  /**
   * When true, skips the top separator so this block reads as a continuation under the same section.
   */
  nestInPreviousSection?: boolean;
};

export type TaigaComboboxProps = {
  /** Taiga-like floating label (projects inside field, then raises). */
  label?: string;
  /** Native placeholder. In Taiga it's hidden until focus. */
  placeholder?: string;
  /** Flat list mode (legacy). Ignored when `groups` is provided. */
  items?: readonly string[];
  /** Grouped list mode. */
  groups?: readonly TaigaComboboxGroup[];
  /** Show clear (X) button inside the field. */
  clearable?: boolean;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  disabled?: boolean;
  matcher?: TaigaComboboxMatcher;
  className?: string;
  /**
   * Fallback popup side when the field is not in the DOM yet.
   * When opening, side is chosen by free space above vs below the field.
   */
  popupPreferredSide?: "top" | "bottom";
  /** Max popup height (CSS size). Default matches design. */
  popupMaxHeight?: string;
  /** Min popup height before flipping to the opposite side (px). */
  popupMinHeightPx?: number;
};

const defaultMatcher: TaigaComboboxMatcher = (item, search) =>
  item.toLowerCase().includes(search.trim().toLowerCase());

function popupSideFromFreeSpace(
  anchorEl: { getBoundingClientRect: () => DOMRect } | null | undefined,
  fallback: "top" | "bottom"
): "top" | "bottom" {
  if (!anchorEl || typeof window === "undefined") return fallback;
  const rect = anchorEl.getBoundingClientRect();
  const spaceAbove = rect.top;
  const spaceBelow = window.innerHeight - rect.bottom;
  return spaceAbove > spaceBelow ? "top" : "bottom";
}

export function TaigaCombobox({
  label,
  placeholder,
  items,
  groups,
  clearable = false,
  value,
  defaultValue,
  onValueChange,
  disabled,
  matcher = defaultMatcher,
  className,
  popupPreferredSide = "top",
  popupMaxHeight = "25rem",
  popupMinHeightPx = 160,
}: TaigaComboboxProps) {
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [filterEnabled, setFilterEnabled] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const popupElRef = React.useRef<HTMLElement | null>(null);
  const setPopupRef = React.useCallback((node: HTMLElement | null) => {
    popupElRef.current = node;
  }, []);
  const anchorRef = React.useRef<HTMLDivElement | null>(null);
  const isOpenRef = React.useRef(false);
  const [popupSide, setPopupSide] = React.useState<"top" | "bottom">(popupPreferredSide);
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set());
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = React.useState<string | null>(
    defaultValue ?? null
  );

  const currentValue = isControlled ? (value ?? null) : uncontrolledValue;

  const ensureItemFullyVisible = React.useCallback(
    (scrollEl: HTMLElement, itemEl: HTMLElement) => {
      // Small padding so the item isn't glued to the edge.
      const padding = 9; // px

      const scrollRect = scrollEl.getBoundingClientRect();
      const itemRect = itemEl.getBoundingClientRect();

      const topOverflow = itemRect.top - scrollRect.top - padding;
      const bottomOverflow = itemRect.bottom - scrollRect.bottom + padding;

      if (topOverflow < 0) {
        scrollEl.scrollTop += topOverflow;
      } else if (bottomOverflow > 0) {
        scrollEl.scrollTop += bottomOverflow;
      }
    },
    []
  );

  React.useEffect(() => {
    if (!open) return;
    const popupEl = popupElRef.current;
    if (!popupEl) return;

    // Wait a frame for Base UI to apply highlight/selection & for layout to settle.
    const raf = window.requestAnimationFrame(() => {
      const popupEl = popupElRef.current;
      if (!popupEl) return;
      const scrollEl = popupEl.querySelector<HTMLElement>(".tui-scrollbar");
      if (!scrollEl) return;

      const target =
        popupEl.querySelector<HTMLElement>(".tui-combobox__item[data-highlighted]") ??
        popupEl.querySelector<HTMLElement>(".tui-combobox__item[data-selected]");

      if (!target) return;
      ensureItemFullyVisible(scrollEl, target);
    });

    return () => window.cancelAnimationFrame(raf);
  }, [ensureItemFullyVisible, open, currentValue]);

  React.useEffect(() => {
    if (!open) return;
    if (!anchorRef.current) return;

    // Auto-close when the anchor leaves the viewport (Taiga-like behavior).
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) return;
        isOpenRef.current = false;
        setOpen(false);
      },
      {
        root: null,
        threshold: 0,
      }
    );

    observer.observe(anchorRef.current);
    return () => observer.disconnect();
  }, [open]);

  React.useEffect(() => {
    const popupEl = popupElRef.current;
    if (!popupEl) return;

    const onStart = (e: AnimationEvent) => {
      if (e.target !== popupEl) return;
      // eslint-disable-next-line no-console
      console.log("[TaigaCombobox] (native) animationstart:", e.animationName);
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.target !== popupEl) return;
      // eslint-disable-next-line no-console
      console.log("[TaigaCombobox] (native) animationend:", e.animationName);
    };

    popupEl.addEventListener("animationstart", onStart, { capture: true });
    popupEl.addEventListener("animationend", onEnd, { capture: true });

    // eslint-disable-next-line no-console
    console.log("[TaigaCombobox] popup mounted");

    return () => {
      popupEl.removeEventListener("animationstart", onStart, { capture: true } as any);
      popupEl.removeEventListener("animationend", onEnd, { capture: true } as any);
      // eslint-disable-next-line no-console
      console.log("[TaigaCombobox] popup unmounted");
    };
  }, [open]);

  const hasGroups = !!groups?.length;
  const hasTreeItems = React.useMemo(() => {
    if (!groups?.length) return false;
    return groups.some((g) => g.items.some((it) => typeof it !== "string"));
  }, [groups]);
  const flatItems = React.useMemo(() => {
    if (hasGroups) return [];
    return items ?? [];
  }, [hasGroups, items]);

  const filteredFlat = React.useMemo(() => {
    if (hasGroups) return [];
    if (!filterEnabled) return flatItems;
    const s = query.trim();
    if (!s) return flatItems;
    return flatItems.filter((i) => matcher(i, s));
  }, [filterEnabled, flatItems, hasGroups, matcher, query]);

  const filteredGroups = React.useMemo(() => {
    if (!hasGroups) return [];
    const src = groups ?? [];
    if (!filterEnabled) return src;
    const s = query.trim();
    if (!s) return src;

    const matchesAny = (item: TaigaComboboxListItem) => {
      if (typeof item === "string") return matcher(item, s);
      if (matcher(item.label, s)) return true;
      return item.children.some(
        (c) =>
          matcher(c.label, s) ||
          (c.secondaryLabel ? matcher(c.secondaryLabel, s) : false)
      );
    };

    const filterItem = (item: TaigaComboboxListItem): TaigaComboboxListItem | null => {
      if (typeof item === "string") return matcher(item, s) ? item : null;
      const filteredChildren = item.children.filter(
        (c) =>
          matcher(c.label, s) ||
          (c.secondaryLabel ? matcher(c.secondaryLabel, s) : false)
      );
      if (matcher(item.label, s)) {
        // If parent matches, keep all its children (Taiga-like: don't hide context).
        return item;
      }
      if (filteredChildren.length) {
        return { ...item, children: filteredChildren };
      }
      return null;
    };

    return src
      .map((g) => ({
        ...g,
        items: g.items
          .map((it) => filterItem(it))
          .filter((x): x is TaigaComboboxListItem => x != null),
      }))
      .filter((g) => g.items.length > 0 && g.items.some(matchesAny));
  }, [filterEnabled, groups, hasGroups, matcher, query]);

  const hasValue = currentValue != null;
  const raised = !!label && (focused || open || hasValue);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const clearCurrent = React.useCallback(() => {
    if (disabled) return;
    onValueChange?.(null);
    if (!isControlled) {
      setUncontrolledValue(null);
    }
    setQuery("");
    setFilterEnabled(false);
    isOpenRef.current = false;
    setOpen(false);
  }, [disabled, isControlled, onValueChange]);

  // Base UI Combobox generates dynamic ids; rendering it on the server can cause
  // hydration mismatches in Next.js. We render it client-only.
  return mounted ? (
    <div
      className={clsx("tui-combobox", className, {
        _focused: focused || open,
        _disabled: !!disabled,
      })}
      data-size="l"
    >
      <Combobox.Root
        open={open}
        inputValue={query}
        value={currentValue}
        onValueChange={(next, eventDetails) => {
          onValueChange?.(next ?? null);
          if (!isControlled) {
            setUncontrolledValue(next ?? null);
          }
          // Full erase is treated by Base UI as clearing the selected value.
          // Keep the typed query; filtering is handled in onInputValueChange.
          if (eventDetails?.reason === "input-clear") {
            setFilterEnabled(false);
            return;
          }
          // После выбора показываем выбранное значение в поле
          setQuery(next ?? "");
          setFilterEnabled(false);
        }}
        onOpenChange={(next, eventDetails) => {
          if (next) {
            isOpenRef.current = true;
            setPopupSide(popupSideFromFreeSpace(anchorRef.current, popupPreferredSide));
            setOpen(true);
            // Click/focus: show ALL items. Typing/paste already turns the filter on
            // in onInputValueChange; resetting it here would flash the full list.
            const openedByTyping =
              eventDetails?.reason === "input-change" ||
              eventDetails?.reason === "input-paste";
            if (!openedByTyping) {
              setFilterEnabled(false);
            }
            if (!query && currentValue) setQuery(currentValue);
            return;
          }

          // Keep typed (including unmatched) text and the current selected value.
          // Do not disable the filter here: the popup still animates out, and
          // resetting it would flash the full list over "Nothing found".
          isOpenRef.current = false;
          setOpen(false);
        }}
        onInputValueChange={(next, eventDetails) => {
          const reason = eventDetails?.reason;
          // Debug: логируем ввод пользователя в консоль
          // eslint-disable-next-line no-console
          console.log("[TaigaCombobox] inputValue:", next, reason);
          // Keep unmatched typed text on close: ignore programmatic sync
          // (none / item-press / input-clear from Base UI resetting to selected value).
          if (reason !== "input-change" && reason !== "input-paste") return;
          setQuery(next);
          setFilterEnabled(next.trim().length > 0);
        }}
        disabled={disabled}
        autoHighlight={false}
        highlightItemOnHover={true}
      >
        <Combobox.InputGroup
          ref={anchorRef}
          className="tui-combobox__surface"
          onPointerDown={(e) => {
            // Не перехватываем клики по кнопкам в правой части (очистка, chevron)
            const target = e.target as HTMLElement | null;
            if (target && target.closest(".t-icons")) {
              return;
            }
            // UX: clicking the field while popup is open should close it.
            // We prevent default so the same pointer event doesn't re-open it.
            if (!open) return;
            if (e.button !== 0) return;
            if (disabled) return;

            e.preventDefault();
            e.stopPropagation();
            isOpenRef.current = false;
            setOpen(false);
          }}
          {...({ "data-tuiwrapper": "" } as unknown as Record<string, string>)}
          data-appearance="textfield"
          data-open={open ? "" : undefined}
          data-disabled={disabled ? "" : undefined}
        >
          <Combobox.Input
            className="t-input"
            placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />

          <div className="t-content">
            <div className="t-wrapper">
              {label ? (
                <span
                  className={clsx("t-placeholder", {
                    "t-placeholder_raised": raised,
                  })}
                >
                  {label}
                </span>
              ) : null}
            </div>

            <div className="t-icons">
              {clearable && (currentValue || query) ? (
                <button
                  type="button"
                  className="tui-combobox__clear"
                  aria-label="Очистить"
                  onPointerDown={(e) => {
                    // Не даём событию уйти на оболочку, чтобы не ломать клик.
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    clearCurrent();
                  }}
                  disabled={disabled}
                >
                  <svg
                    aria-hidden="true"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path vectorEffect="non-scaling-stroke" d="M18 6 6 18" />
                    <path vectorEffect="non-scaling-stroke" d="m6 6 12 12" />
                  </svg>
                </button>
              ) : null}
              <Combobox.Trigger className="tui-combobox__chevron" aria-label="Open">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path vectorEffect="non-scaling-stroke" d="m6 9 6 6 6-6" />
                </svg>
              </Combobox.Trigger>
            </div>
          </div>
        </Combobox.InputGroup>

        <Combobox.Portal>
          <Combobox.Positioner
            side={popupSide}
            sideOffset={4}
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
            className="tui-combobox__positioner"
          >
            <Combobox.Popup
              ref={(node) => setPopupRef(node as unknown as HTMLElement | null)}
              className={clsx("tui-combobox__popup")}
              onAnimationStartCapture={(e) => {
                if (e.currentTarget !== e.target) return;
                // eslint-disable-next-line no-console
                console.log("[TaigaCombobox] popup animation start:", e.animationName);
              }}
              onAnimationEndCapture={(e) => {
                if (e.currentTarget !== e.target) return;
                // eslint-disable-next-line no-console
                console.log("[TaigaCombobox] popup animation end:", e.animationName);
              }}
            >
              <TuiScrollbar
                maxHeight={`min(${popupMaxHeight}, max(0px, calc(var(--available-height, 100vh) - 8px)))`}
                visibility="always"
              >
                <Combobox.List className="tui-combobox__list">
                  {hasGroups ? (
                    filteredGroups.length ? (
                      filteredGroups.map((group, idx) => (
                        <React.Fragment key={`${idx}:${group.sectionTitle ?? ""}:${group.label}`}>
                          {idx > 0 && !group.nestInPreviousSection ? (
                            <div className="tui-combobox__group-separator" role="presentation" />
                          ) : null}
                          {group.sectionTitle ? (
                            <div className="tui-combobox__group-section" role="presentation">
                              {group.sectionTitle}
                            </div>
                          ) : null}
                          {group.label ? (
                            <div
                              className={clsx(
                                "tui-combobox__group-label",
                                (group.sectionTitle || group.nestInPreviousSection) &&
                                  "tui-combobox__group-label_sub"
                              )}
                              role="presentation"
                            >
                              {group.label}
                            </div>
                          ) : null}
                          {group.items.map((item) => {
                            if (typeof item === "string") {
                              return (
                                <Combobox.Item
                                  key={`${group.label}:${item}`}
                                  className="tui-combobox__item"
                                  value={item}
                                >
                                  {hasTreeItems ? (
                                    <span
                                      className="tui-combobox__tree-toggle-placeholder"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  <span className="tui-combobox__item-label">{item}</span>
                                  <Combobox.ItemIndicator className="tui-combobox__item-indicator">
                                    <svg
                                      width="20"
                                      height="20"
                                      viewBox="0 0 24 24"
                                      aria-hidden="true"
                                    >
                                      <path
                                        vectorEffect="non-scaling-stroke"
                                        d="M20 6 9 17l-5-5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  </Combobox.ItemIndicator>
                                </Combobox.Item>
                              );
                            }

                            const q = query.trim();
                            const forceExpandedForSearch =
                              filterEnabled &&
                              q.length > 0 &&
                              item.children.some(
                                (c) =>
                                  matcher(c.label, q) ||
                                  (c.secondaryLabel ? matcher(c.secondaryLabel, q) : false)
                              );
                            const isExpanded = expandedIds.has(item.id) || forceExpandedForSearch;

                            const toggleExpanded = () => {
                              setExpandedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.id)) next.delete(item.id);
                                else next.add(item.id);
                                return next;
                              });
                            };

                            return (
                              <React.Fragment key={`${group.label}:${item.id}`}>
                                <div
                                  className="tui-combobox__tree-parent"
                                  role="button"
                                  tabIndex={0}
                                  aria-label={isExpanded ? "Collapse" : "Expand"}
                                  aria-expanded={isExpanded}
                                  onPointerDown={(e) => {
                                    // Keep focus on the input; don't let Base UI treat this as selection.
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    toggleExpanded();
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key !== "Enter" && e.key !== " ") return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    toggleExpanded();
                                  }}
                                >
                                  <span
                                    className="data-list-item__toggler ng-star-inserted"
                                    onPointerDown={(e) => {
                                      // Prevent Base UI from treating this as an item interaction.
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      toggleExpanded();
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    aria-label={isExpanded ? "Collapse" : "Expand"}
                                    aria-expanded={isExpanded}
                                    onKeyDown={(e) => {
                                      if (e.key !== "Enter" && e.key !== " ") return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      toggleExpanded();
                                    }}
                                  >
                                    <span
                                      className="tui-icon"
                                      data-icon="svg"
                                      style={
                                        {
                                          ["--t-icon" as any]: `url(/assets/icons/${
                                            isExpanded ? "minus-16px.svg" : "plus-16px.svg"
                                          })`,
                                        } as React.CSSProperties
                                      }
                                    />
                                  </span>
                                  <span className="tui-combobox__tree-parent-label">{item.label}</span>
                                </div>

                                {isExpanded ? (
                                  <div className="tui-combobox__tree-children" role="presentation">
                                    {item.children.map((child) => (
                                      <Combobox.Item
                                        key={`${group.label}:${item.id}:${child.value}`}
                                        className={clsx("tui-combobox__item", "tui-combobox__tree-child")}
                                        value={child.value}
                                      >
                                        <span className="tui-combobox__item-label">
                                          <span className="tui-combobox__item-label-main">
                                            {child.label}
                                          </span>
                                          {child.secondaryLabel ? (
                                            <span className="tui-combobox__item-label-secondary">
                                              {child.secondaryLabel}
                                            </span>
                                          ) : null}
                                        </span>
                                        <Combobox.ItemIndicator className="tui-combobox__item-indicator">
                                          <svg
                                            width="20"
                                            height="20"
                                            viewBox="0 0 24 24"
                                            aria-hidden="true"
                                          >
                                            <path
                                              vectorEffect="non-scaling-stroke"
                                              d="M20 6 9 17l-5-5"
                                              fill="none"
                                              stroke="currentColor"
                                              strokeWidth="2"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                            />
                                          </svg>
                                        </Combobox.ItemIndicator>
                                      </Combobox.Item>
                                    ))}
                                  </div>
                                ) : null}
                              </React.Fragment>
                            );
                          })}
                        </React.Fragment>
                      ))
                    ) : query.trim().length > 0 ? (
                      <Combobox.Empty className="tui-combobox__empty">
                        Nothing found
                      </Combobox.Empty>
                    ) : null
                  ) : filteredFlat.length ? (
                    filteredFlat.map((item) => (
                      <Combobox.Item key={item} className="tui-combobox__item" value={item}>
                        <span className="tui-combobox__item-label">{item}</span>
                        <Combobox.ItemIndicator className="tui-combobox__item-indicator">
                          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              vectorEffect="non-scaling-stroke"
                              d="M20 6 9 17l-5-5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </Combobox.ItemIndicator>
                      </Combobox.Item>
                    ))
                  ) : query.trim().length > 0 ? (
                    <Combobox.Empty className="tui-combobox__empty">
                      Nothing found
                    </Combobox.Empty>
                  ) : null}
                </Combobox.List>
              </TuiScrollbar>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  ) : null;
}

