import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { z } from "zod";
import { Atom, CaseInput, Invalid, classes, statuses } from "./types";
import type { State } from "./store";

// Browser mode has no access to the server-side case store. Bind each envelope
// to a browser cookie. Treat restored data as untrusted even after decryption.
const key = (owner: string) =>
  createHash("sha256")
    .update("contra-v1:" + owner)
    .digest();
const str = z.string(),
  bounded = z.array(str).max(3000);
const claim = Atom.extend({
  id: str,
  documentId: str,
  caseId: str,
  key: str,
  entity: str,
  normalizedValue: z.union([str, z.number(), z.boolean()]),
  sourceLocation: z
    .object({ characterStart: z.number(), characterEnd: z.number() })
    .passthrough(),
}).passthrough();
const schema = z
  .object({
    cases: z
      .array(
        CaseInput.extend({
          id: z.uuid(),
          aliases: z.record(str, str),
          tolerance: z.number().min(0).max(50),
          activity: z.array(z.object({ message: str }).passthrough()),
          docs: z
            .array(
              z
                .object({
                  id: z.uuid(),
                  name: str,
                  text: str.max(100000),
                  status: str,
                  claims: z.array(claim).max(600),
                  segments: z
                    .array(
                      z.object({ text: str, start: z.number() }).passthrough(),
                    )
                    .max(2000),
                })
                .passthrough(),
            )
            .max(40),
          findings: z
            .array(
              z
                .object({
                  id: str,
                  result: z.enum(classes),
                  status: z.enum(statuses),
                  claims: bounded,
                  history: z.array(
                    z
                      .object({ action: str, status: z.enum(statuses) })
                      .passthrough(),
                  ),
                })
                .passthrough(),
            )
            .max(3000),
        }).passthrough(),
      )
      .max(30),
  })
  .passthrough();
const max = 3100000;
export function seal(owner: string, s: State) {
  const raw = Buffer.from(JSON.stringify(s));
  if (raw.length > max)
    throw new Invalid(
      "Browser storage limit reached. Export an older case and remove it before adding more.",
      413,
    );
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(owner), iv);
  const body = Buffer.concat([cipher.update(gzipSync(raw)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
export function restore(owner: string, s: unknown): State {
  if (s === undefined) return { cases: [] };
  try {
    const buf = Buffer.from(str.max(4200000).parse(s), "base64url");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(owner),
      buf.subarray(0, 12),
    );
    decipher.setAuthTag(buf.subarray(12, 28));
    const raw = gunzipSync(
      Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]),
      { maxOutputLength: max },
    );
    return schema.parse(JSON.parse(raw.toString())) as State;
  } catch {
    throw new Invalid(
      "This saved workspace cannot be opened in this session. Check the browser and cookie used to create it.",
      409,
    );
  }
}
