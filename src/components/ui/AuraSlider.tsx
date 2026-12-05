import React, { useRef, useState } from 'react';

interface AuraSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * Custom GPU-animated horizontal slider:
 * - While dragging: locked 1:1 to pointer via local dragVal with zero transition lag & zero async bounce-back.
 * - On click / preset change: glides smoothly with silky spring easing, elastic thumb bloom & track swell.
 */
export const AuraSlider: React.FC<AuraSliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  className = '',
  ariaLabel,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<number>(value);
  const [isDragging, setIsDragging] = useState(false);
  const [dragVal, setDragVal] = useState<number | null>(null);

  const clampVal = (v: number) => {
    const decimals = step < 1 ? Math.max(0, (String(step).split('.')[1] || '').length) : 0;
    const stepped = Math.round((v - min) / step) * step + min;
    const clamped = Math.min(max, Math.max(min, stepped));
    return decimals > 0 ? Number(clamped.toFixed(decimals)) : clamped;
  };

  const computeFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return value;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return clampVal(min + ratio * (max - min));
  };

  const displayed = isDragging && dragVal !== null ? dragVal : value;
  const pct = max > min ? Math.min(100, Math.max(0, ((displayed - min) / (max - min)) * 100)) : 0;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={displayed}
      data-dragging={isDragging ? 'true' : 'false'}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const next = computeFromClientX(e.clientX);
        setIsDragging(true);
        setDragVal(next);
        lastEmittedRef.current = next;
        if (next !== value) onChange(next);
      }}
      onPointerMove={(e) => {
        if (!isDragging) return;
        const next = computeFromClientX(e.clientX);
        setDragVal(next);
        if (next !== lastEmittedRef.current) {
          lastEmittedRef.current = next;
          onChange(next);
        }
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        setIsDragging(false);
        setDragVal(null);
      }}
      onPointerCancel={() => {
        setIsDragging(false);
        setDragVal(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(clampVal(value + step));
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(clampVal(value - step));
        } else if (e.key === 'Home') {
          e.preventDefault();
          onChange(min);
        } else if (e.key === 'End') {
          e.preventDefault();
          onChange(max);
        }
      }}
      className={`aura-slider-root group relative w-full h-5 flex items-center cursor-pointer select-none touch-none focus:outline-none ${className}`}
    >
      {/* Background Rail (expands smoothly on hover/drag) */}
      <div className="aura-slider-rail relative w-full overflow-hidden">
        {/* Active Fill */}
        <div
          className="aura-slider-fill absolute inset-y-0 left-0"
          style={{ width: `${pct}%` }}
        >
          <div className="aura-slider-shine absolute inset-0" />
        </div>
      </div>

      {/* Spring-Animated Glowing Thumb */}
      <div
        className="aura-slider-thumb pointer-events-none absolute top-1/2"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
};
