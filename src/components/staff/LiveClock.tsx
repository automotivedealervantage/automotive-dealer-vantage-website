"use client";

import { useEffect, useState } from "react";

const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });

/** Current time in IST (display only; punches always use the server's time). */
export function LiveClock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const tick = () => setNow(fmt.format(new Date()).toUpperCase());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: 0.3, minHeight: 36 }}>{now || " "}</div>;
}
