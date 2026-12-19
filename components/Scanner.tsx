"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import BarcodeEntry from "@/components/BarcodeEntry";
import Hero from "@/components/Hero";
import { CameraIcon } from "@/components/Icons";
import OutbreakStrip, { type OutbreakState } from "@/components/OutbreakStrip";
import PasscodePrompt from "@/components/PasscodePrompt";
import PhotoButton from "@/components/PhotoButton";
import ProfilePanel from "@/components/ProfilePanel";
import RecallStrip, { type RecallState } from "@/components/RecallStrip";
import Results from "@/components/Results";
import RulesTable, { SourceList } from "@/components/RulesTable";
import ScanPanel from "@/components/ScanPanel";
import type { ScanResult } from "@/lib/claude";
import { MENU_MAX_LINES, MENU_PHOTO_DISHES } from "@/lib/limits";
import { resizeToJpeg } from "@/lib/image";
import { lookupProduct } from "@/lib/lookup";
import { lookupMessage, photoErrorMessage } from "@/lib/messages";
import { CDC_PAGE, cdcNotices } from "@/lib/outbreaks";
import { profileChip } from "@/lib/profile-label";
import { createBrowserReaders, fillFromBrowser } from "@/lib/recalls/browser-fallback";
import type { SourceResult } from "@/lib/recalls/match";
import { canMatch } from "@/lib/recalls/match";
import { ingredientsChecked } from "@/lib/result-state";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, norm, parseMenu } from "@/lib/rules/engine";
import type { Hint, ItemResult, Mode, Profile } from "@/lib/rules/types";
import { menuOverflow, mergeHints, productResult, scanToProduct, type ProductFields } from "@/lib/scan-apply";
import { loadPasscode, loadProfile, savePasscode, saveProfile } from "@/lib/storage";

type Pending = { kind: "photo"; file: File } | { kind: "infer" };

const EMPTY_PRODUCT: ProductFields = { brand: "", name: "", text: "" };
const EMPTY_PROFILE: Profile = { meds: [], team: "" };

