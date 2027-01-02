import type { RouteObject } from 'react-router';

import { GuestsOnly } from './account/guests-only';
import { Layout } from './layout/layout';
import { ErrorPage } from './pages/error-page';
import { HomePage } from './pages/home-page';
import { LoginPage } from './pages/login-page';
import { NotFoundPage } from './pages/not-found-page';
import { SignUpPage } from './pages/sign-up-page';

/** Every page and its address. The tests open the same list, without a real address bar. */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      {
        element: <GuestsOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'sign-up', element: <SignUpPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
