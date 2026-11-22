import { unzipSync, strFromU8 } from "fflate";
import { MAX_UPLOAD_BYTES } from "./types";
export function sections(text: string): string[] {
  const words = text.trim().split(/\s+/);
  const pages: string[] = [];
  for (let i = 0; i < words.length; i += 3000) pages.push(words.slice(i, i + 3000).join(" "));
  return pages;
}
export async function extractDocument(file: File): Promise<string[]> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Choose a file no larger than 20MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "txt") return sections(await file.text());
  if (ext === "docx") {
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const doc = archive["word/document.xml"];
    if (!doc) throw new Error("This file is not a valid DOCX document.");
    const xml = new DOMParser().parseFromString(strFromU8(doc), "application/xml");
    return sections(
      Array.from(xml.getElementsByTagName("w:p"))
        .map((p) =>
          Array.from(p.getElementsByTagName("w:t"))
            .map((t) => t.textContent ?? "")
            .join(""),
        )
        .join("\n"),
    );
  }
  if (ext === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pdf = await task.promise;
    const pages: string[] = [];
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        const text = await p.getTextContent();
        pages.push(text.items.map((item) => ("str" in item ? item.str : "")).join(" "));
      }
    } finally {
      await task.destroy();
    }
    if (!pages.some((p) => p.trim().length > 20))
      throw new Error(
        "This PDF has no readable text. Please upload a text-based PDF, DOCX or TXT.",
      );
    return pages;
  }
  throw new Error("Choose a PDF, DOCX or TXT file.");
}
