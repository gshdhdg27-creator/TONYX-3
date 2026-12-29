import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type PluginOption } from 'vite';

const rawPort = process.env.PORT;
const port = rawPort && !Number.isNaN(Number(rawPort)) ? Number(rawPort) : 5173;

const basePath = process.env.BASE_PATH ?? '/';

async function replitPlugins(): Promise<PluginOption[]> {
  // Only load Replit plugins when actually running on Replit
  if (process.env.REPL_ID === undefined) return [];
  const plugins: PluginOption[] = [];
  try {
    const runtimeErrorOverlay = (await import('@replit/vite-plugin-runtime-error-modal')).default;
    plugins.push(runtimeErrorOverlay());
  } catch {
    /* optional */
  }
  if (process.env.NODE_ENV !== 'production') {
    try {
      const { cartographer } = await import('@replit/vite-plugin-cartographer');
      plugins.push(
        cartographer({
          root: path.resolve(import.meta.dirname, '..'),
        }),
      );
    } catch {
      /* optional */
    }
    try {
      const { devBanner } = await import('@replit/vite-plugin-dev-banner');
      plugins.push(devBanner());
    } catch {
      /* optional */
    }
  }
  return plugins;
}

export default defineConfig(async () => ({
  base: basePath,
  plugins: [react(), tailwindcss(), ...(await replitPlugins())],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
}));
