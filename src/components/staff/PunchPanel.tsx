"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { readQrCode, type GpsReading } from "@/lib/attendance";
import type { PunchResult } from "@/server/employee/actions";
import { Icon } from "@/components/Icon";
import { SelfieCamera } from "./SelfieCamera";

type Punch = (kind: "in" | "out", input: { gps: GpsReading | null; qr?: string; selfie: string }) => Promise<PunchResult>;

type Problem = "denied" | "unavailable";

/** Reads the location once, now (no tracking): GPS first, then the quicker network location if GPS finds nothing. */
function readLocation(): Promise<GpsReading | Problem> {
  const read = (options: PositionOptions) =>
    new Promise<GpsReading | Problem>((resolve) =>
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy, capturedAt: new Date(p.timestamp).toISOString() }),
        (e) => resolve(e.code === e.PERMISSION_DENIED ? "denied" : "unavailable"),
        options,
      ),
    );
  if (!("geolocation" in navigator)) return Promise.resolve("unavailable");
  return read({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }).then((r) => (r === "unavailable" ? read({ enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }) : r));
}

/** Branch QR: camera scan (read on the phone itself, on every browser), or the 6-character code typed in. */
function QrScanner({ onCode, onCancel }: { onCode: (code: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("Point the camera at the QR code on the branch screen.");
  const [camera, setCamera] = useState(true);
  const done = useRef(onCode);
  useEffect(() => {
    done.current = onCode;
  }, [onCode]);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    const typeInstead = (why: string) => {
      if (stopped) return;
      setCamera(false);
      setNote(`${why} Type the 6-character code shown under the QR.`);
    };
    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return typeInstead("The camera cannot be used here.");
      const [{ default: jsQR }, s] = await Promise.all([import("jsqr"), navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })]);
      if (stopped || !video.current) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      video.current.srcObject = s;
      await video.current.play().catch(() => {});
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const tick = () => {
        const v = video.current;
        if (stopped || !v || !ctx) return;
        if (v.videoWidth) {
          const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const text = jsQR(img.data, img.width, img.height)?.data;
          if (text) {
            const code = readQrCode(text);
            if (code) return done.current(code);
            setNote("That is another QR code. Point the camera at the QR on the branch screen.");
          }
        }
        timer = window.setTimeout(tick, 200);
      };
      tick();
    };
    run().catch((e: unknown) => typeInstead(e instanceof DOMException && e.name === "NotAllowedError" ? "The camera is blocked: allow it for this site in your browser settings." : "The camera could not be opened."));
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div className="st-scan" role="dialog" aria-modal="true" aria-label="Scan branch QR">
      <div className="st-card">
        <h2>Scan branch QR</h2>
        <video ref={video} playsInline muted hidden={!camera} />
        <p className="st-muted">{note}</p>
        <div className="st-field">
          <label htmlFor="qr-code">Or type the code</label>
          <input
            id="qr-code"
            value={typed}
            onChange={(e) =>
              setTyped(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 6),
              )
            }
            placeholder="6 characters"
            autoCapitalize="characters"
            inputMode="text"
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button type="button" className="st-btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="st-btn" disabled={typed.length !== 6} onClick={() => onCode(typed)}>
            Use code
          </button>
        </div>
      </div>
    </div>
  );
}

