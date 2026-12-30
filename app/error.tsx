"use client"; // Next requires this for an error page.

import Screen from "@/components/Screen";

/**
 * What shows if the page itself breaks. It says there is no answer, so a half-drawn screen is never taken for one. The error
 * isn't sent or logged anywhere: it could hold the name of a food.
 */
export default function ErrorPage() {
  return (
    <Screen
      name="broken"
      screen="broken"
      tone="plain"
      head={<h1>Something broke</h1>}
      keys={
        // A full reload, because whatever broke may still be held by the page.
        <button type="button" className="btn btn--big" onClick={() => window.location.replace("/")}>
          Start over
        </button>
      }
    >
      <p className="lead">There is no answer for that food. Start over and check it again.</p>
      <p>Your medicines and saved foods are still on this phone.</p>
    </Screen>
  );
}
