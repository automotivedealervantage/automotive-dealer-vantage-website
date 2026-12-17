"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { MAX_MESSAGE, SATISFACTION, stars, type PortalTicket } from "@/lib/complaints";
import { formatTimestamp } from "@/lib/dates";
import { closeComplaintAction, reopenComplaintAction, resumeTicketAction, trackComplaintAction } from "@/server/portal/complaints.actions";
import { call, Facts, failed, Field, keepProof, keptProof, Loading, Problem, TIMED_OUT, val } from "./ComplaintParts";

export function ComplaintTrack() {
  const [found, setFound] = useState<{ token: string; ticket: PortalTicket } | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    start(async () => {
      const token = keptProof("ticket");
      if (token) {
        const r = await call(() => resumeTicketAction(token));
        if (failed(r)) setError(r.error);
        else if (r.ticket) setFound({ token, ticket: r.ticket });
        else {
          keepProof("ticket", "");
          setError(TIMED_OUT);
        }
      }
      setReady(true);
    });
  }, []);

  function track(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const r = await call(() => trackComplaintAction({ ticketNo: val(f, "ticketNo"), vehicleNo: val(f, "vehicleNo") }));
      if (failed(r)) setError(r.error);
      else {
        keepProof("ticket", r.token);
        setFound(r);
      }
    });
  }

  function leave() {
    keepProof("ticket", "");
    setFound(null);
  }

  if (found) return <Ticket token={found.token} ticket={found.ticket} onChange={(ticket) => setFound({ ...found, ticket })} onBack={leave} />;
  if (!ready) return <Loading />;
  return (
    <form className="cmp-card" onSubmit={track}>
      <h2>Track your complaint</h2>
      <Field id="ticketNo" label="Complaint number" required hint="For example CMP-2026-000001">
        <input id="ticketNo" name="ticketNo" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="ticketNo-msg" />
      </Field>
      <Field id="vehicleNo" label="Registration number or frame number" required hint="Any one of the two, the full number">
        <input id="vehicleNo" name="vehicleNo" required maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="vehicleNo-msg" />
      </Field>
      <Problem text={error} />
      <button className="btn btn-primary btn-lg cmp-submit" disabled={pending}>
        {pending ? "Searching…" : "Track complaint"}
      </button>
    </form>
  );
}

const EVENT_TITLE: Record<string, string> = {
  Open: "Complaint received",
  "In Process": "Work started",
  "Public reply": "Reply to you",
  Resolved: "Marked as resolved",
  Reopened: "You said it is not resolved",
  Closed: "You closed the complaint",
};

/** The browser's print dialog (Save as PDF); the file is named after the complaint. */
function printTicket(ticketNo: string) {
  const title = document.title;
  window.addEventListener("afterprint", () => (document.title = title), { once: true });
  document.title = ticketNo;
  window.print();
}

function Ticket({ token, ticket: t, onChange, onBack }: { token: string; ticket: PortalTicket; onChange: (t: PortalTicket) => void; onBack: () => void }) {
  return (
    <div className="cmp-card">
      <div className="cmp-card-head">
        <h2>{t.ticketNo}</h2>
        <span className={`cmp-status is-${t.status.toLowerCase().replace(" ", "-")}`}>{t.status}</span>
      </div>
      {t.status === "Resolved" && <Answer token={token} ticket={t} onChange={onChange} />}
      {t.status === "Closed" && (
        <div className="cmp-box">
          <b>
            Your rating: <span aria-hidden="true">{stars(t.rating)}</span> {t.rating}/5, {t.satisfaction}
          </b>
          {t.resolvedByName && <p>Resolved by {t.resolvedByName}</p>}
          {t.feedback && <p className="cmp-text">{t.feedback}</p>}
        </div>
      )}
      <h3>{t.subject}</h3>
      <p className="cmp-text">{t.description}</p>
      {t.files.length > 0 && <p className="cmp-note">Files sent: {t.files.join(", ")}</p>}
      <Facts
        items={[
          ["Complaint about", `${t.groupName} / ${t.typeName}`],
          ["Submitted on", formatTimestamp(t.createdAt)],
          ["Dealer", t.dealerName],
          ["Branch", t.branchName],
          ["Customer", t.customerName],
          ["Registration no.", t.registrationNo],
          ["Frame no.", t.frameNo],
          ["Model", t.model],
        ]}
      />
      <h3>Progress</h3>
      <ol className="cmp-timeline">
        {t.events.map((e, i) => (
          <li key={i}>
            <b>{EVENT_TITLE[e.type] ?? e.type}</b>
            {e.text && <p className="cmp-text">{e.text}</p>}
            <small>{formatTimestamp(e.at)}</small>
          </li>
        ))}
      </ol>
      <button type="button" className="btn cmp-btn" onClick={() => printTicket(t.ticketNo)}>
        Print / Save as PDF
      </button>
      <button type="button" className="cmp-link" onClick={onBack}>
        Track another complaint
      </button>
    </div>
  );
}

/** Shown only while the complaint is Resolved: close with a rating, or send it back. */
function Answer({ token, ticket, onChange }: { token: string; ticket: PortalTicket; onChange: (t: PortalTicket) => void }) {
  const [mode, setMode] = useState<"" | "close" | "reopen">("");
  const [rating, setRating] = useState(0);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = val(new FormData(e.currentTarget), "text");
    if (mode === "close" && !rating) return setError("Select a rating from 1 to 5 stars.");
    setError("");
    start(async () => {
      const r = await call(() => (mode === "close" ? closeComplaintAction(token, rating, text) : reopenComplaintAction(token, text)));
      if (failed(r)) setError(r.error);
      else onChange(r.ticket);
    });
  }

  function choose(next: "close" | "reopen") {
    setMode(next);
    setError("");
  }

  return (
    <div className="cmp-box">
      <b>This complaint is marked as resolved.</b>
      {ticket.resolution && <p className="cmp-text">{ticket.resolution}</p>}
      {ticket.resolvedByName && <p>Resolved by {ticket.resolvedByName}</p>}
      <p>Is your problem solved?</p>
      <div className="cmp-answer">
        <button type="button" className={`btn ${mode === "close" ? "btn-primary" : "cmp-btn"}`} aria-pressed={mode === "close"} disabled={pending} onClick={() => choose("close")}>
          Yes, close it
        </button>
        <button type="button" className={`btn ${mode === "reopen" ? "btn-primary" : "cmp-btn"}`} aria-pressed={mode === "reopen"} disabled={pending} onClick={() => choose("reopen")}>
          No, not resolved
        </button>
      </div>
      {mode && (
        <form key={mode} onSubmit={send}>
          {mode === "close" && (
            <fieldset className="cmp-stars">
              <legend>Rate the service{ticket.resolvedByName ? ` by ${ticket.resolvedByName}` : ""}</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= rating ? "is-on" : ""} title={SATISFACTION[n]}>
                  <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} of 5, ${SATISFACTION[n]}`} />
                  <span aria-hidden="true">★</span>
                </label>
              ))}
              <small aria-live="polite">{rating ? SATISFACTION[rating] : "Select 1 to 5 stars"}</small>
            </fieldset>
          )}
          <Field id="text" label={mode === "close" ? "Feedback (optional)" : "What is still not right? (optional)"}>
            <textarea id="text" name="text" rows={3} maxLength={MAX_MESSAGE} />
          </Field>
          <Problem text={error} />
          <button className="btn btn-primary btn-lg cmp-submit" disabled={pending}>
            {pending ? "Sending…" : mode === "close" ? "Submit rating and close" : "Send it back"}
          </button>
        </form>
      )}
    </div>
  );
}
