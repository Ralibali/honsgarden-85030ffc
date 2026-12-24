import { describe, expect, it } from "vitest";
import { agdaEggWeeks } from "../../supabase/functions/_shared/agdaEggWeeks";

const today = "2026-12-18";
const week = (offset: number, count: number) =>
  Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(17 - offset - i).padStart(2, "0")}`, count,
  }));
const previous = week(7, 5);
const recent = week(0, 5);

describe("Agdas underlag för veckojämförelser", () => {
  it("kräver två hela perioder i alla 128 möjliga loggmönster för den senaste veckan", () => {
    for (let mask = 0; mask < 128; mask++) {
      const rows = recent.filter((_, i) => mask & (1 << i));
      const result = agdaEggWeeks([...previous, ...rows], today);
      expect(result.notice).toBeNull();
      expect(result.comparable).toBe(mask === 127);
      expect(result.delta).toBe(mask === 127 ? 0 : null);
      if (mask !== 127) expect(result.summary).not.toContain("%");
    }
  });

  it("visar luckorna utan att kalla 20 mot 35 för ett tapp", () => {
    const { summary } = agdaEggWeeks([...recent.slice(0, 4), ...previous], today);
    expect(summary).toContain("4/7");
    expect(summary).toContain("7/7");
    expect(summary).toContain("20 ägg");
    expect(summary).not.toMatch(/35|43|minskat/);
  });

  it("skiljer en helt tom vecka från sju rapporterade nollor", () => {
    const { summary, delta, notice } = agdaEggWeeks(previous, today);
    expect(summary).toContain("Uppgift om antal ägg saknas");
    expect(summary).not.toContain("0 ägg");
    expect(delta).toBeNull();
    expect(notice).toBeNull();
  });

  it("avstår även när det saknas en dag veckan före", () => {
    const result = agdaEggWeeks([...week(0, 1), ...previous.slice(1)], today);
    expect(result).toMatchObject({ comparable: false, delta: null, notice: null });
  });

  it("räknar registrerade nollor och markerar ett faktiskt tapp i registreringar", () => {
    const result = agdaEggWeeks([...week(0, 0), ...previous], today);
    expect(result).toMatchObject({ comparable: true, delta: -100 });
    expect(result.notice).toContain("registrerade ägg");
  });

  it("behåller gränsen vid mer än 40 procent", () => {
    const equal = agdaEggWeeks([...week(0, 3), ...previous], today);
    expect(equal).toMatchObject({ delta: -40, notice: null });
    const drop = agdaEggWeeks([...week(0, 2), ...previous], today);
    expect(drop.delta).toBe(-60);
    expect(drop.notice).toBeTruthy();
  });

  it("delar inte med noll", () => {
    const result = agdaEggWeeks([...recent, ...week(7, 0)], today);
    expect(result).toMatchObject({ comparable: true, delta: null, notice: null });
    expect(result.summary).not.toContain("%");
  });

  it("summerar flera hönor per dag men räknar bara unika datum", () => {
    const rows = [...previous, ...recent.slice(1), { ...recent[1], count: 2 }];
    const result = agdaEggWeeks(rows, today);
    expect(result.recent).toEqual({ days: 6, eggs: 32 });
    expect(result.comparable).toBe(false);
  });

  it("räknar varken pågående dag, framtida datum eller för gamla registreringar", () => {
    const extra = [today, "2026-12-19", "2026-12-03"].map(date => ({ date, count: 500 }));
    expect(agdaEggWeeks([...recent, ...previous, ...extra], today).delta).toBe(0);
  });

  it.each([null, -1, NaN, 0.5])("avstår om ett värde är ogiltigt (%s)", count => {
    const rows = [...previous, ...recent, { date: recent[0].date, count }];
    expect(agdaEggWeeks(rows, today)).toMatchObject({ comparable: false, delta: null, notice: null });
  });

  it("använder kalenderdagar över byte av sommartid", () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({
      date: `2026-03-${17 + i}`, count: 3,
    }));
    expect(agdaEggWeeks(rows, "2026-03-31")).toMatchObject({ comparable: true, delta: 0 });
  });
});
