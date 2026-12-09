/**
 * Google returns the address lowercased and with no guarantee that the dots are
 * kept the way the user typed them. For Gmail, `d.j@gmail.com` and
 * `dj@gmail.com` are the same mailbox, and so is anything after a `+`.
 * Without normalising, the allowlist could lock out the app's only owner.
 */
export function normalizeEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at === -1) return trimmed;

  let local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);

  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.split("+")[0].replaceAll(".", "");
    return `${local}@gmail.com`;
  }

  // On other domains dots DO distinguish accounts: only the + suffix is removed.
  return `${local.split("+")[0]}@${domain}`;
}

/**
 * The only front door. Denies by default: with no allowlist configured nobody
 * gets in, rather than opening the app to the world.
 */
export function isAllowedEmail(
  email: string | null | undefined,
  allowlist: string | null | undefined,
): boolean {
  if (!email || !allowlist) return false;

  const permitidos = allowlist
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .map(normalizeEmail);

  if (permitidos.length === 0) return false;

  return permitidos.includes(normalizeEmail(email));
}
