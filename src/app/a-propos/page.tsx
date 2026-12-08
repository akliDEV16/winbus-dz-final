import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  BrainCircuit,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Database,
  FileText,
  Globe2,
  HeartHandshake,
  LayoutDashboard,
  Route,
  Scale,
  Server,
  ShieldCheck,
  SteeringWheel,
  TrendingDown,
  Users,
} from "lucide-react";
import { GuidedDemo } from "@/components/home/guided-demo";
import { Section } from "@/components/home/section";
import { Reveal } from "@/components/motion/reveal";
import { PageHeader, buttonClasses } from "@/components/ui";

type Item = { title: string; text: string };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  return { title: t("aboutTitle"), description: t("aboutLead") };
}

/** À propos : le problème, nos innovations, l'offre aux institutions, la conformité et l'équipe */
export default async function AboutPage() {
  const t = await getTranslations("landing");
  const teamName = process.env.NEXT_PUBLIC_TEAM_NAME || "WinBus DZ";
  const members = (process.env.NEXT_PUBLIC_TEAM_MEMBERS || "Akli").split(",").map((m) => m.trim()).filter(Boolean);
  const problems = t.raw("problems") as Item[];
  const gpsPoints = t.raw("gpsPoints") as string[];
  const b2g = t.raw("b2g") as Item[];
  const law = t.raw("law") as Item[];
  const impact = t.raw("impact") as Item[];
  const roadmap = t.raw("roadmap") as { when: string; text: string }[];
  const faqExtra = t.raw("faqExtra") as { q: string; a: string }[];
  const problemIcons = [Clock, AlertTriangle, Route, BarChart3];
  const b2gIcons = [LayoutDashboard, FileText, Cpu, Database];
  const lawIcons = [Scale, Server, Globe2, BrainCircuit];
  const impactIcons = [TrendingDown, BarChart3, HeartHandshake];

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <PageHeader title={t("aboutTitle")} subtitle={t("aboutLead")} icon={<Building2 className="size-5" />} />
      </div>

      {/* Problème */}
      <Section kicker={t("problemKicker")} title={t("problemTitle")} lead={t("problemLead")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {problems.map((p, i) => {
            const Icon = problemIcons[i];
            return (
              <Reveal key={p.title} delay={i * 0.08}>
                <div className="card h-full p-5 transition hover:-translate-y-1">
                  <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-danger/10 text-danger">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-bold">{p.title}</h3>
                  <p className="mt-1 text-sm text-muted">{p.text}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </Section>

      {/* Innovation : GPS du chauffeur */}
      <Section kicker={t("gpsKicker")} title={t("gpsTitle")}>
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <Reveal>
            <p className="text-lg text-muted">{t("gpsText")}</p>
            <ul className="mt-6 space-y-3">
              {gpsPoints.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                    <Check className="size-4" aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="relative mx-auto aspect-square max-w-sm overflow-hidden rounded-full">
              <div className="absolute inset-0 animate-[spin_18s_linear_infinite] rounded-full border-2 border-dashed border-primary/30" aria-hidden />
              <div className="absolute inset-10 animate-[spin_12s_linear_infinite_reverse] rounded-full border-2 border-dashed border-primary-2/40" aria-hidden />
              <div className="absolute inset-0 grid place-items-center">
                <div className="relative grid size-36 place-items-center rounded-[2rem] bg-gradient-to-br from-primary to-primary-2 text-white shadow-2xl shadow-primary/40">
                  <SteeringWheel className="size-16" aria-hidden />
                  <span className="absolute -end-2 -top-2 grid size-10 place-items-center rounded-full bg-success text-white shadow-lg">
                    <span className="absolute inset-0 animate-ping rounded-full bg-success/50" aria-hidden />
                    <BellRing className="relative size-5" aria-hidden />
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </Section>

      {/* Démo guidée */}
      <Section id="demo" kicker={t("demoKicker")} title={t("demoTitle")} lead={t("demoLead")}>
        <GuidedDemo videoUrl={process.env.NEXT_PUBLIC_DEMO_VIDEO_URL || null} />
      </Section>

      {/* Offre institutions (B2G) */}
      <Section kicker={t("b2gKicker")} title={t("b2gTitle")} lead={t("b2gLead")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {b2g.map((a, i) => {
            const Icon = b2gIcons[i];
            return (
              <Reveal key={a.title} delay={i * 0.08}>
                <div className="animated-border h-full p-5">
                  <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-bold">{a.title}</h3>
                  <p className="mt-1 text-sm text-muted">{a.text}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
        <Reveal delay={0.2}>
          <p className="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-2xl bg-primary/8 p-4 text-sm">
            <Building2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            {t("modelNote")}
          </p>
        </Reveal>
      </Section>

      {/* Conformité à la loi algérienne */}
      <Section kicker={t("lawKicker")} title={t("lawTitle")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {law.map((a, i) => {
            const Icon = lawIcons[i];
            return (
              <Reveal key={a.title} delay={i * 0.08}>
                <div className="card h-full p-5">
                  <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-success/12 text-success">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-bold">{a.title}</h3>
                  <p className="mt-1 text-sm text-muted">{a.text}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
        <p className="mt-6 text-center">
          <Link href="/confidentialite" className={buttonClasses("outline")}>
            <ShieldCheck className="size-4" aria-hidden />
            {t("lawLink")}
          </Link>
        </p>
      </Section>

      {/* Impact et feuille de route */}
      <Section kicker={t("impactKicker")} title={t("impactTitle")}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            {impact.map((a, i) => {
              const Icon = impactIcons[i];
              return (
                <Reveal key={a.title} delay={i * 0.08}>
                  <div className="card flex gap-4 p-5">
                    <Icon className="size-7 shrink-0 text-primary" aria-hidden />
                    <div>
                      <h3 className="font-bold">{a.title}</h3>
                      <p className="mt-1 text-sm text-muted">{a.text}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
          <Reveal delay={0.1}>
            <ol className="card relative space-y-6 border-s-0 p-6">
              {roadmap.map((r, i) => (
                <li key={r.when} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-2 font-bold text-white">{i + 1}</span>
                  <div>
                    <p className="flex items-center gap-2 font-bold">
                      <CalendarClock className="size-4 text-primary" aria-hidden />
                      {r.when}
                    </p>
                    <p className="text-sm text-muted">{r.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </Section>

      {/* Équipe */}
      <Section kicker={t("teamKicker")} title={t("teamTitle", { name: teamName })} lead={t("teamLead")}>
        <div className="flex flex-wrap justify-center gap-4">
          {members.map((m, i) => (
            <Reveal key={m} delay={i * 0.06}>
              <div className="card flex w-40 flex-col items-center gap-2 p-5 text-center">
                <span className="grid size-16 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-2 text-2xl font-black text-white">{m.slice(0, 1).toUpperCase()}</span>
                <p className="font-semibold">{m}</p>
                <Users className="size-4 text-muted" aria-hidden />
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Questions des institutions */}
      <Section kicker={t("faqKicker")} title={t("faqTitle")}>
        <div className="mx-auto max-w-3xl space-y-3">
          {faqExtra.map((f) => (
            <details key={f.q} className="card group p-0 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between gap-3 p-5 font-semibold">
                {f.q}
                <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" aria-hidden />
              </summary>
              <p className="px-5 pb-5 text-sm text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}
