import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Calls to /api go to the backend (npm run dev:backend, port 3000).
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
