import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cardOrigin, cardUrl, employeeCards, fullName, getCard } from "../../../lib/cards";
import { CardActions } from "../card-actions";
import { CardDepth } from "../card-depth";
import "../card.css";
import "../viewport-refinement.css";
import "../email-refinement.css";

type Props = { params: Promise<{ employee: string }> };
export const viewport: Viewport = {
  themeColor: "#efeee9",
  colorScheme: "light",
  viewportFit: "cover",
};
export function generateStaticParams() {
  return Object.keys(employeeCards).map(employee => ({ employee }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = getCard((await params).employee);
  if (!card) return { title: "Card not found", robots: { index: false, follow: false } };
  const title = `${fullName(card)} | ${card.company}`;
  const description = `${card.title} at ${card.company}. Save contact details or connect by phone, text, or email.`;
  const canonical = cardUrl(card);
  const image = {
    url: new URL("/card-assets/poc-social-card.png", cardOrigin).href,
    type: "image/png", width: 1200, height: 630, alt: `${card.company} official wordmark on ivory marble`,
  };
  return {
    title, description, alternates: { canonical },
    openGraph: { title, description, url: canonical, siteName: card.company, locale: "en_US",
      type: "profile", firstName: card.firstName, lastName: card.lastName, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image.url, alt: image.alt }] },
  };
}
export default async function EmployeePage({ params }: Props) {
  const card = getCard((await params).employee);
  if (!card) notFound();
  return (
    <>
    {/* Disable motion before first paint on uncached browser history restores. */}
    <style id="poc-history-motion" media="not all" suppressHydrationWarning>
      {".poc-card .poc-card__surface,.poc-card .poc-card__bezel::after{animation:none!important}"}
    </style>
    <script dangerouslySetInnerHTML={{ __html:
      "if(performance.getEntriesByType?.('navigation')[0]?.type==='back_forward')document.getElementById('poc-history-motion').media='all'",
    }} />
    <main className="poc-card">
      <article className="poc-card__surface" aria-labelledby="card-name">
        <CardDepth />
        <header className="poc-card__identity">
          <span className="poc-card__detail" aria-hidden="true" />
          <h1 id="card-name">{fullName(card)}</h1>
          <p className="poc-card__title">{card.title}</p>
          <div className="poc-card__rule" aria-hidden="true" />
        </header>
        <CardActions card={card} />
        <noscript><p className="poc-card__noscript">To share this card, copy this address: <a href={cardUrl(card)}>{cardUrl(card)}</a></p></noscript>
        <footer className="poc-card__footer">
          <div className="poc-card__rule" aria-hidden="true" />
          {/* Pre-sized wordmarks preserve the approved alpha edges and avoid server recompression. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="poc-card__logo" src="/card-assets/poc-wordmark-640.webp"
            srcSet="/card-assets/poc-wordmark-640.webp 640w, /card-assets/poc-wordmark-960.webp 960w, /card-assets/poc-wordmark.webp 1210w"
            sizes="(max-width: 365px) 76vw, (max-width: 579px) 304px, 285px"
            width={1210} height={275} decoding="async" fetchPriority="low" alt={card.company} />
        </footer>
      </article>
    </main>
    </>
  );
}
