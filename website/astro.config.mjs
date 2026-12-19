import { defineConfig } from 'astro/config';
export default defineConfig({
  site: process.env.SITE_URL || 'https://4fuu.github.io',
  base: process.env.BASE_PATH || '/nexu',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
