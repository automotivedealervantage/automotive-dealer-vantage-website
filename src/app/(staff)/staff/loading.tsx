import { Spinner } from "@/components/loader/GlobalLoader";

/** Shown while a screen of the attendance app loads. */
export default function Loading() {
  return (
    <div className="st-app" aria-busy="true">
      <div className="st-top st-top-wait" />
      <div className="st-wait">
        <Spinner large />
        Loading…
      </div>
    </div>
  );
}
