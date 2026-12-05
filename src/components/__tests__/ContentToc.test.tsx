import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ContentToc from '../ContentToc';

function renderGuide(html: string) {
  return render(
    <MemoryRouter>
      <ContentToc target="#test-article" />
      <div id="test-article" dangerouslySetInnerHTML={{ __html: html }} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete HTMLElement.prototype.scrollIntoView;
});

describe('article contents navigation', () => {
  it('keeps existing section fragments and creates distinct focusable targets', async () => {
    const { container } = renderGuide('<h2 id="known-section">Hönshuset</h2><h3>Foder</h3><h3>Foder</h3>');
    await waitFor(() => expect(container.querySelectorAll('details a')).toHaveLength(3));

    const headings = [...container.querySelectorAll('#test-article h2, #test-article h3')];
    expect(headings.map(heading => heading.id)).toEqual(['known-section', 'foder', 'foder-2']);
    expect(headings.every(heading => heading.getAttribute('tabindex') === '-1')).toBe(true);
    expect(container.querySelector('details a')).toHaveAttribute('href', '#known-section');
    expect(headings[0]).toHaveStyle({ scrollMarginTop: '0' });
  });

  it('updates links when asynchronous content replaces the article', async () => {
    const { container } = renderGuide('<h2>Före</h2>');
    const article = container.querySelector('#test-article')!;
    await act(async () => { article.innerHTML = '<h2>Efter</h2><h3>Vatten</h3>'; });
    await waitFor(() => expect(container.querySelectorAll('details a')).toHaveLength(2));
    expect(container.querySelector('details a')).toHaveTextContent('Efter');
  });

  it('closes the mobile contents on selection and preserves modified-link actions', async () => {
    const { container } = renderGuide('<h2 id="section">Rubrik</h2>');
    await waitFor(() => expect(container.querySelector('details a')).not.toBeNull());
    const details = container.querySelector('details')!;
    const link = container.querySelector<HTMLAnchorElement>('details a')!;
    details.open = true;
    fireEvent.click(link, { ctrlKey: true });
    expect(details.open).toBe(true);
    fireEvent.click(link);
    expect(details.open).toBe(false);
  });

  it('resolves a direct section fragment after article rendering', async () => {
    window.history.replaceState(null, '', '/#section');
    const scrollIntoView = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    renderGuide('<h2 id="section">Rubrik</h2>');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' }));
  });
});
