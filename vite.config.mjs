import {defineConfig} from 'vite';
import path from 'node:path';
export default defineConfig({base:process.env.PUBLIC_BASE||'/MAKMAN-publications/',build:{rollupOptions:{input:{viewer:path.resolve('index.html'),admin:path.resolve('admin/index.html')}}}});
