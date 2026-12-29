/* Makes in-page links like "/#pricing" actually scroll.
   The router changes the address with history.pushState, which never scrolls on its own, so "Pricing" updated the
   URL and stayed put, and "/#pricing" from /account opened the home page at the top. This watches every address
   change, waits for the target section to exist (it may still be rendering after a page change) and scrolls to it.
   A page change without a hash starts at the top. Sections leave room for the sticky header via scroll-margin-top
   in index.css. */

import { useEffect } from "react";

const EVENTS = ["pushState", "replaceState", "popstate", "hashchange"] as const;

export default function ScrollToHash() {
  useEffect(() => {
    let frame = 0;
    let lastPath = window.location.pathname;

    const go = (smooth: boolean) => {
      cancelAnimationFrame(frame);
      const id = decodeURIComponent(window.location.hash.slice(1));
      const pathChanged = window.location.pathname !== lastPath;
      lastPath = window.location.pathname;
      if (!id) {
        if (pathChanged) window.scrollTo({ top: 0 });
        return;
      }
      // The section may not be on the page yet right after a route change: retry for about a second.
      let tries = 0;
      const attempt = () => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: smooth && !pathChanged ? "smooth" : "auto", block: "start" });
        else if (tries++ < 60) frame = requestAnimationFrame(attempt);
      };
      attempt();
    };

    const onChange = () => go(true);
    EVENTS.forEach((e) => window.addEventListener(e, onChange));
    go(false); // a direct visit to /#pricing
    return () => {
      cancelAnimationFrame(frame);
      EVENTS.forEach((e) => window.removeEventListener(e, onChange));
    };
  }, []);

  return null;
}
