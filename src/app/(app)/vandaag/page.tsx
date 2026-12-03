import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { TaskListItem } from "@/components/tasks/task-list-item";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { dayLabel, greeting, lateLabel, longDate } from "@/lib/format";
import { requireSession } from "@/lib/session";
import {
  buildTodayView,
  type TaskItem,
  type TodayView,
} from "@/lib/today-view";
import { listRooms } from "@/modules/rooms/service";
import { addDays, todayIn } from "@/modules/scheduling/dates";
import {
  listOccurrences,
  listOverdueOccurrences,
} from "@/modules/scheduling/service";
import { listTasks } from "@/modules/tasks/service";

export const metadata: Metadata = { title: "Vandaag" };

function percent(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

function ProgressBar({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} van ${total} afgerond`}
    >
      <div
        className="progress-bar"
        style={{ width: `${percent(done, total)}%` }}
      />
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="card stack" aria-labelledby={`section-${title}`}>
      <div className="section-head">
        <h2 id={`section-${title}`} className="card-title">
          {title}
        </h2>
        <span className="badge">{count}</span>
      </div>
      {children}
    </section>
  );
}

export default async function VandaagPage() {
  const { client, household } = await requireSession();
  const timezone = household.timezone;
  const now = new Date();
  const today = todayIn(timezone, now);

  const [overdue, occurrences, tasks, rooms] = await Promise.all([
    listOverdueOccurrences(client, household.id, { now }),
    listOccurrences(client, household.id, {
      from: addDays(today, -6),
      to: addDays(today, 7),
    }),
    listTasks(client, household.id),
    listRooms(client, household.id),
  ]);

  const view: TodayView = buildTodayView({
    today,
    occurrences,
    overdue,
    tasks,
    rooms,
  });
  const { todayProgress, weekProgress } = view;
  const remaining = todayProgress.total - todayProgress.done;
  const nothingPlanned =
    view.overdue.length === 0 &&
    view.today.length === 0 &&
    view.upcoming.length === 0;
  const roomOf = (item: TaskItem) => item.roomName ?? "Geen ruimte";

  return (
    <>
      <PageHeader
        eyebrow={longDate(now, timezone)}
        title={greeting(now, timezone)}
        description={`Overzicht van ${household.name}`}
      />

      <div className="grid-cards">
        <section className="card stack" aria-labelledby="progress-today">
          <p className="eyebrow" id="progress-today">
            Vandaag
          </p>
          {todayProgress.total === 0 ? (
            <p className="muted">Geen taken gepland voor vandaag.</p>
          ) : (
            <>
              <div className="progress-figures">
                <span className="figure">
                  {todayProgress.done}
                  <span className="muted"> / {todayProgress.total}</span>
                </span>
                <span className="muted">
                  {remaining === 0
                    ? "Alles afgerond"
                    : `Nog ${remaining} te doen`}
                </span>
              </div>
              <ProgressBar
                done={todayProgress.done}
                total={todayProgress.total}
                label="Voortgang vandaag"
              />
            </>
          )}
        </section>

        <section className="card stack" aria-labelledby="progress-week">
          <p className="eyebrow" id="progress-week">
            Afgelopen zeven dagen
          </p>
          {weekProgress.total === 0 ? (
            <p className="muted">Nog geen taken in deze periode.</p>
          ) : (
            <>
              <div className="progress-figures">
                <span className="figure">
                  {percent(weekProgress.done, weekProgress.total)}
                  <span className="muted">%</span>
                </span>
                <span className="muted">
                  {weekProgress.done} van {weekProgress.total} taken afgerond
                </span>
              </div>
              <ProgressBar
                done={weekProgress.done}
                total={weekProgress.total}
                label="Voortgang afgelopen zeven dagen"
              />
            </>
          )}
        </section>
      </div>

      {nothingPlanned ? (
        <EmptyState
          icon="today"
          title="Nog geen taken"
          description="Voeg een ruimte toe en maak daarna je eerste schoonmaaktaak aan."
          action={
            <Link className="btn btn-primary" href="/ruimtes">
              Naar ruimtes
            </Link>
          }
        />
      ) : null}

      {view.overdue.length > 0 ? (
        <Section title="Achterstallig" count={view.overdue.length}>
          <ul className="task-list">
            {view.overdue.map((item) => (
              <TaskListItem
                key={item.occurrenceId}
                item={item}
                meta={[dayLabel(item.dueDate, today), roomOf(item)]}
                lateLabel={lateLabel(item.dueDate, today)}
                canComplete
              />
            ))}
          </ul>
        </Section>
      ) : null}

      {view.today.length > 0 ? (
        <Section title="Te doen vandaag" count={view.today.length}>
          <ul className="task-list">
            {view.today.map((item) => (
              <TaskListItem
                key={item.occurrenceId}
                item={item}
                meta={[
                  roomOf(item),
                  ...(item.estimatedMinutes
                    ? [`${item.estimatedMinutes} min`]
                    : []),
                ]}
                canComplete
              />
            ))}
          </ul>
        </Section>
      ) : null}

      {view.upcoming.length > 0 ? (
        <Section title="Binnenkort" count={view.upcoming.length}>
          <ul className="task-list">
            {view.upcoming.map((item) => (
              <TaskListItem
                key={item.occurrenceId}
                item={item}
                meta={[dayLabel(item.dueDate, today), roomOf(item)]}
                canComplete={false}
              />
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
