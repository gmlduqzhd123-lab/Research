import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Builds the tools that go into an AI work folder: the check tool from the app's own checks, and the
 * MCP server, which is plain JavaScript kept with the Claude Code plugin. Both are served from
 * claude/ on the site, where the app fetches them when it writes a folder.
 */
const serverSource = new URL('./plugins/research-studio/server/research-studio-mcp.mjs', import.meta.url);

function mcpServer(): Plugin {
  return {
    name: 'research-mcp-server',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'research-studio-mcp.mjs', source: readFileSync(serverSource, 'utf8') });
    },
  };
}

export default defineConfig({
  publicDir: false,
  plugins: [mcpServer()],
  build: {
    ssr: 'src/aiTool.ts',
    outDir: 'dist/claude',
    emptyOutDir: false,
    minify: false,
    target: 'node20',
    rollupOptions: { output: { format: 'es', entryFileNames: 'research-studio-check.mjs' } },
  },
});
