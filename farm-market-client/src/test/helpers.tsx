import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import App from '../App';

export const people = {
  farmer: { _id: 'f1', name: 'Asha', email: 'asha@example.com', role: 'farmer' },
  buyer: { _id: 'b1', name: 'Ravi', email: 'ravi@example.com', role: 'buyer' },
  representative: { _id: 'r1', name: 'Meera', email: 'meera@example.com', role: 'representative' },
};

export function logInAs(role: keyof typeof people) {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('user', JSON.stringify(people[role]));
}

/** Opens the whole app at a URL, so tests go through the real routes. */
export const openApp = (path: string) =>
  render(
    <AuthProvider>
      <RouterProvider router={createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })} />
    </AuthProvider>,
  );
