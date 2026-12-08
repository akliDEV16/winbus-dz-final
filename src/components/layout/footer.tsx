import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./logo";

export const CONTACT_PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+213 26 00 00 00";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@winbus.dz";

export async function Footer() {
  const t = await getTranslations("footer");
  const nav = await getTranslations("nav");
  const c = await getTranslations("contact");
  return (
    <footer className="relative mt-20 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-3 max-w-md text-sm text-muted">{t("about")}</p>
          <p className="mt-3 max-w-md text-xs text-muted">🔒 {t("privacy")}</p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{t("product")}</p>
          <ul className="space-y-2 text-sm text-muted">
            <li><Link className="hover:text-primary" href="/voyages">{nav("book")}</Link></li>
            <li><Link className="hover:text-primary" href="/carte">{nav("map")}</Link></li>
            <li><Link className="hover:text-primary" href="/itineraire">{nav("route")}</Link></li>
            <li><Link className="hover:text-primary" href="/lignes">{nav("lines")}</Link></li>
            <li><Link className="hover:text-primary" href="/avis">{nav("reviews")}</Link></li>
            <li><Link className="hover:text-primary" href="/a-propos">{nav("about")}</Link></li>
            <li><Link className="hover:text-primary" href="/confidentialite">{nav("privacy")}</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">{t("help")}</p>
          <ul className="space-y-2 text-sm text-muted">
            <li className="flex items-center gap-2"><Phone className="size-4 shrink-0" aria-hidden /><a href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`} className="hover:text-primary" dir="ltr">{CONTACT_PHONE}</a></li>
            <li className="flex items-center gap-2"><Mail className="size-4 shrink-0" aria-hidden /><a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-primary">{CONTACT_EMAIL}</a></li>
            <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />{c("address")}</li>
            <li><Link className="font-semibold text-primary hover:underline" href="/contact">{nav("contact")}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted sm:px-6">
          <p>{t("rights")}</p>
          <p>{t("madeIn")}</p>
        </div>
      </div>
    </footer>
  );
}
