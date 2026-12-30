import { defineConfig } from 'vite';

export default defineConfig({
    worker: { format: 'es' },
    // it finds its worker beside itself, so it has to stay where it is
    optimizeDeps: { exclude: ['libraw-wasm'] },
});
