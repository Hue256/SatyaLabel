import React, { useEffect, useRef, useState } from "react";
import AudioPlayer from "../AudioPlayer";
import { backendFetch, resolveAssetUrl } from "../../api/client";
import { translate } from "../../i18n";

const languages = { en: "English", te: "\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41", hi: "\u0939\u093F\u0928\u094D\u0926\u0940" };
const speechLangMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };

function spokenUnit(unit, language) {
  const u = (unit ?? "").trim().toLowerCase();
  const map = {
    g: { en: "grams", te: "\u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c41\u0c32\u0c41", hi: "\u0917\u094d\u0930\u093e\u092e" },
    gm: { en: "grams", te: "\u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c41\u0c32\u0c41", hi: "\u0917\u094d\u0930\u093e\u092e" },
    gms: { en: "grams", te: "\u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c41\u0c32\u0c41", hi: "\u0917\u094d\u0930\u093e\u092e" },
    kg: { en: "kilograms", te: "\u0c15\u0c3f\u0c32\u0c4b\u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c41\u0c32\u0c41", hi: "\u0915\u093f\u0932\u094b\u0917\u094d\u0930\u093e\u092e" },
    ml: { en: "milliliters", te: "\u0c2e\u0c3f\u0c32\u0c4d\u0c32\u0c40\u0c32\u0c40\u0c1f\u0c30\u0c4d\u0c32\u0c41", hi: "\u092e\u093f\u0932\u0940\u0932\u0940\u091f\u0930" },
    l: { en: "liters", te: "\u0c32\u0c40\u0c1f\u0c30\u0c4d\u0c32\u0c41", hi: "\u0932\u0940\u091f\u0930" },
  };
  return map[u]?.[language] ?? unit ?? "";
}

