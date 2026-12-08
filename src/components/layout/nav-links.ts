import { Bell, Bus, History, Home, LayoutDashboard, Map, MessageCircle, Mic, PackageSearch, QrCode, Route, Siren, SteeringWheel, Ticket, TicketCheck, User } from "lucide-react";

/** Pages publiques (barre du haut) */
export const PUBLIC_LINKS = [
  { href: "/", key: "home", icon: Home },
  { href: "/voyages", key: "book", icon: Ticket },
  { href: "/carte", key: "map", icon: Map },
  { href: "/itineraire", key: "route", icon: Route },
  { href: "/lignes", key: "lines", icon: Bus },
  { href: "/contact", key: "contact", icon: MessageCircle },
] as const;

/** Espace voyageur : une page par fonctionnalité */
export const SPACE_LINKS = [
  { href: "/espace", key: "dashboard", icon: LayoutDashboard },
  { href: "/voyages", key: "book", icon: Ticket },
  { href: "/espace/reservations", key: "myTrips", icon: TicketCheck },
  { href: "/carte", key: "map", icon: Map },
  { href: "/itineraire", key: "route", icon: Route },
  { href: "/lignes", key: "lines", icon: Bus },
  { href: "/espace/signaler", key: "report", icon: Siren },
  { href: "/espace/objets-perdus", key: "lost", icon: PackageSearch },
  { href: "/espace/assistant", key: "assistant", icon: Mic },
  { href: "/espace/notifications", key: "notifications", icon: Bell },
  { href: "/espace/profil", key: "profile", icon: User },
] as const;

/** Espace chauffeur : uniquement ce qui sert à son travail */
export const DRIVER_LINKS = [
  { href: "/espace/chauffeur", key: "driverHome", icon: SteeringWheel },
  { href: "/espace/chauffeur/scanner", key: "scanner", icon: QrCode },
  { href: "/espace/chauffeur/historique", key: "history", icon: History },
  { href: "/espace/notifications", key: "notifications", icon: Bell },
  { href: "/espace/profil", key: "profile", icon: User },
] as const;

/** Onglets du bas sur téléphone */
export const TAB_LINKS = [
  { href: "/voyages", key: "book", icon: Ticket },
  { href: "/espace/reservations", key: "myTrips", icon: TicketCheck },
  { href: "/carte", key: "map", icon: Map },
  { href: "/espace/assistant", key: "assistant", icon: Mic },
  { href: "/espace", key: "dashboard", icon: LayoutDashboard },
] as const;

export const DRIVER_TABS = [
  { href: "/espace/chauffeur", key: "driverHome", icon: SteeringWheel },
  { href: "/espace/chauffeur/scanner", key: "scanner", icon: QrCode },
  { href: "/espace/chauffeur/historique", key: "history", icon: History },
  { href: "/espace/profil", key: "profile", icon: User },
] as const;
