import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Link, MemoryRouter, Outlet, Route, Routes, StaticRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

describe('router migration', () => {
  it('renders public navigation and the requested route in static HTML', () => {
    const html = renderToStaticMarkup(
      <StaticRouter location="/verktyg/aggkalkylator">
        <Routes>
          <Route path="/verktyg/aggkalkylator" element={<main><Link to="/priser">Priser</Link></main>} />
        </Routes>
      </StaticRouter>,
    );
    expect(html).toContain('<main>');
    expect(html).toContain('href="/priser"');
    expect(html).toContain('Priser');
  });

  it('preserves deep-link query/hash and resolves relative links in nested routes', async () => {
    function Details() {
      const { search, hash } = useLocation();
      const navigate = useNavigate();
      return <><p>{search + hash}</p><Link to="../historik">Historik</Link><button onClick={() => navigate(-1)}>Tillbaka</button></>;
    }
    render(
      <MemoryRouter initialEntries={['/app/hons/42?from=push#aggen']}>
        <Routes>
          <Route path="/app/hons" element={<Outlet />}>
            <Route path=":id" element={<Details />} />
            <Route path="historik" element={<><p>Ägghistorik</p><Details /></>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('?from=push#aggen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Historik' }));
    expect(await screen.findByText('Ägghistorik')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(await screen.findByText('?from=push#aggen')).toBeInTheDocument();
  });
});
