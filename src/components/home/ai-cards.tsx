"use client";

import { motion } from "motion/react";
import { BrainCircuit, FileText, MessageSquareText, Mic, RotateCw } from "lucide-react";
import { useState } from "react";

type Item = { title: string; text: string; how: string };
const ICONS = [MessageSquareText, BrainCircuit, Mic, FileText];

/** Cartes IA : le recto dit ce que ça fait, le verso explique « en clair » comment (survol ou toucher) */
export function AiCards({ items, howLabel }: { items: Item[]; howLabel: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((a, i) => {
        const Icon = ICONS[i] ?? BrainCircuit;
        const flipped = open === i;
        return (
          <motion.div
            key={a.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ delay: i * 0.1 }}
            className="h-72 [perspective:1200px]"
            onMouseEnter={() => setOpen(i)}
            onMouseLeave={() => setOpen((v) => (v === i ? null : v))}
          >
            <button
              type="button"
              onClick={() => setOpen(flipped ? null : i)}
              aria-pressed={flipped}
              aria-label={`${a.title} — ${howLabel}`}
              className="relative size-full text-start transition-transform duration-700 [transform-style:preserve-3d] motion-reduce:transition-none"
              style={{ transform: flipped ? "rotateY(180deg)" : "none" }}
            >
              {/* Recto */}
              <span className="absolute inset-0 flex flex-col rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur [backface-visibility:hidden]">
                <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-cyan-400/15 text-cyan-300">
                  <Icon className="size-5 animate-[float_5s_ease-in-out_infinite]" aria-hidden />
                </span>
                <span className="font-bold text-white">{a.title}</span>
                <span className="mt-1 text-sm text-white/75">{a.text}</span>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-semibold text-cyan-300">
                  <RotateCw className="size-3.5" aria-hidden />
                  {howLabel}
                </span>
              </span>
              {/* Verso : l'explication simple */}
              <span className="absolute inset-0 flex flex-col justify-center rounded-3xl border border-cyan-300/30 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 p-5 [backface-visibility:hidden] [transform:rotateY(180deg)]" aria-hidden={!flipped}>
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">{howLabel}</span>
                <span className="mt-2 text-sm leading-relaxed text-white">{a.how}</span>
              </span>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
