import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches);
    };
    setIsMobile(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isMobile;
}

/**
 * Formata valores monetários em formato compacto para eixos Y de gráficos em telas estreitas.
 * Ex.: 850 -> "R$ 850", 12500 -> "R$ 12,5k", 1250000 -> "R$ 1,3M".
 */
export function formatCompactBRL(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const formatted = millions >= 10 ? millions.toFixed(0) : millions.toFixed(1).replace('.', ',');
    return `${sign}R$ ${formatted}M`;
  }

  if (abs >= 1_000) {
    const thousands = abs / 1_000;
    const formatted =
      thousands >= 100
        ? thousands.toFixed(0)
        : thousands.toFixed(thousands % 1 === 0 ? 0 : 1).replace('.', ',');
    return `${sign}R$ ${formatted}k`;
  }

  return `${sign}R$ ${Math.round(abs).toLocaleString('pt-BR')}`;
}
