"use client";

import { ArrowDownUp, ArrowRight, BellRing, Bus, CalendarDays, Clock, Heart, ListOrdered, MapPin, Search, Star, Ticket, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import type { Geo, TripOffer } from "@/lib/booking";
import { Alert, Badge, Button, Card, Field, Input, Select, buttonClasses } from "@/components/ui";
import { api, cn } from "@/lib/utils";

function todayInAlgiers() {
  return new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
}

function CommuneSelect({ geo, wilayaId, value, onChange, id, label }: { geo: Geo; wilayaId: number; value: string; onChange: (v: string) => void; id: string; label: string }) {
  const t = useTranslations("booking");
  const dairas = geo.dairas.filter((d) => d.wilayaId === wilayaId);
  const communes = geo.communes.filter((c) => c.wilayaId === wilayaId);
  return (
    <Field label={label} htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">{t("selectCommune")}</option>
        {dairas.length
          ? dairas.map((d) => (
              <optgroup key={d.id} label={t("daira", { name: d.name })}>
                {communes
                  .filter((c) => c.dairaId === d.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            ))
          : null}
        {communes
          .filter((c) => !c.dairaId || !dairas.some((d) => d.id === c.dairaId))
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </Select>
    </Field>
  );
}

/** Recherche et réservation : wilaya → commune → destination → date → places */
export function BookingSearch({
  geo,
  canBook,
  loggedIn,
  popular,
  favorites = [],
}: {
  geo: Geo;
  canBook: boolean;
  loggedIn: boolean;
  popular: { from: number; to: number; label: string }[];
  favorites?: { from: number; to: number; label: string; times: number }[];
}) {
  const to_ = useTranslations("ops");
  const [waiting, setWaiting] = useState<string[]>([]);
  const [openStops, setOpenStops] = useState<string | null>(null);
  const t = useTranslations("booking");
  const te = useTranslations("errors");
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const tizi = geo.communes.find((c) => c.wilayaId === 15 && c.name === "Tizi Ouzou");
  const [fromWilaya, setFromWilaya] = useState(15);
  const [from, setFrom] = useState(tizi ? String(tizi.id) : "");
  const [toWilaya, setToWilaya] = useState(16);
  const [to, setTo] = useState(String(geo.communes.find((c) => c.wilayaId === 16)?.id ?? ""));
  const [date, setDate] = useState(todayInAlgiers());
  const [seats, setSeats] = useState(1);
  const [offers, setOffers] = useState<TripOffer[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState<string | null>(null);
  const communeName = useMemo(() => new Map(geo.communes.map((c) => [c.id, c.name])), [geo]);
  const wName = (id: number) => {
    const w = geo.wilayas.find((x) => x.id === id);
    return w ? `${String(w.id).padStart(2, "0")} · ${locale === "ar" ? w.nameAr : w.nameFr}` : "";
  };

  const search = async (f = from, tt = to) => {
    if (!f || !tt || f === tt) return;
    setLoading(true);
    const res = await api<{ offers: TripOffer[] }>(`/api/trajets?from=${f}&to=${tt}&date=${date}&seats=${seats}`);
    setLoading(false);
    if (!res.ok) return toast.error(te(res.error as never));
    setOffers(res.data.offers);
  };

  const book = async (o: TripOffer) => {
    if (!loggedIn) return router.push("/connexion?next=/voyages");
    const key = `${o.routeId}-${o.direction}-${o.departAt}`;
    setBooking(key);
    const res = await api<{ reservationId: number }>("/api/reservations", { body: { routeId: o.routeId, direction: o.direction, departAt: o.departAt, seats } });
    setBooking(null);
    if (!res.ok) return toast.error(te(res.error as never));
    toast.success(t("success"));
    router.push(`/espace/reservations/${res.data.reservationId}`);
  };

  const swap = () => {
    setFromWilaya(toWilaya);
    setToWilaya(fromWilaya);
    setFrom(to);
    setTo(from);
  };

  const duration = (ms: number) => {
    const m = Math.round(ms / 60000);
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <form
          className="card space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
        >
          <Field label={t("fromWilaya")} htmlFor="fw">
            <Select
              id="fw"
              value={fromWilaya}
              onChange={(e) => {
                setFromWilaya(Number(e.target.value));
                setFrom("");
              }}
            >
              {geo.wilayas.map((w) => (
                <option key={w.id} value={w.id}>
                  {wName(w.id)}
                </option>
              ))}
            </Select>
          </Field>
          <CommuneSelect geo={geo} wilayaId={fromWilaya} value={from} onChange={setFrom} id="fc" label={t("fromCommune")} />
          <div className="flex justify-center">
            <button type="button" onClick={swap} className="grid size-9 place-items-center rounded-full border border-border bg-surface hover:bg-surface-2" aria-label="⇅">
              <ArrowDownUp className="size-4" />
            </button>
          </div>
          <Field label={t("toWilaya")} htmlFor="tw">
            <Select
              id="tw"
              value={toWilaya}
              onChange={(e) => {
                setToWilaya(Number(e.target.value));
                setTo("");
              }}
            >
              {geo.wilayas.map((w) => (
                <option key={w.id} value={w.id}>
                  {wName(w.id)}
                </option>
              ))}
            </Select>
          </Field>
          <CommuneSelect geo={geo} wilayaId={toWilaya} value={to} onChange={setTo} id="tc" label={t("toCommune")} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("date")} htmlFor="date">
              <Input id="date" type="date" required min={todayInAlgiers()} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={t("seats")} htmlFor="seats">
              <Select id="seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button type="submit" className="w-full" loading={loading} disabled={!from || !to || from === to}>
            <Search className="size-4" aria-hidden />
            {loading ? t("searching") : t("search")}
          </Button>
          <p className="text-xs text-muted">{t("demoNote")}</p>
        </form>
        {favorites.length > 0 && (
          <Card className="border-primary/30 bg-primary/5 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Heart className="size-4 fill-primary text-primary" aria-hidden />
              {to_("favorites")}
            </p>
            <p className="mb-2 text-xs text-muted">{to_("favoritesHint")}</p>
            <div className="flex flex-wrap gap-2">
              {favorites.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    const fc = geo.communes.find((c) => c.id === p.from);
                    const tc = geo.communes.find((c) => c.id === p.to);
                    if (!fc || !tc) return;
                    setFromWilaya(fc.wilayaId);
                    setToWilaya(tc.wilayaId);
                    setFrom(String(fc.id));
                    setTo(String(tc.id));
                    search(String(fc.id), String(tc.id));
                  }}
                  className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
                >
                  {p.label} · {to_("times", { count: p.times })}
                </button>
              ))}
            </div>
          </Card>
        )}
        {popular.length > 0 && (
          <Card className="p-4">
            <p className="mb-2 text-sm font-semibold">{t("popular")}</p>
            <div className="flex flex-wrap gap-2">
              {popular.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    const fc = geo.communes.find((c) => c.id === p.from);
                    const tc = geo.communes.find((c) => c.id === p.to);
                    if (!fc || !tc) return;
                    setFromWilaya(fc.wilayaId);
                    setToWilaya(tc.wilayaId);
                    setFrom(String(fc.id));
                    setTo(String(tc.id));
                    search(String(fc.id), String(tc.id));
                  }}
                  className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="space-y-3" aria-live="polite">
        {offers === null && (
          <Card className="flex min-h-64 flex-col items-center justify-center gap-3 text-center text-muted">
            <Ticket className="size-12 text-primary" aria-hidden />
            <p>{t("subtitle")}</p>
          </Card>
        )}
        {offers && <p className="text-sm font-semibold text-muted">{t("results", { count: offers.length })}</p>}
        {offers?.length === 0 && <Alert tone="warning">{t("noResults")}</Alert>}
        {offers?.map((o, i) => {
          const key = `${o.routeId}-${o.direction}-${o.departAt}`;
          const full = o.seatsLeft < seats;
          return (
            <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <p className="text-2xl font-black tabular-nums">{format.dateTime(o.departAt, { hour: "2-digit", minute: "2-digit" })}</p>
                    <p className="text-xs text-muted">{communeName.get(o.fromCommuneId)}</p>
                  </div>
                  <div className="flex flex-col items-center text-xs text-muted">
                    <Clock className="size-3.5" aria-hidden />
                    {duration(o.arriveAt - o.departAt)}
                    <ArrowRight className="size-4 text-primary rtl:-scale-x-100" aria-hidden />
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-black tabular-nums">{format.dateTime(o.arriveAt, { hour: "2-digit", minute: "2-digit" })}</p>
                    <p className="text-xs text-muted">{communeName.get(o.toCommuneId)}</p>
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-xs text-muted">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={o.kind === "interwilaya" ? "primary" : "success"}>
                      <Bus className="size-3" aria-hidden />
                      {o.kind === "interwilaya" ? t("interwilaya") : t("local")}
                    </Badge>
                    <Badge>{o.code}</Badge>
                    {o.rating !== null ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                        <Star className="size-3.5 fill-amber-400" aria-hidden />
                        {t("rating", { value: o.rating, count: o.reviews })}
                      </span>
                    ) : (
                      <span>{t("noRating")}</span>
                    )}
                  </div>
                  {o.via.length > 0 && (
                    <p className="flex items-center gap-1">
                      <MapPin className="size-3" aria-hidden />
                      {t("via", { cities: o.via.join(" · ") })}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenStops(openStops === key ? null : key)}
                    aria-expanded={openStops === key}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <ListOrdered className="size-3.5" aria-hidden />
                    {openStops === key ? t("hideStops") : t("showStops", { count: o.stops.length })}
                  </button>
                  {openStops === key && (
                    <motion.ol initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="relative ms-1.5 mt-2 space-y-2 border-s-2 border-primary/30 ps-4">
                      {o.stops.map((st, si) => (
                        <li key={st.name + si} className="relative flex items-center justify-between gap-3 text-xs">
                          <span className={cn("absolute -start-[23px] top-1 size-3 rounded-full border-2 border-primary bg-surface", (si === 0 || si === o.stops.length - 1) && "bg-primary")} aria-hidden />
                          <span className={cn((si === 0 || si === o.stops.length - 1) && "font-bold")}>{st.name}</span>
                          <span className="tabular-nums text-muted">{format.dateTime(st.at, { hour: "2-digit", minute: "2-digit" })}</span>
                        </li>
                      ))}
                    </motion.ol>
                  )}
                  <p className={cn("flex items-center gap-1", full && "font-semibold text-danger")}>
                    <Users className="size-3" aria-hidden />
                    {o.seatsLeft === 0 ? t("full") : t("seatsLeft", { count: o.seatsLeft })}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <div className="text-end">
                    <p className="text-lg font-bold text-primary">{t("total", { price: o.priceDa * seats })}</p>
                    <p className="text-xs text-muted">{t("perSeat", { price: o.priceDa })}</p>
                  </div>
                  {loggedIn && !canBook ? (
                    <span className="text-xs text-muted">{t("onlyPassengers")}</span>
                  ) : loggedIn ? (
                    full ? (
                      waiting.includes(key) ? (
                        <span className="max-w-56 text-xs font-medium text-success">{to_("waitlistDone")}</span>
                      ) : (
                        <Button
                          variant="outline"
                          loading={booking === key}
                          onClick={async () => {
                            setBooking(key);
                            const res = await api("/api/attente", { body: { routeId: o.routeId, direction: o.direction, departAt: o.departAt, seats } });
                            setBooking(null);
                            if (!res.ok) return toast.error(te(res.error as never));
                            setWaiting((w) => [...w, key]);
                            toast.success(to_("waitlistDone"));
                          }}
                        >
                          <BellRing className="size-4" aria-hidden />
                          {to_("waitlist")}
                        </Button>
                      )
                    ) : (
                      <Button onClick={() => book(o)} loading={booking === key}>
                        <Ticket className="size-4" aria-hidden />
                        {t("book")}
                      </Button>
                    )
                  ) : (
                    <Link href="/inscription" className={buttonClasses("primary", "md")}>
                      {t("loginToBook")}
                    </Link>
                  )}
                </div>
              </Card>
            </motion.div>
          );
        })}
        {offers && offers.length > 0 && (
          <p className="flex items-center gap-1 text-xs text-muted">
            <CalendarDays className="size-3.5" aria-hidden />
            {format.dateTime(new Date(date + "T12:00:00"), { dateStyle: "full" })}
          </p>
        )}
      </div>
    </div>
  );
}
