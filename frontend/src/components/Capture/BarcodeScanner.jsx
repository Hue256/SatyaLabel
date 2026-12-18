import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

export default function BarcodeScanner({
  onScan,
  onFallbackManual,
  onFallbackPhoto,
  showBarcodeUpload = true,
  showPhotoFallback = true,
}) {
  const scannerRef = useRef(null);
  const fileInputRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const containerId = "satyalabel-barcode-reader";
  const recoveryHint = showBarcodeUpload
    ? "Allow camera permissions, upload a barcode photo, or enter the code manually."
    : "Allow camera permissions, enter the code manually, or upload product label photos.";

  const stopScanner = async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      await instance.clear();
    } catch {
      // Ignore cleanup errors if stream already closed
    } finally {
      scannerRef.current = null;
      setScanning(false);
    }
  };

  const startScanner = async () => {
    setError("");
    try {
      const instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;
      setScanning(true);

      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 260, height: 140 } },
        async (decodedText) => {
          await stopScanner();
          onScan(decodedText);
        },
        () => {}
      );
    } catch (err) {
      await stopScanner();
      setError(
        err?.message ||
          `Could not access the camera. ${recoveryHint}`
      );
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    await stopScanner();

    try {
      const tempScanner = new Html5Qrcode(containerId);
      const decodedText = await tempScanner.scanFile(file, false);
      await tempScanner.clear();
      onScan(decodedText);
    } catch {
      setError(
        "Could not read a barcode from that image. Try a clearer photo, enter the number manually, or upload product label photos."
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
      <div className="text-center space-y-1">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
          Tier 1 · Live Scanner
        </p>
        <p className="text-sm text-slate-300">
          Point your camera at the product&apos;s EAN-13 barcode bars.
        </p>
      </div>

      <div
        id={containerId}
        className={`w-full overflow-hidden rounded-xl bg-slate-950 border border-slate-700 ${
          scanning ? "min-h-[240px]" : "min-h-[120px] flex items-center justify-center"
        }`}
      >
        {!scanning && (
          <p className="text-xs text-slate-500 px-4 text-center">
            Camera preview will appear here
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-700/60 p-3 text-rose-200 space-y-2">
          <p className="text-xs font-semibold">{error}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onFallbackManual}
              className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-emerald-500/60 transition"
            >
              Enter manually
            </button>
            {showPhotoFallback && (
              <button
                type="button"
                onClick={onFallbackPhoto}
                className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-emerald-500/60 transition"
              >
                Upload label photos
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        {!scanning ? (
          <button
            type="button"
            onClick={startScanner}
            className="flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-3 text-sm transition"
          >
            Start camera scan
          </button>
        ) : (
          <button
            type="button"
            onClick={stopScanner}
            className="flex-1 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold py-3 text-sm transition"
          >
            Stop camera
          </button>
        )}

        {showBarcodeUpload && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-100 font-bold py-3 text-sm transition"
          >
            Upload barcode image
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>
    </div>
  );
}