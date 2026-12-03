/** State returned by Server Actions used with useActionState. */
export interface ActionState {
  error?: string;
  success?: string;
  /** Lets the form reset its inputs after a successful save. */
  saved?: number;
}

export const initialActionState: ActionState = {};
