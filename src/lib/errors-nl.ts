import { DomainError } from "./db/errors";
import { ZodError } from "zod";

/** Dutch, user-facing message for any error thrown by the service layer or validation. */
export function toDutchMessage(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Controleer de ingevulde gegevens.";
  }
  if (error instanceof DomainError) {
    switch (error.code) {
      case "UNAUTHENTICATED":
        return "Je sessie is verlopen. Log opnieuw in.";
      case "FORBIDDEN":
        return "Je hebt geen toestemming voor deze actie.";
      case "NOT_FOUND":
        return "Dit staat niet meer in het huishouden of bestaat niet meer.";
      case "CONFLICT":
        return "Dit bestaat al.";
      case "VALIDATION":
        return "Controleer de ingevulde gegevens.";
      case "INVALID_STATE":
        return "Deze actie kan op dit moment niet worden uitgevoerd.";
      default:
        return "Er ging iets mis. Probeer het opnieuw.";
    }
  }
  return "Er ging iets mis. Probeer het opnieuw.";
}
