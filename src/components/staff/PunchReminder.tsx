"use client";

import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isoFromIST, istTime, PUNCH_ALERT_MIN } from "@/lib/attendance";
import { todayIST } from "@/lib/dates";

const CHECK_MS = 15_000;
/** a phone that was asleep at the alert time still shows it for this long after the deadline */
const LATE_MS = 30 * 60_000;

async function phoneNotification(title: string, body: string, tag: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body, tag, icon: "/staff/icon-192.png", badge: "/staff/icon-192.png", vibrate: [300, 150, 300], requireInteraction: true };
  try {
    const worker = await navigator.serviceWorker?.getRegistration("/staff/");
    if (worker) await worker.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    /* the pop-up in the app is still shown */
  }
}

/**
 * Reminds the employee 5 minutes before the last punch-in time and before the
 * end of the shift. It runs in the app itself, so the app must be open (also in
 * the background); a closed app would need an outside push service.
 */
export function PunchReminder({ employeeId, date, inBy, outBy, serverNow }: { employeeId: string; date: string; inBy: string | null; outBy: string | null; serverNow: string }) {
  const router = useRouter();
  const [shown, setShown] = useState<{ kind: "in" | "out"; by: string; late: boolean } | null>(null);
  const asked = useRef("");

  useEffect(() => {
    // the server's clock counts, not the phone's
    const offset = Date.parse(serverNow) - Date.now();
    const check = () => {
      const now = Date.now() + offset;
      const today = todayIST(new Date(now));
      if (today !== date) {
        // the app stayed open overnight: load the new day once
        if (asked.current !== today) {
          asked.current = today;
          router.refresh();
        }
        return;
      }
      for (const [kind, by] of [
        ["in", inBy],
        ["out", outBy],
      ] as const) {
        if (!by) continue;
        const at = Date.parse(by);
        if (now < at - PUNCH_ALERT_MIN * 60_000 || now > at + LATE_MS) continue;
        const key = `adv-punch-alert|${employeeId}|${kind}`;
        const stamp = `${date}|${by}`;
        try {
          if (localStorage.getItem(key) === stamp) continue;
          localStorage.setItem(key, stamp);
        } catch {
          if (asked.current === key + stamp) continue; // storage blocked: once per open page
          asked.current = key + stamp;
        }
        const late = now > at;
        setShown({ kind, by, late });
        navigator.vibrate?.([300, 150, 300]);
        void phoneNotification(kind === "in" ? "Time to punch in" : "Time to punch out", text(kind, by, late), `adv-punch-${kind}`);
      }
    };
    const first = setTimeout(check, 0);
    const id = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [employeeId, date, inBy, outBy, serverNow, router]);

  // already punched meanwhile
  if (!shown || !(shown.kind === "in" ? inBy : outBy)) return null;
  return (
    <div className="st-scan" role="alertdialog" aria-modal="true" aria-labelledby="rem-title">
      <div className="st-card st-result t-orange">
        <span className="st-result-mark" aria-hidden="true">
          !
        </span>
        <h2 id="rem-title">{shown.kind === "in" ? "Time to punch in" : "Time to punch out"}</h2>
        <p>{text(shown.kind, shown.by, shown.late)}</p>
        <Link href="/staff" className="st-btn block" onClick={() => setShown(null)}>
          OK
        </Link>
      </div>
    </div>
  );
}

function text(kind: "in" | "out", by: string, late: boolean): string {
  if (kind === "in") return late ? `The last time to punch in was ${istTime(by)}. Please punch in now.` : `The last time to punch in is ${istTime(by)}. Please punch in now.`;
  return late ? `Your shift ended at ${istTime(by)}. Remember to punch out.` : `Your shift ends at ${istTime(by)}. Remember to punch out before you leave.`;
}

/** Home screen: when the reminders come, and the button that lets the phone show them. */
export function PhoneAlerts({ shiftStart, shiftEnd, graceMin }: { shiftStart: string; shiftEnd: string; graceMin: number }) {
  const [permission, setPermission] = useState<NotificationPermission | "none" | "">("");
  useEffect(() => {
    const t = setTimeout(() => setPermission("Notification" in window ? Notification.permission : "none"), 0);
    return () => clearTimeout(t);
  }, []);
  const at = (hhmm: string, plus: number) => {
    const iso = isoFromIST("2026-01-01", hhmm);
    return iso ? istTime(new Date(Date.parse(iso) + (plus - PUNCH_ALERT_MIN) * 60_000).toISOString()) : "Not set";
  };
  return (
    <section className="st-card">
      <h2>Punch reminders</h2>
      {shiftStart || shiftEnd ? (
        <div className="st-list">
          <div>
            <span>Punch in reminder</span>
            <b>{at(shiftStart, graceMin)}</b>
          </div>
          <div>
            <span>Punch out reminder</span>
            <b>{at(shiftEnd, 0)}</b>
          </div>
        </div>
      ) : (
        <p className="st-muted">Your branch has not set the shift time yet, so there are no reminders.</p>
      )}
      {permission === "default" && (
        <button type="button" className="st-btn block" style={{ marginTop: 10 }} onClick={async () => setPermission(await Notification.requestPermission())}>
          Allow phone notifications
        </button>
      )}
      <p className="st-muted" style={{ margin: "10px 0 0" }}>
        {permission === "denied" ? "Notifications are blocked for this app in your phone settings. The reminder still shows inside the app. " : ""}
        Keep the app open to get the reminder: it cannot come when the app is closed.
      </p>
    </section>
  );
}
