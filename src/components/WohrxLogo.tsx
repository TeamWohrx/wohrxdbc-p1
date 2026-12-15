import React from 'react';

interface WohrxLogoMarkProps {
  className?: string;
}

/**
 * Isotipo geométrico de Wohrx (X con flecha ascendente hacia la derecha).
 */
export const WohrxLogoMark: React.FC<WohrxLogoMarkProps> = ({
  className = 'w-6 h-6 text-[#0b4da2]',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Trazo principal diagonal con flecha arriba-derecha */}
    <path
      d="M7.5 29.5L26.5 10.5"
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="square"
    />
    <path
      d="M19.5 8.5H28.5V17.5"
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    {/* Segmento superior izquierdo de la X */}
    <path
      d="M8.5 8.5L15 15"
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="square"
    />
    {/* Segmento inferior derecho de la X */}
    <path
      d="M21 21L27.5 27.5"
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="square"
    />
  </svg>
);
