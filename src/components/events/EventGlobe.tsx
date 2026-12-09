"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Minus, Plus, RotateCcw, X } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { categoryColors, dateLabel, type DirectoryEvent } from "@/lib/events";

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
}: {
  events: DirectoryEvent[];
  onPlace: (place: string) => void;
  onEvent: (id: string) => void;
  selectedPlace: string | null;
}) {
  const mount = useRef<HTMLDivElement>(null),
    controlsRef = useRef<OrbitControls | null>(null),
    cameraRef = useRef<THREE.PerspectiveCamera | null>(null),
    [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false),
    [hover, setHover] = useState(""),
    [activePlace, setActivePlace] = useState<string | null>(null),
    [labels, setLabels] = useState<
      { name: string; x: number; y: number; count: number }[]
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
    setFailed(false);
    setReady(false);
    setLabels([]);
    async function init() {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "low-power",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(0, 0);
        root!.appendChild(renderer.domElement);
        renderer.domElement.setAttribute("aria-hidden", "true");
        const scene = new THREE.Scene(),
          camera = new THREE.PerspectiveCamera(36, 1, 0.005, 100);
        camera.position.copy(point(25, 10, 5.4));
        cameraRef.current = camera;
        const controls = new OrbitControls(camera, renderer.domElement);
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
        cleanup = () => controls.dispose();
        const res = await fetch("/events/countries.geojson", {
          signal: abort.signal,
        });
        if (!res.ok) throw Error("Map data unavailable");
        const world = (await res.json()) as { features: Feature[] };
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
          groups.forEach(([, items], i) => {
            const [lat, lon] = items[0].coordinates!,
              p = point(lat, lon, 1.601);
            const pixels =
              items.length > 1
                ? Math.min(9, 5 + Math.log2(items.length + 1))
                : 5;
            const radius =
              (2 *
                Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
                camera.position.distanceTo(p) *
                pixels) /
              root!.clientHeight;
            dummy.position.copy(point(lat, lon, 1.6 + radius * 0.4));
            dummy.scale.setScalar(radius);
            dummy.updateMatrix();
            markers.setMatrixAt(i, dummy.matrix);
          });
          markers.instanceMatrix.needsUpdate = true;
          markers.computeBoundingSphere();
        };
        let lastLabelUpdate = 0,
          lastLabelKey = "";
        const updateLabels = (time: number) => {
          if (time - lastLabelUpdate < 80) return;
          lastLabelUpdate = time;
          const visible: {
            name: string;
            x: number;
            y: number;
            count: number;
          }[] = [];
          if (camera.position.length() < 4.25) {
            for (const [name, items] of [...groups].sort(
              (a, b) => b[1].length - a[1].length,
            )) {
              const p = point(
                items[0].coordinates![0],
                items[0].coordinates![1],
                1.61,
              );
              if (p.dot(camera.position) < 2.57) continue;
              const projected = p.project(camera),
                x = Math.round(((projected.x + 1) * root!.clientWidth) / 2),
                y = Math.round(((1 - projected.y) * root!.clientHeight) / 2);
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
              visible.push({ name, x, y, count: items.length });
              if (visible.length >= 18) break;
            }
          }
          const key = JSON.stringify(visible);
          if (key !== lastLabelKey) {
            lastLabelKey = key;
            setLabels(visible);
          }
        };
        const raycaster = new THREE.Raycaster(),
          mouse = new THREE.Vector2();
        let down = { x: 0, y: 0 };
        const intersect = (e: PointerEvent) => {
          const rect = renderer!.domElement.getBoundingClientRect();
          mouse.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1,
          );
          raycaster.setFromCamera(mouse, camera);
          const hit = raycaster.intersectObjects([globe, markers])[0];
          return hit?.object === markers ? hit.instanceId : undefined;
        };
        const pointerDown = (e: PointerEvent) => {
          down = { x: e.clientX, y: e.clientY };
        };
        const pointerUp = (e: PointerEvent) => {
          if (Math.hypot(down.x - e.clientX, down.y - e.clientY) > 5) return;
          const index = intersect(e);
          if (index !== undefined) {
            const [name, items] = groups[index];
            if (items.length === 1) pick.current(items[0].id);
            else setActivePlace(name);
          }
        };
        const pointerMove = (e: PointerEvent) => {
          const index = intersect(e);
          setHover(
            index !== undefined
              ? groups[index][0] + " · " + groups[index][1].length + " events"
              : "",
          );
          renderer!.domElement.style.cursor =
            index !== undefined ? "pointer" : "grab";
        };
        const contextLost = (e: Event) => {
          e.preventDefault();
          setFailed(true);
          cancelAnimationFrame(frame);
        };
        renderer.domElement.addEventListener("pointerdown", pointerDown);
        renderer.domElement.addEventListener("pointerup", pointerUp);
        renderer.domElement.addEventListener("pointermove", pointerMove);
        renderer.domElement.addEventListener("webglcontextlost", contextLost);
        let visible = true;
        const visibility = () => {
          visible = !document.hidden;
        };
        document.addEventListener("visibilitychange", visibility);
        const draw = () => {
          if (disposed) return;
          frame = requestAnimationFrame(draw);
          if (visible) {
            controls.rotateSpeed = Math.max(
              0.02,
              Math.min(0.45, (camera.position.length() - 1.6) * 0.18),
            );
            controls.update();
            if (dirty) {
              updateMarkers();
              renderer!.render(scene, camera);
              updateLabels(performance.now());
              dirty = false;
            }
          }
        };
        draw();
        setReady(true);
        cleanup = () => {
          document.removeEventListener("visibilitychange", visibility);
          controls.dispose();
          texture.dispose();
          scene.traverse((o) => {
            if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
              o.geometry.dispose();
              const ms = Array.isArray(o.material) ? o.material : [o.material];
              ms.forEach((m) => m.dispose());
            }
          });
        };
      } catch (e) {
        if (!disposed && (e as Error).name !== "AbortError") setFailed(true);
      }
    }
    void init();
    return () => {
      disposed = true;
      abort.abort();
      cancelAnimationFrame(frame);
      observer?.disconnect();
      cleanup();
      renderer?.dispose();
      renderer?.domElement.remove();
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, [groups]);
  const zoom = (factor: number) => {
    cameraRef.current?.position.multiplyScalar(factor).clampLength(1.72, 7);
    controlsRef.current?.update();
  };
  return (
    <div className="ev-globe">
      <div className="ev-globe-title">
        <span>EVERY IDEA HAS A PLACE.</span>
        <h3>Where will you go next?</h3>
      </div>
      {!failed && <div className="ev-globe-canvas" ref={mount} />}
      {failed ? (
        <div className="ev-globe-fallback">
          <GlobeFallback />
          <p>
            The interactive globe is unavailable on this device.
            <br />
            Choose a location below to explore its events.
          </p>
        </div>
      ) : !ready ? (
        <div className="ev-globe-loading" role="status">
          Drawing your world…
        </div>
      ) : null}
      <div className="ev-globe-controls">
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
      <div className="ev-map-labels">
        {labels.map((label) => (
          <button
            type="button"
            key={label.name}
            style={{ left: label.x, top: label.y + 9 }}
            onClick={() => {
              const items = groups.find((g) => g[0] === label.name)![1];
              if (items.length === 1) onEvent(items[0].id);
              else setActivePlace(label.name);
            }}
          >
            {label.name.split(",")[0]} <b>{label.count}</b>
          </button>
        ))}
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
            {groups.find((g) => g[0] === activePlace)?.[1].length} events ·
            {groups.find((g) => g[0] === activePlace)?.[1][0].precision === "country"
              ? "approximate country reference"
              : "city-centre location"}
          </p>
          <div className="ev-map-popup-list">
            {groups
              .find((g) => g[0] === activePlace)?.[1]
              .map((e) => (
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
              onPlace(e.target.value);
              setActivePlace(e.target.value);
              const items = groups.find((g) => g[0] === e.target.value)![1];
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
              {name} · {items.length} events
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
function GlobeFallback() {
  return (
    <svg viewBox="0 0 200 200" width="150" height="150" aria-hidden="true">
      <circle cx="100" cy="100" r="85" fill="#eee5da" stroke="#c6b7a5" />
      <ellipse cx="100" cy="100" rx="35" ry="85" fill="none" stroke="#c6b7a5" />
      <path d="M15 100h170M25 60h150M25 140h150" stroke="#c6b7a5" fill="none" />
    </svg>
  );
}
