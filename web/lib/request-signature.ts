import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";

export function signMarketRead(
  path: string,
  ip: string | null,
  key: string | undefined,
  timestamp = Math.floor(Date.now() / 1000),
  nonce = randomBytes(16).toString("hex"),
): string {
  if (!ip || !isIP(ip) || !key || !/^[a-f0-9]{64}$/.test(key)) {
    throw new Error("Invalid server request configuration");
  }
  const mac = (message: string) => createHmac("sha256", key).update(message).digest("hex");
  const prefix = [timestamp, nonce, mac("visitor:" + ip)].join(".");
  return prefix + "." + mac(prefix + "\nGET\n" + path);
}
