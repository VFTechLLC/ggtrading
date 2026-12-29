// Types for gg-hero.js (vanilla canvas script; it registers window.GGHero when imported).
export interface GGHeroSession { key: string; name: string; start: number; end: number; color: string }
export interface GGHeroOptions {
  seed?: number | null;
  startPrice?: number;
  startMinute?: number;
  candleMinutes?: number;
  candleMs?: number;
  speed?: number;
  volatility?: number;
  trend?: number;
  padTop?: number;
  showAxes?: boolean;
  showPriceTag?: boolean;
  glow?: boolean;
  background?: string;
  sessions?: GGHeroSession[];
  sessionFill?: number;
  sessionStrip?: boolean;
  /** Fib ladder between the trading day's high (1) and low (0). levels: [] turns it off. */
  fib?: {
    levels?: number[];
    width?: number;
    dayStart?: number;
    color?: string;
    altColor?: string;
    zeroColor?: string;
    bands?: [number, number, number][];
  };
  colors?: Partial<Record<"up" | "down" | "text" | "grid" | "tagText", string>>;
  font?: string;
  forceMotion?: boolean;
}
export interface GGHeroInstance {
  play(): GGHeroInstance;
  pause(): GGHeroInstance;
  toggle(): GGHeroInstance;
  isPlaying(): boolean;
  setSpeed(speed: number): GGHeroInstance;
  step(seconds: number): GGHeroInstance;
  destroy(): void;
}
declare global {
  interface Window {
    GGHero: { mount(target: string | HTMLCanvasElement, options?: GGHeroOptions): GGHeroInstance; defaults: GGHeroOptions; instances: GGHeroInstance[] };
  }
}
