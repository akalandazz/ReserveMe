import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Две отдельные точки входа — клиент и кабинет мастера — так,
      // чтобы каждый бандл содержал только свой код: клиентский не
      // должен тащить админку, а админский — флоу записи.
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
        // Политика ПДн по постоянному адресу (@BotFather, кабинет).
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        // Консоль владельцев мини-аппа — свой бот, свой бандл (src/owner/).
        owner: resolve(import.meta.dirname, 'owner.html'),
      },
    },
  },
})
