"use client";

import { useState } from "react";
import { makeZip, type ZipFile } from "@/lib/accounts/zip";

type Text = { download: string; preparing: string; downloaded: string; failed: string; missingPhotos: string };
type Manifest = { name: string; files: { name: string; text: string }[]; photos: { path: string; name: string }[] };

/**
 * Downloads the accountant's zip: fetches the spreadsheets and each bill
 * photo, puts them in one zip file here in the browser, and saves it.
 */
export function HandoverDownload({ lang, period, text }: { lang: string; period: string; text: Text }) {
  const [status, setStatus] = useState<{ busy: boolean; message: string }>({ busy: false, message: "" });

  async function download() {
    setStatus({ busy: true, message: "" });
    try {
      const answer = await fetch(`/${lang}/admin/accounts/handover/files?period=${encodeURIComponent(period)}`);
      if (!answer.ok) throw new Error(String(answer.status));
      const manifest = (await answer.json()) as Manifest;
      const encoder = new TextEncoder();
      const files: ZipFile[] = manifest.files.map((f) => ({ name: f.name, data: encoder.encode(f.text) }));
      let missing = 0;
      for (const [index, photo] of manifest.photos.entries()) {
        setStatus({
          busy: true,
          message: text.preparing.replace("{done}", String(index)).replace("{total}", String(manifest.photos.length)),
        });
        const reply = await fetch(`/${lang}/admin/accounts/photo/${encodeURIComponent(photo.path)}`);
        if (reply.ok) files.push({ name: photo.name, data: new Uint8Array(await reply.arrayBuffer()) });
        else missing++;
      }
      const zip = makeZip(files);
      const url = URL.createObjectURL(new Blob([zip.buffer as ArrayBuffer], { type: "application/zip" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${manifest.name}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setStatus({
        busy: false,
        message: missing ? `${text.downloaded} ${text.missingPhotos.replace("{count}", String(missing))}` : text.downloaded,
      });
    } catch {
      setStatus({ busy: false, message: text.failed });
    }
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={download}
        disabled={status.busy}
        aria-disabled={status.busy}
        className="inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark disabled:bg-ink-soft"
      >
        {text.download}
      </button>
      <p role="status" className="mt-3 text-lg font-semibold">
        {status.message}
      </p>
    </div>
  );
}
