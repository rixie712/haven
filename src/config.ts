// Public-mode configuration guard. Local tests and demos run
// without a public host and may use development defaults. The
// moment HAVEN_PUBLIC_HOST is set, a real phone number can reach
// this server, so the memory salt must be a real secret and both
// Twilio origin checks must be armed. The server refuses to start
// otherwise. Error messages name the missing variable only, never
// any value.

export const DEV_MEMORY_SALT = "haven-dev-salt-change-me";

export function publicConfigErrors(
  env: Record<string, string | undefined>
): string[] {
  const publicHost = (env.HAVEN_PUBLIC_HOST || "").trim();
  if (!publicHost) return [];
  const errors: string[] = [];
  const salt = (env.HAVEN_MEMORY_SALT || "").trim();
  if (!salt || salt === DEV_MEMORY_SALT) {
    errors.push(
      "HAVEN_MEMORY_SALT must be set to a private value before a public host is opened"
    );
  }
  if (!(env.TWILIO_AUTH_TOKEN || "").trim()) {
    errors.push(
      "TWILIO_AUTH_TOKEN must be set before a public host is opened"
    );
  }
  if (!(env.HAVEN_RELAY_SECRET || "").trim()) {
    errors.push(
      "HAVEN_RELAY_SECRET must be set before a public host is opened"
    );
  }
  return errors;
}
