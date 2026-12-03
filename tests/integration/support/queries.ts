import type { HomebuddiClient, Row } from "../../../src/lib/db/types";

/** All occurrences of a task, oldest first. Test helper that reads through the caller's client (RLS applies). */
export async function occurrencesOf(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"task_occurrences">[]> {
  const { data, error } = await client
    .from("task_occurrences")
    .select("*")
    .eq("task_id", taskId)
    .order("due_date", { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}

export async function dueDatesOf(
  client: HomebuddiClient,
  taskId: string,
): Promise<string[]> {
  return (await occurrencesOf(client, taskId)).map((o) => o.due_date);
}

/** The occurrence on a given date, including rescheduled and cancelled rows. Throws if there is none. */
export async function occurrenceOn(
  client: HomebuddiClient,
  taskId: string,
  dueDate: string,
): Promise<Row<"task_occurrences">> {
  const found = (await occurrencesOf(client, taskId)).filter(
    (o) => o.due_date === dueDate,
  );
  const first = found[0];
  if (!first) throw new Error(`no occurrence on ${dueDate}`);
  return first;
}

export async function schedulesOf(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"task_schedules">[]> {
  const { data, error } = await client
    .from("task_schedules")
    .select("*")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}
