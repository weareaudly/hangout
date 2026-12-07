import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {createRouter, RouterProvider} from '@tanstack/react-router';
import {Component, type ErrorInfo, type ReactNode} from 'react';

import {routeTree} from './routes';
import {errorMessage} from './api';

/**
 * The portal: rendered ONLY in the browser (`client:only="react"`) by
 * `src/pages/portal/[...path].astro`, which answers every `/portal/*` URL, so
 * deep links and reloads work. Move it by changing `basepath` and that page's
 * folder together — never under a path the community app owns.
 */
const queryClient = new QueryClient({defaultOptions: {queries: {retry: 1}}});

class PortalErrorBoundary extends Component<{children: ReactNode}, {error: Error | null}> {
  state = {error: null as Error | null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('portal render error', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="portal-crash">
          <p className="portal-eyebrow">Dashboard</p>
          <h1>We could not load this screen.</h1>
          <p>{errorMessage(this.state.error, 'Please refresh and try again.')}</p>
          <button type="button" onClick={() => window.location.reload()}>Refresh dashboard</button>
        </main>
      );
    }
    return this.props.children;
  }
}

const router = createRouter({routeTree, basepath: '/portal'});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

export default function PortalApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <PortalErrorBoundary>
        <RouterProvider router={router} />
      </PortalErrorBoundary>
    </QueryClientProvider>
  );
}
