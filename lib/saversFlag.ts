/**
 * Saveful Savers UI is shown only with `NEXT_PUBLIC_SAVERS_ENABLED` on ("1"; "true" is accepted too, the env files use
 * both). svforb answers 404 on every Savers route while its own flag is off. Read at build time (NEXT_PUBLIC_*).
 */
export function isSaversEnabled(value: string | undefined) {
  return ["1", "true"].includes(String(value ?? "").trim().toLowerCase());
}

export const SAVERS_ENABLED = isSaversEnabled(process.env.NEXT_PUBLIC_SAVERS_ENABLED);
