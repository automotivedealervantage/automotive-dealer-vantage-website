"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ActionState } from "@/lib/action-state";
import type { GpsReading } from "@/lib/attendance";
import { Icon } from "@/components/Icon";

type Punch = (kind: "in" | "out", input: { gps: GpsReading | null; qr?: string }) => Promise<ActionState>;

/** Reads the location once, now (no tracking). null when refused / unavailable. */
function readLocation(): Promise<GpsReading | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy, capturedAt: new Date(p.timestamp).toISOString() }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

interface Detector {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}

/** Branch QR: camera scan where the browser can read QR codes, or the 6-character code typed in. */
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
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) {
      const t = setTimeout(() => {
        setCamera(false);
        setNote("This phone cannot scan here. Type the 6-character code shown under the QR.");
      }, 0);
      return () => clearTimeout(t);
    }
    const detector = new BD({ formats: ["qr_code"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (!video.current) return;
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const found = await detector.detect(video.current);
            const hit = found.find((f) => f.rawValue.startsWith("ADV-ATT:"));
            if (hit) return done.current(hit.rawValue);
          } catch {
            /* keep trying */
          }
          timer = window.setTimeout(tick, 300);
        };
        tick();
      })
      .catch(() => {
        setCamera(false);
        setNote("Camera permission was refused. Type the 6-character code shown under the QR.");
      });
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

export function PunchPanel({ punch, canIn, canOut, needGps, needQr }: { punch: Punch; canIn: boolean; canOut: boolean; needGps: boolean; needQr: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<"" | "in" | "out">("");
  const [msg, setMsg] = useState<ActionState>({});
  const [scan, setScan] = useState<{ kind: "in" | "out"; gps: GpsReading | null } | null>(null);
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

  function send(kind: "in" | "out", gps: GpsReading | null, qr?: string) {
    start(async () => {
      try {
        const res = await punch(kind, { gps, qr });
        setMsg(res);
        if (res.ok) router.refresh();
      } catch {
        // nothing is stored on the phone: the punch simply did not happen
        setMsg({ error: "Could not reach the server, so the punch was NOT saved. Check the internet and try again." });
      } finally {
        setBusy("");
      }
    });
  }

  async function go(kind: "in" | "out") {
    setMsg({});
    if (!navigator.onLine) return setMsg({ error: "You are offline. A punch needs the internet; nothing was saved." });
    setBusy(kind);
    const gps = needGps ? await readLocation() : null;
    if (needQr) {
      setScan({ kind, gps });
      return;
    }
    send(kind, gps);
  }

  const working = pending || busy !== "";
  return (
    <>
      <div className="st-punch">
        <button data-busy={busy === "in" || undefined} type="button" className="st-btn green" disabled={!canIn || working || !online} onClick={() => go("in")}>
          <Icon name="logout" size={20} style={{ transform: "scaleX(-1)" }} /> {busy === "in" ? "Punching…" : "PUNCH IN"}
        </button>
        <button data-busy={busy === "out" || undefined} type="button" className="st-btn red" disabled={!canOut || working || !online} onClick={() => go("out")}>
          <Icon name="logout" size={20} /> {busy === "out" ? "Punching…" : "PUNCH OUT"}
        </button>
      </div>
      {!online && <div className="st-msg err">You are offline. Punch In / Out needs the internet.</div>}
      {busy && !pending && needGps && !scan && <div className="st-msg info">Reading your location… allow location access if your phone asks.</div>}
      {msg.error && (
        <div className="st-msg err" role="alert">
          {msg.error}
        </div>
      )}
      {msg.ok && msg.message && (
        <div className="st-msg ok" role="status">
          {msg.message}
        </div>
      )}
      {scan && (
        <QrScanner
          onCode={(code) => {
            const s = scan;
            setScan(null);
            send(s.kind, s.gps, code);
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