function buildVoiceAnswer(transcript, language, audit) {
  const q = transcript.toLowerCase();
  const f = audit.extracted_fields ?? {};
  const name = f.product_name ?? "this product";

  const isName = /(product|name|what is this|item|brand|\u0c2a\u0c47\u0c30\u0c41|\u0c0f\u0c2e\u0c3f\u0c1f\u0c3f|\u0c09\u0c24\u0c4d\u0c2a\u0c24\u0c4d\u0c24\u0c3f|\u0928\u093e\u092e|\u0915\u094d\u092f\u093e \u0939\u0948|\u0909\u0924\u094d\u092a\u093e\u0926)/i.test(q);
  const isPrice = /(price|mrp|cost|rate|how much|\u0c27\u0c30|\u0c30\u0c47\u0c1f\u0c41|\u0915\u0940\u092e\u0924|\u0926\u093e\u092e|\u0915\u093f\u0924\u0928\u0947)/i.test(q);
  const isExpiry = /(expir|best before|date|safe|fresh|stale|\u0c17\u0c21\u0c41\u0c35\u0c41|\u0c24\u0c47\u0c26\u0c40|\u0c38\u0c41\u0c30\u0c15\u0c4d\u0c37\u0c3f\u0c24|\u0938\u092e\u093e\u092a\u094d\u0924\u093f|\u0924\u093e\u0930\u0940\u0916|\u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924|\u0916\u0930\u093e\u092c)/i.test(q);
  const isFssai = /(fssai|licen|registration|\u0c32\u0c48\u0c38\u0c46\u0c28\u0c4d\u0c38\u0c4d|\u0932\u093e\u0907\u0938\u0947\u0902\u0938)/i.test(q);
  const isWeight = /(weight|quantity|gram|kg|ml|size|\u0c2c\u0c30\u0c41\u0c35\u0c41|\u0c2a\u0c30\u0c3f\u0c2e\u0c3e\u0c23\u0c02|\u0935\u091c\u0928|\u092e\u093e\u0924\u094d\u0930\u093e)/i.test(q);
  const isBatch = /(batch|lot|\u0c2c\u0c4d\u0c2f\u0c3e\u0c1a\u0c4d|\u092c\u0948\u091a)/i.test(q);
  const isCare = /(customer|care|contact|phone|email|helpline|\u0c15\u0c38\u0c4d\u0c1f\u0c2e\u0c30\u0c4d|\u0c2b\u0c4b\u0c28\u0c4d|\u0915\u0938\u094d\u091f\u092e\u0930|\u0938\u0902\u092a\u0930\u094d\u0915)/i.test(q);

  if (isPrice) {
    if (f.mrp == null) {
      return {
        en: `MRP is not printed on ${name}, which is a Legal Metrology violation.`,
        te: `${name} \u0c2a\u0c4d\u0c2f\u0c3e\u0c15\u0c46\u0c1f\u0c4d\u200c\u0c2a\u0c48 MRP \u0c2e\u0c41\u0c26\u0c4d\u0c30\u0c3f\u0c02\u0c1a\u0c2c\u0c21\u0c32\u0c47\u0c26\u0c41. \u0c07\u0c26\u0c3f \u0c1a\u0c1f\u0c4d\u0c1f\u0c2a\u0c30\u0c2e\u0c48\u0c28 \u0c09\u0c32\u0c4d\u0c32\u0c02\u0c18\u0c28.`,
        hi: `${name} \u0915\u0947 \u092a\u0948\u0915\u0947\u091f \u092a\u0930 MRP \u0905\u0902\u0915\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948, \u091c\u094b \u0915\u093e\u0928\u0942\u0928 \u0915\u093e \u0909\u0932\u094d\u0932\u0902\u0918\u0928 \u0939\u0948\u0964`,
      }[language];
    }
    const qty = f.net_qty_value != null ? `${f.net_qty_value} ${spokenUnit(f.net_qty_unit, language)}`.trim() : "";
    return {
      en: `The printed MRP of ${name} is ${f.mrp} rupees${qty ? ` for ${qty}` : ""}.`,
      te: `${name} \u0c2f\u0c4a\u0c15\u0c4d\u0c15 \u0c2e\u0c41\u0c26\u0c4d\u0c30\u0c3f\u0c24 MRP ${f.mrp} \u0c30\u0c42\u0c2a\u0c3e\u0c2f\u0c32\u0c41${qty ? ` (${qty})` : ""}.`,
      hi: `${name} \u0915\u093e \u092e\u0941\u0926\u094d\u0930\u093f\u0924 MRP ${f.mrp} \u0930\u0941\u092a\u092f\u0947 \u0939\u0948${qty ? ` (${qty} \u0915\u0947 \u0932\u093f\u090f)` : ""}\u0964`,
    }[language];
  }

  if (isExpiry) {
    const expired = audit.violations?.some((v) => v.code === "EXPIRED_PRODUCT");
    const expText = f.exp_date ?? (f.best_before_days ? `Best Before ${f.best_before_days} days from ${f.mfg_date ?? "manufacture"}` : null);
    if (expired) {
      return {
        en: `Warning! ${name} is expired. Printed date is ${expText ?? "past shelf life"}. Do not buy or consume it.`,
        te: `\u0c39\u0c46\u0c1a\u0c4d\u0c1a\u0c30\u0c3f\u0c15! ${name} \u0c17\u0c21\u0c41\u0c35\u0c41 \u0c2e\u0c41\u0c17\u0c3f\u0c38\u0c3f\u0c02\u0c26\u0c3f (${expText ?? "\u0c2a\u0c3e\u0c24 \u0c24\u0c47\u0c26\u0c40"}). \u0c26\u0c40\u0c28\u0c3f\u0c28\u0c3f \u0c15\u0c4a\u0c28\u0c41\u0c17\u0c4b\u0c32\u0c41 \u0c1a\u0c47\u0c2f\u0c35\u0c26\u0c4d\u0c26\u0c41.`,
        hi: `\u0938\u093e\u0935\u0927\u093e\u0928! ${name} \u0915\u0940 \u0938\u092e\u093e\u092a\u094d\u0924\u093f \u0924\u093f\u0925\u093f \u0928\u093f\u0915\u0932 \u091a\u0941\u0915\u0940 \u0939\u0948 (${expText ?? "\u0905\u0935\u0927\u093f \u0938\u092e\u093e\u092a\u094d\u0924"})\u0964 \u0907\u0938\u0947 \u0928 \u0916\u0930\u0940\u0926\u0947\u0902\u0964`,
      }[language];
    }
    return {
      en: expText ? `${name} shelf life declaration: ${expText}.` : `No expiry date was readable on ${name}.`,
      te: expText ? `${name} \u0c17\u0c21\u0c41\u0c35\u0c41 \u0c35\u0c3f\u0c35\u0c30\u0c3e\u0c32\u0c41: ${expText}.` : `${name} \u0c2a\u0c48 \u0c17\u0c21\u0c41\u0c35\u0c41 \u0c24\u0c47\u0c26\u0c40 \u0c15\u0c28\u0c3f\u0c2a\u0c3f\u0c02\u0c1a\u0c32\u0c47\u0c26\u0c41.`,
      hi: expText ? `${name} \u0915\u0940 \u0938\u092e\u093e\u092a\u094d\u0924\u093f \u0905\u0935\u0927\u093f: ${expText}\u0964` : `${name} \u092a\u0930 \u0938\u092e\u093e\u092a\u094d\u0924\u093f \u0924\u093f\u0925\u093f \u0905\u0902\u0915\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`,
    }[language];
  }

  if (isFssai) {
    const invalid = audit.violations?.some((v) => v.code === "INVALID_FSSAI");
    if (!f.fssai_no) {
      return {
        en: `No FSSAI licence number was found on ${name}.`,
        te: `${name} \u0c2a\u0c48 FSSAI \u0c32\u0c48\u0c38\u0c46\u0c28\u0c4d\u0c38\u0c4d \u0c28\u0c02\u0c2c\u0c30\u0c4d \u0c15\u0c28\u0c3f\u0c2a\u0c3f\u0c02\u0c1a\u0c32\u0c47\u0c26\u0c41.`,
        hi: `${name} \u092a\u0930 FSSAI \u0932\u093e\u0907\u0938\u0947\u0902\u0938 \u0928\u0902\u092c\u0930 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964`,
      }[language];
    }
    return {
      en: `The printed FSSAI number is ${f.fssai_no}, which is ${invalid ? "invalid under FSSAI regulations" : "valid"}.`,
      te: `\u0c2e\u0c41\u0c26\u0c4d\u0c30\u0c3f\u0c24 FSSAI \u0c28\u0c02\u0c2c\u0c30\u0c4d ${f.fssai_no}. \u0c07\u0c26\u0c3f ${invalid ? "\u0c1a\u0c46\u0c32\u0c4d\u0c32\u0c28\u0c3f \u0c28\u0c02\u0c2c\u0c30\u0c4d" : "\u0c1a\u0c46\u0c32\u0c4d\u0c32\u0c41\u0c2c\u0c3e\u0c1f\u0c41 \u0c05\u0c2f\u0c4d\u0c2f\u0c47 \u0c28\u0c02\u0c2c\u0c30\u0c4d"}.`,
      hi: `\u092e\u0941\u0926\u094d\u0930\u093f\u0924 FSSAI \u0928\u0902\u092c\u0930 ${f.fssai_no} \u0939\u0948, \u091c\u094b ${invalid ? "\u0905\u092e\u093e\u0928\u094d\u092f \u0939\u0948" : "\u0935\u0948\u0927 \u0939\u0948"}\u0964`,
    }[language];
  }

  if (isWeight) {
    const unitWord = spokenUnit(f.net_qty_unit, language);
    return {
      en: f.net_qty_value != null ? `The net quantity of ${name} is ${f.net_qty_value} ${unitWord}.` : `Net quantity is missing on ${name}.`,
      te: f.net_qty_value != null ? `${name} \u0c28\u0c3f\u0c15\u0c30 \u0c2a\u0c30\u0c3f\u0c2e\u0c3e\u0c23\u0c02 ${f.net_qty_value} ${unitWord}.` : `${name} \u0c2a\u0c48 \u0c28\u0c3f\u0c15\u0c30 \u0c2a\u0c30\u0c3f\u0c2e\u0c3e\u0c23\u0c02 \u0c32\u0c47\u0c26\u0c41.`,
      hi: f.net_qty_value != null ? `${name} \u0915\u0940 \u0936\u0941\u0926\u094d\u0927 \u092e\u093e\u0924\u094d\u0930\u093e ${f.net_qty_value} ${unitWord} \u0939\u0948\u0964` : `${name} \u092a\u0930 \u0936\u0941\u0926\u094d\u0927 \u092e\u093e\u0924\u094d\u0930\u093e \u0926\u0930\u094d\u091c \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`,
    }[language];
  }

  if (isBatch) {
    return {
      en: f.batch_no ? `The batch number printed on ${name} is ${f.batch_no}.` : `No batch number was readable on ${name}.`,
      te: f.batch_no ? `${name} \u0c2c\u0c4d\u0c2f\u0c3e\u0c1a\u0c4d \u0c28\u0c02\u0c2c\u0c30\u0c4d ${f.batch_no}.` : `${name} \u0c2a\u0c48 \u0c2c\u0c4d\u0c2f\u0c3e\u0c1a\u0c4d \u0c28\u0c02\u0c2c\u0c30\u0c4d \u0c15\u0c28\u0c3f\u0c2a\u0c3f\u0c02\u0c1a\u0c32\u0c47\u0c26\u0c41.`,
      hi: f.batch_no ? `${name} \u0915\u093e \u092c\u0948\u091a \u0928\u0902\u092c\u0930 ${f.batch_no} \u0939\u0948\u0964` : `${name} \u092a\u0930 \u092c\u0948\u091a \u0928\u0902\u092c\u0930 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964`,
    }[language];
  }

  if (isCare) {
    return {
      en: f.customer_care ? `Customer care contact on ${name}: ${f.customer_care}.` : `Customer care contact details are missing on ${name}.`,
      te: f.customer_care ? `${name} \u0c15\u0c38\u0c4d\u0c1f\u0c2e\u0c30\u0c4d \u0c15\u0c47\u0c30\u0c4d \u0c35\u0c3f\u0c35\u0c30\u0c3e\u0c32\u0c41: ${f.customer_care}.` : `${name} \u0c2a\u0c48 \u0c15\u0c38\u0c4d\u0c1f\u0c2e\u0c30\u0c4d \u0c15\u0c47\u0c30\u0c4d \u0c35\u0c3f\u0c35\u0c30\u0c3e\u0c32\u0c41 \u0c32\u0c47\u0c35\u0c41.`,
      hi: f.customer_care ? `${name} \u0915\u093e \u0915\u0938\u094d\u091f\u092e\u0930 \u0915\u0947\u092f\u0930 \u0938\u0902\u092a\u0930\u094d\u0915: ${f.customer_care}\u0964` : `${name} \u092a\u0930 \u0915\u0938\u094d\u091f\u092e\u0930 \u0915\u0947\u092f\u0930 \u0935\u093f\u0935\u0930\u0923 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964`,
    }[language];
  }

  if (isName) {
    return {
      en: `The audited product is ${name}.`,
      te: `\u0c24\u0c28\u0c3f\u0c16\u0c40 \u0c1a\u0c47\u0c38\u0c3f\u0c28 \u0c09\u0c24\u0c4d\u0c2a\u0c24\u0c4d\u0c24\u0c3f \u0c2a\u0c47\u0c30\u0c41 ${name}.`,
      hi: `\u091c\u093e\u0902\u091a\u093e \u0917\u092f\u093e \u0909\u0924\u094d\u092a\u093e\u0926 ${name} \u0939\u0948\u0964`,
    }[language];
  }

  return language === "te" ? audit.summary_te : language === "hi" ? audit.summary_hi : audit.summary_en;
}

