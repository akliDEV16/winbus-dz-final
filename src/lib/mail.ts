import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envoi d'e-mails par SMTP (ex. Gmail + mot de passe d'application).
 * Sans configuration SMTP, le site passe en « mode démo » : le code s'affiche à l'écran.
 */
let transporter: Transporter | null = null;

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter(): Transporter | null {
  if (!mailConfigured()) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Gabarit HTML commun à tous les e-mails WinBus DZ */
export function emailLayout(opts: { locale: string; title: string; paragraphs: string[]; code?: string; button?: { label: string; href: string }; footer: string }) {
  const dir = opts.locale === "ar" ? "rtl" : "ltr";
  const align = dir === "rtl" ? "right" : "left";
  const body = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6;color:#1e3a5f;font-size:15px">${escape(p)}</p>`).join("");
  const code = opts.code
    ? `<div style="margin:22px 0;padding:18px;border-radius:14px;background:#e0f2fe;text-align:center;font-size:34px;letter-spacing:10px;font-weight:700;color:#0c4a6e;font-family:monospace" dir="ltr">${escape(opts.code)}</div>`
    : "";
  const button = opts.button
    ? `<p style="margin:22px 0"><a href="${escape(opts.button.href)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#0284c7;color:#ffffff;text-decoration:none;font-weight:600">${escape(opts.button.label)}</a></p>`
    : "";
  return `<!doctype html><html lang="${opts.locale}" dir="${dir}"><body style="margin:0;padding:24px;background:#f0f9ff;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #bae6fd;text-align:${align}">
<div style="padding:22px 26px;background:linear-gradient(135deg,#0c4a6e,#0284c7);color:#ffffff;font-size:22px;font-weight:700">🚌 WinBus DZ</div>
<div style="padding:26px">
<h1 style="margin:0 0 16px;font-size:20px;color:#0c4a6e">${escape(opts.title)}</h1>
${body}${code}${button}
</div>
<div style="padding:16px 26px;background:#f0f9ff;color:#64748b;font-size:12px">${escape(opts.footer)}</div>
</div></body></html>`;
}

export async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  const t = getTransporter();
  if (!t) {
    console.info(`[mode démo] e-mail non envoyé à ${to} : ${subject}`);
    return false;
  }
  try {
    await t.sendMail({ from: process.env.SMTP_FROM || `WinBus DZ <${process.env.SMTP_USER}>`, to, subject, html });
    return true;
  } catch (error) {
    console.error("Échec de l'envoi de l'e-mail", error);
    return false;
  }
}

/** Le code peut être affiché à l'écran seulement si l'e-mail n'a pas pu partir (mode démo) */
export function mayShowCode(sent: boolean): boolean {
  return !sent && process.env.DEMO_SHOW_CODE !== "false";
}
