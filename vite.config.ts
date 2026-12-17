import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes dist/sw.js with a cache name tied to this build and every hashed asset precached. */
function serviceWorker(): Plugin {
  return {
    name: 'research-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter(name => name.startsWith('assets/'))
        .sort();
      const version = createHash('sha256').update(assets.join('|')).digest('hex').slice(0, 10);
      const template = readFileSync(new URL('./scripts/sw-template.js', import.meta.url), 'utf8');
      const source = template.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets.map(name => `./${name}`)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * The face detector's WebAssembly program (about 15 MB) is copied from the package at build time and
 * served from vendor/, outside assets/, so the service worker does not precache it for every teacher.
 * It loads only when a teacher asks the app to find faces. The portable copy leaves it out.
 */
const mediapipeFiles = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
const mediapipeSource = (file: string) => new URL(`./node_modules/@mediapipe/tasks-vision/wasm/${file}`, import.meta.url);
function faceDetector(): Plugin {
  return {
    name: 'research-face-detector',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = mediapipeFiles.find(name => request.url?.split('?')[0].endsWith(`/vendor/mediapipe/${name}`));
        if (!file) {
          next();
          return;
        }
        response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(mediapipeSource(file)).pipe(response);
      });
    },
    generateBundle() {
      for (const file of mediapipeFiles)
        this.emitFile({ type: 'asset', fileName: `vendor/mediapipe/${file}`, source: readFileSync(mediapipeSource(file)) });
    },
  };
}

/**
 * MediaPipe's detector posts usage counts to a Google logging address every minute. The app promises
 * that nothing leaves the device, so the web build allows network requests to its own address only.
 * Links, the QR code and downloads are not requests of this kind and keep working.
 */
function connectPolicy(): Plugin {
  return {
    name: 'research-connect-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: "connect-src 'self' blob: data:" },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // `--mode portable` keeps one JavaScript file so scripts/make-portable.mjs can inline it.
  const portable = mode === 'portable';
  return {
    base: './',
    assetsInclude: ['**/*.hwpx'],
    plugins: [react(), ...(portable ? [] : [serviceWorker(), faceDetector(), connectPolicy()])],
    build: portable
      ? { outDir: 'dist-portable', rollupOptions: { output: { inlineDynamicImports: true } } }
      : // React changes far less often than the app, so a returning teacher keeps it across app updates.
        {
          rollupOptions: {
            output: { manualChunks: (id: string) => (/node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'react' : undefined) },
          },
        },
  };
});
