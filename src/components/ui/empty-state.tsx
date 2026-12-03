import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Shown when a list has nothing in it yet. Also used for the placeholder pages in this stage. */
export function EmptyState({
  icon = "sparkle",
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="card empty-state">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h2 className="card-title">{title}</h2>
      {description ? (
        <p className="muted" style={{ maxWidth: 420 }}>
          {description}
        </p>
      ) : null}
      {action}
    </div>
  );
}
