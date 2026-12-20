import React, { useRef, useState } from "react";
import { compressImage, formatBytes } from "../../utils/imageCompressor";
import { translate } from "../../i18n";

function UploadCard({ label, required, image, onPick, t }) {
  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 bg-slate-900/80 ${
        image ? "border-emerald-500/60" : "border-slate-800"
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-base font-extrabold text-slate-100">{label}</p>
          <p className="text-xs text-slate-400 mt-0.5">{t(required ? "Required" : "Optional")}</p>
        </div>
        {image && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300">
            {t(image.compressed ? "Compressed" : "Ready")}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onPick}
        className="w-full min-h-[150px] rounded-xl bg-slate-800/70 hover:bg-slate-800 transition flex flex-col items-center justify-center p-4 overflow-hidden border border-dashed border-slate-700"
      >
        {image ? (
          <img
            src={image.uri}
            alt={label}
            className="w-full h-44 object-cover rounded-lg"
          />
        ) : (
          <>
            <span className="w-9 h-9 rounded-full border border-emerald-400/60 text-emerald-400 flex items-center justify-center text-2xl font-light mb-2">
              +
            </span>
            <span className="text-sm font-bold text-slate-200">{t("Choose or snap label photo")}</span>
            <span className="text-xs text-slate-400 mt-1">
              {t("JPG, PNG · auto-compressed under 250 KB")}
            </span>
          </>
        )}
      </button>

      {image && (
        <p className="text-[11px] text-slate-400 px-0.5">
          {formatBytes(image.size)} &middot; {image.name}
        </p>
      )}
    </div>
  );
}

export default function CameraCapture({ onAudit, busy, language = "en" }) {
  const frontRef = useRef(null);
  const backRef = useRef(null);
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const t = (message) => translate(language, message);

  const onFile = async (event, setter) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setter(await compressImage(file));
    event.target.value = "";
  };

  return (
    <div className="space-y-3.5 pt-1">
      <input
        ref={frontRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onFile(e, setFront)}
      />
      <input
        ref={backRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onFile(e, setBack)}
      />

      <UploadCard
        label={t("Front of package")}
        required
        image={front}
        t={t}
        onPick={() => frontRef.current?.click()}
      />
      <UploadCard
        label={t("Back of package")}
        image={back}
        t={t}
        onPick={() => backRef.current?.click()}
      />

      <button
        type="button"
        disabled={!front || busy}
        onClick={() => onAudit(front, back)}
        className={`w-full min-h-[54px] rounded-2xl px-5 flex items-center justify-center gap-2.5 font-extrabold text-base transition ${
          front && !busy
            ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
            : "bg-slate-800 text-slate-500 cursor-not-allowed"
        }`}
      >
        <span>{t(busy ? "Auditing..." : "Audit label")}</span>
        <span className="text-xl">&rarr;</span>
      </button>
    </div>
  );
}