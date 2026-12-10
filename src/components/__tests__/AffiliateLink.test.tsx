import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import AffiliateLink from '@/components/AffiliateLink';
import { trackAffiliateClick } from '@/lib/affiliateTracking';

vi.mock('@/lib/affiliateTracking', () => ({ trackAffiliateClick: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

function renderLink(props = {}) {
  render(<AffiliateLink href="https://do.p-lindberg.se/t/t?a=1954027467" advertiser="p-lindberg" source="product_box" {...props}>Se produkten</AffiliateLink>);
  return screen.getByRole('link');
}

describe('affiliate link activation', () => {
  it('counts one normal click and no press/context-menu events', () => {
    const link = renderLink();
    fireEvent.mouseDown(link, { button: 0 });
    fireEvent.contextMenu(link);
    expect(trackAffiliateClick).not.toHaveBeenCalled();
    fireEvent.click(link, { button: 0, detail: 1 });
    expect(trackAffiliateClick).toHaveBeenCalledTimes(1);
  });

  it('counts keyboard/touch activation and middle click once each', () => {
    const link = renderLink();
    fireEvent.click(link, { button: 0, detail: 0 });
    fireEvent.mouseDown(link, { button: 1 });
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    expect(trackAffiliateClick).toHaveBeenCalledTimes(2);
  });

  it('honors canceled clicks and retains paid-link rel with caller attributes', () => {
    const link = renderLink({ rel: 'nofollow', onClick: (event: React.MouseEvent) => event.preventDefault() });
    fireEvent.click(link);
    expect(trackAffiliateClick).not.toHaveBeenCalled();
    expect(link.getAttribute('rel')?.split(' ')).toEqual(expect.arrayContaining(['nofollow', 'sponsored', 'noopener', 'noreferrer']));
  });
});