const noSubscribe = () => () => {};
/** False on the server and during the first browser render, true after. Saved values can only be read once it is true. */
function useInBrowser(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

// When the server couldn't check a source, the phone asks that source itself. USDA turns away cloud servers but allows web pages.
const browserReaders = createBrowserReaders();
const BOTH_DOWN: SourceResult[] = [
  { source: "FDA", status: "error" },
  { source: "USDA", status: "error" },
];

async function fetchOutbreaks(): Promise<OutbreakState> {
  try {
    const r = await fetch("/api/outbreaks");
    const j = await r.json();
    if (r.ok && j.status === "ok") {
      return {
        status: "done",
        ok: true,
        checkedAt: String(j.checkedAt || new Date().toISOString()),
        notices: Array.isArray(j.notices) ? j.notices : [],
        pageUrl: String(j.pageUrl || ""),
      };
    }
  } catch {
    // fall through to asking CDC from the phone
  }
  try {
    const notices = await cdcNotices();
    return { status: "done", ok: true, checkedAt: new Date().toISOString(), notices, pageUrl: CDC_PAGE };
  } catch {
    return { status: "done", ok: false, checkedAt: new Date().toISOString(), notices: [], pageUrl: CDC_PAGE };
  }
}

const recallKey = (brand: string, name: string) => norm(brand).trim() + "|" + norm(name).trim();

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function Scanner() {
  // The saved profile and passcode live in the browser. Until the person changes one, the saved value is used.
  const inBrowser = useInBrowser();
  const [profileEdit, setProfileEdit] = useState<Profile | null>(null);
  const savedProfile = useMemo(() => (inBrowser ? loadProfile() : EMPTY_PROFILE), [inBrowser]);
  const profile = profileEdit ?? savedProfile;
  const [mode, setMode] = useState<Mode>("product");
  const [product, setProduct] = useState<ProductFields>(EMPTY_PRODUCT);
  const [offUrl, setOffUrl] = useState("");
  const [fromUsda, setFromUsda] = useState(false);
  const [menuText, setMenuText] = useState("");
  const [hints, setHints] = useState<Record<string, Hint[]>>({});
  const [pick, setPick] = useState<{ product: string | null; menu: string | null }>({ product: null, menu: null });
  const [photo, setPhoto] = useState<boolean | null>(null);
  const [photoReason, setPhotoReason] = useState("");
  // The text a photo read left behind when it found no ingredient list. While the box still holds it, nothing was checked.
  const [unread, setUnread] = useState<string | null>(null);
  const [passcodeEdit, setPasscode] = useState<string | null>(null);
  const savedPasscode = useMemo(() => (inBrowser ? loadPasscode() : ""), [inBrowser]);
  const passcode = passcodeEdit ?? savedPasscode;
  const [prompt, setPrompt] = useState<{ pending: Pending; message?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Opened by the header's Scan button. The barcode form owns the camera, because a scanned code goes through its lookup.
  const [camera, setCamera] = useState(false);
  const [status, setStatus] = useState("");
  const [recalls, setRecalls] = useState<{ key: string; state: RecallState }>({ key: "", state: { status: "idle" } });
  const [outbreaks, setOutbreaks] = useState<OutbreakState>({ status: "loading" });

  useEffect(() => {
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setPhoto(Boolean(j && j.photo));
        setPhotoReason(String((j && j.reason) || ""));
      })
      .catch(() => setPhoto(false));
  }, []);

  const updateProfile = (p: Profile) => {
    setProfileEdit(p);
    saveProfile(p);
  };

  // CDC's list doesn't depend on the product, so it is read once when the page opens.
  useEffect(() => {
    let alive = true;
    void fetchOutbreaks().then((next) => {
      if (alive) setOutbreaks(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const retryOutbreaks = () => {
    setOutbreaks({ status: "loading" });
    void fetchOutbreaks().then(setOutbreaks);
  };

  const checkRecallsFor = useCallback(
    async (brand: string, name: string) => {
      if (!canMatch({ brand, name })) return;
      const key = recallKey(brand, name);
      setRecalls({ key, state: { status: "loading" } });
      let fromServer: SourceResult[] = BOTH_DOWN;
      let checkedAt = new Date().toISOString();
      try {
        const r = await fetch(`/api/recalls?brand=${encodeURIComponent(brand.trim())}&name=${encodeURIComponent(name.trim())}`);
        const j = await r.json();
        if (r.ok && Array.isArray(j.results)) {
          fromServer = j.results;
          checkedAt = String(j.checkedAt || checkedAt);
        }
      } catch {
        // the server couldn't be reached; the phone tries both sources itself
      }
      const results = await fillFromBrowser(fromServer, { brand, name }, browserReaders).catch(() => fromServer);
      setRecalls({
        key,
        state: results.some((x) => x.status === "ok") ? { status: "done", checkedAt, results } : { status: "failed" },
      });
    },
    [],
  );

  const lookup = async (code: string) => {
    setBusy(true);
    setStatus("Looking up the barcode.");
    // Clear the last product first, so an old result can't be mistaken for this one.
    setMode("product");
    setProduct(EMPTY_PRODUCT);
    setUnread(null);
    setOffUrl("");
    setFromUsda(false);
    setPick((k) => ({ ...k, product: null }));
    try {
      const found = await lookupProduct(code);
      if (found.product) {
        setProduct({ brand: found.product.brand, name: found.product.name, text: found.product.ingredients });
        setOffUrl(found.product.url);
        setFromUsda(found.product.source === "usda");
        void checkRecallsFor(found.product.brand, found.product.name);
      }
      setStatus(lookupMessage(found.outcome, found.product?.listed));
    } catch {
      setStatus(lookupMessage("unreachable"));
    } finally {
      setBusy(false);
    }
  };

  const applyScan = (scan: ScanResult) => {
    if (scan.kind === "product") {
      // A photo of only the ingredient panel names no product, so one a barcode already found is kept.
      const read = scanToProduct(scan, product);
      setMode("product");
      setProduct(read.fields);
      setUnread(read.ingredientsRead ? null : read.fields.text);
      setOffUrl("");
      setPick((k) => ({ ...k, product: null }));
      setStatus(read.status);
      void checkRecallsFor(read.fields.brand, read.fields.name);
    } else if (scan.kind === "menu") {
      const next: Record<string, Hint[]> = {};
      for (const it of scan.items) if (it.likely.length) next[norm(it.name)] = it.likely;
      setMode("menu");
      setMenuText(scan.items.map((it) => (it.text ? it.name + " - " + it.text : it.name)).join("\n"));
      setHints(next);
      setPick((k) => ({ ...k, menu: null }));
      setStatus(
        scan.truncated
          ? `Read the first ${MENU_PHOTO_DISHES} dishes. The photo had more, and those weren't read. Photograph the rest separately.`
          : `Read ${scan.items.length} ${scan.items.length === 1 ? "dish" : "dishes"}. Check the list below against the menu.`,
      );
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
        checked?: number;
      } | null;
      if (!j) return;
      const next: Record<string, Hint[]> = {};
      for (const it of Array.isArray(j.items) ? j.items : []) {
        const d = dishes[it.line - 1];
        if (d && Array.isArray(it.likely) && it.likely.length) next[norm(d.name)] = it.likely;
      }
      const n = Object.keys(next).length;
      // Add to what a photo read already found. A second look never removes a flag.
      setHints((prev) => mergeHints(prev, next));
      const looked = typeof j.checked === "number" && j.checked < dishes.length ? j.checked : dishes.length;
      const partial = looked < dishes.length ? ` Only the first ${looked} of ${dishes.length} dishes fit in one request, so the rest weren't looked at.` : "";
      setStatus(
        (n
          ? `Claude named likely ingredients for ${n} ${n === 1 ? "dish" : "dishes"}. Where a built-in recipe rule already covers a dish, that rule is shown instead.`
          : "Claude found no likely ingredients to add.") + partial,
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
  const leftOut = mode === "menu" ? menuOverflow(menuText) : 0;
  const results: ItemResult[] =
    mode === "product"
      ? displayName || product.text.trim()
        ? [productResult(product, rules, profile)]
        : []
      : dishes.map((d) => checkItem({ ...d, hints: hints[norm(d.name)] || [] }, rules, profile, "menu"));
  // False while the box holds only what a photo read without an ingredient list.
  const ingredientsRead = unread === null || product.text !== unread;
  const productChecked = ingredientsChecked(product.text, ingredientsRead);

  const recallState: RecallState = recalls.key === recallKey(product.brand, product.name) ? recalls.state : { status: "idle" };
  // The brand is left out here too: a brand name is not a food.
  const outbreakEntries =
    mode === "product"
      ? [{ label: displayName || "This product", name: product.name, text: product.text }]
      : dishes.map((d) => ({ label: d.name, name: d.name, text: d.text }));

  const strips =
    results.length > 0 ? (
      <div className="strips">
        {leftOut > 0 && (
          <p className="item__note">
            Only the first {MENU_MAX_LINES} lines of this menu were checked. {leftOut} more {leftOut === 1 ? "line was" : "lines were"} left out.
            Check the rest separately.
          </p>
        )}
        {mode === "product" && displayName && (
          <RecallStrip
            state={recallState}
            time={recallState.status === "done" ? fmtTime(recallState.checkedAt) : ""}
            checkable={canMatch(product)}
            onCheck={() => void checkRecallsFor(product.brand, product.name)}
          />
        )}
        <OutbreakStrip
          state={outbreaks}
          time={outbreaks.status === "done" ? fmtTime(outbreaks.checkedAt) : ""}
          entries={outbreakEntries}
          nameOnly={mode === "product" && !productChecked}
          onCheck={retryOutbreaks}
        />
      </div>
    ) : null;

  return (
    <>
      <Hero
        chip={profileChip(profile)}
        busy={busy}
        onScan={() => {
          // The barcode form lives in the product view, so a scan started from a menu switches back to it.
          if (mode !== "product") {
            setMode("product");
            setStatus("");
          }
          setCamera(true);
        }}
        photo={
          photo ? (
            <PhotoButton
              id="scan-photo"
              label="Take a photo"
              className="act"
              icon={<CameraIcon />}
              disabled={busy}
              onFile={(file) => withPasscode({ kind: "photo", file })}
            />
          ) : undefined
        }
        status={status}
        note={
          <>
            {photo && (
              <p className="hint">
                A photo can be of a label or a menu. Photos go to Claude to be read and aren&apos;t stored. Your profile is never sent.
              </p>
            )}
            {photo === false && (
              <p className="hint">
                {photoReason === "weak_passcode"
                  ? "Photo reading is off: the passcode set for this site is shorter than 12 characters."
                  : "Photo reading isn't switched on for this site yet."}
              </p>
            )}
          </>
        }
      />

      <main className="wrap">
        <p className="notice">
          <strong>Not medical advice.</strong> The rules are a starter set drawn from CDC, FDA and transplant-center
          guidance, and no dietitian has reviewed them yet. A result of No flags found never means safe, because
          storage and handling don&apos;t show on a label. Your care team&apos;s instructions come first.
        </p>
        <div className="grid">
          <div className="work">
            <Results mode={mode} results={results} profile={profile} rules={rules} strips={strips} ingredientsRead={ingredientsRead}
              onPhoto={photo ? () => document.getElementById("scan-photo")?.click() : undefined}
            />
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
                setUnread(null);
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
              barcode={<BarcodeEntry busy={busy} camera={camera} onCamera={setCamera} onLookup={(code) => void lookup(code)} />}
              actions={
                photo && mode === "menu" ? (
                  <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => withPasscode({ kind: "infer" })}>
                    Ask Claude what&apos;s likely in each dish
                  </button>
                ) : undefined
              }
              status={status}
              note={
                mode === "product" && offUrl ? (
                  <p className="source-line">
                    From{" "}
                    <a href={offUrl} target="_blank" rel="noreferrer">
                      {fromUsda ? "USDA FoodData Central" : "Open Food Facts"}
                    </a>
                    . Volunteers maintain it, so check it against the package.
                  </p>
                ) : undefined
              }
            />
          </div>
          <ProfilePanel profile={profile} onChange={updateProfile} />
        </div>
      </main>

      <section className="about wrap">
        <div>
          <h2>How it decides</h2>
          <p className="lede">
            Scan a barcode, a label or a menu. It flags foods that interact with your medication or carry a higher
            infection risk, and it shows the source of every rule.
          </p>
          <div className="steps">
            <div className="step">
              <span className="n">Step 1</span>
              <b>Reads the product</b>A barcode pulls the ingredient list from Open Food Facts, or from USDA FoodData
              Central when Open Food Facts has none. A photo is read by
              Claude. You can correct either before you rely on the result.
            </div>
            <div className="step">
              <span className="n">Step 2</span>
              <b>Matches a fixed rule list</b>Claude only names ingredients. It never decides what&apos;s risky. A fixed
              list built from official guidance does the flagging.
            </div>
            <div className="step">
              <span className="n">Step 3</span>
              <b>Shows its work</b>Every flag names its source and how sure the match is. Recall and outbreak results
              link to the agency&apos;s own page and say when they were checked.
            </div>
          </div>
        </div>
        <RulesTable profile={profile} />
        <SourceList />
        <p className="limits">
          <strong>Limits:</strong> recall lists aren&apos;t keyed by barcode, so a recall result is a possible match and
          you compare the lot code yourself. CDC&apos;s list of notices doesn&apos;t say which outbreaks have ended, so
          notices from the last six months are shown. Open Food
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
