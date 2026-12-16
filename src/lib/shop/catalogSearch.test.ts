import {describe, expect, it} from 'vitest';
import {searchShopProducts} from './search';

const base = {featured: false, description: '', category: 'Vatten', sort_order: 0};
const catalog = [
  {...base, name: 'Vattenautomat', variant: 'Grön botten', sku: 'HG40', price_ore: 9900},
  {...base, name: 'Reservdel till HG40', variant: 'Blå', sku: 'HG12', price_ore: 4900},
];

describe('Sökning i butiken', () => {
  it('visar exakt artikelnummer före omnämnanden', () => {
    expect(searchShopProducts([...catalog].reverse(), 'hg40')[0].sku).toBe('HG40');
  });
  it('kombinerar variant, produktnamn och kategori', () => {
    expect(searchShopProducts(catalog, 'gron automat', 'Vatten')).toEqual([catalog[0]]);
    expect(searchShopProducts(catalog, 'gron', 'Foder')).toEqual([]);
  });
  it('respekterar prisordningen utan att ändra ursprungslistan', () => {
    expect(searchShopProducts(catalog, '', 'all', 'price_asc')[0].sku).toBe('HG12');
    expect(catalog[0].sku).toBe('HG40');
  });
});
