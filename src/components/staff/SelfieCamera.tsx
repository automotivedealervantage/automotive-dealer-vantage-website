"use client";

import { useEffect, useRef, useState } from "react";

const SIDE = 480;

/** The front camera only: a phone whose front camera cannot be opened is refused, never switched to the back one. */
async function openFront(): Promise<MediaStream> {
  const size = { width: { ideal: 960 }, height: { ideal: 960 } };
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: "user" }, ...size }, audio: false });
  } catch (e) {
    if (!(e instanceof DOMException) || e.name !== "OverconstrainedError") throw e;
    // a computer's webcam does not say which way it faces
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", ...size }, audio: false });
    if (s.getVideoTracks()[0]?.getSettings().facingMode === "environment") {
      s.getTracks().forEach((t) => t.stop());
      throw new Error("back camera");
    }
    return s;
  }
}

/** Live selfie for a punch. There is no file picker: the photo can only come from the running camera. */
export function SelfieCamera({ kind, onPhoto, onCancel }: { kind: "in" | "out"; onPhoto: (jpeg: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [round, setRound] = useState(0);
  const [live, setLive] = useState(false);
  const [shot, setShot] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      const s = await openFront();
      if (stopped || !video.current) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      video.current.srcObject = s;
      await video.current.play().catch(() => {});
    };
    run().catch((e: unknown) => {
      if (stopped) return;
      setProblem(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "The camera is blocked. Open your browser's site settings (the icon beside the address), set Camera to Allow, then try again."
          : e instanceof DOMException && e.name === "NotReadableError"
            ? "Another app is using the camera. Close it, then try again."
            : "The front camera could not be opened on this phone.",
      );
    });
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [round]);

  function again() {
    setShot("");
    setProblem("");
    setLive(false);
    setRound((n) => n + 1);
  }

  function take() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const side = Math.min(v.videoWidth, v.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(SIDE, side);
    canvas.getContext("2d")?.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    setShot(canvas.toDataURL("image/jpeg", 0.75));
    (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  }

  return (
    <div className="st-scan" role="dialog" aria-modal="true" aria-labelledby="selfie-title">
      <div className="st-card st-selfie">
        <h2 id="selfie-title">Selfie for punch {kind}</h2>
        {problem ? (
          <p role="alert">{problem}</p>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- photo just taken, not a file */}
            {shot ? <img src={shot} alt="Your selfie" /> : <video ref={video} playsInline muted autoPlay onLoadedData={() => setLive(true)} />}
            <p className="st-muted">{shot ? "Is your face clear? Your manager checks this photo." : "Look at the camera with your face clearly visible."}</p>
          </>
        )}
        <div className="st-two">
          {shot ? (
            <>
              <button type="button" className="st-btn ghost" onClick={again}>
                Retake
              </button>
              <button type="button" className="st-btn" onClick={() => onPhoto(shot)}>
                Punch {kind}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="st-btn ghost" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="st-btn" disabled={!problem && !live} onClick={problem ? again : take}>
                {problem ? "Try again" : live ? "Take selfie" : "Opening camera…"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
