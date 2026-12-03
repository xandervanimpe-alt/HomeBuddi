import type { Metadata } from "next";
import Link from "next/link";
import { RoomForm } from "@/components/rooms/room-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { buildRoomSummaries } from "@/lib/room-view";
import { requireSession } from "@/lib/session";
import { listRooms } from "@/modules/rooms/service";
import { todayIn } from "@/modules/scheduling/dates";
import { listOccurrences } from "@/modules/scheduling/service";
import { listTasks } from "@/modules/tasks/service";

export const metadata: Metadata = { title: "Ruimtes" };

export default async function RuimtesPage() {
  const { client, household } = await requireSession();
  const today = todayIn(household.timezone);

  const [rooms, tasks, openOccurrences] = await Promise.all([
    listRooms(client, household.id),
    listTasks(client, household.id),
    // Everything that is scheduled and due today or earlier: the open work per room.
    listOccurrences(client, household.id, { status: "scheduled", to: today }),
  ]);

  const summaries = buildRoomSummaries(rooms, tasks, openOccurrences);

  return (
    <>
      <PageHeader
        title="Ruimtes"
        description="Verdeel je huis in ruimtes en koppel taken aan elke ruimte."
      />

      {summaries.length === 0 ? (
        <EmptyState
          icon="rooms"
          title="Nog geen ruimtes"
          description="Maak je eerste ruimte aan, bijvoorbeeld de keuken of de badkamer."
        />
      ) : (
        <ul className="room-grid">
          {summaries.map(({ room, taskCount, openCount }) => (
            <li key={room.id}>
              <Link href={`/ruimtes/${room.id}`} className="card room-card">
                <div className="room-card-head">
                  <span className="card-title">{room.name}</span>
                  {room.floor_label ? (
                    <span className="muted">{room.floor_label}</span>
                  ) : null}
                </div>
                <div className="room-card-foot">
                  <span className="muted">
                    {taskCount === 1 ? "1 taak" : `${taskCount} taken`}
                  </span>
                  {openCount === 0 ? (
                    <span className="badge badge-brand">Alles afgerond</span>
                  ) : (
                    <span className="badge badge-warning">
                      {openCount} open
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="section-spacer">
        <RoomForm />
      </div>
    </>
  );
}
