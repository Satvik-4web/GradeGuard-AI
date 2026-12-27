import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";

const jakarta = loadJakarta("normal", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

const mono = loadMono("normal", {
  weights: ["500", "700"],
  subsets: ["latin"],
});

export const FONTS = {
  display: jakarta.fontFamily,
  body: jakarta.fontFamily,
  mono: mono.fontFamily,
};

export const PALETTE = {
  bgDark: "#070D1A",
  bgDarkAlt: "#0F172A",
  surfaceDark: "#131E36",
  bgPaper: "#F6F5F0",
  surfacePaper: "#FFFFFF",
  cobalt: "#2563EB",
  cobaltLight: "#60A5FA",
  cobaltDeep: "#1E3A8A",
  emerald: "#10B981",
  amber: "#F59E0B",
  crimson: "#EF4444",
  textLight: "#F8FAFC",
  textMutedLight: "#94A3B8",
  textDark: "#0F172A",
  textMutedDark: "#475569",
};

export const VIDEO_FPS = 24;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
