import React from 'react';

interface AuraSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export const AuraSwitch: React.FC<AuraSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  size = 'md',
}) => {
  const isSm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`aura-switch relative inline-flex items-center shrink-0 transition-all duration-200 cursor-pointer disabled:opacity-40 ${
        isSm ? 'w-8 h-[18px]' : 'w-10 h-[22px]'
      } ${checked ? 'aura-switch-on' : 'aura-switch-off'}`}
    >
      <span
        className={`aura-switch-thumb block transition-transform duration-200 ${
          isSm ? 'w-3.5 h-3.5' : 'w-4 h-4'
        }`}
        style={{
          transform: checked
            ? isSm
              ? 'translateX(15px)'
              : 'translateX(20px)'
            : 'translateX(2px)',
        }}
      />
    </button>
  );
};
