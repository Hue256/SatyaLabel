import React from "react";
import { resolveAssetUrl } from "../api/client";

const titles = {
  en: "English Voice Verdict",
  te: "\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41 \u0C35\u0C3E\u0C2F\u0C3F\u0C38\u0C4D \u0C35\u0C3F\u0C35\u0C30\u0C23",
  hi: "\u0939\u093F\u0928\u094D\u0926\u0940 \u0906\u0935\u093E\u091C\u093C \u0938\u093E\u0930\u093E\u0902\u0936",
};

export default function AudioPlayer({ language, url }) {
  const src = resolveAssetUrl(url);
  if (!src) return null;

  return (
    <div className="rounded-2xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-2">
      <p className="text-xs font-extrabold text-emerald-300">
        {titles[language] ?? "Voice Verdict"}
      </p>
      <audio
        key={src}
        controls
        controlsList="nodownload"
        preload="metadata"
        src={src}
        className="w-full h-9"
      />
    </div>
  );
}