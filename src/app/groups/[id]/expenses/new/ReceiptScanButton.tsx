"use client";

import { useRef, useState } from "react";
import type { ParsedReceipt } from "@/lib/receipt/types";
import { useT } from "@/lib/i18n/client";

// Downscale a photo in the browser before upload: phone shots are 3–8 MB, but
// ~1600px on the long edge is plenty for the model and much faster to send.
async function downscale(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;

  const MAX = 1600;
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);

  return new Promise((resolve) =>
    canvas.toBlob(
      (blob) => resolve(blob ?? file),
      "image/jpeg",
      0.85,
    ),
  );
}

function CameraIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  );
}

export default function ReceiptScanButton({
  currency,
  onResult,
}: {
  currency: string;
  onResult: (receipt: ParsedReceipt) => void;
}) {
  const t = useT();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;

    setError("");
    setBusy(true);
    try {
      const image = await downscale(file);
      const body = new FormData();
      body.append("image", image, "receipt.jpg");
      body.append("currency", currency);

      const res = await fetch("/api/receipt/scan", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          [data?.error, data?.detail].filter(Boolean).join(" — ") ||
            t("receipt.failed"),
        );
      }
      onResult(data.receipt as ParsedReceipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("receipt.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {/* capture= opens the camera directly; without it the phone offers the gallery. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      {busy ? (
        <div className="flex items-center justify-center rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm font-semibold opacity-50">
          {t("receipt.reading")}
        </div>
      ) : (
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-primary/40 bg-surface-2 px-3 py-2.5 text-sm font-semibold hover:bg-surface"
          >
            <CameraIcon />
            {t("receipt.scan")}
            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
              {t("receipt.beta")}
            </span>
          </button>
          {menuOpen && (
            <>
              {/* invisible backdrop: tapping outside closes the menu */}
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute inset-x-0 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    cameraRef.current?.click();
                  }}
                  className="px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2"
                >
                  {t("receipt.camera")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    galleryRef.current?.click();
                  }}
                  className="border-t border-line px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2"
                >
                  {t("receipt.gallery")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {error && <p className="text-sm text-neg">{error}</p>}
    </div>
  );
}
