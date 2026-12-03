import './security-config.ts';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/outfit/wght.css';
import '@fontsource-variable/figtree/wght.css';
import './styles/index.css';
import { ComposerApp } from './features/composer/ComposerApp.tsx';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';

const ConversationDemo = lazy(() => import('./app/ConversationDemo.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {import.meta.env.VITE_CONVERSATION_MODE === 'demo' ? (
        <Suspense
          fallback={<p role="status">Chargement de la démonstration…</p>}
        >
          <ConversationDemo />
        </Suspense>
      ) : (
        <ComposerApp />
      )}
    </ErrorBoundary>
  </StrictMode>,
);
