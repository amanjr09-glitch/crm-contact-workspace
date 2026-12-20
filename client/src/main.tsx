import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.tsx';
// The Geist typeface, bundled with the app instead of loaded from another site.
import '@fontsource-variable/geist';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for 30 seconds, so moving between screens does not refetch.
      staleTime: 30_000,
      // A request that never reached the server is tried once more, half a second later.
      // Errors the server answered with (a 404, a 500) are shown straight away.
      retry: (failureCount, error) =>
        failureCount < 1 && !('status' in error && Number(error.status) >= 400),
      retryDelay: 500,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
