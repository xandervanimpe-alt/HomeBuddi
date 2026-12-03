import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompleteButton } from "@/components/tasks/complete-button";
import { TaskForm } from "@/components/tasks/task-form";
import { PageHeader } from "@/components/ui/page-header";
import { dayLabel } from "@/lib/format";
import { choiceFromSchedule, describeFrequency } from "@/lib/frequency";
import { requireSession } from "@/lib/session";
import {
  buildRoomTasks,
  type RoomTaskItem,
  type TaskStatus,
} from "@/lib/room-view";
import { listRooms } from "@/modules/rooms/service";
import {
  listActiveSchedules,
  listOccurrences,
} from "@/modules/scheduling/service";
import { todayIn } from "@/modules/scheduling/dates";
import { listTasks } from "@/modules/tasks/service";

export const metadata: Metadata = { title: "Ruimte" };

const statusBadge: Record<TaskStatus, { label: string; className: string }> = {
  overdue: { label: "Achterstallig", className: "badge badge-danger" },
  due: { label: "Te doen vandaag", className: "badge badge-warning" },
  done: { label: "Afgerond vandaag", className: "badge badge-brand" },
  planned: { label: "Gepland", className: "badge" },
};

function TaskCard({
  item,
  today,
  rooms,
  roomId,
}: {
  item: RoomTaskItem;
  today: string;
  rooms: { id: string; name: string }[];
  roomId: string;
}) {
  const { task, schedule, openOccurrence, nextDue, status } = item;
  const badge = statusBadge[status];
  const canComplete = openOccurrence !== null;
  const repeat = schedule
    ? describeFrequency({
        mode: schedule.mode,
        intervalCount: schedule.interval_count,
        intervalUnit: schedule.interval_unit,
      })
    : "Geen herhaling";
  const due = nextDue ? dayLabel(nextDue, today) : null;

  return (
    <li className="card task-card">
      <div className="task-card-main">
        <div className="task-title-row">
          <span className="task-title">{task.title}</span>
          <span className={badge.className}>{badge.label}</span>
        </div>
        <p className="task-meta muted">
          {repeat}
          {due ? ` · volgende: ${due}` : ""}
          {task.estimated_minutes ? ` · ${task.estimated_minutes} min` : ""}
        </p>
        {task.description ? (
          <details className="instructions">
            <summary>Instructies</summary>
            <p>{task.description}</p>
          </details>
        ) : null}
      </div>

      <div className="task-card-actions">
        {canComplete && openOccurrence ? (
          <CompleteButton occurrenceId={openOccurrence.id} title={task.title} />
        ) : null}
        <details className="edit">
          <summary className="btn btn-secondary">Bewerken</summary>
          <div className="edit-body">
            <TaskForm
              rooms={rooms}
              defaultRoomId={roomId}
              task={{
                id: task.id,
                title: task.title,
                description: task.description,
                roomId: task.room_id,
                estimatedMinutes: task.estimated_minutes,
              }}
              frequency={choiceFromSchedule(schedule)}
              hasSchedule={schedule !== null}
            />
          </div>
        </details>
      </div>
    </li>
  );
}

export default async function RuimtePage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  const { client, household } = await requireSession();
  const today = todayIn(household.timezone);

  const rooms = await listRooms(client, household.id);
  const room = rooms.find((r) => r.id === roomId);
  if (!room) notFound();

  const [tasks, schedules, scheduled, completedToday] = await Promise.all([
    listTasks(client, household.id, { roomId: room.id }),
    listActiveSchedules(client, household.id),
    listOccurrences(client, household.id, { status: "scheduled" }),
    listOccurrences(client, household.id, {
      status: "completed",
      from: today,
      to: today,
    }),
  ]);

  const items = buildRoomTasks({
    today,
    tasks,
    schedules,
    scheduled,
    completedToday,
  });
  const roomOptions = rooms.map((r) => ({ id: r.id, name: r.name }));

  return (
    <>
      <p className="back-link">
        <Link href="/ruimtes">← Alle ruimtes</Link>
      </p>
      <PageHeader
        eyebrow={room.floor_label ?? undefined}
        title={room.name}
        description={items.length === 1 ? "1 taak" : `${items.length} taken`}
      />

      {items.length === 0 ? (
        <p className="muted">
          Nog geen taken in deze ruimte. Voeg hieronder je eerste taak toe.
        </p>
      ) : (
        <ul className="task-cards">
          {items.map((item) => (
            <TaskCard
              key={item.task.id}
              item={item}
              today={today}
              rooms={roomOptions}
              roomId={room.id}
            />
          ))}
        </ul>
      )}

      <section
        className="card stack section-spacer"
        aria-labelledby="new-task-title"
      >
        <h2 id="new-task-title" className="card-title">
          Nieuwe taak in {room.name}
        </h2>
        <TaskForm rooms={roomOptions} defaultRoomId={room.id} />
      </section>
    </>
  );
}
