import React, { useRef, useState } from 'react';

interface AuraVerticalSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  height?: number;
  ariaLabel?: string;
  showCenterTick?: boolean;
  tooltip?: string;
}

/**
 * Custom sleek GPU-animated vertical fader matching AuraSlider & all 6 designs.
 * Locked 1:1 to cursor with zero jitter during drag; smoothly waves on click/preset switch.
 */
export const AuraVerticalSlider: React.FC<AuraVerticalSliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  height = 128,
  ariaLabel,
  showCenterTick,
  tooltip,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<number>(value);
  const [isDragging, setIsDragging] = useState(false);
  const [dragVal, setDragVal] = useState<number | null>(null);

  const clampVal = (v: number) => {
    const stepped = Math.round(v / step) * step;
    return Math.min(max, Math.max(min, stepped));
  };

  const computeFromClientY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return value;
    const ratio = Math.min(1, Math.max(0, 1 - (clientY - rect.top) / rect.height));
    return clampVal(min + ratio * (max - min));
  };

  const displayed = isDragging && dragVal !== null ? dragVal : value;
  const ratio = max > min ? (displayed - min) / (max - min) : 0.5;
  const isBipolar = min < 0 && max > 0;
  const hasCenterTick = showCenterTick ?? isBipolar;
  const zeroRatio = isBipolar ? (0 - min) / (max - min) : 0;
  const fillBottomPct = Math.min(ratio, zeroRatio) * 100;
  const fillHeightPct = Math.abs(ratio - zeroRatio) * 100;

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
        const next = computeFromClientY(e.clientY);
        setIsDragging(true);
        setDragVal(next);
        lastEmittedRef.current = next;
        if (next !== value) onChange(next);
      }}
      onPointerMove={(e) => {
        if (!isDragging) return;
        const next = computeFromClientY(e.clientY);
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
      onDoubleClick={() => {
        if (isBipolar) onChange(0);
      }}
      onWheel={(e) => {
        e.preventDefault();
        onChange(clampVal(value + (e.deltaY < 0 ? step : -step)));
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(clampVal(value + step));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(clampVal(value - step));
        }
      }}
      style={{ height }}
      className="aura-vslider-root relative w-7 flex items-center justify-center cursor-ns-resize select-none touch-none group focus:outline-none"
      title={tooltip !== undefined ? tooltip : isBipolar ? 'Двойной клик — сброс в 0 dB' : undefined}
    >
      {/* Background Rail */}
      <div
        className="aura-vslider-rail relative h-full overflow-hidden border border-white/15 bg-white/15"
        style={{ borderRadius: 'var(--btn-radius)' }}
      >
        {hasCenterTick && (
          <div
            className="absolute left-0 right-0 h-[1px] bg-white/35 pointer-events-none"
            style={{ bottom: `${zeroRatio * 100}%` }}
          />
        )}

        <div
          className="aura-vslider-fill absolute left-0 right-0"
          style={{
            bottom: `${fillBottomPct}%`,
            height: `${isBipolar ? Math.max(2, fillHeightPct) : fillHeightPct}%`,
            background: 'var(--accent-primary)',
            boxShadow: 'var(--glow-sm)',
          }}
        />
      </div>

      {/* Glowing Spring-Animated Custom Thumb */}
      <div
        className="aura-vslider-thumb pointer-events-none absolute left-1/2 w-3.5 h-3.5 bg-white border-2 border-[var(--accent-primary)] glow-active"
        style={{
          bottom: `${ratio * 100}%`,
          borderRadius: 'var(--btn-radius)',
        }}
      />
    </div>
  );
};
