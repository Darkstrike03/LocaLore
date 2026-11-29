import { defineConfig } from 'vite'

export default defineConfig({
  optimizeDeps: {
    // DotLottie uses a Web Worker + WASM internally.
    // Excluding it prevents Vite from pre-bundling it,
    // which would break the worker's relative path lookup.
    exclude: ['@lottiefiles/dotlottie-react'],
    // Ensure React is pre-bundled and converted to ES modules
    include: ['react/jsx-runtime', 'react-dom/client'],
  },
  resolve: {
    alias: {
      // Ensure ES module versions are used
      'react/jsx-runtime': 'react/jsx-runtime',
    },
  },
})
