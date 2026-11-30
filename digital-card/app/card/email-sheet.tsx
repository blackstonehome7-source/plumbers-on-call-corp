"use client";

import { useId, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Icon } from "./icons";

type EmailSheetProps = {
  email: string;
  name: string;
};

export function EmailSheet({ email, name }: EmailSheetProps) {
  const titleId = useId();
  const addressId = useId();
  const [status, setStatus] = useState("");
  const sheet = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const mailto = `mailto:${email}`;
  // Let the OS handle Gmail's HTTPS link when it has an app association.
  // Otherwise this opens the same Gmail web compose destination.
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`;

  function open(event: MouseEvent<HTMLAnchorElement>) {
    const dialog = sheet.current;
    if (!dialog || typeof dialog.showModal !== "function") return;
    event.preventDefault();
    if (dialog.open) return;
    setStatus("");
    dialog.showModal();
    closeButton.current?.focus({ preventScroll: true });
  }

  function dismiss() {
    sheet.current?.close();
  }

  async function copyEmail() {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(email);
        if (sheet.current?.open) setStatus("Email address copied.");
        return;
      } catch {
        if (!sheet.current?.open) return;
      }
    }

    const field = address.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(0, field.value.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      // The selected, read-only field stays available to copy manually.
    }
    if (copied) {
      copyButton.current?.focus({ preventScroll: true });
      setStatus("Email address copied.");
    } else {
      setStatus("Address selected. Use your device’s Copy command.");
    }
  }

  return (
    <>
      <a ref={trigger} className="poc-card__control" href={mailto} aria-label={`Email ${name}`} aria-haspopup="dialog" onClick={open}>
        <span className="poc-card__face">
          <Icon name="mail" />
          <span className="poc-card__label">Email</span>
        </span>
      </a>
      <dialog
        ref={sheet}
        className="poc-share-sheet poc-email-sheet"
        aria-labelledby={titleId}
        onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
      >
        <div className="poc-share-sheet__panel">
          <header className="poc-share-sheet__header">
            <h2 id={titleId}>Email {name}</h2>
            <button type="button" ref={closeButton} className="poc-share-sheet__close" aria-label="Close email sheet" onClick={dismiss}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <label className="poc-share-sheet__label" htmlFor={addressId}>Email address</label>
          <input id={addressId} type="text" ref={address} readOnly value={email} onFocus={event => event.currentTarget.select()} />
          <div className="poc-email-sheet__options">
            <a className="poc-email-sheet__option" href={mailto} onClick={dismiss}>
              <Icon name="mail" />
              <span>Email</span>
              <Icon name="arrow" />
            </a>
            <a className="poc-email-sheet__option" href={gmail} onClick={dismiss}>
              <Icon name="mail" />
              <span>Gmail</span>
              <Icon name="arrow" />
            </a>
          </div>
          <button type="button" ref={copyButton} className="poc-email-sheet__copy" onClick={copyEmail}>
            <Icon name="copy" /> Copy email address
          </button>
          <p className="poc-email-sheet__status" role="status">{status}</p>
        </div>
      </dialog>
    </>
  );
}
