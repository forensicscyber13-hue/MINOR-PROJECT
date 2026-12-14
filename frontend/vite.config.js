import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Split the heavyweight libraries out of the app bundle: the shell
        // (react vendor) caches across deploys, plotly/cytoscape only load
        // with the routes that actually use them.
        manualChunks(id) {
          const norm = id.split('\\').join('/')
          if (!norm.includes('node_modules')) return undefined
          if (norm.includes('plotly')) return 'plotly'
          if (norm.includes('cytoscape')) return 'cytoscape'
          if (
            norm.includes('node_modules/react/') ||
            norm.includes('node_modules/react-dom/') ||
            norm.includes('node_modules/react-router') ||
            norm.includes('node_modules/lucide-react/')
          ) {
            return 'vendor-react'
          }
          return 'vendor'
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
