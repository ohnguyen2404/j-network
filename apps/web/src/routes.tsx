import type { RouteObject } from 'react-router';

import { Layout } from './layout/layout';
import { ErrorPage } from './pages/error-page';
import { HomePage } from './pages/home-page';
import { NotFoundPage } from './pages/not-found-page';

/** Every page and its address. The tests open the same list, without a real address bar. */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
