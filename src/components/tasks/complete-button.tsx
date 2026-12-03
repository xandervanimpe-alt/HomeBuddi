"use client";

import { useState, useTransition } from "react";
import { completeTaskAction } from "@/app/actions/tasks";
import { Icon } from "@/components/ui/icons";

interface CompleteButtonProps {
  occurrenceId: string;
  title: string;
  disabled?: boolean;
}

/** Round check button for one occurrence. One tap completes the task. */
export function CompleteButton({
  occurrenceId,
  title,
  disabled,
}: CompleteButtonProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="complete-wrap">
      <button
        type="button"
        className="check-button"
        aria-label={`Markeer "${title}" als afgerond`}
        disabled={disabled || pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await completeTaskAction(occurrenceId);
            if (result.error) setError(result.error);
          });
        }}
      >
        <Icon name="check" size={20} />
      </button>
      {error ? (
        <p role="alert" className="form-message form-message-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