export default function Scorecard({ audit, language = "en", onLanguageChange }) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const activeAudioRef = useRef(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const t = (message) => translate(language, message);

  const badgeStyle =
    audit.risk_level === "GREEN"
      ? "bg-emerald-500 text-slate-950"
      : audit.risk_level === "AMBER"
      ? "bg-amber-400 text-slate-950"
      : "bg-rose-500 text-white";

  const summary =
    language === "te" ? audit.summary_te : language === "hi" ? audit.summary_hi : audit.summary_en;

  const stopAllVoice = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  useEffect(() => () => stopAllVoice(), []);

  const handleLanguageChange = (key) => {
    stopAllVoice();
    setVoiceNote("");
    onLanguageChange?.(key);
  };

  const downloadPdf = async () => {
    if (!audit.pdf_url) return;
    setPdfBusy(true);
    setVoiceNote("");
    try {
      const response = await backendFetch(audit.pdf_url);
      if (!response.ok) {
        if (response.status === 403) throw new Error("This action requires a higher access role.");
        if (response.status === 429) throw new Error("You’re making requests too quickly. Please wait and try again.");
        if (response.status === 401) throw new Error("Please sign in to download this report.");
        throw new Error("Could not download the PDF report.");
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${audit.audit_id || "audit"}-ingram-grievance.pdf`;
      link.click();
      URL.revokeObjectURL(blobUrl);
    } catch (downloadError) {
      setVoiceNote(t(downloadError.message || "Could not download the PDF report."));
    } finally {
      setPdfBusy(false);
    }
  };

  const playAudioUrl = (url, fallbackText) => {
    const audio = new Audio(resolveAssetUrl(url));
    activeAudioRef.current = audio;
    audio.onended = () => {
      activeAudioRef.current = null;
      setSpeaking(false);
    };
    audio.onerror = () => {
      activeAudioRef.current = null;
      setSpeaking(false);
    };
    setSpeaking(true);
    audio.play().catch(() => {
      setSpeaking(false);
      if (fallbackText && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(fallbackText);
        utter.lang = speechLangMap[language] ?? "en-IN";
        window.speechSynthesis.speak(utter);
      }
    });
  };

  const speakText = async (text, useMp3Fallback = false) => {
    stopAllVoice();
    if (useMp3Fallback && audit.audio_url?.[language]) {
      playAudioUrl(audit.audio_url[language], text);
      return;
    }
    try {
      setSpeaking(true);
      const res = await backendFetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }),
      });
      if (!res.ok) {
        if (res.status === 403 || res.status === 429 || res.status === 401) {
          setVoiceNote(
            res.status === 403
              ? "This action requires a higher access role."
              : res.status === 429
                ? "You’re making requests too quickly. Please wait and try again."
                : "Please sign in to use speech playback."
          );
          setSpeaking(false);
          return;
        }
        throw new Error("Speech service is temporarily unavailable.");
      }
      const data = await res.json();
      if (data?.audio_url) {
        playAudioUrl(data.audio_url, text);
        return;
      }
    } catch (_) {}
    setSpeaking(false);
    if ("speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = speechLangMap[language] ?? "en-IN";
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
    }
  };

  const handleVoiceAsk = () => {
    if (speaking) {
      stopAllVoice();
      setVoiceNote(t("Voice playback stopped."));
      return;
    }
    if (listening) return;

    const SpeechRec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote(t("Voice mic not supported in this browser; playing full verdict."));
      speakText(summary, true);
      return;
    }
    stopAllVoice();
    const recognition = new SpeechRec();
    recognition.lang = speechLangMap[language] ?? "en-IN";
    recognition.interimResults = false;
    setListening(true);
    setVoiceNote(
      `${t("Listening in")} ${languages[language]}... ${t("Ask about product name, price, expiry, or FSSAI.")}`,
    );

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      setListening(false);
      const reply = buildVoiceAnswer(transcript, language, audit);
      const isGeneric = reply === summary;
      setVoiceNote(`Q: "${transcript}" -> ${reply}`);
      speakText(reply, isGeneric);
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceNote(t("Could not capture mic audio. Try again or use the audio player."));
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold tracking-widest text-slate-400 uppercase">
          {t("OVERALL COMPLIANCE")}
        </span>
        <span className={`rounded-full px-3 py-1 text-[11px] font-black ${badgeStyle}`}>
          &bull; {audit.risk_level}
        </span>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="text-6xl font-extrabold tracking-tighter text-white">{audit.compliance_score}</span>
        <span className="text-base font-bold text-slate-400">/ 100</span>
      </div>

      <p className="text-sm leading-relaxed text-slate-200">{summary}</p>
      <hr className="border-slate-800" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={t("Select language")} className="flex flex-wrap gap-2">
          {Object.entries(languages).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={language === key}
              onClick={() => handleLanguageChange(key)}
              className={`min-h-11 rounded-full px-3.5 text-xs font-extrabold border transition ${
                language === key
                  ? "bg-white text-slate-950 border-white"
                  : "border-slate-700 text-slate-200 hover:border-slate-500"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleVoiceAsk}
          disabled={listening}
          className={`min-h-11 rounded-full px-3.5 text-xs font-extrabold border transition ${
            speaking
              ? "bg-rose-500 text-white border-rose-400"
              : listening
              ? "bg-emerald-500 text-slate-950 border-emerald-400 animate-pulse"
              : "border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10"
          }`}
        >
          {t(speaking ? "Stop voice" : listening ? "Listening..." : "Ask by voice")}
        </button>
      </div>

      {voiceNote && <p className="text-xs text-emerald-300/90 leading-relaxed">{t(voiceNote)}</p>}
      <AudioPlayer language={language} url={audit.audio_url?.[language]} />

      {audit.pdf_url && (
        <button
          type="button"
          onClick={downloadPdf}
          disabled={pdfBusy}
          className="w-full min-h-[48px] rounded-xl bg-white hover:bg-slate-200 text-slate-950 px-4 flex items-center justify-center gap-2 text-xs font-black transition"
        >
          <span>{t(pdfBusy ? "Preparing PDF..." : "Download INGRAM complaint PDF")}</span>
          <span className="text-base">&darr;</span>
        </button>
      )}
    </div>
  );
}
