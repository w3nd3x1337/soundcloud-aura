import React, { useEffect, useRef } from 'react';

const allElements = new Set<HTMLElement>();
const pendingElements = new Set<HTMLElement>();
let sharedResizeObserver: ResizeObserver | null = null;
let rootObserver: MutationObserver | null = null;
let fontsListenerAttached = false;
let rafScheduled = false;

function flushMeasurements() {
  rafScheduled = false;
  if (pendingElements.size === 0) return;

  // Phase 1: Batch ALL DOM layout reads together (zero read-write layout thrashing!)
  const results: Array<[HTMLElement, boolean]> = [];
  pendingElements.forEach((el) => {
    if (!el.isConnected) return;
    results.push([el, el.scrollWidth > el.clientWidth + 1.5]);
  });
  pendingElements.clear();

  // Phase 2: Batch ALL DOM class mutations together
  for (let i = 0; i < results.length; i++) {
    const [el, isOver] = results[i];
    el.classList.toggle('fade-overflow-mask', isOver);
  }
}

function scheduleMeasure(el: HTMLElement) {
  pendingElements.add(el);
  if (!rafScheduled) {
    rafScheduled = true;
    requestAnimationFrame(flushMeasurements);
  }
}

function scheduleAllMeasures() {
  allElements.forEach((el) => pendingElements.add(el));
  if (!rafScheduled && pendingElements.size > 0) {
    rafScheduled = true;
    requestAnimationFrame(flushMeasurements);
  }
}

function observeElement(el: HTMLElement): () => void {
  allElements.add(el);

  if (!sharedResizeObserver && typeof ResizeObserver !== 'undefined') {
    sharedResizeObserver = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        const target = entries[i].target as HTMLElement;
        pendingElements.add(target);
      }
      if (!rafScheduled && pendingElements.size > 0) {
        rafScheduled = true;
        requestAnimationFrame(flushMeasurements);
      }
    });
  }
  sharedResizeObserver?.observe(el);

  if (!rootObserver && typeof MutationObserver !== 'undefined') {
    rootObserver = new MutationObserver(scheduleAllMeasures);
    rootObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-font', 'data-ui-font', 'data-global-font', 'data-design'],
    });
  }

  if (!fontsListenerAttached && typeof document !== 'undefined' && document.fonts?.ready) {
    fontsListenerAttached = true;
    document.fonts.ready.then(scheduleAllMeasures).catch(() => {});
  }

  scheduleMeasure(el);

  return () => {
    allElements.delete(el);
    pendingElements.delete(el);
    sharedResizeObserver?.unobserve(el);
    if (allElements.size === 0) {
      sharedResizeObserver?.disconnect();
      sharedResizeObserver = null;
      rootObserver?.disconnect();
      rootObserver = null;
    }
  };
}

interface FadeTextProps {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'span' | 'h1' | 'h2' | 'h3' | 'p';
  title?: string;
}

/**
 * Displays single-line text cleanly:
 * - When text fits: 100% crisp, zero alpha fading.
 * - When text overflows: smooth right-edge alpha fade instead of harsh "...".
 * Uses a single shared ResizeObserver + batched read/write RAF pass (zero layout thrashing).
 */
export const FadeText: React.FC<FadeTextProps> = React.memo(
  ({ children, className = '', as: Tag = 'div', title }) => {
    const ref = useRef<HTMLElement | null>(null);

    useEffect(() => {
      const el = ref.current;
      if (!el) return;
      return observeElement(el);
    }, []);

    useEffect(() => {
      const el = ref.current;
      if (el) scheduleMeasure(el);
    }, [children, className]);

    return (
      <Tag
        ref={ref as never}
        title={title}
        className={`block whitespace-nowrap overflow-hidden max-w-full ${className}`}
      >
        {children}
      </Tag>
    );
  }
);
