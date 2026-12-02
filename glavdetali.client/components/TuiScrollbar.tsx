"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
  maxHeight?: string;
  /** Hide custom bars (Taiga `hidden`). */
  hidden?: boolean;
  /** Use native scrollbar instead of Taiga-like bars. */
  mode?: "custom" | "native";
  /** Show bars always or only on hover (Taiga `mode: 'hover'`). */
  visibility?: "always" | "hover";
  /**
   * Prevent the page (outer scroll) from scrolling when the pointer is over this
   * scroll container and it hits top/bottom (aka "scroll chaining").
   */
  preventPageScroll?: boolean;
};

const GAP_PX = 9;

export function TuiScrollbar({
  children,
  className = "",
  maxHeight,
  hidden = false,
  mode = "custom",
  visibility = "always",
  preventPageScroll = true,
}: Props) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);
  const dragStartScrollTop = useRef(0);
  const lastThumbHeightRef = useRef<number>(-1);
  const lastThumbTopRef = useRef<number>(-1);
  const rafRef = useRef<number | null>(null);

  const updateThumb = () => {
    const container = scrollContainerRef.current;
    const bar = barRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const scrollableHeight = scrollHeight - clientHeight;

    if (scrollableHeight <= 0) {
      if (lastThumbHeightRef.current !== 0) {
        lastThumbHeightRef.current = 0;
        setThumbHeight(0);
      }
      if (lastThumbTopRef.current !== 0) {
        lastThumbTopRef.current = 0;
        setThumbTop(0);
      }
      return;
    }

    const thumbHeightPercent = (clientHeight / scrollHeight) * 100;
    const thumbHeightPx = Math.max((thumbHeightPercent / 100) * clientHeight, 20);
    // Avoid re-render thrash: update only if value actually changed.
    if (Math.abs(lastThumbHeightRef.current - thumbHeightPx) > 0.5) {
      lastThumbHeightRef.current = thumbHeightPx;
      setThumbHeight(thumbHeightPx);
    }

    const barHeight = bar ? bar.getBoundingClientRect().height : clientHeight;
    const maxThumbTop = Math.max(barHeight - GAP_PX - thumbHeightPx, 0);

    const thumbTopPercent = (scrollTop / scrollableHeight) * 100;
    const thumbTopPx = (thumbTopPercent / 100) * maxThumbTop;
    const nextTop = Math.max(0, Math.min(thumbTopPx, maxThumbTop));
    if (Math.abs(lastThumbTopRef.current - nextTop) > 0.5) {
      lastThumbTopRef.current = nextTop;
      setThumbTop(nextTop);
    }
  };

  const scheduleUpdateThumb = () => {
    if (rafRef.current != null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      updateThumb();
    });
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    scheduleUpdateThumb();

    const handleScroll = () => scheduleUpdateThumb();
    container.addEventListener("scroll", handleScroll);

    const resizeObserver = new ResizeObserver(() => scheduleUpdateThumb());
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener("scroll", handleScroll);
      resizeObserver.disconnect();
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (!preventPageScroll) return;

    const atTop = () => container.scrollTop <= 0;
    const atBottom = () =>
      container.scrollTop + container.clientHeight >= container.scrollHeight - 1;
    const isScrollable = () => container.scrollHeight > container.clientHeight + 1;

    const onWheel = (e: WheelEvent) => {
      // Always stop bubbling; we only preventDefault when we would chain-scroll.
      e.stopPropagation();

      if (!isScrollable()) {
        e.preventDefault();
        return;
      }

      if (e.deltaY < 0 && atTop()) {
        e.preventDefault();
        return;
      }

      if (e.deltaY > 0 && atBottom()) {
        e.preventDefault();
      }
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel as any);
  }, [preventPageScroll]);

  const handleThumbMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    dragStartY.current = e.clientY;
    const container = scrollContainerRef.current;
    if (container) dragStartScrollTop.current = container.scrollTop;
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const container = scrollContainerRef.current;
      if (!container || !thumbRef.current || !barRef.current) return;

      const barRect = barRef.current.getBoundingClientRect();
      const deltaY = e.clientY - dragStartY.current;
      const barHeight = barRect.height;
      const scrollableHeight = container.scrollHeight - container.clientHeight;
      const maxThumbTop = Math.max(barHeight - GAP_PX - thumbHeight, 0);
      const scrollRatio =
        maxThumbTop > 0 ? scrollableHeight / maxThumbTop : 0;

      const newScrollTop = dragStartScrollTop.current + deltaY * scrollRatio;
      container.scrollTop = Math.max(0, Math.min(newScrollTop, scrollableHeight));
    };

    const handleMouseUp = () => setIsDragging(false);

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, thumbHeight]);

  const handleBarClick = (e: React.MouseEvent) => {
    const container = scrollContainerRef.current;
    const bar = barRef.current;
    if (!container || !bar) return;

    const barRect = bar.getBoundingClientRect();
    const clickY = e.clientY - barRect.top;
    const barHeight = barRect.height;
    const scrollableHeight = container.scrollHeight - container.clientHeight;
    const maxThumbTop = Math.max(barHeight - GAP_PX - thumbHeight, 0);
    const limitedClickY = Math.max(0, Math.min(clickY, maxThumbTop));
    const scrollRatio =
      maxThumbTop > 0 ? scrollableHeight / maxThumbTop : 0;

    const newScrollTop = limitedClickY * scrollRatio;
    container.scrollTop = Math.max(0, Math.min(newScrollTop, scrollableHeight));
  };

  const showScrollbar = mode !== "native" && !hidden && thumbHeight > 0;

  return (
    <div
      ref={scrollContainerRef}
      className={`tui-scrollbar ${className} ${mode !== "native" ? "_native-hidden" : ""}`}
      style={maxHeight ? { maxHeight } : { maxHeight: "100%" }}
    >
      {showScrollbar && (
        <div className="t-bars">
          <div
            ref={barRef}
            className={`t-bar t-bar_vertical ng-star-inserted ${visibility === "hover" ? "t-hover-mode" : ""}`}
            onClick={handleBarClick}
          >
            <div
              ref={thumbRef}
              className="t-thumb"
              style={{
                top: `${thumbTop}px`,
                height: `${thumbHeight}px`,
              }}
              onMouseDown={handleThumbMouseDown}
            />
          </div>
        </div>
      )}
      <div className="t-content">{children}</div>
    </div>
  );
}

