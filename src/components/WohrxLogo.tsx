import React from 'react';

interface WohrxLogoProps {
  className?: string;
}

/**
 * Isotipo geométrico oficial Wohrx V6 (X con flecha ascendente).
 * Manual V6: usar siempre en un único color plano (Azul #003f9b o blanco en negativo),
 * sin degradados, sombras ni rotaciones.
 */
export const WohrxLogoMark: React.FC<WohrxLogoProps> = ({
  className = 'w-6 h-6 text-[#003f9b]',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Trazo principal diagonal con flecha ascendente */}
    <path
      d="M5.5 29.5L27.5 7.5"
      stroke="currentColor"
      strokeWidth="3.8"
      strokeLinecap="square"
    />
    <path
      d="M19.5 7H29V16.5"
      stroke="currentColor"
      strokeWidth="3.8"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    {/* Segmento superior izquierdo de la X */}
    <path
      d="M12.5 8.5L16.8 14.4"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="square"
    />
    {/* Segmento inferior derecho de la X */}
    <path
      d="M21.2 20.6L26 27.2"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="square"
    />
  </svg>
);

/**
 * Isologo horizontal oficial WOHRX (V6) en orientación horizontal 0°.
 * Mantiene proporción, color plano único y área de resguardo.
 */
export const WohrxWordmark: React.FC<WohrxLogoProps> = ({
  className = 'h-7 w-auto text-[#003f9b]',
}) => (
  <svg
    viewBox="0 0 184 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="WOHRX"
  >
    <text
      x="0"
      y="29"
      fill="currentColor"
      fontFamily="'Plus Jakarta Sans', 'DM Sans', ui-sans-serif, system-ui, sans-serif"
      fontWeight="700"
      fontSize="31"
      letterSpacing="0.06em"
    >
      WOHR
    </text>
    <g transform="translate(132, 0)">
      <path
        d="M4.5 30L27.5 7"
        stroke="currentColor"
        strokeWidth="4.4"
        strokeLinecap="square"
      />
      <path
        d="M18.5 6.5H29V17"
        stroke="currentColor"
        strokeWidth="4.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M11.8 8.2L16.5 14.7"
        stroke="currentColor"
        strokeWidth="3.9"
        strokeLinecap="square"
      />
      <path
        d="M21.2 21.1L26.2 28"
        stroke="currentColor"
        strokeWidth="3.9"
        strokeLinecap="square"
      />
    </g>
  </svg>
);
