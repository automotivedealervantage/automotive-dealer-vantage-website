"use client";

import { useEffect } from "react";

/** Thin bar at the top while the next page loads (login, complaint page): the public site uses full page loads. */
export function NavProgress() {
  useEffect(() => {
    const root = document.documentElement;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
      if (a.origin === location.origin && a.pathname !== location.pathname) root.classList.add("is-leaving");
    };
    // back button: the browser may show this page again exactly as it was left
    const onShow = () => root.classList.remove("is-leaving");
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);
  return <div className="nav-progress" aria-hidden="true" />;
}
