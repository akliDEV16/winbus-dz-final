"use client";

import { motion } from "motion/react";
import { MapPin, QrCode, Search, Ticket } from "lucide-react";

type Step = { title: string; text: string; chip: string };
const ICONS = [Search, QrCode, MapPin];

/** « Comment ça marche » : trois étapes reliées par une ligne qui se dessine, cartes animées */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <div className="relative">
      {/* ligne de progression qui se dessine au défilement */}
      <motion.div
        aria-hidden
        className="absolute inset-x-[16%] top-[3.25rem] hidden h-1 origin-left rounded-full bg-gradient-to-r from-primary via-primary-2 to-success lg:block rtl:origin-right"
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.4, ease: "easeInOut" }}
      />
      <ol className="relative grid list-none gap-5 lg:grid-cols-3">
        {steps.map((s, i) => {
          const Icon = ICONS[i] ?? Ticket;
          return (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ delay: 0.25 + i * 0.35, duration: 0.5 }}
              whileHover={{ y: -6 }}
              className="group card relative flex h-full flex-col items-center p-6 text-center"
            >
              <motion.span
                className="relative grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-primary to-primary-2 text-white shadow-lg shadow-primary/30"
                initial={{ scale: 0.6, rotate: -12 }}
                whileInView={{ scale: 1, rotate: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.35 + i * 0.35, type: "spring", stiffness: 260, damping: 14 }}
              >
                <Icon className="size-7 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" aria-hidden />
                <span className="absolute -end-2 -top-2 grid size-7 place-items-center rounded-full bg-surface text-sm font-black text-primary shadow ring-2 ring-primary/20" aria-hidden>
                  {i + 1}
                </span>
                <span className="absolute inset-0 animate-ping rounded-2xl bg-primary/20 [animation-duration:2.6s]" aria-hidden />
              </motion.span>
              <h3 className="mt-5 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.text}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary/8 px-3 py-1 text-xs font-semibold text-primary">
                <span className="size-1.5 animate-pulse rounded-full bg-success" aria-hidden />
                {s.chip}
              </span>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
