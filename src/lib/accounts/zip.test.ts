import { describe, expect, it } from "vitest";
import { crc32, makeZip } from "./zip";

const text = (s: string) => new TextEncoder().encode(s);

// Reads a stored (uncompressed) zip back through its central directory, as
// unzip programs do.
function readZip(zip: Uint8Array): { name: string; text: string }[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.slice(at + 46, at + 46 + nameLength));
    const start = offset + 30 + view.getUint16(offset + 26, true);
    const data = zip.slice(start, start + size);
    expect(crc32(data)).toBe(view.getUint32(at + 16, true));
    files.push({ name, text: new TextDecoder().decode(data) });
    at += 46 + nameLength;
  }
  return files;
}

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
  });
});

describe("makeZip", () => {
  it("holds every file, with names in folders and in any language", () => {
    const zip = makeZip([
      { name: "entries.csv", data: text("Date,Amount\r\n2026-12-01,500\r\n") },
      { name: "bills/2026-12-01 दूध.jpg", data: new Uint8Array([0xff, 0xd8, 0xff]) },
      { name: "empty.txt", data: new Uint8Array() },
    ]);
    const files = readZip(zip);
    expect(files.map((f) => f.name)).toEqual(["entries.csv", "bills/2026-12-01 दूध.jpg", "empty.txt"]);
    expect(files[0].text).toBe("Date,Amount\r\n2026-12-01,500\r\n");
  });

  it("makes an empty zip when there is nothing to put in it", () => {
    expect(readZip(makeZip([]))).toEqual([]);
  });
});
