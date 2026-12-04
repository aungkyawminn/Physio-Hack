import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './index.css';

if (typeof window === 'undefined' || !window.__PHYSIO_OAUTH_FALLBACK__) {
  const app = createApp(App);
  app.config.errorHandler = (err, instance, info) => {
    console.error('[Physio Hack] Runtime component error:', info, err);
    if (typeof window !== 'undefined' && typeof window.__physioShowFatalError === 'function') {
      const detail = err instanceof Error ? err.stack || err.message : String(err);
      window.__physioShowFatalError(`[${info}] ${detail}`);
    }
  };
  app.use(createPinia());
  try {
    app.mount('#app');
    if (typeof window !== 'undefined') {
      window.__PHYSIO_MOUNTED__ = true;
    }
  } catch (err) {
    console.error('[Physio Hack] Fatal mount error:', err);
    if (typeof window !== 'undefined' && typeof window.__physioShowFatalError === 'function') {
      window.__physioShowFatalError(err instanceof Error ? err.stack || err.message : String(err));
    }
  }
}
