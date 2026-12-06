import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useFarmAction } from "@/components/farm/Fields";

export default function CoopDoor() {
  const [key, setKey] = useState("");
  const [now,setNow] = useState(Date.now);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(clock);
  }, []);
  const action = useFarmAction();
  const doors = useQuery({
    queryKey: ["coop-doors"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("farm_coop_doors");
      if (error) throw error;
      return data ?? [];
    },
  });
  const mine = doors.data?.some((d) => d.mine);
  return (
    <section className="coop-door mt-5 border-t border-border pt-4 space-y-2 text-sm">
      <h3>Hönsluckan</h3>
      {doors.isError ? (
        <button onClick={() => void doors.refetch()}>
          Status kunde inte hämtas. Försök igen
        </button>
      ) : (
        doors.data?.map((door, i) => {
          const stale =
            door.observed_at &&
            now - Date.parse(door.observed_at) > 15 * 60000;
          const state =
            door.position === "closed"
              ? "Stängd"
              : door.position === "open"
              ? "Öppen"
              : "Okänt läge";
          return (
            <p key={i}>
              {door.mine ? "Din lucka" : "Delad lucka"} ·{" "}
              {door.observed_at
                ? (stale ? "Kontakt saknas. Senast: " : "") +
                  state +
                  " · " +
                  new Date(door.observed_at).toLocaleString("sv-SE")
                : "Väntar på första rapporten"}
            </p>
          );
        })
      )}
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) setKey("");
        }}
      >
        <summary className="min-h-11 cursor-pointer py-3 text-primary">Anslut en hönslucka</summary>
        <div className="space-y-2 pt-2">
          <p>
            Använd en styrenhet eller brygga som kan läsa luckans lägesgivare
            och skicka HTTPS POST. Rapportera vid ändring och minst var femte
            minut.
          </p>
          <code className="block break-all">
            {import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/report_coop_door
          </code>
          <p>
            Skicka Content-Type: application/json och följande publika
            apikey-header.
          </p>
          <code className="block break-all">
            apikey: {import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}
          </code>
          <pre className="whitespace-pre-wrap break-all">
            {JSON.stringify(
              {
                p_token: "DIN_ENHETSNYCKEL",
                p_position: "closed",
                p_observed_at: "TIDPUNKT_I_ISO_8601",
              },
              null,
              2
            )}
          </pre>
          <p>
            Använd open, closed eller unknown och mätningens faktiska tid med
            tidszon. Svaret true bekräftar rapporten.
          </p>
          <Button
            disabled={action.pending || !doors.isSuccess}
            onClick={() =>
              void action.perform(async () => {
                if (
                  mine &&
                  !window.confirm(
                    "Ersätt nyckeln? Den tidigare enheten kopplas bort."
                  )
                )
                  return "";
                const { data, error } = await supabase.rpc("pair_coop_door");
                if (error) throw error;
                setKey(data);
                await doors.refetch();
                return "Spara enhetsnyckeln i styrenheten.";
              })
            }
          >
            {mine ? "Byt enhetsnyckel" : "Skapa enhetsnyckel"}
          </Button>
          {key && (
            <code data-private-content className="block select-all break-all">
              {key}
            </code>
          )}
          {mine && (
            <Button
              variant="outline"
              disabled={action.pending}
              onClick={() =>
                void action.perform(async () => {
                  if (!window.confirm("Koppla bort luckan?")) return "";
                  const { error } = await supabase.rpc("disconnect_coop_door");
                  if (error) throw error;
                  setKey("");
                  await doors.refetch();
                  return "Luckan är bortkopplad.";
                })
              }
            >
              Koppla bort
            </Button>
          )}
          <p role="status">{action.message}</p>
        </div>
      </details>
    </section>
  );
}
