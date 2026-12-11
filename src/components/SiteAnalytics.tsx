"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { flushAnalytics, trackSiteAction } from "@/lib/site-analytics.client";
let lastPath = "";
export function SiteAnalytics() {
  const path = usePathname();
  useEffect(() => {
    if (path !== lastPath) {
      lastPath = path;
      trackSiteAction("page_view");
    }
  }, [path]);
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") flushAnalytics();
    };
    window.addEventListener("pagehide", flushAnalytics);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", flushAnalytics);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  return null;
}
