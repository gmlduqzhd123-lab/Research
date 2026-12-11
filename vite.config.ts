import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes dist/sw.js with a cache name tied to this build and every hashed asset precached. */
function serviceWorker(): Plugin {
  return {
    name: 'research-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(name => name.startsWith('assets/')).sort();
      const version = createHash('sha256').update(assets.join('|')).digest('hex').slice(0, 10);
      const template = readFileSync(new URL('./scripts/sw-template.js', import.meta.url), 'utf8');
      const source = template
        .replace('__VERSION__', version)
        .replace('__ASSETS__', JSON.stringify(assets.map(name => `./${name}`)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => {
  // `--mode portable` keeps one JavaScript file so scripts/make-portable.mjs can inline it.
  const portable = mode === 'portable';
  return {
    base: './',
    assetsInclude: ['**/*.hwpx'],
    plugins: [react(), ...(portable ? [] : [serviceWorker()])],
    build: portable ? { outDir: 'dist-portable', rollupOptions: { output: { inlineDynamicImports: true } } } : undefined,
  };
});
