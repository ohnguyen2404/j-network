import { render } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { routes } from '../src/routes';

/** Opens the whole app at an address, as a person would, and returns that person's mouse and keys. */
export function renderApp(address = '/'): UserEvent {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [address] })} />);
  return userEvent.setup();
}
