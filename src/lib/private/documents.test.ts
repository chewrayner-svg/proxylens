import { describe, it, expect } from "vitest";
import { sections, extractDocument } from "./documents-browser";
describe("upload boundaries", () => {
  it("chunks TXT and DOCX text at 3000 words", () => {
    const chunks = sections(Array.from({ length: 3001 }, (_, i) => "word" + i).join(" "));
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.split(" ")).toHaveLength(3000);
    expect(chunks[1]).toBe("word3000");
  });
  it("rejects files larger than 20MB before reading or sending", async () => {
    const file = new File([new Uint8Array(20971521)], "too-large.txt");
    await expect(extractDocument(file)).rejects.toThrow("20MB");
  });
});
