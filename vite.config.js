import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The Supabase Vercel integration exposes browser-safe values as NEXT_PUBLIC_*.
  // Only VITE_* and NEXT_PUBLIC_* variables are bundled; secret keys have no prefix
  // and therefore never reach the client.
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'api/**/*.test.js'],
  },
})
