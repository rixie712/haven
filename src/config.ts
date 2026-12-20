// Public-mode configuration guard. Local tests and demos run
// without a public host and may use development defaults. The
// moment HAVEN_PUBLIC_HOST is set, or NODE_ENV is production, a
// real phone number can reach this server, so the memory salt and
// the relay secret must be long private values and both Twilio
// origin checks must be armed. The server refuses to start
// otherwise. Error messages name the missing variable only, never
// any value.

export const DEV_MEMORY_SALT = "haven-dev-salt-change-me";

export function publicConfigErrors(
  env: Record<string, string | undefined>
): string[] {
  const errors: string[] = [];
  const production = (env.NODE_ENV || "").toLowerCase() === "production";
  const publicHost = (env.HAVEN_PUBLIC_HOST || "").trim();
  const publicMode = production || !!publicHost;
  if (!publicMode) return errors;
  if (!publicHost) {
    errors.push("HAVEN_PUBLIC_HOST must be set in public/production mode");
  }
  const salt = (env.HAVEN_MEMORY_SALT || "").trim();
  if (salt.length < 32 || salt === DEV_MEMORY_SALT) {
    errors.push(
      "HAVEN_MEMORY_SALT must be a private value of at least 32 characters"
    );
  }
  if (!(env.TWILIO_AUTH_TOKEN || "").trim()) {
    errors.push("TWILIO_AUTH_TOKEN must be set in public/production mode");
  }
  if ((env.HAVEN_RELAY_SECRET || "").trim().length < 32) {
    errors.push(
      "HAVEN_RELAY_SECRET must be set and at least 32 characters"
    );
  }
  return errors;
}
