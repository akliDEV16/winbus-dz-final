"use client";

import { ArrowRight, Map as MapIcon, Play, Radio, Ticket } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { LiveMap } from "@/components/map/map-loader";
import { useLiveNetwork } from "@/hooks/use-live-network";
import type { Network } from "@/lib/network";
import { buttonClasses } from "@/components/ui";
import { CountUp } from "./count-up";

export function Hero({ network, reportsToday, loggedIn, routesCount, wilayasCount }: { network: Network; reportsToday: number; loggedIn: boolean; routesCount: number; wilayasCount: number }) {
  const t = useTranslations("landing");
  const words = t.raw("heroWords") as string[];
  const locale = useLocale();
  // Ponctuation de la question selon la langue : « ? » en français, « ? » collé en anglais, « ؟ » en arabe
  const question = locale === "ar" ? "؟" : locale === "en" ? "?" : "\u00a0?";
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.2]);
  const live = useLiveNetwork(network);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % words.length), 2200);
    return () => clearInterval(timer);
  }, [words.length]);

  const stats = [
    { value: live.buses.length, label: t("statsBuses") },
    { value: routesCount, label: t("statsRoutes") },
    { value: wilayasCount, label: t("statsWilayas") },
    { value: reportsToday, label: t("statsReports") },
  ];

  return (
    <section ref={ref} className="relative isolate overflow-hidden">
      <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
        <div className="aurora" />
        <div className="bg-mesh absolute inset-0" />
        <div className="grid-overlay absolute inset-0" />
        <svg className="absolute inset-x-0 bottom-0 h-64 w-full opacity-40" viewBox="0 0 1200 200" preserveAspectRatio="none">
          <path d="M0 150 C 200 80, 400 190, 600 120 S 1000 60, 1200 130" fill="none" stroke="#1d4ed8" strokeWidth="3" className="route-dash" />
          <path d="M0 170 C 250 120, 450 200, 700 150 S 1050 100, 1200 160" fill="none" stroke="#06b6d4" strokeWidth="3" className="route-dash" style={{ animationDuration: "1.8s" }} />
        </svg>
      </div>
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
        <motion.div style={{ y, opacity }}>
          <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-primary">
            <Radio className="size-3.5 animate-pulse" aria-hidden />
            {t("badge")}
          </motion.span>
          <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            <motion.span initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="block">
              {t("heroTitle1")}
            </motion.span>
            <motion.span initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="text-shimmer block">
              {t("heroTitle2")}
            </motion.span>
          </h1>
          <div className="mt-3 h-10 overflow-hidden text-2xl font-bold sm:text-3xl" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.span key={index} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ duration: 0.35 }} className="inline-block text-accent">
                {t("heroAsk")} {words[index]}
                {question}
              </motion.span>
            </AnimatePresence>
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mt-4 max-w-xl text-base text-muted sm:text-lg">
            {t("heroLead")}
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="mt-7 flex flex-wrap gap-3">
            <Link href={loggedIn ? "/voyages" : "/inscription"} className={buttonClasses("primary", "lg")}>
              <Ticket className="size-5" aria-hidden />
              {loggedIn ? t("bookCta") : t("bookSignup")}
            </Link>
            <Link href="/carte" className={buttonClasses("outline", "lg")}>
              <MapIcon className="size-5" aria-hidden />
              {t("ctaMap")}
              <ArrowRight className="size-5 rtl:-scale-x-100" aria-hidden />
            </Link>
            <Link href="/a-propos#demo" className={buttonClasses("ghost", "lg")}>
              <Play className="size-5" aria-hidden />
              {t("play")}
            </Link>
          </motion.div>
          <dl className="mt-9 grid max-w-xl grid-cols-4 gap-3">
            {stats.map((s) => (
              <div key={s.label} className="glass rounded-2xl border border-border p-3 text-center">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-2xl font-black tabular-nums text-primary sm:text-3xl">
                  <CountUp value={s.value} />
                </dd>
                <dd className="text-[11px] leading-tight text-muted sm:text-xs">{s.label}</dd>
              </div>
            ))}
          </dl>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.7 }} className="relative">
          <div className="animated-border overflow-hidden p-1.5 shadow-2xl shadow-primary/20">
            <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold">
              <span className="flex items-center gap-2">
                <span className="size-2 animate-pulse rounded-full bg-success" aria-hidden />
                {t("liveCard")}
              </span>
              <span className="text-muted">Tizi Ouzou</span>
            </div>
            <div className="h-[340px] overflow-hidden rounded-[1.2rem] sm:h-[420px]">
              <LiveMap network={live.network ?? network} buses={live.buses} states={live.states} zoom={13} />
            </div>
          </div>
          <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 4 }} className="glass absolute -bottom-5 start-4 z-[600] rounded-2xl border border-border px-4 py-3 text-sm shadow-xl">
            <p className="font-bold">🚌 {t("liveCardHint")}</p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
