"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
export function EventInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false),
    [ios, setIOS] = useState(false);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)");
    const update = () =>
      setInstalled(
        standalone.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone ===
            true,
      );
    update();
    setIOS(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
    const before = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const done = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", done);
    standalone.addEventListener("change", update);
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/atlas-sw.js", { scope: "/events", updateViaCache: "none" })
        .catch(() => {});
    return () => {
      window.removeEventListener("beforeinstallprompt", before);
      window.removeEventListener("appinstalled", done);
      standalone.removeEventListener("change", update);
    };
  }, []);
  if (installed) return null;
  if (!prompt && message) return <span role="status">{message}</span>;
  if (!prompt && !ios) return null;
  if (ios && !prompt)
    return (
      <details className="ev-install-help">
        <summary>
          <Download size={15} aria-hidden /> Install Atlas
        </summary>
        <p>Open your browser’s Share menu, then choose Add to Home Screen.</p>
      </details>
    );
  return (
    <div className="ev-install-control">
      <button
        type="button"
        className="ev-install-button"
        disabled={busy}
        onClick={async () => {
          if (!prompt) return;
          setBusy(true);
          setMessage("");
          try {
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === "accepted") setInstalled(true);
          } catch {
            setMessage("Use your browser’s menu to install Atlas.");
          } finally {
            setPrompt(null);
            setBusy(false);
          }
        }}
      >
        <Download size={15} aria-hidden /> {busy ? "Opening…" : "Install Atlas"}
      </button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}
