/** The standing notice, at the foot of every answer. "No flags found" has its own line right under it as well, so it is never read alone. */
export default function SafetyNotice() {
  return (
    <p className="notice">
      <strong>Not medical advice.</strong> The rules are a starter set drawn from CDC, FDA and transplant-center
      guidance, and no dietitian has reviewed them yet. A result of No flags found never means safe, because
      storage and handling don&apos;t show on a label. Your care team&apos;s instructions come first.
    </p>
  );
}
