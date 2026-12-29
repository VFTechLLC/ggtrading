/* The hero's animated chart: mounts gg-hero.js on a canvas that fills the hero, and tears it down on leaving the page.
   The script itself pauses when scrolled out of view and shows a still frame for visitors who ask for reduced motion. */

import "@/lib/gg-hero.js";
import type { GGHeroOptions } from "@/lib/gg-hero";
import { useEffect, useRef } from "react";

export default function HeroCanvas({ options }: { options?: GGHeroOptions }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const hero = window.GGHero.mount(ref.current, options);
    return () => hero.destroy();
    // Options are read once at mount; change them by remounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 w-full h-full bg-black" />;
}
