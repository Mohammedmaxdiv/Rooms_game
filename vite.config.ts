import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function oklabToSrgbBytes(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  const toSrgb = (c: number) => {
    const clamped = Math.max(0, Math.min(1, c));
    const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(255, srgb * 255)));
  };
  return [toSrgb(linR), toSrgb(linG), toSrgb(linB)];
}

function hexToRgb(hex: string): [number, number, number] | null {
  const h = hex.replace('#', '');
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  if (h.length >= 6) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return null;
}

function extractPropertyDefaults(css: string): { stripped: string; defaultsBlock: string } {
  let defaultsBlock = '';
  // Remove `@layer properties;` forward declaration
  let out = css.replace(/@layer\s+properties\s*;/g, '');
  // Extract `@layer properties { ... }` inner fallback variable defaults onto `*, ::before, ::after`
  const propIdx = out.indexOf('@layer properties');
  if (propIdx >= 0) {
    const braceStart = out.indexOf('{', propIdx);
    if (braceStart >= 0) {
      let depth = 0;
      let i = braceStart;
      for (; i < out.length; i++) {
        if (out[i] === '{') depth++;
        else if (out[i] === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth === 0) {
        const inner = out.slice(braceStart + 1, i);
        const varDeclMatch = inner.match(/\*\s*,\s*::before\s*,\s*::after[^{]*\{([\s\S]*?)\}/);
        if (varDeclMatch) {
          defaultsBlock = `*, ::before, ::after {${varDeclMatch[1]}}\n`;
        }
        out = out.slice(0, propIdx) + out.slice(i + 1);
      }
    }
  }
  return { stripped: out, defaultsBlock };
}

function unwrapCssLayersInOrder(css: string): string {
  // Drop layer ordering prelude like `@layer theme, base, components, utilities;`
  let src = css.replace(/@layer\s+[a-z0-9_,\s-]+\s*;/gi, '');
  const buckets: Record<'theme' | 'base' | 'components' | 'utilities' | 'other', string[]> = {
    theme: [],
    base: [],
    components: [],
    utilities: [],
    other: [],
  };

  let cursor = 0;
  while (cursor < src.length) {
    const nextLayer = src.indexOf('@layer', cursor);
    if (nextLayer < 0) {
      buckets.other.push(src.slice(cursor));
      break;
    }
    if (nextLayer > cursor) {
      buckets.other.push(src.slice(cursor, nextLayer));
    }
    const braceOpen = src.indexOf('{', nextLayer);
    if (braceOpen < 0) {
      buckets.other.push(src.slice(nextLayer));
      break;
    }
    const layerName = src.slice(nextLayer + 6, braceOpen).trim().toLowerCase();
    let depth = 0;
    let i = braceOpen;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) {
      buckets.other.push(src.slice(nextLayer));
      break;
    }
    const body = src.slice(braceOpen + 1, i);
    if (layerName === 'theme' || layerName === 'base' || layerName === 'components' || layerName === 'utilities') {
      buckets[layerName].push(body);
    } else if (layerName !== 'properties') {
      buckets.other.push(body);
    }
    cursor = i + 1;
  }

  return [
    ...buckets.theme,
    ...buckets.base,
    ...buckets.components,
    ...buckets.utilities,
    ...buckets.other,
  ].join('\n');
}

function rewriteModernCssColorsForMobileWebView(css: string): string {
  // 0. Unwrap `@layer` rules in deterministic cascade order (theme -> base -> components -> utilities -> custom)
  // so Android WebViews < Chromium 99 never discard Tailwind utility colors & text styles!
  const { stripped, defaultsBlock } = extractPropertyDefaults(css);
  let out = defaultsBlock + unwrapCssLayersInOrder(stripped);

  // 1. Convert oklab(L a b) and oklab(L a b / alpha) -> rgba(r, g, b, a)
  out = out.replace(
    /oklab\(\s*([+-]?[\d.]+%?)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)(?:\s*\/\s*([+-]?[\d.]+%?))?\s*\)/gi,
    (_m, lRaw: string, aRaw: string, bRaw: string, alphaRaw?: string) => {
      const L = lRaw.endsWith('%') ? parseFloat(lRaw) / 100 : parseFloat(lRaw);
      const a = parseFloat(aRaw);
      const b = parseFloat(bRaw);
      if (!Number.isFinite(L) || !Number.isFinite(a) || !Number.isFinite(b)) return _m;
      const [r, g, bl] = oklabToSrgbBytes(L, a, b);
      if (alphaRaw !== undefined) {
        const al = alphaRaw.endsWith('%') ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
        return `rgba(${r},${g},${bl},${Math.max(0, Math.min(1, al)).toFixed(3).replace(/\.?0+$/, '')})`;
      }
      return `rgb(${r},${g},${bl})`;
    },
  );
  // 2. Convert color-mix(in oklab/srgb, color P%, transparent) -> rgba(...) or safe fallback
  out = out.replace(
    /color-mix\(\s*in\s+(?:oklab|srgb)\s*,\s*(#[0-9a-fA-F]{3,8}|var\(--color-(white|black)\)|currentcolor)\s+([\d.]+)%\s*,\s*transparent\s*\)/gi,
    (_m, colRaw: string, namedBw: string | undefined, pctRaw: string) => {
      if (colRaw.toLowerCase() === 'currentcolor') {
        return 'rgba(203, 213, 225, 0.58)';
      }
      const alpha = Math.max(0, Math.min(1, parseFloat(pctRaw) / 100));
      let rgb: [number, number, number] | null = null;
      if (namedBw === 'white') rgb = [255, 255, 255];
      else if (namedBw === 'black') rgb = [0, 0, 0];
      else if (colRaw.startsWith('#')) rgb = hexToRgb(colRaw);
      if (!rgb) return _m;
      return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3).replace(/\.?0+$/, '')})`;
    },
  );
  // 3. Remove `@supports (color: color-mix(in lab, red, red))` wrappers around converted rules
  out = out.replace(/@supports\s*\(\s*color:\s*color-mix\([^)]+\)\s*\)\s*\{([^}]*)\}/gi, '$1');
  // 4. Convert standalone CSS `translate:` (unsupported on Android WebView < 104) -> `transform: translate3d(...)`
  out = out.replace(
    /\btranslate\s*:\s*var\(--tw-translate-x\)\s+var\(--tw-translate-y\)\s*;/gi,
    '-webkit-transform: translate3d(var(--tw-translate-x, 0), var(--tw-translate-y, 0), 0); transform: translate3d(var(--tw-translate-x, 0), var(--tw-translate-y, 0), 0);',
  );
  return out;
}

function legacyMobileCssCompatPlugin(): Plugin {
  return {
    name: 'legacy-mobile-css-compat',
    enforce: 'post',
    transform(code, id) {
      if (!id.split('?')[0].endsWith('.css')) return null;

      const marker = 'const __vite__css = ';
      const markerIdx = code.indexOf(marker);
      if (markerIdx >= 0) {
        const strStart = markerIdx + marker.length;
        // Parse the JSON string literal starting at strStart cleanly
        let strEnd = strStart + 1;
        while (strEnd < code.length) {
          if (code[strEnd] === '\\') {
            strEnd += 2;
          } else if (code[strEnd] === '"') {
            strEnd += 1;
            break;
          } else {
            strEnd += 1;
          }
        }
        try {
          const decodedCss = JSON.parse(code.slice(strStart, strEnd)) as string;
          const rewrittenCss = rewriteModernCssColorsForMobileWebView(decodedCss);
          if (rewrittenCss === decodedCss) return null;
          const nextCode =
            code.slice(0, strStart) + JSON.stringify(rewrittenCss) + code.slice(strEnd);
          return { code: nextCode, map: null };
        } catch {
          return null;
        }
      }

      const rewritten = rewriteModernCssColorsForMobileWebView(code);
      return rewritten === code ? null : { code: rewritten, map: null };
    },
    generateBundle(_options, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type === 'asset' && asset.fileName.endsWith('.css') && typeof asset.source === 'string') {
          asset.source = rewriteModernCssColorsForMobileWebView(asset.source);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      legacyMobileCssCompatPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Strip unreferenced dev/reference media (28MB) from production build only.
          const distRefMedia = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distRefMedia)) {
            fs.rmSync(distRefMedia, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/three')) return 'three-engine';
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react')) return 'icons';
            return undefined;
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
