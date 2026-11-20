export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function minutesLeft(iso: string): string {
  const m = Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 60000));
  return `${m} min`;
}

export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function initial(name: string | null | undefined): string {
  return (name?.trim()?.[0] ?? '?').toUpperCase();
}

/** "#French, language exchange" -> ["French", "LanguageExchange"] */
export function parseTags(input: string): string[] {
  return input
    .split(/[,#\n]/)
    .map((t) =>
      t
        .trim()
        .split(/\s+/)
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join('')
        .replace(/[^A-Za-z0-9]/g, ''),
    )
    .filter((t) => t.length >= 2)
    .slice(0, 3);
}

/**
 * How recently someone was around: "Online" (in the last 2 minutes), "Active 12 min ago",
 * "Active 3h ago", "Active 2d ago". Null after a week or when unknown.
 */
export function activeLabel(iso: string | null | undefined, now = Date.now()): { online: boolean; text: string } | null {
  if (!iso) return null;
  const m = Math.floor(Math.max(0, now - new Date(iso).getTime()) / 60000);
  if (m < 2) return { online: true, text: 'Online' };
  if (m < 60) return { online: false, text: `Active ${m} min ago` };
  const h = Math.floor(m / 60);
  if (h < 24) return { online: false, text: `Active ${h}h ago` };
  const d = Math.floor(h / 24);
  return d < 7 ? { online: false, text: `Active ${d}d ago` } : null;
}

/** "Open to calls since 9:30 AM" today, otherwise with the day ("since Tue 9:30 AM"). */
export function openSinceLabel(iso: string | null | undefined, now = new Date()): string | null {
  if (!iso) return null;
  const t = new Date(iso);
  const time = t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const sameDay = t.toDateString() === now.toDateString();
  return `Open to calls since ${sameDay ? time : `${t.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`}`;
}
