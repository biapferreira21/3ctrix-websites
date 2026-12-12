export type MapLocation<T> = {
  name: string;
  x: number;
  y: number;
  lat: number;
  lon: number;
  countryOnly: boolean;
  items: T[];
};
export type MapCluster<T> = MapLocation<T> & { places: string[] };
export const globeEase = (progress: number) =>
  1 - (1 - Math.max(0, Math.min(1, progress))) ** 3;
export function interpolateGlobePosition(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  progress: number,
) {
  const wrap = (longitude: number) =>
    ((((longitude + 180) % 360) + 360) % 360) - 180;
  const t = globeEase(progress),
    delta = wrap(to.lon - from.lon);
  return {
    lat: from.lat + (to.lat - from.lat) * t,
    lon: wrap(from.lon + delta * t),
  };
}
/** Fixed screen-space radius: clusters naturally separate as the camera zooms. */
export function clusterLocations<T>(
  locations: MapLocation<T>[],
  radius = 26,
): MapCluster<T>[] {
  const cells = new Map<string, MapCluster<T>[]>(),
    clusters: MapCluster<T>[] = [];
  const key = (x: number, y: number, c: boolean) =>
    `${Math.floor(x / radius)}:${Math.floor(y / radius)}:${c}`;
  for (const p of locations) {
    const bx = Math.floor(p.x / radius),
      by = Math.floor(p.y / radius);
    let found: MapCluster<T> | undefined;
    for (let dx = -1; dx <= 1 && !found; dx++)
      for (let dy = -1; dy <= 1 && !found; dy++)
        found = cells
          .get(`${bx + dx}:${by + dy}:${p.countryOnly}`)
          ?.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < radius);
    if (found) {
      found.items.push(...p.items);
      found.places.push(p.name);
      continue;
    }
    const c = { ...p, items: [...p.items], places: [p.name] };
    clusters.push(c);
    const k = key(p.x, p.y, p.countryOnly);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(c);
  }
  return clusters;
}
