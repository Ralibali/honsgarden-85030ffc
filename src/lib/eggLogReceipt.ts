import { formatDate, todayLocal } from '@/lib/datetime';

export function eggLogReceipt(count: number, date: string, offline: boolean) {
  const day = formatDate(date, 'sv-SE', 'UTC', {
    day: 'numeric',
    month: 'long',
    year: date.slice(0, 4) === todayLocal().slice(0, 4) ? undefined : 'numeric',
  });
  const title = count === 0
    ? `Kontroll sparad för ${day} · 0 ägg`
    : `${count} ägg ${count === 1 ? 'sparat' : 'sparade'} för ${day}`;
  return {
    title,
    description: offline ? 'Sparat på den här enheten. Synkas när du har uppkoppling.' : undefined,
  };
}
