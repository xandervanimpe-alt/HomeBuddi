"use client";

import { useActionState, useEffect, useRef } from "react";
import { createTaskAction, updateTaskAction } from "@/app/actions/tasks";
import { initialActionState } from "@/lib/action-state";
import type { FrequencyChoice } from "@/lib/frequency";
import { FrequencyFields } from "./frequency-fields";

export interface TaskFormValues {
  id: string;
  title: string;
  description: string | null;
  roomId: string | null;
  estimatedMinutes: number | null;
}

interface TaskFormProps {
  rooms: { id: string; name: string }[];
  /** Pre-selects the room when a task is added from a room page. */
  defaultRoomId?: string | null;
  /** Present when editing an existing task. */
  task?: TaskFormValues;
  frequency?: FrequencyChoice;
  hasSchedule?: boolean;
}

/** Create or edit a cleaning task. Mobile-first: one column, large inputs, one primary action. */
export function TaskForm({
  rooms,
  defaultRoomId = null,
  task,
  frequency,
  hasSchedule = false,
}: TaskFormProps) {
  const isEdit = task !== undefined;
  const [state, formAction, pending] = useActionState(
    isEdit ? updateTaskAction : createTaskAction,
    initialActionState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  // After a successful create, clear the form so the next task can be added straight away.
  useEffect(() => {
    if (!isEdit && state.saved) formRef.current?.reset();
  }, [state.saved, isEdit]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="stack"
      noValidate={false}
    >
      {isEdit ? <input type="hidden" name="taskId" value={task.id} /> : null}

      <div className="field">
        <label className="label" htmlFor={`title-${isEdit ? task.id : "new"}`}>
          Naam
        </label>
        <input
          id={`title-${isEdit ? task.id : "new"}`}
          className="input"
          name="title"
          required
          maxLength={200}
          defaultValue={task?.title ?? ""}
          placeholder="Bijvoorbeeld: stofzuigen"
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label className="label" htmlFor={`desc-${isEdit ? task.id : "new"}`}>
          Instructies <span className="muted">(optioneel)</span>
        </label>
        <textarea
          id={`desc-${isEdit ? task.id : "new"}`}
          className="input textarea"
          name="description"
          rows={3}
          maxLength={5000}
          defaultValue={task?.description ?? ""}
          placeholder="Hoe doe je deze taak?"
        />
      </div>

      <div className="form-grid">
        <div className="field">
          <label className="label" htmlFor={`room-${isEdit ? task.id : "new"}`}>
            Ruimte
          </label>
          <select
            id={`room-${isEdit ? task.id : "new"}`}
            className="input input-select"
            name="roomId"
            defaultValue={task?.roomId ?? defaultRoomId ?? ""}
          >
            <option value="">Geen ruimte</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label
            className="label"
            htmlFor={`minutes-${isEdit ? task.id : "new"}`}
          >
            Duur in minuten <span className="muted">(optioneel)</span>
          </label>
          <input
            id={`minutes-${isEdit ? task.id : "new"}`}
            className="input"
            name="estimatedMinutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            defaultValue={task?.estimatedMinutes ?? ""}
          />
        </div>
      </div>

      <FrequencyFields
        key={isEdit ? task.id : "new"}
        initial={frequency}
        allowNone={!isEdit || !hasSchedule}
      />

      {state.error ? (
        <p role="alert" className="form-message form-message-error">
          {state.error}
        </p>
      ) : null}
      {state.success && !pending ? (
        <p role="status" className="form-message form-message-success">
          {state.success}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={pending}
        >
          {pending
            ? "Opslaan…"
            : isEdit
              ? "Wijzigingen opslaan"
              : "Taak toevoegen"}
        </button>
      </div>
    </form>
  );
}
