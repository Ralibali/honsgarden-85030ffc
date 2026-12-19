import { describe, expect, it } from 'vitest';
import { checkKinship, type PedigreeBird } from './kinship';

const bird = (id: string, mother_id?: string, father_id?: string): PedigreeBird =>
  ({ id, name: id, mother_id, father_id });

describe('provparning', () => {
  it('varnar vid förälder och avkomma oavsett riktning', () => {
    expect(checkKinship([bird('R'), bird('H', 'M', 'R')], 'R', 'H').title).toBe('Förälder och avkomma');
    expect(checkKinship([bird('R', 'H'), bird('H')], 'R', 'H').title).toBe('Förälder och avkomma');
  });

  it('skiljer två kända gemensamma föräldrar från en', () => {
    expect(checkKinship([bird('R', 'M', 'F'), bird('H', 'M', 'F')], 'R', 'H').title).toBe('Helsyskon');
    expect(checkKinship([bird('R', 'M', 'F'), bird('H', 'M')], 'R', 'H')).toMatchObject({
      kind: 'related', title: 'En gemensam förälder', incomplete: true,
    });
  });

  it('hittar även en gemensam ana längre bak och visar inte längre led än beställt', () => {
    const birds = [bird('R', 'M1', 'F1'), bird('H', 'M2', 'F2'), bird('M1', 'Anita'), bird('F2', 'Anita'), bird('Anita')];
    expect(checkKinship(birds, 'R', 'H', 1).kind).toBe('unmatched');
    expect(checkKinship(birds, 'R', 'H', 2)).toMatchObject({ kind: 'related', detail: expect.stringContaining('Anita') });
  });

  it('utgår från id och gör inga säkra påståenden vid ofullständigt underlag', () => {
    const birds = [{ ...bird('R'), name: 'Samma' }, { ...bird('H'), name: 'Samma' }];
    expect(checkKinship(birds, 'R', 'H').kind).toBe('unknown');
    expect(checkKinship(birds, 'R', 'saknas').kind).toBe('unknown');
    expect(checkKinship([bird('R', 'A', 'B'), bird('H', 'C', 'D')], 'R', 'H', 2).kind).toBe('unknown');
  });

  it('stoppar orimliga, cirkulära eller motstridiga släktträd', () => {
    expect(checkKinship([bird('R')], 'R', 'R').kind).toBe('invalid');
    expect(checkKinship([bird('R', 'M'), bird('M', undefined, 'R'), bird('H')], 'R', 'H').kind).toBe('invalid');
    expect(checkKinship([bird('R', 'M'), bird('R', 'M2'), bird('H')], 'R', 'H').kind).toBe('invalid');
    expect(checkKinship([bird('R', 'M'), bird('H', 'A', 'M')], 'R', 'H').kind).toBe('invalid');
    expect(checkKinship([bird('R'), bird('H')], 'R', 'H', Infinity).kind).toBe('invalid');
  });

  it('slår ihop kompletterande uppgifter utan att ändra ursprungsrader', () => {
    const first = bird('R');
    const result = checkKinship([first, bird('R', 'M'), bird('H', 'M')], 'R', 'H', 2);
    expect(result.kind).toBe('related');
    expect(first.mother_id).toBeUndefined();
  });
});
