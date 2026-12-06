import React, { useEffect, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  estimateRowHeight: number;
  gap?: number;
  overscan?: number;
  threshold?: number;
  className?: string;
  renderItem: (item: T, index: number) => React.ReactNode;
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement || null;
  while (node) {
    const oy = window.getComputedStyle(node).overflowY;
    if (oy === 'auto' || oy === 'scroll') return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * Lightweight zero-dependency windowed list.
 * Keeps ONLY visible rows (+ small overscan) mounted in the DOM so scrolling through
 * hundreds of tracks/covers NEVER keeps hundreds of decoded RGBA bitmaps in RAM/GPU!
 */
export function VirtualList<T>({
  items,
  estimateRowHeight,
  gap = 4,
  overscan = 6,
  threshold = 24,
  className = 'flex flex-col gap-1',
  renderItem,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rowHeight, setRowHeight] = useState(estimateRowHeight);
  const [range, setRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: Math.min(items.length, 22),
  });

  useEffect(() => {
    setRowHeight(estimateRowHeight);
  }, [estimateRowHeight]);

  const shouldVirtualize = items.length > threshold;

  useEffect(() => {
    if (!shouldVirtualize) return;
    const container = containerRef.current;
    if (!container) return;
    const scrollParent = findScrollParent(container);
    if (!scrollParent) return;

    let rafId = 0;
    const stride = Math.max(24, rowHeight + gap);

    const recompute = () => {
      rafId = 0;
      const parentRect = scrollParent.getBoundingClientRect();
      const contRect = container.getBoundingClientRect();
      const viewportH = parentRect.height || window.innerHeight;
      const relTop = parentRect.top - contRect.top;
      const start = Math.max(0, Math.floor(relTop / stride) - overscan);
      const visibleCount = Math.ceil(viewportH / stride) + overscan * 2;
      const end = Math.min(items.length, start + visibleCount);

      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(recompute);
    };

    recompute();
    scrollParent.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(scrollParent);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scrollParent.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
    };
  }, [shouldVirtualize, items.length, rowHeight, gap, overscan]);

  useEffect(() => {
    if (!shouldVirtualize) return;
    const container = containerRef.current;
    if (!container) return;
    const firstIdx = range.start > 0 ? 1 : 0;
    const firstRow = container.children[firstIdx] as HTMLElement | undefined;
    if (firstRow) {
      const h = firstRow.offsetHeight;
      if (h > 20 && Math.abs(h - rowHeight) > 2) {
        setRowHeight(h);
      }
    }
  }, [shouldVirtualize, range.start, items.length, rowHeight]);

  if (!shouldVirtualize) {
    return (
      <div className={className}>
        {items.map((item, idx) => renderItem(item, idx))}
      </div>
    );
  }

  const stride = Math.max(24, rowHeight + gap);
  const start = Math.min(range.start, items.length);
  const end = Math.min(Math.max(range.end, start), items.length);
  const topPad = start > 0 ? Math.max(0, start * stride - gap) : 0;
  const bottomPad = end < items.length ? Math.max(0, (items.length - end) * stride - gap) : 0;

  return (
    <div ref={containerRef} className={className}>
      {topPad > 0 && <div style={{ height: topPad, flexShrink: 0 }} aria-hidden="true" />}
      {items.slice(start, end).map((item, i) => renderItem(item, start + i))}
      {bottomPad > 0 && <div style={{ height: bottomPad, flexShrink: 0 }} aria-hidden="true" />}
    </div>
  );
}
