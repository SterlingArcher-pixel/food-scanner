"use client"; // Next requires this for an error page.

import Till from "@/components/Till";

/**
 * What prints if the page itself breaks. It says there is no answer, so a half-drawn screen is never taken for one. The
 * error isn't sent or logged anywhere: it could hold the name of a food.
 */
export default function ErrorPage() {
  return (
    <Till
      paper="broken"
      screen="broken"
      say="Paper jam"
      keys={
        // A full reload, because whatever broke may still be held by the page.
        <button type="button" className="key key--wide" onClick={() => window.location.replace("/")}>
          Start over
        </button>
      }
    >
      <h1 className="tall tall--big">
        <span>Something broke</span>
      </h1>
      <p className="lead">There is no answer for that food. Start over and check it again.</p>
      <p>Your medicines and saved foods are still on this phone.</p>
    </Till>
  );
}
