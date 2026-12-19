"use client";

import { MEDS } from "@/lib/rules/data";
import type { MedId, Profile } from "@/lib/rules/types";

const BRANDS: Record<MedId, string> = {
  tac: "Prograf and generic capsules",
  tacxr: "Envarsus XR, Astagraf XL",
  cyc: "Neoral, Gengraf, Sandimmune",
  sir: "Rapamune",
  evr: "Zortress",
  myc: "CellCept",
  mtx: "Trexall, Otrexup, Rasuvo",
  upa: "Rinvoq",
  tnf: "Humira, Remicade, Enbrel, Cimzia, Simponi",
  oth: "Food-safety rules only",
};

export default function ProfilePanel({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const toggle = (id: MedId, on: boolean) =>
    onChange({ ...profile, meds: MEDS.map((m) => m.id).filter((m) => (m === id ? on : profile.meds.includes(m))) });

  return (
    <aside className="card profile" id="profile" aria-labelledby="h-profile">
      <div className="card__head">
        <h2 id="h-profile">Your profile</h2>
      </div>
      <fieldset className="meds">
        <legend>Medications</legend>
        {MEDS.map((m) => (
          <label className="med" key={m.id}>
            <input
              type="checkbox"
              id={"med-" + m.id}
              checked={profile.meds.includes(m.id)}
              onChange={(e) => toggle(m.id, e.target.checked)}
            />
            <span className="med__name">{m.name}</span>
            <span className="med__brands">{BRANDS[m.id]}</span>
          </label>
        ))}
      </fieldset>
      <label className="field" htmlFor="team">
        Your care team&apos;s avoid list <span className="hint">One food per line, copied from the sheet they gave you</span>
      </label>
      <textarea
        id="team"
        rows={4}
        spellCheck={false}
        value={profile.team}
        onChange={(e) => onChange({ ...profile, team: e.target.value })}
      />
      <p className="hint privacy">
        Your profile is kept on this phone only. It is never sent to the server, and photos you send to Claude don&apos;t
        include it.
      </p>
    </aside>
  );
}
