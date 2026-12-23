import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function injectBuildCspPlugin(): Plugin {
  return {
    name: 'nutrivision-build-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const metaTag = `    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />\n`;
      return html.replace('</head>', `${metaTag}  </head>`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), injectBuildCspPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
  },
});
