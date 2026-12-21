"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { MAX_COMPLAINT_FILES, MAX_DESCRIPTION, MAX_SUBJECT, type PortalOptions, type PortalVehicle } from "@/lib/complaints";
import { useFileDrop } from "@/components/useFileDrop";
import { sendFile, shrinkImage } from "@/lib/uploadFile";
import { complaintUploadAction, createComplaintAction, resumeVehicleAction, verifyVehicleAction, type UploadedFile } from "@/server/portal/complaints.actions";
import { call, Facts, failed, Field, keepProof, keptProof, Loading, Problem, TIMED_OUT, val, VehicleFields, type Errors } from "./ComplaintParts";
import { ComplaintTrack } from "./ComplaintTrack";
import { Icon } from "./Icon";

type View = "" | "create" | "track";

export function ComplaintPortal({ initial }: { initial: View }) {
  const [view, setView] = useState<View>(initial);
  function open(next: View) {
    setView(next);
    window.history.replaceState(null, "", `?view=${next}`); // a refresh opens the same part again
  }
  return (
    <>
      <div className="cmp-choices">
        {(
          [
            ["create", "chat", "Create complaint", "Report a new problem"],
            ["track", "route", "Track complaint", "Check status, reply or close"],
          ] as const
        ).map(([key, icon, title, text]) => (
          <button key={key} type="button" className={`cmp-choice${view === key ? " is-active" : ""}`} aria-pressed={view === key} onClick={() => open(key)}>
            <Icon name={icon} size={22} />
            <span>
              <b>{title}</b>
              <small>{text}</small>
            </span>
          </button>
        ))}
      </div>
      {view === "create" && <Create onTrack={() => open("track")} />}
      {view === "track" && <ComplaintTrack />}
    </>
  );
}

interface Verified {
  token: string;
  vehicle: PortalVehicle;
  options: PortalOptions;
  uploads: boolean;
}