/** Outcome of a punch: saved, saved but sent to the manager for review, or failed. */
function PunchResultPopup({ result, onClose, onRetry }: { result: PunchResult & { kind: "in" | "out" }; onClose: () => void; onRetry: () => void }) {
  const what = result.kind === "in" ? "Punch in" : "Punch out";
  const look = !result.ok ? { tone: "red", mark: "✕", title: `${what} failed` } : result.review ? { tone: "orange", mark: "!", title: `${what} sent for review` } : { tone: "green", mark: "✓", title: `${what} successful` };
  return (
    <div className="st-scan" role="alertdialog" aria-modal="true" aria-labelledby="pr-title" aria-describedby="pr-text">
      <div className={`st-card st-result t-${look.tone}`}>
        <span className="st-result-mark" aria-hidden="true">
          {look.mark}
        </span>
        <h2 id="pr-title">{look.title}</h2>
        <p id="pr-text">{result.ok ? result.message : result.error}</p>
        {result.ok ? (
          <button type="button" className="st-btn block" autoFocus onClick={onClose}>
            OK
          </button>
        ) : (
          <div className="st-two">
            <button type="button" className="st-btn ghost" onClick={onClose}>
              Close
            </button>
            <button type="button" className="st-btn" autoFocus onClick={onRetry}>
              {result.badQr ? "Scan again" : "Try again"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function PunchPanel({ punch, canIn, canOut, mustLocate, needQr, scannedQr, worked }: { punch: Punch; canIn: boolean; canOut: boolean; /** the branch refuses a punch without location */ mustLocate: boolean; needQr: boolean; /** code from the phone's camera app (the branch QR is a link to this page) */ scannedQr: string; worked: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<"" | "in" | "out">("");
  const [locating, setLocating] = useState(false);
  const [result, setResult] = useState<(PunchResult & { kind: "in" | "out" }) | null>(null);
  const [ready, setReady] = useState(needQr ? scannedQr : "");
  useEffect(() => {
    // the code is used once: it must not come back when the page is reloaded
    if (scannedQr) window.history.replaceState(null, "", "/staff");
  }, [scannedQr]);
  const [scan, setScan] = useState<{ kind: "in" | "out"; gps: GpsReading | null; selfie: string } | null>(null);
  const [camera, setCamera] = useState<{ kind: "in" | "out"; gps: GpsReading | null } | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [noPlace, setNoPlace] = useState<{ kind: "in" | "out"; why: Problem } | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    const t = setTimeout(set, 0);
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);

  function send(kind: "in" | "out", gps: GpsReading | null, selfie: string, qr?: string) {
    start(async () => {
      try {
        const res = await punch(kind, { gps, qr, selfie });
        setResult({ ...res, kind });
        if (res.ok) router.refresh();
      } catch {
        // nothing is stored on the phone: the punch simply did not happen
        setResult({ kind, error: "Could not reach the server, so the punch was NOT saved. Check the internet and try again." });
      } finally {
        setBusy("");
      }
    });
  }

  function next(kind: "in" | "out", gps: GpsReading | null, selfie: string) {
    if (needQr && ready) {
      setReady("");
      send(kind, gps, selfie, ready);
    } else if (needQr) setScan({ kind, gps, selfie });
    else send(kind, gps, selfie);
  }

  async function go(kind: "in" | "out") {
    setResult(null);
    setNoPlace(null);
    setConfirmOut(false);
    if (!navigator.onLine) return setResult({ kind, error: "You are offline. A punch needs the internet; nothing was saved." });
    setBusy(kind);
    setLocating(true);
    const gps = await readLocation();
    setLocating(false);
    if (typeof gps === "string") {
      setBusy("");
      setNoPlace({ kind, why: gps });
      return;
    }
    setCamera({ kind, gps });
  }

  const working = pending || busy !== "";
  const label = (kind: "in" | "out", idle: string) => (busy !== kind ? idle : locating ? "Locating…" : "Saving…");
  return (
    <>
      <div className="st-punch">
        <button data-busy={busy === "in" || undefined} type="button" className="st-btn green" disabled={!canIn || working || !online} onClick={() => go("in")}>
          <Icon name="logout" size={20} style={{ transform: "scaleX(-1)" }} /> {label("in", "PUNCH IN")}
        </button>
        <button data-busy={busy === "out" || undefined} type="button" className="st-btn red" disabled={!canOut || working || !online} onClick={() => setConfirmOut(true)}>
          <Icon name="logout" size={20} /> {label("out", "PUNCH OUT")}
        </button>
      </div>
      {!online && <div className="st-msg err">You are offline. Punch In / Out needs the internet.</div>}
      {locating && <div className="st-msg info">Reading your location. Select Allow if your phone asks.</div>}
      {ready && !working && <div className="st-msg ok">Branch QR scanned. Now tap {canIn ? "Punch In" : "Punch Out"}.</div>}
      {result && <PunchResultPopup result={result} onClose={() => setResult(null)} onRetry={() => go(result.kind)} />}
      {confirmOut && (
        <div className="st-scan" role="dialog" aria-modal="true" aria-labelledby="out-title">
          <div className="st-card">
            <h2 id="out-title">Punch out now?</h2>
            <p>You have worked {worked} today. You can punch out only once a day.</p>
            <div className="st-two">
              <button type="button" className="st-btn ghost" onClick={() => setConfirmOut(false)}>
                Not yet
              </button>
              <button type="button" className="st-btn red" onClick={() => go("out")}>
                Punch out
              </button>
            </div>
          </div>
        </div>
      )}
      {noPlace && (
        <div className="st-scan" role="dialog" aria-modal="true" aria-labelledby="loc-title">
          <div className="st-card">
            <h2 id="loc-title">{noPlace.why === "denied" ? "Location is blocked" : "Location not found"}</h2>
            <p>
              {noPlace.why === "denied"
                ? "Allow location for this app: open your browser's site settings (the icon beside the address), set Location to Allow, then try again."
                : "Turn on Location (GPS) on your phone, move near a window or outside, then try again."}
            </p>
            <p className="st-muted">{mustLocate ? "Your branch does not accept a punch without location. If it still fails, ask your manager for a manual entry." : "You can punch without it, but your manager will see that the location was not shared."}</p>
            <div style={{ display: "grid", gap: 10 }}>
              <button type="button" className="st-btn" onClick={() => go(noPlace.kind)}>
                Try again
              </button>
              {!mustLocate && (
                <button
                  type="button"
                  className="st-btn ghost"
                  onClick={() => {
                    const { kind } = noPlace;
                    setNoPlace(null);
                    setBusy(kind);
                    setCamera({ kind, gps: null });
                  }}
                >
                  Punch {noPlace.kind} without location
                </button>
              )}
              <button type="button" className="st-link" onClick={() => setNoPlace(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {camera && (
        <SelfieCamera
          kind={camera.kind}
          onPhoto={(jpeg) => {
            setCamera(null);
            next(camera.kind, camera.gps, jpeg);
          }}
          onCancel={() => {
            setCamera(null);
            setBusy("");
          }}
        />
      )}
      {scan && (
        <QrScanner
          onCode={(code) => {
            const s = scan;
            setScan(null);
            send(s.kind, s.gps, s.selfie, code);
          }}
          onCancel={() => {
            setScan(null);
            setBusy("");
          }}
        />
      )}
    </>
  );
}
