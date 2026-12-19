import { MEDS, SRC } from "@/lib/rules/data";
import { allRules, applies } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

function SourceLinks({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((k, i) => (
        <span key={k}>
          {i > 0 && ", "}
          {SRC[k].url ? (
            <a href={SRC[k].url} target="_blank" rel="noreferrer">
              {SRC[k].short}
            </a>
          ) : (
            SRC[k].short
          )}
        </span>
      ))}
    </>
  );
}

/** Every rule, with whether it is on for the current profile. */
export default function RulesTable({ profile }: { profile: Profile }) {
  const rules = allRules(profile);
  const on = rules.filter((r) => applies(r, profile.meds)).length;
  return (
    <div>
      <h2>Rules in this app</h2>
      <p className="hint" style={{ marginTop: 4 }}>
        {on} of {rules.length} rules are on for the current profile. A likely ingredient that isn&apos;t printed always
        shows as Ask, whatever the rule says.
      </p>
      <div className="rules">
        <table>
          <thead>
            <tr>
              <th>Flag</th>
              <th>When it&apos;s stated</th>
              <th>Applies to</th>
              <th>Source</th>
              <th>For your profile</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => {
              const active = applies(r, profile.meds);
              const who =
                r.kind === "team"
                  ? "You"
                  : r.meds
                    ? MEDS.filter((m) => r.meds!.includes(m.id))
                        .map((m) => m.name)
                        .join(", ")
                    : "Everyone with a weakened immune system";
              return (
                <tr key={r.id} className={active ? undefined : "off"}>
                  <td>{r.label}</td>
                  <td>{r.action === "avoid" ? "Avoid" : r.handout ? "Ask your team" : "Check"}</td>
                  <td>{who}</td>
                  <td>
                    <SourceLinks ids={r.src} />
                  </td>
                  <td>
                    <span className={active ? "on" : "offm"}>{active ? "On" : "Off"}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SourceList() {
  return (
    <div>
      <h2>Sources</h2>
      <ul className="srcs">
        {Object.values(SRC)
          .filter((s) => s.url)
          .map((s) => (
            <li key={s.short}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.name}
              </a>
            </li>
          ))}
      </ul>
    </div>
  );
}
