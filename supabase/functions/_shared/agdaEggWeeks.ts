import { normalizeWeekData } from "./weeklyData.ts";

type EggRow = { date: string; count: number | null };

// today is the local calendar date in Stockholm. Do arithmetic on date keys
// only, so the two groups contain exactly seven days even across DST.
export function agdaEggWeeks(rows: readonly EggRow[], today: string) {
  const end = Date.parse(today + "T00:00:00Z");
  const dates = Array.from({ length: 14 }, (_, i) =>
    new Date(end - (i + 1) * 86_400_000).toISOString().slice(0, 10)
  );
  const window = new Set(dates);
  const totals = new Map<string, number>();
  const invalid = new Set<string>();
  for (const { date, count } of rows) {
    if (!window.has(date)) continue;
    if (count === null || !Number.isSafeInteger(count) || count < 0) {
      invalid.add(date);
      continue;
    }
    totals.set(date, (totals.get(date) ?? 0) + count);
  }

  function summarize(keys: string[]) {
    const logged = keys.filter(key => totals.has(key) && !invalid.has(key));
    return {
      days: logged.length,
      eggs: logged.reduce((sum, key) => sum + (totals.get(key) ?? 0), 0),
    };
  }
  const recent = summarize(dates.slice(0, 7));
  const previous = summarize(dates.slice(7));
  const { comparable } = normalizeWeekData({
    reportingBasis: "same_weekdays",
    coverage: { expectedDays: 7, recordedDays: recent.days, previousRecordedDays: previous.days },
  });

  // One decision for both the ordinary prompt and the proactive notice.
  const delta = comparable && previous.eggs > 0
    ? Math.round((recent.eggs - previous.eggs) * 100 / previous.eggs)
    : null;
  const drop = comparable && previous.eggs > 0 && recent.eggs < previous.eggs * 0.6;
  const coverage = `Registrerade dagar under de senaste sju avslutade dygnen ${recent.days}/7, veckan före ${previous.days}/7.`;
  const logged = recent.days > 0
    ? `På de redovisade dagarna i den senaste perioden registrerades ${recent.eggs} ägg.`
    : "Uppgift om antal ägg saknas för den senaste perioden.";
  const summary = comparable
    ? `${coverage} Registrerade ägg ${recent.eggs} mot ${previous.eggs} veckan före.` +
      (delta === null ? " Ange ingen procentsats när utgångsvärdet är noll." : ` Förändring ${delta > 0 ? "+" : ""}${delta} %.`)
    : `${coverage} ${logged} Saknade uppgifter är okända. Ange ingen trend eller procent. Vid frågor om förändring, be om de saknade registreringarna.`;
  const notice = drop
    ? "📉 Antalet registrerade ägg har minskat med mer än 40 %. Fråga om alla ägg har registrerats innan du tolkar förändringen."
    : null;
  // Only suggest gaps after the farm started logging. Never ask for a
  // second entry on a date with invalid or explicitly zero-count data.
  const firstLogged = dates.slice().reverse().find(key => totals.has(key) && !invalid.has(key));
  const missingDate = firstLogged
    ? dates.find(key => key > firstLogged && !totals.has(key) && !invalid.has(key))
    : undefined;
  return { recent, previous, comparable, delta, summary, notice, missingDate };
}
