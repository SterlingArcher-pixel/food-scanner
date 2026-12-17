"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import BarcodeEntry from "@/components/BarcodeEntry";
import OutbreakStrip, { type OutbreakState } from "@/components/OutbreakStrip";
import PasscodePrompt from "@/components/PasscodePrompt";
import PhotoButton from "@/components/PhotoButton";
import ProfilePanel from "@/components/ProfilePanel";
import RecallStrip, { type RecallState } from "@/components/RecallStrip";
import Results from "@/components/Results";
import RulesTable, { SourceList } from "@/components/RulesTable";
import ScanPanel, { type ProductFields } from "@/components/ScanPanel";
import type { ScanResult } from "@/lib/claude";
import { resizeToJpeg } from "@/lib/image";
import { lookupMessage, photoErrorMessage } from "@/lib/messages";
import type { ProductInfo } from "@/lib/product";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, norm, parseMenu } from "@/lib/rules/engine";
import type { Hint, Item, Mode, Profile } from "@/lib/rules/types";
import { loadPasscode, loadProfile, savePasscode, saveProfile } from "@/lib/storage";

type Pending = { kind: "photo"; file: File } | { kind: "infer" };

const EMPTY_PRODUCT: ProductFields = { brand: "", name: "", text: "" };
const recallKey = (brand: string, name: string) => norm(brand).trim() + "|" + norm(name).trim();

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function Scanner() {
  const [profile, setProfile] = useState<Profile>({ meds: [], team: "" });
  const [mode, setMode] = useState<Mode>("product");
  const [product, setProduct] = useState<ProductFields>(EMPTY_PRODUCT);
  const [offUrl, setOffUrl] = useState("");
  const [menuText, setMenuText] = useState("");
  const [hints, setHints] = useState<Record<string, Hint[]>>({});
  const [pick, setPick] = useState<{ product: string | null; menu: string | null }>({ product: null, menu: null });
  const [photo, setPhoto] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState("");
  const [prompt, setPrompt] = useState<{ pending: Pending; message?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [recalls, setRecalls] = useState<{ key: string; state: RecallState }>({ key: "", state: { status: "idle" } });
  const [outbreaks, setOutbreaks] = useState<OutbreakState>({ status: "idle" });

  // The saved profile and passcode live in the browser, so they can only be read after the page has loaded there.
  useEffect(() => {
    setProfile(loadProfile());
    setPasscode(loadPasscode());
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setPhoto(Boolean(j && j.photo)))
      .catch(() => setPhoto(false));
  }, []);

  const updateProfile = (p: Profile) => {
    setProfile(p);
    saveProfile(p);
  };

  const loadOutbreaks = useCallback(async () => {
    setOutbreaks((cur) => (cur.status === "done" && cur.ok ? cur : { status: "loading" }));
    try {
      const r = await fetch("/api/outbreaks");
      const j = await r.json();
      setOutbreaks({
        status: "done",
        ok: r.ok && j.status === "ok",
        checkedAt: String(j.checkedAt || new Date().toISOString()),
        notices: Array.isArray(j.notices) ? j.notices : [],
        pageUrl: String(j.pageUrl || ""),
      });
    } catch {
      setOutbreaks({ status: "done", ok: false, checkedAt: new Date().toISOString(), notices: [], pageUrl: "" });
    }
  }, []);

  const checkRecallsFor = useCallback(
    async (brand: string, name: string) => {
      if (!brand.trim() && !name.trim()) return;
      const key = recallKey(brand, name);
      setRecalls({ key, state: { status: "loading" } });
      void loadOutbreaks();
      try {
        const r = await fetch(`/api/recalls?brand=${encodeURIComponent(brand.trim())}&name=${encodeURIComponent(name.trim())}`);
        if (!r.ok) throw new Error("failed");
        const j = await r.json();
        if (!Array.isArray(j.results)) throw new Error("failed");
        setRecalls({ key, state: { status: "done", checkedAt: String(j.checkedAt || ""), results: j.results } });
      } catch {
        setRecalls({ key, state: { status: "failed" } });
      }
    },
    [loadOutbreaks],
  );

  const lookup = async (code: string) => {
    setBusy(true);
    setStatus("Looking up the barcode.");
    // Clear the last product first, so an old result can't be mistaken for this one.
    setMode("product");
    setProduct(EMPTY_PRODUCT);
    setOffUrl("");
    setPick((k) => ({ ...k, product: null }));
    try {
      const r = await fetch(`/api/product/${encodeURIComponent(code)}`);
      const j = (await r.json().catch(() => null)) as (ProductInfo & { error?: string }) | null;
      if (r.status === 400) return setStatus(lookupMessage("bad_code"));
      if (!r.ok || !j || !j.status) return setStatus(lookupMessage("unreachable"));
      if (j.status === "not_found") return setStatus(lookupMessage("not_found"));
      setProduct({ brand: j.brand, name: j.name, text: j.ingredients });
      setOffUrl(j.url);
      setStatus(lookupMessage(j.status));
      void checkRecallsFor(j.brand, j.name);
    } catch {
      setStatus(lookupMessage("unreachable"));
    } finally {
      setBusy(false);
    }
  };

  const applyScan = (scan: ScanResult) => {
    if (scan.kind === "product") {
      const text = [scan.ingredients, scan.notes].filter(Boolean).join("\n");
      setMode("product");
      setProduct({ brand: scan.brand, name: scan.name, text });
      setOffUrl("");
      setPick((k) => ({ ...k, product: null }));
      setStatus(
        text ? "Read the label. Check the name and ingredients below against the package." : "No ingredient list was readable in that photo.",
      );
      void checkRecallsFor(scan.brand, scan.name);
    } else if (scan.kind === "menu") {
      const next: Record<string, Hint[]> = {};
      for (const it of scan.items) if (it.likely.length) next[norm(it.name)] = it.likely;
      setMode("menu");
      setMenuText(scan.items.map((it) => (it.text ? it.name + " - " + it.text : it.name)).join("\n"));
      setHints(next);
      setPick((k) => ({ ...k, menu: null }));
      setStatus(`Read ${scan.items.length} ${scan.items.length === 1 ? "dish" : "dishes"}. Check the list below against the menu.`);
    } else {
      setStatus("That photo didn't look like a food label or a menu. Try another, or type the text.");
    }
  };

  /** Post to one of the Claude routes. Returns the JSON, or null after handling the error. */
  const postClaude = async (path: string, body: unknown, code: string, pending: Pending): Promise<unknown | null> => {
    const r = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-scan-passcode": code },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => null);
    if (r.status === 401) {
      savePasscode("");
      setPasscode("");
      setStatus("");
      setPrompt({ pending, message: photoErrorMessage("passcode") });
      return null;
    }
    if (!r.ok || !j) {
      setStatus(photoErrorMessage(r.status === 413 ? "too_large" : String((j && j.error) || "")));
      return null;
    }
    return j;
  };

  const sendPhoto = async (file: File, code: string) => {
    setBusy(true);
    setStatus("Reading your photo. This can take up to a minute.");
    try {
      let image: { mediaType: string; base64: string };
      try {
        image = await resizeToJpeg(file);
      } catch {
        setStatus("That image couldn't be opened. Try a JPEG or PNG.");
        return;
      }
      const j = await postClaude("/api/read", image, code, { kind: "photo", file });
      if (j) applyScan(j as ScanResult);
    } catch {
      setStatus(photoErrorMessage(""));
    } finally {
      setBusy(false);
    }
  };

  const sendInfer = async (code: string) => {
    const dishes = parseMenu(menuText);
    if (!dishes.length) return setStatus("Add a menu first.");
    setBusy(true);
    setStatus("Asking Claude. This can take up to a minute.");
    try {
      const j = (await postClaude("/api/infer", { dishes: dishes.map((d) => ({ name: d.name, text: d.text })) }, code, { kind: "infer" })) as {
        items?: { line: number; likely: Hint[] }[];
      } | null;
      if (!j) return;
      const next: Record<string, Hint[]> = {};
      for (const it of Array.isArray(j.items) ? j.items : []) {
        const d = dishes[it.line - 1];
        if (d && Array.isArray(it.likely) && it.likely.length) next[norm(d.name)] = it.likely;
      }
      const n = Object.keys(next).length;
      setHints(next);
      setStatus(
        n
          ? `Claude named likely ingredients for ${n} ${n === 1 ? "dish" : "dishes"}. Where a built-in recipe rule already covers a dish, that rule is shown instead.`
          : "Claude found no likely ingredients to add.",
      );
    } catch {
      setStatus(photoErrorMessage(""));
    } finally {
      setBusy(false);
    }
  };

  const withPasscode = (pending: Pending) => {
    if (!passcode) return setPrompt({ pending });
    if (pending.kind === "photo") void sendPhoto(pending.file, passcode);
    else void sendInfer(passcode);
  };

  const rules = useMemo(() => activeRules(profile), [profile]);
  const displayName = [product.brand.trim(), product.name.trim()].filter(Boolean).join(" ");
  const dishes = mode === "menu" ? parseMenu(menuText) : [];
  const items: Item[] =
    mode === "product"
      ? displayName || product.text.trim()
        ? [{ name: displayName, text: product.text }]
        : []
      : dishes.map((d) => ({ ...d, hints: hints[norm(d.name)] || [] }));
  const results = items.map((it) => checkItem(it, rules, profile, mode));

  const recallState: RecallState = recalls.key === recallKey(product.brand, product.name) ? recalls.state : { status: "idle" };
  const outbreakEntries =
    mode === "product"
      ? [{ label: displayName || "This product", text: displayName + " " + product.text }]
      : dishes.map((d) => ({ label: d.name, text: d.name + " " + d.text }));

  const strips =
    items.length > 0 ? (
      <div className="strips">
        {mode === "product" && displayName && (
          <RecallStrip
            state={recallState}
            time={recallState.status === "done" ? fmtTime(recallState.checkedAt) : ""}
            onCheck={() => void checkRecallsFor(product.brand, product.name)}
          />
        )}
        <OutbreakStrip
          state={outbreaks}
          time={outbreaks.status === "done" ? fmtTime(outbreaks.checkedAt) : ""}
          entries={outbreakEntries}
          onCheck={() => void loadOutbreaks()}
        />
      </div>
    ) : null;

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
            onMode={(m) => {
              setMode(m);
              setStatus("");
            }}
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
              setOffUrl("");
              setStatus("");
              setPick((k) => ({ ...k, product: id }));
            }}
            onPickMenu={(id) => {
              const s = SAMPLES.menu.find((x) => x.id === id);
              if (!s) return;
              setMenuText(s.text);
              setHints({});
              setStatus("");
              setPick((k) => ({ ...k, menu: id }));
            }}
            barcode={<BarcodeEntry busy={busy} onLookup={(code) => void lookup(code)} />}
            actions={
              photo ? (
                <>
                  <PhotoButton
                    id="scan-photo"
                    label="Read a label or menu from a photo"
                    disabled={busy}
                    onFile={(file) => withPasscode({ kind: "photo", file })}
                  />
                  {mode === "menu" && (
                    <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => withPasscode({ kind: "infer" })}>
                      Ask Claude what&apos;s likely in each dish
                    </button>
                  )}
                </>
              ) : undefined
            }
            status={status}
            note={
              <>
                {mode === "product" && offUrl && (
                  <p className="source-line">
                    From{" "}
                    <a href={offUrl} target="_blank" rel="noreferrer">
                      Open Food Facts
                    </a>
                    . Volunteers maintain it, so check it against the package.
                  </p>
                )}
                {photo === false && <p className="hint foot">Photo reading isn&apos;t switched on for this site yet.</p>}
                {photo && <p className="hint foot">Photos go to Claude to be read and aren&apos;t stored. Your profile is never sent.</p>}
              </>
            }
          />
          <Results mode={mode} results={results} profile={profile} rules={rules} strips={strips} />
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

      {prompt && (
        <PasscodePrompt
          message={prompt.message}
          onCancel={() => setPrompt(null)}
          onSubmit={(code) => {
            const pending = prompt.pending;
            savePasscode(code);
            setPasscode(code);
            setPrompt(null);
            if (pending.kind === "photo") void sendPhoto(pending.file, code);
            else void sendInfer(code);
          }}
        />
      )}
    </>
  );
}
