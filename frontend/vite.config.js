import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Keep local root .env values available when Vite is run from frontend/.
  envDir: '..',
})
