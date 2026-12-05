import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';

interface AuraColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  presets?: { name: string; hex: string }[];
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#22e568').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [34, 229, 104];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return [Math.round((rp + m) * 255), Math.round((gp + m) * 255), Math.round((bp + m) * 255)];
}

export const AuraColorPicker: React.FC<AuraColorPickerProps> = ({ value, onChange, presets = [] }) => {
  const [hsv, setHsv] = useState<[number, number, number]>(() => {
    const [r, g, b] = hexToRgb(value);
    return rgbToHsv(r, g, b);
  });
  const [hexDraft, setHexDraft] = useState(value || '#22e568');
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHexDraft(value || '#22e568');
    const [r, g, b] = hexToRgb(value);
    const [nh, ns, nv] = rgbToHsv(r, g, b);
    setHsv(([prevH]) => [ns === 0 ? prevH : nh, ns, nv]);
  }, [value]);

  const emitHsv = (h: number, s: number, v: number) => {
    setHsv([h, s, v]);
    const [r, g, b] = hsvToRgb(h, s, v);
    const hex = rgbToHex(r, g, b);
    setHexDraft(hex);
    onChange(hex);
  };

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const v = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
    emitHsv(hsv[0], s, v);
  };

  const handleHuePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = hueRef.current?.getBoundingClientRect();
    if (!rect) return;
    const h = clamp(((e.clientX - rect.left) / rect.width) * 360, 0, 359.9);
    emitHsv(h, hsv[1], hsv[2]);
  };

  const pureHueHex = rgbToHex(...hsvToRgb(hsv[0], 1, 1));
  const [r, g, b] = hexToRgb(value);

  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* 2D Saturation / Brightness Palette */}
        <div className="md:col-span-6 flex flex-col gap-2.5">
          <div
            ref={svRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSvPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleSvPointer(e);
            }}
            className="relative h-36 w-full rounded-2xl overflow-hidden border border-white/20 cursor-crosshair select-none touch-none"
            style={{ backgroundColor: pureHueHex }}
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'linear-gradient(to right, #ffffff, transparent)' }}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
            />
            {/* Reticle thumb */}
            <div
              className="pointer-events-none absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.75),0_2px_8px_rgba(0,0,0,0.6)]"
              style={{
                left: `${hsv[1] * 100}%`,
                top: `${(1 - hsv[2]) * 100}%`,
                backgroundColor: value,
              }}
            />
          </div>

          {/* Hue Rainbow Slider */}
          <div
            ref={hueRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleHuePointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleHuePointer(e);
            }}
            className="relative h-3.5 w-full rounded-full border border-white/20 cursor-ew-resize select-none touch-none"
            style={{
              background:
                'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
          >
            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.7)]"
              style={{
                left: `${(hsv[0] / 360) * 100}%`,
                backgroundColor: pureHueHex,
              }}
            />
          </div>
        </div>

        {/* Right Side: Live Swatch, Hex Input, RGB Readout & Presets */}
        <div className="md:col-span-6 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-black/25 border border-white/12">
            <div
              className="w-11 h-11 rounded-xl shrink-0 border border-white/30 glow-active"
              style={{ backgroundColor: value }}
            />
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <Pipette className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <input
                  type="text"
                  value={hexDraft}
                  maxLength={7}
                  onChange={(e) => {
                    const next = e.target.value;
                    setHexDraft(next);
                    if (/^#[0-9a-fA-F]{6}$/.test(next)) {
                      onChange(next.toLowerCase());
                    }
                  }}
                  className="w-full px-2.5 py-1 rounded-lg bg-black/35 border border-white/15 text-xs font-bold text-white uppercase focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <div className="text-[10.5px] text-white/55 font-mono-tech">
                RGB({r}, {g}, {b})
              </div>
            </div>
          </div>

          {presets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => {
                const active = value?.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.hex}
                    type="button"
                    onClick={() => onChange(p.hex)}
                    className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 text-[11px] cursor-pointer transition-all ${
                      active
                        ? 'bg-white/18 border-[var(--accent-primary)] text-white font-bold glow-active'
                        : 'bg-black/25 border-white/12 text-white/75 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                      style={{ background: p.hex }}
                    />
                    {p.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
