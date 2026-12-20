import { createHash, randomUUID } from "node:crypto";
import Papa from "papaparse";
import { Doc, Invalid, stamp } from "./types";
export const digest = (s: string | Uint8Array) =>
  createHash("sha256").update(s).digest("hex");
export async function parse(
  caseId: string,
  name: string,
  input: File | string,
) {
  const manual = typeof input === "string",
    format = manual ? "statement" : name.split(".").pop()?.toLowerCase() || "";
  if (
    (!manual && (!name.includes(".") || format === "statement")) ||
    !["statement", "txt", "pdf", "csv", "json"].includes(format)
  )
    throw new Invalid("Choose PDF, TXT, CSV or JSON.");
  if (!manual && input.size > 4000000)
    throw new Invalid("Maximum file size is 4 MB.");
  const bytes = manual
    ? Buffer.from(input)
    : new Uint8Array(await input.arrayBuffer());
  if (bytes.length > 4000000) throw new Invalid("Maximum file size is 4 MB.");
  const size = bytes.length,
    hash = digest(bytes),
    segments: Doc["segments"] = [];
  let text = "";
  function paragraphs(part: string, page?: number) {
    if (text) text += "\n";
    const base = text.length;
    text += part;
    let paragraph = 0;
    for (const m of part.matchAll(/[^\r\n]+/g))
      if (m[0].trim())
        segments.push({
          text: m[0],
          paragraph: ++paragraph,
          start: base + m.index,
          page,
        });
  }
  try {
    if (format === "pdf") {
      if (Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-")
        throw Error();
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdf.getDocument({ data: bytes, useSystemFonts: true });
      try {
        const doc = await task.promise;
        if (doc.numPages > 60)
          throw new Invalid("PDFs can contain up to 60 pages.");
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n),
            content = await page.getTextContent();
          paragraphs(
            content.items
              .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
              .join(""),
            n,
          );
          if (text.length > 100000)
            throw new Invalid("Extracted text exceeds 100,000 characters.");
        }
      } finally {
        await task.destroy();
      }
    } else {
      const data = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (data.includes("\0") || data.startsWith("%PDF-")) throw Error();
      if (data.length > 100000)
        throw new Invalid("Use up to 100,000 characters.");
      if (format === "csv") {
        text = data;
        let cursor = 0,
          width = 0;
        Papa.parse<string[]>(data, {
          step(row) {
            const start = cursor;
            cursor = row.meta.cursor;
            if (row.errors.some((e) => e.code !== "UndetectableDelimiter"))
              throw Error();
            if (!row.data.some((v) => v.trim())) return;
            if (!width) {
              width = row.data.length;
              return;
            }
            if (width !== row.data.length) throw Error();
            segments.push({
              text: data.slice(start, cursor).replace(/[\r\n]+$/, ""),
              start,
              record: segments.length + 1,
            });
          },
        });
        if (!segments.length) throw Error();
      } else if (format === "json") {
        const j = JSON.parse(data);
        const records = Array.isArray(j) ? j : [j];
        if (
          !records.length ||
          records.some(
            (r) =>
              !r ||
              typeof r !== "object" ||
              Array.isArray(r) ||
              !Object.keys(r).length ||
              Object.values(r).some((v) => v !== null && typeof v === "object"),
          )
        )
          throw new Invalid(
            "Use a flat JSON object or an array of flat records.",
          );
        text = data;
        let level = 0,
          quoted = false,
          start = -1;
        for (let i = 0; i < data.length; i++) {
          const ch = data[i];
          if (quoted && ch === "\\") {
            i++;
            continue;
          }
          if (ch === '"') quoted = !quoted;
          if (!quoted && ch === "{") {
            if (!level) start = i;
            level++;
          }
          if (!quoted && ch === "}" && !--level)
            segments.push({
              text: data.slice(start, i + 1),
              record: segments.length + 1,
              start,
            });
        }
        if (
          !segments.length ||
          segments.every((x) => !Object.keys(JSON.parse(x.text)).length)
        )
          throw Error();
      } else paragraphs(data);
    }
  } catch (e) {
    if (e instanceof Invalid) throw e;
    throw new Invalid(
      "Unable to read this " + format + " file. Check its format or encoding.",
    );
  }
  if (!text.trim())
    throw new Invalid("No text found. Scanned PDFs need OCR first.");
  if (text.length > 100000 || segments.length > 2000)
    throw new Invalid("Use up to 100,000 characters and 2,000 records.");
  const doc: Doc = {
    caseId,
    id: randomUUID(),
    hash,
    format,
    text,
    segments,
    name,
    size,
    status: "Parsed",
    created: stamp(),
    claims: [],
  };
  return doc;
}
