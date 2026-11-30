"use client";
import { useRef, useState } from "react";
import type { EmployeeCard } from "../../lib/cards";
import { cardUrl, fullName } from "../../lib/cards";
import { EmailSheet } from "./email-sheet";
import { Icon } from "./icons";

export function CardActions({ card }: { card: EmployeeCard }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const sharing = useRef(false);
  const url = cardUrl(card);

  function openShareSheet() {
    setCopyStatus("");
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      closeButton.current?.focus({ preventScroll: true });
    }
  }

  function selectLink() {
    const input = linkInput.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(0, input.value.length);
  }

  async function copyLink() {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        if (dialog.current?.open) setCopyStatus("Link copied.");
        return;
      } catch {
        if (!dialog.current?.open) return;
      }
    }
    // A selected read-only field still supports manual copy over plain HTTP
    // when the browser declines the user-initiated legacy clipboard command.
    selectLink();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* Manual selection remains available. */ }
    if (copied) {
      copyButton.current?.focus({ preventScroll: true });
      setCopyStatus("Link copied.");
    } else {
      setCopyStatus("Link selected. Touch and hold it, then choose Copy.");
    }
  }

  async function share() {
    if (sharing.current) return;
    sharing.current = true; setBusy(true); setMessage("");
    try {
      if (window.isSecureContext && typeof navigator.share === "function") {
        try {
          await navigator.share({ title: `${fullName(card)} | ${card.company}`, text: `Connect with ${fullName(card)}, ${card.title} at ${card.company}.`, url });
          setMessage("Shared successfully.");
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") setMessage("Sharing cancelled.");
          else openShareSheet();
        }
      } else openShareSheet();
    } finally { sharing.current = false; setBusy(false); }
  }
  const websiteFace = (
    <span className="poc-card__face">
      <Icon name="globe" />
      <span className="poc-card__label">{card.website ? "Visit Our Website" : "Website Coming Soon"}</span>
      {card.website ? <Icon name="arrow" /> : <span aria-hidden="true" />}
    </span>
  );
  return (<>
    <section className="poc-card__actions" aria-label={`Connect with ${fullName(card)}`}>
      <a className="poc-card__control poc-card__save" href={`/card/${card.slug}/contact.vcf`}>
        <span className="poc-card__face"><Icon name="contact" /><span className="poc-card__label">Save Contact</span><Icon name="download" /></span>
      </a>
      <div className="poc-card__quick">
        <a className="poc-card__control" href={`tel:${card.phone}`} aria-label={`Call ${fullName(card)}`}><span className="poc-card__face"><Icon name="phone" /><span className="poc-card__label">Call</span></span></a>
        <a className="poc-card__control" href={`sms:${card.phone}`} aria-label={`Text ${fullName(card)}`}><span className="poc-card__face"><Icon name="text" /><span className="poc-card__label">Text</span></span></a>
        <EmailSheet email={card.email} name={fullName(card)} />
        <button ref={shareButton} className="poc-card__control" type="button" onClick={share} aria-busy={busy} aria-disabled={busy}><span className="poc-card__face"><Icon name="share" /><span className="poc-card__label">Share</span></span></button>
      </div>
      {card.website
        ? <a className="poc-card__control poc-card__website" href={card.website}>{websiteFace}</a>
        : <button className="poc-card__control poc-card__website" type="button" disabled>{websiteFace}</button>}
      <div className="poc-card__feedback">
        <p role="status" aria-live="polite" aria-atomic="true">{message}</p>
      </div>
    </section>
    <dialog
      ref={dialog}
      className="poc-share-sheet"
      aria-labelledby="card-share-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onClose={() => shareButton.current?.focus({ preventScroll: true })}
    >
      <div className="poc-share-sheet__panel">
        <header className="poc-share-sheet__header">
          <h2 id="card-share-title">Share Contact</h2>
          <button ref={closeButton} type="button" className="poc-share-sheet__close" aria-label="Close share sheet" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <label className="poc-share-sheet__label" htmlFor="share-link">Card link</label>
        <input ref={linkInput} id="share-link" type="url" readOnly value={url} onFocus={event => event.currentTarget.select()} />
        <button ref={copyButton} type="button" className="poc-share-sheet__copy" onClick={copyLink}>Copy Link</button>
        <p className="poc-share-sheet__status" role="status" aria-live="polite" aria-atomic="true">{copyStatus}</p>
      </div>
    </dialog>
  </>);
}
