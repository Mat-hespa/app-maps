const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function parse(iso?: string): Date | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m) return null;
  return new Date(y, m - 1, d || 1);
}

/** "12 jul 2025" (ou "julho de 2025" com long=true). */
export function formatDate(iso?: string, long = false): string {
  const date = parse(iso);
  if (!date) return '';
  return long
    ? `${date.getDate()} de ${MONTHS_LONG[date.getMonth()]} de ${date.getFullYear()}`
    : `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function monthYear(iso?: string): string {
  const date = parse(iso);
  return date ? `${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}` : '';
}

export function daysUntil(iso?: string): number {
  const date = parse(iso);
  if (!date) return NaN;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export function countdownLabel(iso?: string): string {
  const days = daysUntil(iso);
  if (isNaN(days)) return 'Sem data';
  if (days === 0) return 'É hoje!';
  if (days === 1) return 'Amanhã';
  if (days < 0) return 'Data passou';
  if (days < 60) return `em ${days} dias`;
  const months = Math.round(days / 30);
  return `em ~${months} meses`;
}

export function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
