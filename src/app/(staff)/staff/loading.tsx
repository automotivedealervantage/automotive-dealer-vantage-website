import { Spinner } from "@/components/loader/GlobalLoader";

/** Shown while a screen of the attendance app loads. */
export default function Loading() {
  return (
    <div className="adv-page-loading" aria-busy="true">
      <Spinner large />
      Loading…
    </div>
  );
}
