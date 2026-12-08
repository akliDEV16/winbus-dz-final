"use client";

import { Bot, Mic, MicOff, RotateCcw, Send, Sparkles, Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SPEECH_LANGS, speak, stopSpeaking, useSpeechRecognition } from "@/hooks/use-speech";
import { Badge, Button, Card, Input } from "@/components/ui";
import { api, cn } from "@/lib/utils";

/** Voix arabe si la réponse est en lettres arabes, sinon la langue choisie (darija en lettres latines → voix française) */
function voiceFor(text: string, lang: string) {
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  return lang === "ar" ? "fr" : lang;
}

type Msg = { role: "user" | "assistant"; content: string; source?: "ai" | "local" };

export function AssistantChat() {
  const t = useTranslations("assistant");
  const locale = useLocale();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Mode de réponse : écrite, vocale ou les deux
  const [mode, setMode] = useState<"text" | "voice" | "both">("both");
  const readAloud = mode !== "text";
  const [voiceLang, setVoiceLang] = useState(locale);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => () => stopSpeaking(), []);

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || loading) return;
      const next: Msg[] = [...messages, { role: "user", content: q }];
      setMessages(next);
      setInput("");
      setLoading(true);
      const res = await api<{ reply: string; source: "ai" | "local" }>("/api/assistant", {
        body: { messages: next.slice(-10).map(({ role, content }) => ({ role, content })), locale },
      });
      setLoading(false);
      const reply = res.ok ? res.data.reply : t("error");
      setMessages((m) => [...m, { role: "assistant", content: reply, source: res.ok ? res.data.source : "local" }]);
      if (readAloud && res.ok) speak(reply, voiceFor(reply, voiceLang));
    },
    [messages, loading, locale, readAloud, voiceLang, t],
  );

  const speech = useSpeechRecognition(send);

  return (
    <Card className="flex h-[calc(100vh-14rem)] min-h-[480px] flex-col p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-2 text-white">
            <Bot className="size-5" aria-hidden />
          </span>
          <p className="font-semibold">{t("title")}</p>
        </div>
        <div className="flex items-center gap-1">
          <label className="flex items-center gap-1 text-xs text-muted">
            <span className="sr-only sm:not-sr-only">{t("voiceLang")}</span>
            <select value={voiceLang} onChange={(e) => setVoiceLang(e.target.value)} className="rounded-full border border-border bg-surface px-2 py-1 text-xs">
              <option value="fr">FR</option>
              <option value="ar">AR / Darija</option>
              <option value="en">EN</option>
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs text-muted">
            <span className="sr-only sm:not-sr-only">{t("replyMode")}</span>
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as "text" | "voice" | "both");
                stopSpeaking();
              }}
              className="rounded-full border border-border bg-surface px-2 py-1 text-xs"
            >
              <option value="both">{t("modeBoth")}</option>
              <option value="text">{t("modeText")}</option>
              <option value="voice">{t("modeVoice")}</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              stopSpeaking();
            }}
            className="grid size-9 place-items-center rounded-full hover:bg-surface-2"
            title={t("clear")}
            aria-label={t("clear")}
          >
            <RotateCcw className="size-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        <div className="flex gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div className="rounded-2xl rounded-ss-sm bg-surface-2 px-4 py-2.5 text-sm">{t("welcome")}</div>
        </div>
        {messages.length === 0 && (
          <div className="ps-10">
            <p className="mb-2 text-xs font-semibold text-muted">{t("examples")}</p>
            <div className="flex flex-wrap gap-2">
              {(["example1", "example2", "example3", "example4"] as const).map((k) => (
                <button key={k} type="button" onClick={() => send(t(k))} className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary">
                  {t(k)}
                </button>
              ))}
            </div>
          </div>
        )}
        <AnimatePresence initial={false}>
          {messages.map((m, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-2", m.role === "user" && "flex-row-reverse")}>
              {m.role === "assistant" && (
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Bot className="size-4" aria-hidden />
                </span>
              )}
              <div className={cn("max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm", m.role === "user" ? "rounded-se-sm bg-gradient-to-r from-primary to-primary-2 text-white" : "rounded-ss-sm bg-surface-2")}>
                {m.role === "assistant" && mode === "voice" ? (
                  <details>
                    <summary className="flex cursor-pointer items-center gap-2 font-semibold text-primary">
                      <Volume2 className="size-4" aria-hidden />
                      {t("voiceReply")}
                    </summary>
                    <p className="mt-2">{m.content}</p>
                  </details>
                ) : (
                  m.content
                )}
                {m.role === "assistant" && (
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={() => speak(m.content, voiceFor(m.content, voiceLang))} className="text-xs font-semibold text-primary hover:underline">
                      🔊
                    </button>
                    {m.source === "local" && <Badge>{t("offline")}</Badge>}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {loading && (
          <div className="flex items-center gap-2 ps-10 text-sm text-muted">
            <span className="flex gap-1" aria-hidden>
              <span className="size-2 animate-bounce rounded-full bg-primary" />
              <span className="size-2 animate-bounce rounded-full bg-primary [animation-delay:120ms]" />
              <span className="size-2 animate-bounce rounded-full bg-primary [animation-delay:240ms]" />
            </span>
            {t("thinking")}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-center gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <Button
          type="button"
          size="icon"
          variant={speech.listening ? "danger" : "secondary"}
          onClick={() => (speech.listening ? speech.stop() : speech.start(SPEECH_LANGS[voiceLang] ?? "fr-FR"))}
          disabled={!speech.supported}
          aria-label={speech.listening ? t("listening") : t("speak")}
          title={speech.listening ? t("listening") : t("speak")}
        >
          {speech.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
        </Button>
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder={speech.listening ? t("listening") : t("placeholder")} aria-label={t("placeholder")} maxLength={500} />
        <Button type="submit" size="icon" disabled={!input.trim() || loading} aria-label={t("send")}>
          <Send className="size-4 rtl:-scale-x-100" />
        </Button>
      </form>
      <p className="px-3 pb-3 text-center text-[11px] text-muted">🔒 {t("privacy")}</p>
    </Card>
  );
}
