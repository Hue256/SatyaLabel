import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Volume2, X } from "lucide-react";
import { backendFetch, resolveAssetUrl, sendChatMessage } from "../api/client";
import { translate } from "../i18n";

export default function ChatWidget({ auditContext = null, language = "en" }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [speakingIndex, setSpeakingIndex] = useState(null);
  const audioRef = useRef(null);
  const t = (message) => translate(language, message);

  const productName = auditContext?.extracted_fields?.product_name || "Scanned product";
  const quickPrompts = (auditContext
    ? ["Why this score?", "How to report this?"]
    : ["What is Rule 26?", "How to check FSSAI?"]).map(t);

  useEffect(() => {
    setMessages([
      {
        role: "assistant",
        content: auditContext
          ? `${t("I can answer questions about the latest audit for")} ${productName}.`
          : t("Ask me about Indian packaged-goods labels, Legal Metrology, or FSSAI."),
      },
    ]);
    setChatError("");
  }, [auditContext, productName, language]);

  useEffect(() => () => {
    audioRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const stopSpeaking = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingIndex(null);
  };

  const askQuestion = async (value) => {
    const question = value.trim();
    if (!question || loading) return;

    setChatError("");
    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setLoading(true);
    try {
      const result = await sendChatMessage({ question, language, auditContext });
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error("The compliance assistant returned an empty reply.");
      }
      setMessages((current) => [...current, { role: "assistant", content: result.reply }]);
    } catch (requestError) {
      setChatError(t(requestError.message || "The compliance assistant could not answer."));
    } finally {
      setLoading(false);
    }
  };

  const handleSpeak = async (text, index) => {
    if (speakingIndex === index) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    setChatError("");
    setSpeakingIndex(index);
    try {
      const response = await backendFetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 403) throw new Error(t("This action requires a higher access role."));
        if (response.status === 429) throw new Error(t("You’re making requests too quickly. Please wait and try again."));
        if (response.status === 401) throw new Error(t("Please sign in to use speech playback."));
        throw new Error(t(result.detail || "Could not play this response."));
      }
      if (result.audio_url) {
        const audio = new Audio(resolveAssetUrl(result.audio_url));
        audioRef.current = audio;
        audio.onended = stopSpeaking;
        audio.onerror = () => {
          setChatError(t("Audio playback failed. Please try again."));
          stopSpeaking();
        };
        await audio.play();
      } else if ("speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = { en: "en-IN", te: "te-IN", hi: "hi-IN" }[language];
        utterance.onend = stopSpeaking;
        utterance.onerror = () => {
          setChatError(t("Audio playback failed. Please try again."));
          stopSpeaking();
        };
        window.speechSynthesis.speak(utterance);
      } else {
        throw new Error(t("Audio playback is not available in this browser."));
      }
    } catch (playbackError) {
      setChatError(t(playbackError.message || "Could not play this response."));
      stopSpeaking();
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    askQuestion(input);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label={t("Compliance Assistant")}
          className="flex max-h-[75vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950/95 shadow-2xl backdrop-blur sm:w-96"
        >
          <header className="border-b border-slate-800 bg-slate-900/90 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-slate-100">{t("Compliance Assistant")}</h2>
                <span
                  className={`mt-2 inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                    auditContext
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-slate-700 bg-slate-950 text-slate-300"
                  }`}
                >
                  {auditContext ? t("Product Context Active") : t("General Assistant")}
                  {auditContext && <span className="truncate text-slate-400">· {productName}</span>}
                </span>
              </div>
            </div>
          </header>

          <div
            aria-live="polite"
            className="min-h-36 flex-1 space-y-3 overflow-y-auto p-4"
          >
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2.5 text-xs leading-relaxed ${
                    message.role === "user"
                      ? "bg-emerald-500 text-slate-950"
                      : "border border-slate-800 bg-slate-900 text-slate-200"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  {message.role === "assistant" && (
                    <button
                      type="button"
                      aria-label={t(speakingIndex === index ? "Stop audio" : "Play response aloud")}
                      onClick={() => handleSpeak(message.content, index)}
                      className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-700 px-3 text-[10px] font-bold text-emerald-300 hover:bg-slate-800"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {speakingIndex === index ? t("Stop audio") : t("Listen")}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <p className="text-xs text-slate-400" role="status">
                {t("Thinking…")}
              </p>
            )}
          </div>

          <div className="border-t border-slate-800 p-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => askQuestion(prompt)}
                  className="min-h-11 rounded-full border border-slate-700 px-3 text-[10px] font-bold text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            {chatError && (
              <p role="alert" className="mb-2 text-xs text-rose-300">
                {chatError}
              </p>
            )}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="chat-question" className="sr-only">{t("Ask a compliance question")}</label>
              <input
                id="chat-question"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t("Ask a question...")}
                disabled={loading}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                aria-label={t("Send message")}
                disabled={loading || !input.trim()}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>
      )}

      <button
        type="button"
        aria-label={t(open ? "Close compliance assistant" : "Open compliance assistant")}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-xl transition hover:bg-emerald-400"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