function Create({ onTrack }: { onTrack: () => void }) {
  const [verified, setVerified] = useState<Verified | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    start(async () => {
      const token = keptProof("vehicle");
      if (token) {
        const r = await call(() => resumeVehicleAction(token));
        if (failed(r)) setError(r.error);
        else if (r.found) setVerified({ token, ...r.found });
        else {
          keepProof("vehicle", "");
          setError(TIMED_OUT);
        }
      }
      setReady(true);
    });
  }, []);

  function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const r = await call(() => verifyVehicleAction({ mobile: val(f, "mobile"), registrationNo: val(f, "registrationNo"), frameNo: val(f, "frameNo") }));
      if (failed(r)) setError(r.error);
      else {
        keepProof("vehicle", r.token);
        setVerified(r);
      }
    });
  }

  function restart() {
    keepProof("vehicle", "");
    setVerified(null);
  }

  if (verified) return <ComplaintForm verified={verified} onRestart={restart} onTrack={onTrack} />;
  if (!ready) return <Loading />;
  return (
    <form className="cmp-card" onSubmit={verify}>
      <h2>Find your vehicle</h2>
      <p className="cmp-note">All three details must be the same as in your dealer&apos;s records.</p>
      <Field id="mobile" label="Registered mobile number" required hint="10 digits, the number you gave your dealer">
        <input id="mobile" name="mobile" type="tel" inputMode="numeric" required maxLength={14} autoComplete="tel-national" aria-describedby="mobile-msg" />
      </Field>
      <VehicleFields />
      <Problem text={error} />
      <button className="btn btn-primary btn-lg cmp-submit" disabled={pending}>
        {pending ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}

function ComplaintForm({ verified, onRestart, onTrack }: { verified: Verified; onRestart: () => void; onTrack: () => void }) {
  const { token, vehicle, options, uploads } = verified;
  const [requestId] = useState(() => crypto.randomUUID());
  const [dealerId, setDealerId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [ticketNo, setTicketNo] = useState("");
  const [pending, start] = useTransition();

  const branches = options.dealers.find((d) => d.id === dealerId)?.branches ?? [];
  const types = options.groups.find((g) => g.id === groupId)?.types ?? [];
  const department = types.find((t) => t.id === typeId)?.department ?? "";

  async function addFiles(list: File[]) {
    if (!list.length) return;
    setError("");
    const room = MAX_COMPLAINT_FILES - files.length;
    if (list.length > room) setError(`At most ${MAX_COMPLAINT_FILES} files can be attached.`);
    for (const original of list.slice(0, room)) {
      const file = await shrinkImage(original);
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`${file.name} is larger than 10 MB.`);
        continue;
      }
      setUploading(`${file.name} 0%`);
      const r = await call(() => complaintUploadAction(token, requestId, file.name, file.size));
      if (failed(r)) {
        setError(r.error);
        break;
      }
      try {
        await sendFile(r.ticket, file, (p) => setUploading(`${file.name} ${p}%`));
        setFiles((prev) => [...prev, { name: file.name, path: r.ticket.path }]);
      } catch {
        setError(`${file.name} could not be uploaded. Only photos (JPG, PNG, WEBP, HEIC) and PDF files are allowed.`);
      }
    }
    setUploading("");
  }

  const drop = useFileDrop(addFiles, !uploads || !!uploading || pending || !!ticketNo || files.length >= MAX_COMPLAINT_FILES);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    setErrors({});
    start(async () => {
      const r = await call(() => createComplaintAction(token, { requestId, dealerId, branchId, groupId, typeId, subject: val(f, "subject"), description: val(f, "description"), files }));
      if (failed(r)) {
        setError(r.error);
        setErrors(r.fieldErrors ?? {});
      } else {
        // sent: a refresh must not offer the same form again, and Track starts with the new number
        keepProof("vehicle", "");
        keepProof("ticket", "");
        setTicketNo(r.ticketNo);
      }
    });
  }

  return (
    <>
      <form className="cmp-card" onSubmit={submit}>
        <div className="cmp-card-head">
          <h2>Your vehicle</h2>
          <button type="button" className="cmp-link" onClick={onRestart}>
            Not you? Start again
          </button>
        </div>
        <Facts
          items={[
            ["Customer", vehicle.customerName],
            ["Mobile", vehicle.mobile],
            ["Registration no.", vehicle.registrationNo],
            ["Frame no.", vehicle.frameNo],
            ["Model", vehicle.model],
          ]}
        />
        <h2>Complaint details</h2>
        <div className="cmp-two">
          <Field id="dealerId" label="Dealer" required error={errors.dealerId}>
            <select
              id="dealerId"
              required
              value={dealerId}
              onChange={(e) => {
                setDealerId(e.target.value);
                setBranchId("");
              }}
            >
              <option value="">Select dealer</option>
              {options.dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="branchId" label="Branch" required error={errors.branchId}>
            <select id="branchId" required value={branchId} disabled={!dealerId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">{dealerId ? "Select branch" : "Select the dealer first"}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="groupId" label="Complaint about" required error={errors.groupId}>
            <select
              id="groupId"
              required
              value={groupId}
              onChange={(e) => {
                setGroupId(e.target.value);
                setTypeId("");
              }}
            >
              <option value="">Select group</option>
              {options.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="typeId" label="Complaint type" required error={errors.typeId} hint={department && `Department: ${department}`}>
            <select id="typeId" required value={typeId} disabled={!groupId} onChange={(e) => setTypeId(e.target.value)} aria-describedby="typeId-msg">
              <option value="">{groupId ? "Select type" : "Select the group first"}</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field id="subject" label="Subject" required error={errors.subject}>
          <input id="subject" name="subject" required maxLength={MAX_SUBJECT} placeholder="The problem in one line" />
        </Field>
        <Field id="description" label="Description" required error={errors.description}>
          <textarea id="description" name="description" required rows={5} maxLength={MAX_DESCRIPTION} placeholder="What happened, and since when?" />
        </Field>
        {uploads && (
          <div {...drop.area} className={`cmp-drop${drop.over ? " is-over" : ""}`}>
            <Field id="files" label="Photos or documents (optional)" hint={`Choose, drag here, or paste with Ctrl + V. Up to ${MAX_COMPLAINT_FILES} files, 10 MB each. JPG, PNG, WEBP, HEIC or PDF.`}>
              <input
                id="files"
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT}
                disabled={!!uploading || pending || files.length >= MAX_COMPLAINT_FILES}
                aria-describedby="files-msg"
                onChange={(e) => {
                  const chosen = Array.from(e.currentTarget.files ?? []);
                  e.currentTarget.value = "";
                  void addFiles(chosen);
                }}
              />
              {uploading && <small role="status">Uploading {uploading}</small>}
              {files.length > 0 && (
                <ul className="cmp-files">
                  {files.map((f, i) => (
                    <li key={i}>
                      <span>{f.name}</span>
                      <button type="button" className="cmp-link" disabled={pending} onClick={() => setFiles((prev) => prev.filter((_, n) => n !== i))} aria-label={`Remove ${f.name}`}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          </div>
        )}
        <Problem text={error} />
        <button className="btn btn-primary btn-lg cmp-submit" disabled={pending || !!uploading || !!ticketNo}>
          {pending ? "Submitting…" : "Submit complaint"}
        </button>
      </form>
      {ticketNo && <SuccessPopup ticketNo={ticketNo} onTrack={onTrack} />}
    </>
  );
}

function SuccessPopup({ ticketNo, onTrack }: { ticketNo: string; onTrack: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    // Escape must not lose the number: the customer leaves with the button
    <dialog ref={ref} className="cmp-dialog" aria-labelledby="cmp-done" onCancel={(e) => e.preventDefault()}>
      <span className="cmp-tick">
        <Icon name="check" size={28} />
      </span>
      <h2 id="cmp-done">Complaint Successfully Submitted</h2>
      <p>Your Complaint Number is</p>
      <p className="cmp-number">{ticketNo}</p>
      <button
        type="button"
        className="cmp-link"
        onClick={() =>
          navigator.clipboard
            ?.writeText(ticketNo)
            .then(() => setCopied(true))
            .catch(() => {})
        }
      >
        {copied ? "Copied" : "Copy number"}
      </button>
      <p className="cmp-note">Please note this number. Use this Complaint Number with your Vehicle Registration Number or Frame Number to track your complaint.</p>
      <button type="button" className="btn btn-primary btn-lg cmp-submit" onClick={onTrack}>
        Track complaint
      </button>
    </dialog>
  );
}
