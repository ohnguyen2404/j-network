import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';

import { App } from './app';
import { routes } from './routes';

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no element with the ID "root"');
}

createRoot(root).render(
  <StrictMode>
    <App router={createBrowserRouter(routes)} />
  </StrictMode>,
);
