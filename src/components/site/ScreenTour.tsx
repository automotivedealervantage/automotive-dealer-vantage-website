"use client";

import Image, { type StaticImageData } from "next/image";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import attendance from "@/assets/screens/attendance.webp";
import attendanceM from "@/assets/screens/attendance-m.webp";
import complaints from "@/assets/screens/complaints.webp";
import complaintsM from "@/assets/screens/complaints-m.webp";
import jobCards from "@/assets/screens/job-cards.webp";
import jobCardsM from "@/assets/screens/job-cards-m.webp";
import service from "@/assets/screens/service-tracker.webp";
import serviceM from "@/assets/screens/service-tracker-m.webp";
import vehicles from "@/assets/screens/vehicles.webp";
import vehiclesM from "@/assets/screens/vehicles-m.webp";
import warranty from "@/assets/screens/warranty.webp";
import warrantyM from "@/assets/screens/warranty-m.webp";
import { Icon, type IconName } from "./Icon";

type Screen = { icon: IconName; title: string; text: string; wide: StaticImageData; phone: StaticImageData };

/** Real DMS screens with made-up data. Never replace them with pictures of a real dealer's data. */
const screens: Screen[] = [
  { icon: "wrench", title: "Job Cards", text: "Every vehicle that comes in, with job type, technician and status", wide: jobCards, phone: jobCardsM },
  { icon: "calendar", title: "Service Tracker", text: "Due services, appointments and calls for each sold vehicle", wide: service, phone: serviceM },
  { icon: "shield", title: "Warranty Claims", text: "Claim value, credit, rejection and pending amount, claim by claim", wide: warranty, phone: warrantyM },
  { icon: "chat", title: "Customer Complaints", text: "Complaints from the website reach the branch and stay open until the customer confirms", wide: complaints, phone: complaintsM },
  { icon: "users", title: "Attendance", text: "Who is in today, and the full month on one calendar", wide: attendance, phone: attendanceM },
  { icon: "car", title: "Vehicle Master", text: "Stock and sold vehicles by chassis, invoice and branch", wide: vehicles, phone: vehiclesM },
];

export function ScreenTour() {
  const [active, setActive] = useState(0);
  // a picture is fetched when its tab is first opened or pointed at, then kept for a smooth change
  const [opened, setOpened] = useState([0]);
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const load = (i: number) => setOpened((o) => (o.includes(i) ? o : [...o, i]));
  const open = (i: number) => {
    load(i);
    setActive(i);
  };
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const n = screens.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    open(next);
    tabs.current[next]?.focus();
  };

  return (
    <div className="tour">
      <div className="tour-list">
        <h3 className="tour-list-title">
          All Modules <span>(Key Screens)</span>
        </h3>
        <div className="tour-tabs" role="tablist" aria-label="DMS screens">
          {screens.map((s, i) => (
            <button
              key={s.title}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              id={`${id}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`${id}-panel`}
              tabIndex={i === active ? 0 : -1}
              className="tour-tab"
              onClick={() => open(i)}
              onPointerEnter={() => load(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span className="tour-tab-icon">
                <Icon name={s.icon} size={24} />
              </span>
              <span className="tour-tab-copy">
                {s.title}
                <span className="tour-tab-text">{s.text}</span>
              </span>
              <Icon name="chevronRight" size={20} className="tour-tab-go" />
            </button>
          ))}
        </div>
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} tabIndex={0}>
        <p className="tour-text">{screens[active].text}</p>
        <div className="tour-stage">
          {opened.map((i) => {
            const s = screens[i];
            const alt = `${s.title} screen of the DMS with sample data`;
            return (
              <div key={s.title} className={`tour-shot${i === active ? " is-active" : ""}`} aria-hidden={i !== active}>
                <Image src={s.wide} alt={alt} className="shot only-wide" sizes="(max-width: 1160px) 94vw, 60vw" placeholder="blur" />
                <Image src={s.phone} alt={alt} className="phone-shot only-phone" sizes="280px" placeholder="blur" />
              </div>
            );
          })}
        </div>
      </div>
      <div className="tour-more">
        <div className="tour-more-title">
          <h3>More Module Screens</h3>
          <p>Explore other important screens of ADV DMS</p>
        </div>
        <button type="button" className="tour-step" aria-label="Previous screen" onClick={() => open((active - 1 + screens.length) % screens.length)}>
          <Icon name="chevronLeft" size={20} />
        </button>
        <div className="tour-thumbs">
          {screens.map((s, i) => (
            <button key={s.title} type="button" className="tour-thumb" aria-pressed={i === active} onClick={() => open(i)} onPointerEnter={() => load(i)}>
              <Image src={s.wide} alt="" sizes="220px" />
              <span>
                <Icon name={s.icon} size={18} />
                {s.title}
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="tour-step" aria-label="Next screen" onClick={() => open((active + 1) % screens.length)}>
          <Icon name="chevronRight" size={20} />
        </button>
      </div>
    </div>
  );
}
