import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#002863] bg-[#f4f7fc] hover:bg-[#eef3fb] border border-[#d6e0ee] rounded-lg transition-colors shrink-0 ${
        compact ? 'w-8 h-8' : 'px-2.5 py-1.5 sm:px-3 sm:py-2'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
      ) : (
        <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#003f9b] shrink-0" />
      )}
      {!compact && (
        <span className="hidden sm:inline">{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
      )}
    </button>
  );
};
