import {
  byEgg,
  listObservations,
  observationKey,
} from "@/components/hatching/journal";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Field, controlClass, useFarmAction } from "@/components/farm/Fields";
import { api } from "@/lib/api";
import { todayInTz } from "@/lib/datetime";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export default function HatchOutcome({
  batch,
}: {
  batch: {
    id: string;
    user_id: string;
    start_date: string;
    egg_count: number;
    species?: string;
    breeding_pair_id?: string | null;
  };
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState("");
  const [day, setDay] = useState(todayInTz("Europe/Stockholm"));
  const [addBirds, setAddBirds] = useState(true);
  const [flock, setFlock] = useState("");
  const [mother, setMother] = useState("");
  const [father, setFather] = useState("");
  const action = useFarmAction();
  const qc = useQueryClient();
  const hens = useQuery({
    queryKey: ["hens"],
    queryFn: api.getHens,
    enabled: open,
  });
  const flocks = useQuery({
    queryKey: ["flocks"],
    queryFn: api.getFlocks,
    enabled: open,
  });
  const observations = useQuery({
    queryKey: observationKey(batch.id),
    queryFn: () => listObservations(batch.id),
    enabled: open,
    retry: 1,
  });
  const pair = useQuery({
    queryKey: [
      "breeding_pairs",
      "hatch-outcome",
      batch.user_id,
      batch.breeding_pair_id,
    ],
    enabled: open && !!batch.breeding_pair_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("breeding_pairs")
        .select("name,hen_ids,rooster_id")
        .eq("user_id", batch.user_id)
        .eq("id", batch.breeding_pair_id!)
        .single();
      if (error) throw error;
      return data;
    },
    retry: 1,
  });
  const latest = Array.from(
    byEgg(observations.data ?? []).values(),
    (rows) => rows[0]
  );
  const marked = latest.filter((row) => row.status === "hatched").length;
  const removed = latest.filter((row) => row.status === "removed").length;
  const maximum = Math.min(1000, batch.egg_count - removed);
  const invalid =
    count !== "" &&
    (!Number.isInteger(Number(count)) ||
      Number(count) < marked ||
      Number(count) > maximum);
  const profiles = addBirds && Number(count) > 0;
  const eligible = (type: string) =>
    (hens.data ?? []).filter(
      (h) =>
        h.user_id === batch.user_id &&
        h.hen_type === type &&
        (h.species ?? "chicken") === (batch.species ?? "chicken") &&
        (!h.birth_date || h.birth_date < batch.start_date) &&
        (!batch.breeding_pair_id ||
          (type === "hen"
            ? pair.data?.hen_ids.includes(h.id)
            : pair.data?.rooster_id === h.id))
    );
  const mothers = eligible("hen");
  const fathers = eligible("rooster");
  const suggestedMother =
    pair.data?.hen_ids.length === 1 ? mothers[0] : undefined;
  const suggestedFather = pair.data ? fathers[0] : undefined;
  const staleParents =
    profiles &&
    ((!!mother && !mothers.some((h) => h.id === mother)) ||
      (!!father && !fathers.some((h) => h.id === father)));
  if (!open)
    return (
      <Button variant="outline" className="mt-4" onClick={() => setOpen(true)}>
        Registrera kläckresultat
      </Button>
    );
  return (
    <form
      className="mt-4 grid gap-3 rounded-xl bg-muted/40 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void action.perform(async () => {
          if (invalid || count === "") {
            throw new Error("Kontrollera antalet kläckta.");
          }
          if (staleParents) throw new Error("Välj föräldrar igen.");
          const { error } = await supabase.rpc("confirm_hatch_outcome", {
            p_id: batch.id,
            p_count: Number(count),
            p_day: day,
            p_flock: flock || null,
            p_mother: profiles ? mother || null : null,
            p_father: profiles ? father || null : null,
            p_add_birds: profiles,
          });
          if (error) {
            if (error.code === "P4002") void observations.refetch();
            if (error.code === "P4001") {
              toast({
                title: "Ett annat resultat har redan sparats",
                description:
                  "Dina ändringar sparades inte. Kullen hämtas på nytt.",
              });
              void qc.invalidateQueries({ queryKey: ["hatchings"] });
            }
            throw error;
          }
          await qc.invalidateQueries();
          return "Resultatet är sparat.";
        });
      }}
    >
      {marked > 0 && (
        <Button
          type="button"
          className="whitespace-normal h-auto"
          variant="outline"
          onClick={() => setCount(String(marked))}
        >
          Använd {marked} {marked === 1 ? "kläckt ägg" : "kläckta ägg"} från
          äggkartan
        </Button>
      )}
      {observations.isError && (
        <p role="alert">Äggkartan kunde inte läsas. Ange antalet manuellt.</p>
      )}
      <Field title="Antal kläckta">
        <input
          className={controlClass}
          type="number"
          min={marked}
          max={maximum}
          aria-invalid={invalid}
          required
          value={count}
          onChange={(e) => setCount(e.target.value)}
        />
      </Field>
      {invalid && (
        <p role="alert" className="text-sm text-destructive">
          {marked === maximum
            ? "Ange " + marked
            : "Ange mellan " + marked + " och " + maximum}{" "}
          {maximum === 1 ? "kläckt ägg" : "kläckta ägg"}. Äggkartan visar{" "}
          {marked} {marked === 1 ? "kläckt" : "kläckta"} och {removed}{" "}
          {removed === 1 ? "borttaget" : "borttagna"}.
        </p>
      )}
      <Field title="Resultatdatum">
        <input
          className={controlClass}
          type="date"
          min={batch.start_date}
          max={todayInTz("Europe/Stockholm")}
          required
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </Field>
      {day && latest.some((row) => row.observed_on > day) && (
        <p className="text-sm text-muted-foreground" role="status">
          Det finns observationer efter resultatdatumet. Kontrollera datumet
          innan du sparar.
        </p>
      )}
      <Field title="Flock">
        <select
          className={controlClass}
          value={flock}
          onChange={(e) => setFlock(e.target.value)}
        >
          <option value="">Utan flock</option>
          {flocks.data
            ?.filter((f) => f.user_id === batch.user_id)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
        </select>
      </Field>
      <label>
        <input
          type="checkbox"
          checked={addBirds}
          onChange={(e) => setAddBirds(e.target.checked)}
        />{" "}
        Skapa en profil per kläckt fågel
      </label>
      {profiles && pair.data && (
        <div className="grid gap-1 text-sm">
          <strong className="break-words">{pair.data.name}</strong>
          {pair.data.hen_ids.length > 1 && (
            <p>Flera honor ingår. Välj okänd moder om du är osäker.</p>
          )}
          {(suggestedMother || suggestedFather) && (
            <Button
              type="button"
              className="whitespace-normal h-auto"
              variant="outline"
              onClick={() => {
                if (suggestedMother) setMother(suggestedMother.id);
                if (suggestedFather) setFather(suggestedFather.id);
              }}
            >
              {suggestedMother && suggestedFather
                ? "Använd båda föräldrarna"
                : suggestedFather
                ? "Använd fadern"
                : "Använd modern"}{" "}
              från avelsparet
            </Button>
          )}
        </div>
      )}
      {profiles && (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              label: "Moder",
              value: mother,
              set: setMother,
              type: "hen",
              options: mothers,
            },
            {
              label: "Fader",
              value: father,
              set: setFather,
              type: "rooster",
              options: fathers,
            },
          ].map((field) => (
            <Field title={field.label} key={field.type}>
              <select
                className={controlClass}
                value={field.value}
                onChange={(e) => field.set(e.target.value)}
              >
                <option value="">Okänd</option>
                {field.options.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
      )}
      {staleParents && (
        <div role="alert">
          Föräldrarna har ändrats. Välj igen eller ange okänd.
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setMother("");
              setFather("");
            }}
          >
            Rensa föräldrar
          </Button>
        </div>
      )}
      {(hens.isError || flocks.isError || (profiles && pair.isError)) && (
        <p role="alert">
          Alla val kunde inte hämtas. Kontrollera flock och föräldrar innan du
          sparar.
        </p>
      )}
      {!invalid && (
        <p className="text-sm text-muted-foreground">
          När du sparar avslutas ruvningen och äggkartan låses. Resultatet går
          att ändra efteråt.{" "}
          {addBirds && Number(count) > 0
            ? "Antal nya profiler som skapas: " + count + "."
            : "Inga nya profiler skapas."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={action.pending || !count || invalid || staleParents}>
          Spara kläckresultat
        </Button>
        <Button
          type="button"
          disabled={action.pending}
          variant="ghost"
          onClick={() => setOpen(false)}
        >
          Stäng
        </Button>
      </div>
      <p role="status">{action.message}</p>
    </form>
  );
}
