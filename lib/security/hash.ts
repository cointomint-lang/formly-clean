import { createHash } from "crypto";

// We store a hash of the consumer's IP (for abuse detection / rate-limit
// auditing) rather than the raw address, so a leads-table breach doesn't
// also leak a precise-location signal tied to real people seeking care.
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
