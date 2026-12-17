"use client";

import { useEffect, useMemo, useState } from "react";
import ProfilePanel from "@/components/ProfilePanel";
import Results from "@/components/Results";
import RulesTable, { SourceList } from "@/components/RulesTable";
import ScanPanel, { type ProductFields } from "@/components/ScanPanel";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, norm, parseMenu } from "@/lib/rules/engine";
import type { Hint, Item, Mode, Profile } from "@/lib/rules/types";
import { loadProfile, saveProfile } from "@/lib/storage";

export default function Scanner() {
  const [profile, setProfile] = useState<Profile>({ meds: [], team: "" });
  const [mode, setMode] = useState<Mode>("product");
  const [product, setProduct] = useState<ProductFields>({ brand: "", name: "", text: "" });
  const [menuText, setMenuText] = useState("");
  const [hints] = useState<Record<string, Hint[]>>({});
  const [pick, setPick] = useState<{ product: string | null; menu: string | null }>({ product: null, menu: null });

  // The saved profile lives in the browser, so it can only be read after the page has loaded there.
  useEffect(() => {
    setProfile(loadProfile());
  }, []);
  const updateProfile = (p: Profile) => {
    setProfile(p);
    saveProfile(p);
  };

  const rules = useMemo(() => activeRules(profile), [profile]);
  const displayName = [product.brand.trim(), product.name.trim()].filter(Boolean).join(" ");
  const items: Item[] =
    mode === "product"
      ? displayName || product.text.trim()
        ? [{ name: displayName, text: product.text }]
        : []
      : parseMenu(menuText).map((d) => ({ ...d, hints: hints[norm(d.name)] || [] }));
  const results = items.map((it) => checkItem(it, rules, profile, mode));

  return (
    <>
      <header className="top wrap">
        <div className="top__row">
          <h1>Immunosuppressant food scanner</h1>
        </div>
        <p className="lede">
          Scan a barcode, a label or a menu. It flags foods that interact with your medication or carry a higher
          infection risk, and it shows the source of every rule.
        </p>
        <p className="notice">
          <strong>Not medical advice.</strong> The rules are a starter set drawn from CDC, FDA and transplant-center
          guidance, and no dietitian has reviewed them yet. A result of No flags found never means safe, because
          storage and handling don&apos;t show on a label. Your care team&apos;s instructions come first.
        </p>
      </header>

      <main className="wrap grid">
        <ProfilePanel profile={profile} onChange={updateProfile} />
        <div className="work">
          <ScanPanel
            mode={mode}
            onMode={setMode}
            product={product}
            onProduct={(p) => {
              setProduct(p);
              setPick((k) => ({ ...k, product: null }));
            }}
            menuText={menuText}
            onMenuText={(t) => {
              setMenuText(t);
              setPick((k) => ({ ...k, menu: null }));
            }}
            pick={pick}
            onPickProduct={(id) => {
              const s = SAMPLES.product.find((x) => x.id === id);
              if (!s) return;
              setProduct({ brand: "", name: s.name, text: s.text });
              setPick((k) => ({ ...k, product: id }));
            }}
            onPickMenu={(id) => {
              const s = SAMPLES.menu.find((x) => x.id === id);
              if (!s) return;
              setMenuText(s.text);
              setPick((k) => ({ ...k, menu: id }));
            }}
          />
          <Results mode={mode} results={results} profile={profile} rules={rules} />
        </div>
      </main>

      <section className="about wrap">
        <div>
          <h2>How it decides</h2>
          <div className="steps">
            <div className="step">
              <span className="n">STEP 1</span>
              <b>Reads the product</b>A barcode pulls the ingredient list from Open Food Facts. A photo is read by
              Claude. You can correct either before you rely on the result.
            </div>
            <div className="step">
              <span className="n">STEP 2</span>
              <b>Matches a fixed rule list</b>Claude only names ingredients. It never decides what&apos;s risky. A fixed
              list built from official guidance does the flagging.
            </div>
            <div className="step">
              <span className="n">STEP 3</span>
              <b>Shows its work</b>Every flag names its source and how sure the match is. Recall and outbreak results
              link to the agency&apos;s own page and say when they were checked.
            </div>
          </div>
        </div>
        <RulesTable profile={profile} />
        <SourceList />
        <p className="limits">
          <strong>Limits:</strong> recall lists aren&apos;t keyed by barcode, so a recall result is a possible match and
          you compare the lot code yourself. CDC&apos;s notices are read from a web page that can change. Open Food
          Facts is volunteer-maintained and has gaps. Drug-to-drug interactions are out of scope on purpose.
        </p>
      </section>
    </>
  );
}
