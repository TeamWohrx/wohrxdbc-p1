import React from 'react';

interface WohrxLogoProps {
  className?: string;
}

/**
 * Isotipo geométrico oficial Wohrx V6 (X con flecha ascendente sólida).
 * Trazado según el Manual de Identidad Corporativa V6 (págs. 11-12 y 16)
 * y el archivo oficial Logo_Wohrx_V6.pdf.
 * Reglas de marca: usar siempre en un único color plano (Azul #003f9b o blanco en negativo),
 * sin degradados, sombras ni rotaciones.
 */
export const WohrxLogoMark: React.FC<WohrxLogoProps> = ({
  className = 'w-6 h-6 text-[#003f9b]',
}) => (
  <svg
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Trazo principal diagonal ascendente con punta de flecha sólida */}
    <polygon
      points="66.5,6.5 97.5,6.5 97.5,37.3 85.7,37.3 85.7,26.0 18.8,93.5 2.5,93.5 77.3,18.1 66.5,18.1"
      fill="currentColor"
    />
    {/* Segmento superior izquierdo de la X */}
    <polygon
      points="33.3,18.1 46.5,18.1 54.9,29.9 47.3,37.5"
      fill="currentColor"
    />
    {/* Segmento inferior derecho de la X */}
    <polygon
      points="70.7,52.7 91.6,81.5 78.4,81.5 63.1,60.3"
      fill="currentColor"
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
      y="28"
      fill="currentColor"
      fontFamily="'Plus Jakarta Sans', 'DM Sans', ui-sans-serif, system-ui, sans-serif"
      fontWeight="700"
      fontSize="30"
      letterSpacing="0.06em"
    >
      WOHR
    </text>
    <g transform="translate(131, 0) scale(0.36)">
      <polygon
        points="66.5,6.5 97.5,6.5 97.5,37.3 85.7,37.3 85.7,26.0 18.8,93.5 2.5,93.5 77.3,18.1 66.5,18.1"
        fill="currentColor"
      />
      <polygon
        points="33.3,18.1 46.5,18.1 54.9,29.9 47.3,37.5"
        fill="currentColor"
      />
      <polygon
        points="70.7,52.7 91.6,81.5 78.4,81.5 63.1,60.3"
        fill="currentColor"
      />
    </g>
  </svg>
);
