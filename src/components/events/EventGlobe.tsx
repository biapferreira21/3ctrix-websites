"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Minus, Plus, RotateCcw, X } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  clusterLocations,
  globeEase,
  interpolateGlobePosition,
  type MapCluster,
} from "@/lib/event-map";
import { EventCanvasGlobe, type CanvasGlobeHandle } from "./EventCanvasGlobe";
import {
  categoryColors,
  dateLabel,
  eventCount,
  type DirectoryEvent,
} from "@/lib/events";

type Feature = {
  geometry: { type: string; coordinates: number[][][] | number[][][][] };
};
const placeName = (e: DirectoryEvent) =>
  e.precision === "country"
    ? e.country + " · country reference"
    : e.city + ", " + e.country;
const point = (lat: number, lon: number, r: number) => {
  const a = (lat * Math.PI) / 180,
    b = (lon * Math.PI) / 180;
  return new THREE.Vector3(
    r * Math.cos(a) * Math.cos(b),
    r * Math.sin(a),
    -r * Math.cos(a) * Math.sin(b),
  );
};

export default function EventGlobe({
  events,
  onPlace,
  onEvent,
  selectedPlace,
  focusEvent,
}: {
  events: DirectoryEvent[];
  onPlace: (place: string) => void;
  onEvent: (id: string) => void;
  selectedPlace: string | null;
  focusEvent?: DirectoryEvent | null;
}) {
  const clusterPick = useRef<(name: string) => void>(() => {});
  const canvasGlobe = useRef<CanvasGlobeHandle>(null);
  const flight = useRef<((time: number) => void) | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const mount = useRef<HTMLDivElement>(null),
    controlsRef = useRef<OrbitControls | null>(null),
    cameraRef = useRef<THREE.PerspectiveCamera | null>(null),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0),
    [ready, setReady] = useState(false),
    [hover, setHover] = useState(""),
    [activePlace, setActivePlace] = useState<string | null>(null),
    [activeItems, setActiveItems] = useState<DirectoryEvent[] | null>(null),
    [labels, setLabels] = useState<
      { name: string; x: number; y: number; count: number; text?: string }[]
    >([]);
  const groups = useMemo(() => {
    const m = new Map<string, DirectoryEvent[]>();
    for (const e of events) {
      if (e.coordinates) {
        const key = placeName(e);
        if (!m.has(key)) m.set(key, []);
        m.get(key)!.push(e);
      }
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [events]);
  useEffect(() => {
    setActivePlace(null);
    setActiveItems(null);
  }, [groups]);
  const pick = useRef(onEvent);
  useEffect(() => {
    pick.current = onEvent;
  }, [onEvent]);
  useEffect(() => {
    const root = mount.current;
    if (!root) return;
    let disposed = false,
      frame = 0,
      renderer: THREE.WebGLRenderer | undefined,
      observer: ResizeObserver | undefined;
    let cleanup = () => {};
    const abort = new AbortController();
    let dataTimeout: ReturnType<typeof setTimeout> | undefined;
    setFailed(false);
    setCanvasReady(false);
    setReady(false);
    setLabels([]);
    async function init() {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "low-power",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        renderer.setClearColor(0, 0);
        root!.appendChild(renderer.domElement);
        renderer.domElement.setAttribute("aria-hidden", "true");
        const scene = new THREE.Scene(),
          camera = new THREE.PerspectiveCamera(36, 1, 0.005, 100);
        camera.position.copy(point(25, 10, 5.4));
        cameraRef.current = camera;
        // Labels and the canvas share a gesture surface. A drag starting on a
        // location label must rotate the globe just like a drag on a pin.
        const controls = new OrbitControls(camera, root!);
        controls.enableDamping = !matchMedia("(prefers-reduced-motion: reduce)")
          .matches;
        controls.dampingFactor = 0.075;
        controls.enablePan = false;
        controls.minDistance = 1.72;
        controls.maxDistance = 7;
        controls.rotateSpeed = 0.55;
        controls.enableZoom = true;
        controls.zoomSpeed = 0.75;
        controls.rotateSpeed = 0.45;
        controlsRef.current = controls;
        const disposeScene = () => {
          controls.dispose();
          scene.traverse((o) => {
            if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
              if (o instanceof THREE.InstancedMesh) o.dispose();
              o.geometry.dispose();
              const materials = Array.isArray(o.material)
                ? o.material
                : [o.material];
              materials.forEach((material) => {
                if (material instanceof THREE.MeshBasicMaterial)
                  material.map?.dispose();
                material.dispose();
              });
            }
          });
        };
        cleanup = disposeScene;
        dataTimeout = setTimeout(() => abort.abort(), 15000);
        const res = await fetch("/events/countries.geojson", {
          signal: abort.signal,
        });
        if (!res.ok) throw Error("Map data unavailable");
        const world = (await res.json()) as { features: Feature[] };
        clearTimeout(dataTimeout);
        if (disposed) return;
        const canvas = document.createElement("canvas");
        const width = Math.min(4096, renderer.capabilities.maxTextureSize),
          height = width / 2;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error();
        ctx.fillStyle = "#f1f5ee";
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = "#d8e3d4";
        ctx.lineWidth = 0.6;
        for (let lon = -180; lon <= 180; lon += 30) {
          ctx.beginPath();
          ctx.moveTo(((lon + 180) / 360) * width, 0);
          ctx.lineTo(((lon + 180) / 360) * width, height);
          ctx.stroke();
        }
        for (let lat = -60; lat <= 60; lat += 30) {
          ctx.beginPath();
          ctx.moveTo(0, ((90 - lat) / 180) * height);
          ctx.lineTo(width, ((90 - lat) / 180) * height);
          ctx.stroke();
        }
        const borders: number[] = [];
        for (const feature of world.features) {
          const polygons =
            feature.geometry.type === "Polygon"
              ? [feature.geometry.coordinates as number[][][]]
              : (feature.geometry.coordinates as number[][][][]);
          for (const polygon of polygons) {
            ctx.beginPath();
            for (const ring of polygon) {
              ring.forEach(([lon, lat], i) => {
                const x = ((lon + 180) / 360) * width,
                  y = ((90 - lat) / 180) * height;
                if (!i) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
                if (i && Math.abs(lon - ring[i - 1][0]) < 180) {
                  const a = point(ring[i - 1][1], ring[i - 1][0], 1.6006),
                    b = point(lat, lon, 1.6006);
                  borders.push(a.x, a.y, a.z, b.x, b.y, b.z);
                }
              });
              ctx.closePath();
            }
            ctx.fillStyle = "#d5e2cd";
            ctx.fill("evenodd");
            ctx.strokeStyle = "#faf7f1";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(
          8,
          renderer.capabilities.getMaxAnisotropy(),
        );
        const globe = new THREE.Mesh(
          new THREE.SphereGeometry(1.6, 128, 96),
          new THREE.MeshBasicMaterial({ map: texture }),
        );
        scene.add(globe);
        const borderGeometry = new THREE.BufferGeometry();
        borderGeometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(borders, 3),
        );
        const borderLines = new THREE.LineSegments(
          borderGeometry,
          new THREE.LineBasicMaterial({
            color: "#73896f",
            transparent: true,
            opacity: 0.38,
          }),
        );
        scene.add(borderLines);
        const markerGeo = new THREE.SphereGeometry(1, 24, 16),
          markerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }),
          markers = new THREE.InstancedMesh(
            markerGeo,
            markerMaterial,
            groups.length,
          ),
          dummy = new THREE.Object3D();
        groups.forEach(([, items], i) => {
          markers.setColorAt(
            i,
            new THREE.Color(categoryColors[items[0].category] || "#aa765b"),
          );
        });
        scene.add(markers);
        const countryMarkers = new THREE.InstancedMesh(
          new THREE.OctahedronGeometry(1),
          new THREE.MeshBasicMaterial({ color: "#896827" }),
          groups.length,
        );
        scene.add(countryMarkers);
        let cityClusters: MapCluster<DirectoryEvent>[] = [],
          countryClusters: MapCluster<DirectoryEvent>[] = [];
        let currentClusters: MapCluster<DirectoryEvent>[] = [];
        const selectCluster = (cluster: MapCluster<DirectoryEvent>) => {
          flight.current = null;
          if (cluster.places.length > 1 && camera.position.length() > 1.85) {
            camera.position.copy(
              point(
                cluster.lat,
                cluster.lon,
                Math.max(1.75, camera.position.length() * 0.65),
              ),
            );
            controls.update();
            return;
          }
          if (cluster.items.length === 1) pick.current(cluster.items[0].id);
          else {
            setActivePlace(
              cluster.places.length > 1
                ? cluster.places.length + " nearby locations"
                : cluster.name,
            );
            setActiveItems(cluster.items);
          }
        };
        clusterPick.current = (name: string) => {
          const cluster = currentClusters.find((c) => c.name === name);
          if (cluster) selectCluster(cluster);
        };

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.79, 0.003, 8, 160),
          new THREE.MeshBasicMaterial({
            color: "#dbd2c7",
            transparent: true,
            opacity: 0.65,
          }),
        );
        ring.rotation.x = Math.PI / 2.5;
        scene.add(ring);
        let dirty = true;
        controls.addEventListener("change", () => {
          dirty = true;
        });
        const resize = () => {
          if (!renderer || !root) return;
          const w = root.clientWidth,
            h = root.clientHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          dirty = true;
        };
        observer = new ResizeObserver(resize);
        observer.observe(root!);
        resize();
        const updateMarkers = () => {
          camera.updateMatrixWorld();
          const locations = groups.flatMap(([name, items]) => {
            const [lat, lon] = items[0].coordinates!,
              p = point(lat, lon, 1.61);
            if (p.dot(camera.position) < 2.57) return [];
            const projected = p.clone().project(camera);
            return [
              {
                name,
                items,
                lat,
                lon,
                countryOnly: items[0].precision === "country",
                x: ((projected.x + 1) * root!.clientWidth) / 2,
                y: ((1 - projected.y) * root!.clientHeight) / 2,
              },
            ];
          });
          currentClusters = clusterLocations(locations, 26);
          cityClusters = currentClusters.filter((c) => !c.countryOnly);
          countryClusters = currentClusters.filter((c) => c.countryOnly);
          const update = (
            mesh: THREE.InstancedMesh,
            clusters: MapCluster<DirectoryEvent>[],
          ) => {
            mesh.count = clusters.length;
            clusters.forEach((c, i) => {
              const p = point(c.lat, c.lon, 1.601),
                pixels =
                  c.places.length > 1
                    ? 10
                    : Math.min(9, 5 + Math.log2(c.items.length + 1));
              const radius =
                (2 *
                  Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
                  camera.position.distanceTo(p) *
                  pixels) /
                root!.clientHeight;
              dummy.position.copy(point(c.lat, c.lon, 1.6 + radius * 0.4));
              dummy.scale.setScalar(radius);
              dummy.updateMatrix();
              mesh.setMatrixAt(i, dummy.matrix);
              if (!c.countryOnly)
                mesh.setColorAt(
                  i,
                  new THREE.Color(
                    c.places.length > 1
                      ? "#1e543a"
                      : categoryColors[c.items[0].category] || "#5476a6",
                  ),
                );
            });
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            mesh.computeBoundingSphere();
          };
          update(markers, cityClusters);
          update(countryMarkers, countryClusters);
        };
        let lastLabelUpdate = 0,
          lastLabelKey = "";
        const updateLabels = (time: number) => {
          if (time - lastLabelUpdate < 80) return false;
          lastLabelUpdate = time;
          const visible: {
            name: string;
            x: number;
            y: number;
            count: number;
            text?: string;
          }[] = [];
          for (const cluster of [...currentClusters].sort(
            (a, b) => b.items.length - a.items.length,
          )) {
            if (camera.position.length() >= 4.25 && cluster.places.length === 1)
              continue;
            const x = Math.round(cluster.x),
              y = Math.round(cluster.y);
            if (
              x < 55 ||
              x > root!.clientWidth - 55 ||
              y < 85 ||
              y > root!.clientHeight - 100 ||
              visible.some(
                (v) => Math.abs(v.x - x) < 105 && Math.abs(v.y - y) < 36,
              )
            )
              continue;
            visible.push({
              name: cluster.name,
              x,
              y,
              count: cluster.items.length,
              text:
                cluster.places.length > 1
                  ? cluster.places.length + " locations"
                  : cluster.name.split(",")[0],
            });
            if (visible.length >= 18) break;
          }
          const key = JSON.stringify(visible);
          if (key !== lastLabelKey) {
            lastLabelKey = key;
            setLabels(visible);
          }
          return true;
        };
        const raycaster = new THREE.Raycaster(),
          mouse = new THREE.Vector2();
        let down = { x: 0, y: 0, label: "" },
          multiTouch = false;
        const pointers = new Set<number>();
        const labelAt = (e: PointerEvent) =>
          (e.target as Element).closest<HTMLElement>("[data-map-place]")
            ?.dataset.mapPlace || "";
        const intersect = (e: PointerEvent) => {
          const rect = renderer!.domElement.getBoundingClientRect();
          mouse.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1,
          );
          raycaster.setFromCamera(mouse, camera);
          const hit = raycaster.intersectObjects([
            globe,
            markers,
            countryMarkers,
          ])[0];
          return hit?.object === markers
            ? cityClusters[hit.instanceId!]
            : hit?.object === countryMarkers
              ? countryClusters[hit.instanceId!]
              : undefined;
        };
        const pointerDown = (e: PointerEvent) => {
          flight.current = null;
          pointers.add(e.pointerId);
          if (pointers.size > 1) multiTouch = true;
          down = { x: e.clientX, y: e.clientY, label: labelAt(e) };
        };
        const pointerUp = (e: PointerEvent) => {
          pointers.delete(e.pointerId);
          if (multiTouch) {
            if (!pointers.size) multiTouch = false;
            return;
          }
          if (Math.hypot(down.x - e.clientX, down.y - e.clientY) > 5) return;
          const cluster = down.label
            ? currentClusters.find((c) => c.name === down.label)
            : intersect(e);
          if (cluster) selectCluster(cluster);
        };
        const pointerCancel = (e: PointerEvent) => {
          pointers.delete(e.pointerId);
          if (!pointers.size) multiTouch = false;
        };
        const pointerMove = (e: PointerEvent) => {
          const label = labelAt(e);
          const cluster = label
            ? currentClusters.find((c) => c.name === label)
            : intersect(e);
          setHover(
            cluster
              ? eventCount(cluster.items.length) +
                  (cluster.places.length > 1
                    ? " across " +
                      cluster.places.length +
                      " locations · click to zoom"
                    : " · " + cluster.name)
              : "",
          );
          renderer!.domElement.style.cursor = cluster ? "pointer" : "grab";
        };
        const contextLost = (e: Event) => {
          e.preventDefault();
          if (disposed) return;
          setFailed(true);
          flight.current = null;
          setLabels([]);
          setHover("");
          cancelAnimationFrame(frame);
        };
        const contextRestored = () => {
          if (!disposed) setAttempt((n) => n + 1);
        };
        root!.addEventListener("pointerdown", pointerDown);
        root!.addEventListener("pointerup", pointerUp);
        root!.addEventListener("pointercancel", pointerCancel);
        root!.addEventListener("pointermove", pointerMove);
        const cancelFlight = () => {
          flight.current = null;
        };
        root!.addEventListener("wheel", cancelFlight, { passive: true });
        renderer.domElement.addEventListener("webglcontextlost", contextLost);
        renderer.domElement.addEventListener(
          "webglcontextrestored",
          contextRestored,
        );
        let visible = true,
          labelsPending = false;
        const visibility = () => {
          visible = !document.hidden;
        };
        document.addEventListener("visibilitychange", visibility);
        const draw = () => {
          if (disposed) return;
          frame = requestAnimationFrame(draw);
          if (visible) {
            flight.current?.(performance.now());
            controls.rotateSpeed = Math.max(
              0.02,
              Math.min(0.45, (camera.position.length() - 1.6) * 0.18),
            );
            controls.update();
            if (dirty) {
              updateMarkers();
              renderer!.render(scene, camera);
              labelsPending = true;
              dirty = false;
            }
            if (labelsPending) labelsPending = !updateLabels(performance.now());
          }
        };
        draw();
        setReady(true);
        cleanup = () => {
          document.removeEventListener("visibilitychange", visibility);
          root!.removeEventListener("pointerdown", pointerDown);
          root!.removeEventListener("pointerup", pointerUp);
          root!.removeEventListener("pointercancel", pointerCancel);
          root!.removeEventListener("pointermove", pointerMove);
          root!.removeEventListener("wheel", cancelFlight);
          renderer!.domElement.removeEventListener(
            "webglcontextlost",
            contextLost,
          );
          renderer!.domElement.removeEventListener(
            "webglcontextrestored",
            contextRestored,
          );
          disposeScene();
        };
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        clearTimeout(dataTimeout);
      }
    }
    void init();
    return () => {
      disposed = true;
      flight.current = null;
      abort.abort();
      clearTimeout(dataTimeout);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      cleanup();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, [groups, attempt]);
  useEffect(() => {
    if (!focusEvent?.coordinates) return;
    const [lat, lon] = focusEvent.coordinates;
    if (failed) {
      if (canvasReady) canvasGlobe.current?.focus(lat, lon, true);
      return;
    }
    const camera = cameraRef.current;
    if (!ready || !camera) return;
    const distance = camera.position.length();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      camera.position.copy(point(lat, lon, 2.7));
      controlsRef.current?.update();
      return;
    }
    const from = {
        lat: THREE.MathUtils.radToDeg(Math.asin(camera.position.y / distance)),
        lon: THREE.MathUtils.radToDeg(
          -Math.atan2(camera.position.z, camera.position.x),
        ),
      },
      start = performance.now();
    flight.current = (time) => {
      const progress = (time - start) / 850,
        p = interpolateGlobePosition(from, { lat, lon }, progress);
      camera.position.copy(
        point(p.lat, p.lon, distance + (2.7 - distance) * globeEase(progress)),
      );
      if (progress >= 1) flight.current = null;
    };
  }, [focusEvent, ready, failed, canvasReady]);
  const zoom = (factor: number) => {
    flight.current = null;
    if (failed) {
      canvasGlobe.current?.zoom(factor);
      return;
    }
    cameraRef.current?.position.multiplyScalar(factor).clampLength(1.72, 7);
    controlsRef.current?.update();
  };
  const popupItems =
    activeItems || groups.find((g) => g[0] === activePlace)?.[1] || [];
  return (
    <div className="ev-globe" data-renderer={failed ? "canvas" : "webgl"}>
      <div className="ev-globe-title">
        <span>EVERY IDEA HAS A PLACE.</span>
        <h3>Where will you go next?</h3>
      </div>
      <div className="ev-globe-canvas" ref={mount} hidden={failed}>
        <div className="ev-map-labels">
          {labels.map((label) => (
            <button
              type="button"
              key={label.name}
              data-map-place={label.name}
              style={{ left: label.x, top: label.y + 9 }}
              onClick={(event) => {
                // Pointer activation is handled with the shared drag surface;
                // keep Enter/Space and assistive activation available too.
                if (event.detail === 0) clusterPick.current(label.name);
              }}
            >
              {label.text || label.name.split(",")[0]} <b>{label.count}</b>
            </button>
          ))}
        </div>
      </div>
      {failed ? (
        <EventCanvasGlobe
          ref={canvasGlobe}
          groups={groups}
          onReady={setCanvasReady}
          onSelect={(cluster) => {
            if (cluster.items.length === 1) onEvent(cluster.items[0].id);
            else {
              setActivePlace(
                cluster.places.length > 1
                  ? `${cluster.places.length} nearby locations`
                  : cluster.name,
              );
              setActiveItems(cluster.items);
            }
          }}
        />
      ) : !ready ? (
        <div className="ev-globe-loading" role="status">
          Drawing your world…
        </div>
      ) : null}
      <div className="ev-map-legend" hidden={failed && !canvasReady}>
        <span>● City / nearby locations</span>
        <span>◆ Country reference only</span>
        <span>Click grouped pins to zoom</span>
      </div>
      <div className="ev-globe-controls" hidden={failed && !canvasReady}>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(0.85)}>
          <Plus size={17} />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1.15)}>
          <Minus size={17} />
        </button>
        <button
          type="button"
          aria-label="Reset globe"
          onClick={() => {
            flight.current = null;
            if (failed) {
              canvasGlobe.current?.reset();
              return;
            }
            cameraRef.current?.position.copy(point(25, 10, 5.4));
            controlsRef.current?.update();
          }}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <div className="ev-globe-tooltip" aria-live="polite">
        {hover}
      </div>
      {activePlace && (
        <section
          className="ev-map-popup"
          aria-label={`Events in ${activePlace}`}
        >
          <div>
            <h4>{activePlace}</h4>
            <button
              type="button"
              aria-label="Close map events"
              onClick={() => setActivePlace(null)}
            >
              <X size={16} />
            </button>
          </div>
          <p>
            {eventCount(popupItems.length)} ·
            {popupItems[0]?.precision === "country"
              ? "approximate country reference"
              : "city-centre location"}
          </p>
          <div className="ev-map-popup-list">
            {popupItems.map((e) => (
              <button type="button" key={e.id} onClick={() => onEvent(e.id)}>
                <i style={{ background: categoryColors[e.category] }} />
                <strong>{e.name}</strong>
                <span>
                  {e.category} · {dateLabel(e)}
                </span>
                <ArrowUpRight size={13} />
              </button>
            ))}
          </div>
        </section>
      )}
      <label className="ev-place-select">
        Explore a location
        <select
          aria-label="Map location"
          value={selectedPlace || ""}
          onChange={(e) => {
            if (e.target.value) {
              flight.current = null;
              onPlace(e.target.value);
              setActivePlace(e.target.value);
              setActiveItems(null);
              const items = groups.find((g) => g[0] === e.target.value)![1];
              if (failed) {
                canvasGlobe.current?.focus(
                  items[0].coordinates![0],
                  items[0].coordinates![1],
                );
                return;
              }
              cameraRef.current?.position.copy(
                point(items[0].coordinates![0], items[0].coordinates![1], 2.2),
              );
              controlsRef.current?.update();
            }
          }}
        >
          <option value="">Choose a city or country</option>
          {groups.map(([name, items]) => (
            <option key={name} value={name}>
              {name} · {eventCount(items.length)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
