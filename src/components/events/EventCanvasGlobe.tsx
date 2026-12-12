"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  geoArea,
  geoDistance,
  geoGraticule10,
  geoOrthographic,
  geoPath,
  type GeoPermissibleObjects,
} from "d3-geo";
import {
  clusterLocations,
  globeEase,
  interpolateGlobePosition,
  type MapCluster,
} from "@/lib/event-map";
import { categoryColors, type DirectoryEvent } from "@/lib/events";

export type CanvasGlobeHandle = {
  zoom(factor: number): void;
  reset(): void;
  focus(lat: number, lon: number, animate?: boolean): void;
};
type Props = {
  groups: [string, DirectoryEvent[]][];
  onSelect(cluster: MapCluster<DirectoryEvent>): void;
  onReady(ready: boolean): void;
};
type Label = {
  name: string;
  text: string;
  x: number;
  y: number;
  count: number;
};
const initialView = () => ({ lat: 25, lon: 10, zoom: 1 });
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

// CPU-rendered orthographic globe: no WebGL context, GPU flags or external tiles.
export const EventCanvasGlobe = forwardRef<CanvasGlobeHandle, Props>(
  function EventCanvasGlobe({ groups, onSelect, onReady }, ref) {
    const root = useRef<HTMLDivElement>(null),
      canvas = useRef<HTMLCanvasElement>(null);
    const view = useRef(initialView()),
      redraw = useRef(() => {});
    const flight = useRef<{
      from: ReturnType<typeof initialView>;
      to: ReturnType<typeof initialView>;
      start: number;
    } | null>(null);
    const callbacks = useRef({ onSelect, onReady });
    const select = useRef<(name: string) => void>(() => {});
    const [labels, setLabels] = useState<Label[]>([]),
      [status, setStatus] = useState("loading"),
      [attempt, setAttempt] = useState(0);
    useEffect(() => {
      callbacks.current = { onSelect, onReady };
    }, [onSelect, onReady]);
    useImperativeHandle(
      ref,
      () => ({
        zoom(factor) {
          flight.current = null;
          view.current.zoom = clamp(view.current.zoom / factor, 0.75, 10);
          redraw.current();
        },
        reset() {
          flight.current = null;
          view.current = initialView();
          redraw.current();
        },
        focus(lat, lon, animate = false) {
          const to = { lat, lon, zoom: 3 };
          if (
            animate &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches
          )
            flight.current = {
              from: { ...view.current },
              to,
              start: performance.now(),
            };
          else {
            flight.current = null;
            view.current = to;
          }
          redraw.current();
        },
      }),
      [],
    );
    useEffect(() => {
      const surface = root.current!,
        element = canvas.current!,
        ctx = element.getContext("2d");
      if (!ctx) {
        setStatus("error");
        return;
      }
      const abort = new AbortController(),
        timeout = setTimeout(() => abort.abort(), 15000);
      let disposed = false,
        frame = 0,
        width = 0,
        height = 0;
      let world: GeoPermissibleObjects | undefined,
        clusters: MapCluster<DirectoryEvent>[] = [];
      const projection = geoOrthographic().clipAngle(90),
        path = geoPath(projection, ctx);
      const graticule = geoGraticule10(),
        sphere = { type: "Sphere" } as const;
      callbacks.current.onReady(false);
      setStatus("loading");
      const draw = () => {
        frame = 0;
        if (disposed || !world || !width || !height) return;
        if (flight.current) {
          const { from, to, start } = flight.current,
            progress = (performance.now() - start) / 850;
          view.current = {
            ...interpolateGlobePosition(from, to, progress),
            zoom: from.zoom + (to.zoom - from.zoom) * globeEase(progress),
          };
          if (progress >= 1) flight.current = null;
        }
        const { lat, lon, zoom } = view.current,
          radius = Math.min(width, height) * 0.44 * zoom;
        projection
          .rotate([-lon, -lat])
          .translate([width / 2, height / 2])
          .scale(radius);
        ctx.clearRect(0, 0, width, height);
        ctx.beginPath();
        path(sphere);
        ctx.fillStyle = "#f1f5ee";
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        path(sphere);
        ctx.clip();
        ctx.beginPath();
        path(graticule);
        ctx.strokeStyle = "#d8e3d4";
        ctx.lineWidth = 0.6;
        ctx.stroke();
        ctx.beginPath();
        path(world);
        ctx.fillStyle = "#d5e2cd";
        ctx.fill("evenodd");
        ctx.strokeStyle = "#82977c";
        ctx.lineWidth = 0.55;
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        path(sphere);
        ctx.strokeStyle = "#b7c7b2";
        ctx.lineWidth = 1;
        ctx.stroke();
        const locations = groups.flatMap(([name, items]) => {
          const [latitude, longitude] = items[0].coordinates!;
          if (
            geoDistance([lon, lat], [longitude, latitude]) >=
            Math.PI / 2 - 0.002
          )
            return [];
          const p = projection([longitude, latitude]);
          if (
            !p ||
            p[0] < -15 ||
            p[0] > width + 15 ||
            p[1] < -15 ||
            p[1] > height + 15
          )
            return [];
          return [
            {
              name,
              items,
              lat: latitude,
              lon: longitude,
              countryOnly: items[0].precision === "country",
              x: p[0],
              y: p[1],
            },
          ];
        });
        clusters = clusterLocations(locations, 26);
        for (const c of clusters) {
          const r =
            c.places.length > 1
              ? 9
              : Math.min(8, 4 + Math.log2(c.items.length + 1));
          ctx.beginPath();
          if (c.countryOnly) {
            ctx.moveTo(c.x, c.y - r);
            ctx.lineTo(c.x + r, c.y);
            ctx.lineTo(c.x, c.y + r);
            ctx.lineTo(c.x - r, c.y);
            ctx.closePath();
          } else ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
          ctx.fillStyle = c.countryOnly
            ? "#896827"
            : c.places.length > 1
              ? "#1e543a"
              : categoryColors[c.items[0].category] || "#5476a6";
          ctx.fill();
        }
        const visible: Label[] = [];
        for (const c of [...clusters].sort(
          (a, b) => b.items.length - a.items.length,
        )) {
          if (zoom < 1.3 && c.places.length === 1) continue;
          if (
            c.x < 55 ||
            c.x > width - 55 ||
            c.y < 95 ||
            c.y > height - 145 ||
            visible.some(
              (p) => Math.abs(p.x - c.x) < 105 && Math.abs(p.y - c.y) < 36,
            )
          )
            continue;
          visible.push({
            name: c.name,
            text:
              c.places.length > 1
                ? `${c.places.length} locations`
                : c.name.split(",")[0],
            x: Math.round(c.x),
            y: Math.round(c.y),
            count: c.items.length,
          });
          if (visible.length === 14) break;
        }
        setLabels(visible);
        if (flight.current) frame = requestAnimationFrame(draw);
      };
      const schedule = () => {
        if (!frame && !disposed) frame = requestAnimationFrame(draw);
      };
      redraw.current = schedule;
      const resize = () => {
        width = surface.clientWidth;
        height = surface.clientHeight;
        const ratio = Math.min(devicePixelRatio, 1.5);
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        schedule();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(surface);
      resize();
      const choose = (c: MapCluster<DirectoryEvent>) => {
        flight.current = null;
        if (c.places.length > 1 && view.current.zoom < 10) {
          view.current = {
            lat: c.lat,
            lon: c.lon,
            zoom: Math.min(10, view.current.zoom * 1.7),
          };
          schedule();
        } else callbacks.current.onSelect(c);
      };
      select.current = (name) => {
        const c = clusters.find((c) => c.name === name);
        if (c) choose(c);
      };
      const pointers = new Map<number, { x: number; y: number }>();
      let down = { x: 0, y: 0, label: "" },
        pinching = false,
        pinchDistance = 0;
      const distance = () => {
        const p = [...pointers.values()];
        return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      };
      const pointerDown = (e: PointerEvent) => {
        flight.current = null;
        surface.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size > 1) {
          pinching = true;
          pinchDistance = distance();
        } else
          down = {
            x: e.clientX,
            y: e.clientY,
            label:
              (e.target as Element).closest<HTMLElement>("[data-map-place]")
                ?.dataset.mapPlace || "",
          };
      };
      const pointerMove = (e: PointerEvent) => {
        const previous = pointers.get(e.pointerId);
        if (!previous) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size > 1) {
          const next = distance();
          if (pinchDistance)
            view.current.zoom = clamp(
              (view.current.zoom * next) / pinchDistance,
              0.75,
              10,
            );
          pinchDistance = next;
        } else if (!pinching) {
          const k = 100 / (Math.min(width, height) * view.current.zoom);
          view.current.lon -= (e.clientX - previous.x) * k;
          view.current.lat = clamp(
            view.current.lat + (e.clientY - previous.y) * k,
            -85,
            85,
          );
        }
        schedule();
      };
      const pointerUp = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        if (pinching) {
          if (!pointers.size) pinching = false;
          return;
        }
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
        const rect = surface.getBoundingClientRect(),
          x = e.clientX - rect.left,
          y = e.clientY - rect.top;
        const c = down.label
          ? clusters.find((c) => c.name === down.label)
          : clusters.find((c) => Math.hypot(c.x - x, c.y - y) < 18);
        if (c) choose(c);
      };
      const pointerCancel = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        if (!pointers.size) pinching = false;
      };
      const wheel = (e: WheelEvent) => {
        flight.current = null;
        e.preventDefault();
        view.current.zoom = clamp(
          view.current.zoom * Math.exp(-e.deltaY * 0.001),
          0.75,
          10,
        );
        schedule();
      };
      surface.addEventListener("pointerdown", pointerDown);
      surface.addEventListener("pointermove", pointerMove);
      surface.addEventListener("pointerup", pointerUp);
      surface.addEventListener("pointercancel", pointerCancel);
      surface.addEventListener("wheel", wheel, { passive: false });
      void fetch("/events/countries.geojson", { signal: abort.signal })
        .then(async (response) => {
          if (!response.ok) throw Error("Map unavailable");
          const data = await response.json();
          // d3's spherical polygons use clockwise exterior rings. Preserve holes.
          for (const feature of data.features)
            if (geoArea(feature) > 2 * Math.PI) {
              const polygons =
                feature.geometry.type === "Polygon"
                  ? [feature.geometry.coordinates]
                  : feature.geometry.coordinates;
              for (const polygon of polygons)
                for (const ring of polygon) ring.reverse();
            }
          if (disposed) return;
          world = data;
          setStatus("ready");
          callbacks.current.onReady(true);
          schedule();
        })
        .catch(() => {
          if (!disposed) setStatus("error");
        })
        .finally(() => clearTimeout(timeout));
      return () => {
        disposed = true;
        flight.current = null;
        abort.abort();
        clearTimeout(timeout);
        cancelAnimationFrame(frame);
        observer.disconnect();
        redraw.current = () => {};
        surface.removeEventListener("pointerdown", pointerDown);
        surface.removeEventListener("pointermove", pointerMove);
        surface.removeEventListener("pointerup", pointerUp);
        surface.removeEventListener("pointercancel", pointerCancel);
        surface.removeEventListener("wheel", wheel);
      };
    }, [groups, attempt]);
    return (
      <>
        <div
          className="ev-globe-canvas ev-globe-native"
          ref={root}
          hidden={status === "error"}
        >
          <canvas ref={canvas} aria-hidden="true" />
          <div className="ev-map-labels">
            {labels.map((label) => (
              <button
                key={label.name}
                type="button"
                data-map-place={label.name}
                style={{ left: label.x, top: label.y + 9 }}
                onClick={(e) => {
                  if (e.detail === 0) select.current(label.name);
                }}
              >
                {label.text} <b>{label.count}</b>
              </button>
            ))}
          </div>
        </div>
        {status === "loading" && (
          <div className="ev-globe-loading" role="status">
            Drawing your world…
          </div>
        )}
        {status === "error" && (
          <div className="ev-globe-fallback">
            <p>The map couldn’t load. Choose a location below or try again.</p>
            <button
              className="ev-globe-retry"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Retry globe
            </button>
          </div>
        )}
      </>
    );
  },
);
