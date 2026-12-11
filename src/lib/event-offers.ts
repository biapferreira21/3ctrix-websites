import type { DirectoryEvent } from "./events";

export function visiblePick(event: DirectoryEvent, today: string) {
  const end = event.end || event.start;
  return !!event.editorial?.enabled && (!end || end >= today);
}

export function hasActiveEventCode(event: DirectoryEvent, today: string) {
  return (
    visiblePick(event, today) &&
    !!event.editorial?.code.trim() &&
    (!event.editorial.expiresOn || event.editorial.expiresOn >= today)
  );
}

export function compareEventPicks(a: DirectoryEvent, b: DirectoryEvent) {
  return (
    (a.editorial?.order ?? 0) - (b.editorial?.order ?? 0) ||
    (a.start || "9999").localeCompare(b.start || "9999") ||
    a.name.localeCompare(b.name)
  );
}
