"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BarcodeCamera from "@/components/BarcodeCamera";
import BarcodeEntry from "@/components/BarcodeEntry";
import DishFoods from "@/components/DishFoods";
import Hero from "@/components/Hero";
import { CameraIcon } from "@/components/Icons";
import KitchenStrip from "@/components/KitchenStrip";
import MealCard from "@/components/MealCard";
import OutbreakStrip, { type OutbreakState } from "@/components/OutbreakStrip";
import PasscodePrompt from "@/components/PasscodePrompt";
import PhotoButton from "@/components/PhotoButton";
import RecallStrip, { type RecallState } from "@/components/RecallStrip";
import Results from "@/components/Results";
import SafetyNotice from "@/components/SafetyNotice";
import SaveToKitchen from "@/components/SaveToKitchen";
import ScanPanel from "@/components/ScanPanel";
import TabBar from "@/components/TabBar";
import Setup from "@/components/Setup";
import type { ScanResult } from "@/lib/claude";
import { addToKitchen, kitchenHeadline, kitchenSaveMessage, kitchenState } from "@/lib/kitchen";
import { MENU_MAX_LINES, PASSCODE_ON } from "@/lib/limits";
import { resizeToJpeg } from "@/lib/image";
import { lookupProduct } from "@/lib/lookup";
import { mealAsRead, mealBlindSpots, mealDishName, mealFoodNames, mealItem, mealReduce, mealSecond, scanToMeal, secondLine, type MealState } from "@/lib/meal";
import { EMPTY_PLATE, lookupMessage, movedLine, noPasscodeMessage, NOT_FOOD_PHOTO, photoErrorMessage, readyLine, SECOND_NOT_SAME, sourceNote, waitStopMessage, type AskKind } from "@/lib/messages";
import { CDC_PAGE, cdcNotices } from "@/lib/outbreaks";
import { elapsedLabel, postJson, runBounded, waitLine } from "@/lib/photo-read";
import { profileChip } from "@/lib/profile-label";
import { asOf, fillFromBrowser } from "@/lib/recalls/browser-fallback";
import type { SourceResult } from "@/lib/recalls/match";
import { canMatch } from "@/lib/recalls/match";
import { phoneReaders } from "@/lib/recalls/phone-readers";
import { lookupRecipe, type RecipeAnswer } from "@/lib/recipe-lookup";
import { normalizeCode } from "@/lib/product";
import { ingredientsChecked } from "@/lib/result-state";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, norm, parseMenu } from "@/lib/rules/engine";
import type { EntryMode, Hint, Item, ItemResult, Profile, UsualFood } from "@/lib/rules/types";
import { forDish, heldFor, menuOverflow, mergeHints, perDish, productResult, scanToMenu, scanToProduct, tagsFor, type HeldTags, type ProductFields } from "@/lib/scan-apply";
import { needsSetup } from "@/lib/setup";
import { loadPasscode, loadProfile, loadSetupDone, savePasscode, saveProfile, saveSetupDone } from "@/lib/storage";
import { useInBrowser } from "@/lib/use-in-browser";
import { useKitchenRecalls, useSavedKitchen, writeKitchen } from "@/lib/use-kitchen";
import { fmtTime } from "@/lib/when";

/** What one dish is commonly made with, once someone has asked: USDA's answer, and Claude's list when Claude was asked. */
interface Made {
  recipe: RecipeAnswer | null;
  claude: UsualFood[];
}
const usualOf = (m: Made | undefined): UsualFood[] => (m ? [...(m.recipe?.status === "found" ? m.recipe.recipe.foods : []), ...m.claude] : []);

/** "dish" is one dish asked about by itself. `among` is the menu it is on; a plate's dish is on none. */
type Pending = { kind: "photo" | "second"; file: File } | { kind: "infer" } | { kind: "dish"; dish: Item; among: Item[] };

/** The hidden file picker behind every "Take a photo" button on the main screen. */
const PHOTO_INPUT = "scan-photo";

/** A photo as it is sent: shrunk, and in the shape the server reads. */
type SentPhoto = Awaited<ReturnType<typeof resizeToJpeg>>;

const EMPTY_PRODUCT: ProductFields = { brand: "", name: "", text: "" };
const EMPTY_PROFILE: Profile = { meds: [], team: "" };

const nothing = () => {};

// When the server couldn't check a source, the phone asks that source itself, through `phoneReaders`. USDA turns away cloud servers but allows web pages.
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

export default function Scanner() {
  // The saved profile and passcode live in the browser. Until the person changes one, the saved value is used.
  const inBrowser = useInBrowser();
  const [profileEdit, setProfileEdit] = useState<Profile | null>(null);
  const savedProfile = useMemo(() => (inBrowser ? loadProfile() : EMPTY_PROFILE), [inBrowser]);
  const profile = profileEdit ?? savedProfile;
  // The first-time questions open by themselves on a first visit. "edit" is the same questions, reopened from the header.
  const savedSetupDone = useMemo(() => (inBrowser ? loadSetupDone() : false), [inBrowser]);
  const [setup, setSetup] = useState<"edit" | "closed" | null>(null);
  const showSetup = setup === "closed" ? null : (setup ?? (inBrowser && needsSetup(savedProfile, savedSetupDone) ? "first" : null));
  // The open tab: Barcode holds a product, and Photo a plate or a menu. Each keeps its own result while the other is open.
  const [mode, setMode] = useState<EntryMode>("product");
  // A photo of a plate. While it is set, its card stands in for the typed menu on the Photo tab.
  const [plate, setMeal] = useState<MealState | null>(null);
  const meal = mode === "menu" ? plate : null;
  // What the plate's card holds and which tab is open at this moment, for an answer that arrives after either has changed.
  const mealNow = useRef(plate);
  const tabNow = useRef(mode);
  useEffect(() => {
    mealNow.current = plate;
    tabNow.current = mode;
  }, [plate, mode]);
  // Whether each tab's typing form is open, and why the tab changed by itself, when a photo changed it.
  const [typing, setTyping] = useState<Record<EntryMode, boolean>>({ product: false, menu: false });
  const [moved, setMoved] = useState("");
  // Where each tab was scrolled to, so coming back to it shows the same place.
  const scrolled = useRef<Record<EntryMode, number>>({ product: 0, menu: 0 });
  // Counts meal photos, so each one gets a fresh card and focus isn't moved by what the last one was doing.
  const [mealNo, setMealNo] = useState(0);
  // The plate's first photo, as it was sent. Kept only in this page's memory, so a second one can be read with it.
  const [plateShot, setPlateShot] = useState<SentPhoto | null>(null);
  const [product, setProduct] = useState<ProductFields>(EMPTY_PRODUCT);
  const [offUrl, setOffUrl] = useState("");
  // Where the looked-up ingredient list came from, and the rules its Open Food Facts categories point at.
  const [source, setSource] = useState<"usda" | "dsld" | undefined>(undefined);
  const [tagged, setTagged] = useState<HeldTags | null>(null);
  const [menuText, setMenuText] = useState("");
  const [hints, setHints] = useState<Record<string, Hint[]>>({});
  // What each dish that was asked about is commonly made with. A plate's dish is kept apart from the menu's, by its name.
  const [made, setMade] = useState<Record<string, Made>>({});
  const [plateMade, setPlateMade] = useState<Record<string, Made>>({});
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
  // A photo read or a menu question in flight: what it is and when it began. The ref holds the switch that stops it.
  const [asking, setAsking] = useState<{ kind: AskKind; since: number } | null>(null);
  const [now, setNow] = useState(0);
  const stopAsk = useRef<AbortController | null>(null);
  // Opened by the Scan barcode button. A number that was scanned or typed, so it can be compared with the package.
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [recalls, setRecalls] = useState<{ key: string; state: RecallState }>({ key: "", state: { status: "idle" } });
  const [outbreaks, setOutbreaks] = useState<OutbreakState>({ status: "loading" });
  // My kitchen: the products saved on this phone, and what the recall lists say about them.
  const kitchen = useSavedKitchen();
  const kitchenCheck = useKitchenRecalls(kitchen);
  // What the last tap on Save did, and the product it was for. It stops showing once the product on screen is another one or has been edited.
  const [saved, setSaved] = useState<{ key: string; text: string; message: string } | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setPhoto(Boolean(j && j.photo));
        setPhotoReason(String((j && j.reason) || ""));
      })
      .catch(() => setPhoto(false));
  }, []);

  // A new answer moves the page to it. On a phone the result sits below the header, or above the form, so without this
  // someone who has just scanned or tapped Look up sees everything but the answer.
  const [answer, setAnswer] = useState(0);
  const showAnswer = () => setAnswer((n) => n + 1);
  useEffect(() => {
    if (!answer) return;
    // Wait for the camera or passcode panel to close and the result to be laid out.
    const frame = requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [answer]);

  /**
   * Put an answer on its own tab. `from` is the tab the request was made on, and `why` says what the food turned out to be
   * when that isn't the tab it belongs to. Someone who has gone to the other tab since isn't pulled away from it.
   */
  const arrive = (tab: EntryMode, from: EntryMode, line: string, why = "") => {
    if (tabNow.current !== from && tabNow.current !== tab) return setStatus(readyLine(tab));
    setMode(tab);
    setMoved(tab === from ? "" : why);
    setStatus(line);
    showAnswer();
  };

  // While a request runs, the time on screen moves once a second. The line itself is worked out from that time when
  // the screen is drawn, so a late tick can never write over the answer's own line.
  useEffect(() => {
    if (!asking) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [asking]);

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
      let serverAt = "";
      try {
        const r = await fetch(`/api/recalls?brand=${encodeURIComponent(brand.trim())}&name=${encodeURIComponent(name.trim())}`);
        const j = await r.json();
        if (r.ok && Array.isArray(j.results)) {
          fromServer = j.results;
          serverAt = String(j.checkedAt || "");
        }
      } catch {
        // the server couldn't be reached; the phone tries both sources itself
      }
      const results = await fillFromBrowser(fromServer, { brand, name }, phoneReaders).catch(() => fromServer);
      // The oldest data used, whether the server read it or the phone had been holding it.
      const checkedAt = asOf(serverAt, fromServer, results, phoneReaders, new Date().toISOString());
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
    // Clear the last product first, so an old result can't be mistaken for this one. A plate stays on its own tab.
    setMode("product");
    setMoved("");
    setProduct(EMPTY_PRODUCT);
    setUnread(null);
    setOffUrl("");
    setSource(undefined);
    setTagged(null);
    setPick((k) => ({ ...k, product: null }));
    try {
      const found = await lookupProduct(code);
      if (found.product) {
        setProduct({ brand: found.product.brand, name: found.product.name, text: found.product.ingredients });
        setOffUrl(found.product.url);
        setSource(found.product.source);
        setTagged(found.product.tagged ? { name: found.product.name, hits: found.product.tagged } : null);
        void checkRecallsFor(found.product.brand, found.product.name);
      }
      const line = lookupMessage(found.outcome, found.product?.listed, found.product?.offMarket);
      if (found.product) arrive("product", "product", line);
      else setStatus(line);
    } catch {
      setStatus(lookupMessage("unreachable"));
    } finally {
      setBusy(false);
    }
  };

  const applyScan = (scan: ScanResult, shot: SentPhoto | null, from: EntryMode) => {
    // A photo that wasn't food, or of a plate with nothing left on it, leaves the plate on screen as it was, first photo included.
    if (scan.kind === "meal" || scan.kind === "menu") setPlateShot(scan.kind === "meal" ? shot : null);
    // What was photographed decides the tab. A label goes with the barcodes, and a plate or a menu goes under Photo.
    if (scan.kind === "product") {
      // A photo of only the ingredient panel names no product, so one a barcode already found is kept.
      const read = scanToProduct(scan, product);
      setProduct(read.fields);
      setUnread(read.ingredientsRead ? null : read.fields.text);
      setOffUrl("");
      setPick((k) => ({ ...k, product: null }));
      void checkRecallsFor(read.fields.brand, read.fields.name);
      setTyping((t) => ({ ...t, product: false }));
      arrive("product", from, read.status, movedLine("product"));
    } else if (scan.kind === "menu") {
      // The headings go into the menu box with the dishes, so a heading that was read wrong can be seen and fixed there.
      const read = scanToMenu(scan);
      setMeal(null);
      setMenuText(read.text);
      setHints(read.hints);
      setMade({});
      setPick((k) => ({ ...k, menu: null }));
      setTyping((t) => ({ ...t, menu: false }));
      arrive("menu", from, read.status, movedLine("menu"));
    } else if (scan.kind === "meal") {
      // Nothing is checked yet. The dish is confirmed first, because its name raises things a photo can't show.
      const read = scanToMeal(scan);
      setMeal(read.meal);
      setMealNo((n) => n + 1);
      setTyping((t) => ({ ...t, menu: false }));
      arrive("menu", from, read.status, movedLine("meal"));
    } else {
      setStatus(scan.kind === "empty" ? EMPTY_PLATE : NOT_FOOD_PHOTO);
    }
  };

  /**
   * Send one request to a Claude route, under a time limit and with a way to stop it. Returns the JSON, or null after
   * saying on screen why there isn't any. Every line about how it went is set after the request has ended, so nothing
   * that arrives late can write over it.
   */
  const ask = async <I,>(kind: AskKind, path: string, prepare: () => Promise<I>, code: string, pending: Pending): Promise<unknown | null> => {
    const cancel = new AbortController();
    const since = Date.now();
    stopAsk.current = cancel;
    setBusy(true);
    setStatus("");
    setNow(since);
    setAsking({ kind, since });
    try {
      const out = await runBounded({ prepare, send: (body, signal) => postJson(path, body, code, signal), cancel: cancel.signal });
      if (out.status !== "done") {
        setStatus(waitStopMessage(out.why, kind));
        return null;
      }
      const reply = out.value;
      if (reply.ok) return reply.json;
      if (reply.status === 401) {
        savePasscode("");
        setPasscode("");
        setPrompt({ pending, message: photoErrorMessage("passcode") });
        return null;
      }
      setStatus(photoErrorMessage(reply.status === 413 ? "too_large" : reply.error, kind));
      return null;
    } catch {
      // Nothing above is expected to throw. If something does, the person still gets a line and their buttons back.
      setStatus(photoErrorMessage("", kind));
      return null;
    } finally {
      if (stopAsk.current === cancel) stopAsk.current = null;
      setAsking(null);
      setBusy(false);
    }
  };

  const sendPhoto = async (file: File, code: string) => {
    // The wait is shown at the top of the page. A photo started from further down is brought back up to it.
    requestAnimationFrame(() => document.querySelector(".hero__status")?.scrollIntoView({ block: "center" }));
    let shot: SentPhoto | null = null;
    const from = mode;
    const prepare = async () => (shot = await resizeToJpeg(file));
    const j = await ask("photo", "/api/read", prepare, code, { kind: "photo", file });
    try {
      if (j) applyScan(j as ScanResult, shot, from);
    } catch {
      setStatus(photoErrorMessage(""));
    }
  };

  /** A second photo of the plate on screen. Both are read together, and what comes back is added to the list that is there. */
  const sendSecond = async (file: File, code: string) => {
    if (!meal || !plateShot) return;
    requestAnimationFrame(() => document.querySelector(".hero__status")?.scrollIntoView({ block: "center" }));
    const j = await ask("second", "/api/read", async () => ({ ...plateShot, second: await resizeToJpeg(file) }), code, { kind: "second", file });
    if (!j) return;
    const scan = j as ScanResult;
    if (scan.kind !== "meal") return setStatus(SECOND_NOT_SAME);
    // The list may have been edited while the photo was being read, so it is added to the list as it is now.
    // Someone who has typed a menu in its place has no list left to add to.
    const now = mealNow.current;
    if (!now) return setStatus("");
    const both = mealSecond(now, scan);
    setMeal(both);
    setPlateShot(null);
    arrive("menu", "menu", secondLine(now, both));
  };

  const sendInfer = async (code: string) => {
    const dishes = parseMenu(menuText);
    if (!dishes.length) return setStatus("Add a menu first.");
    const body = { dishes: dishes.map((d) => ({ name: d.name, text: d.text, section: d.section || "" })) };
    const j = (await ask("menu", "/api/infer", async () => body, code, { kind: "infer" })) as {
      items?: { line: number; likely: Hint[] }[];
      checked?: number;
    } | null;
    if (!j) return;
    const found: (Hint[] | undefined)[] = dishes.map(() => undefined);
    for (const it of Array.isArray(j.items) ? j.items : []) {
      if (dishes[it.line - 1] && Array.isArray(it.likely) && it.likely.length) found[it.line - 1] = it.likely;
    }
    const n = found.filter(Boolean).length;
    // Add to what a photo read already found. A second look never removes a flag.
    setHints((prev) => mergeHints(prev, perDish(dishes, found)));
    const looked = typeof j.checked === "number" && j.checked < dishes.length ? j.checked : dishes.length;
    const partial = looked < dishes.length ? ` Only the first ${looked} of ${dishes.length} dishes fit in one request, so the rest weren't looked at.` : "";
    setStatus(
      (n
        ? `Claude named likely ingredients for ${n} ${n === 1 ? "dish" : "dishes"}. Where a built-in recipe rule already covers a dish, that rule is shown instead.`
        : "Claude found no likely ingredients to add.") + partial,
    );
  };

  /** USDA's recipe for a plate's dish, looked up as soon as the dish is confirmed. It is free and sends nothing, so nobody has to ask for it. */
  const loadPlateRecipe = async (name: string) => {
    const key = norm(name).trim();
    if (!key || plateMade[key]?.recipe) return;
    const recipe = await lookupRecipe(name);
    setPlateMade((prev) => ({ ...prev, [key]: { recipe, claude: prev[key]?.claude ?? [] } }));
  };

  /** What one dish is commonly made with. USDA's recipe is found on the phone; Claude, when it's on, is asked about its whole line. */
  const sendDish = async (dish: Item, among: Item[], code: string) => {
    const onPlate = among.length === 0;
    const key = norm(dish.name).trim();
    const looking = lookupRecipe(dish.name);
    let claude: UsualFood[] = [];
    let likely: Hint[] = [];
    if (photo) {
      const body = { dishes: [{ name: dish.name, text: dish.text, section: dish.section || "" }], detail: true };
      const j = (await ask("menu", "/api/infer", async () => body, code, { kind: "dish", dish, among })) as {
        items?: { likely?: Hint[]; usual?: UsualFood[] }[];
      } | null;
      if (!j) return;
      const it = Array.isArray(j.items) ? j.items[0] : undefined;
      claude = Array.isArray(it?.usual) ? it.usual : [];
      likely = Array.isArray(it?.likely) ? it.likely : [];
    } else {
      setBusy(true);
      setStatus("Looking up USDA's recipe.");
    }
    const recipe = await looking;
    if (!photo) setBusy(false);
    const next: Made = { recipe, claude };
    if (onPlate) {
      setPlateMade((prev) => ({ ...prev, [key]: next }));
    } else {
      setMade((prev) => ({ ...prev, ...perDish(among, among.map((d) => (d === dish ? next : undefined))) }));
      if (likely.length) setHints((prev) => mergeHints(prev, perDish(among, among.map((d) => (d === dish ? likely : undefined)))));
    }
    const any = claude.length > 0 || recipe.status === "found";
    setStatus(
      any
        ? `${dish.name}: here's what's usually in it. It's a guess about the dish, so ask to be sure.`
        : recipe.status === "down"
          ? "Couldn't load USDA's recipes right now. Try again in a minute."
          : `Found no usual recipe for ${dish.name}. Ask what's in it.`,
    );
  };

  const run = (pending: Pending, code: string) => {
    if (pending.kind === "photo") void sendPhoto(pending.file, code);
    else if (pending.kind === "second") void sendSecond(pending.file, code);
    else if (pending.kind === "dish") void sendDish(pending.dish, pending.among, code);
    else void sendInfer(code);
  };

  const withPasscode = (pending: Pending) => {
    // With photo reading off, a dish is looked up in USDA's recipes alone, which needs no passcode.
    if (pending.kind === "dish" && !photo) return run(pending, "");
    if (PASSCODE_ON && !passcode) return setPrompt({ pending });
    // A passcode saved from before isn't sent while the site doesn't ask for one.
    const code = PASSCODE_ON ? passcode : "";
    run(pending, code);
  };

  /**
   * From the barcode camera, for a plate, a menu or a label: open the phone's own camera for a photo. The picker has
   * to be opened inside the tap, and the barcode camera closes behind it.
   */
  const photoInstead = () => {
    document.getElementById(PHOTO_INPUT)?.click();
    setCamera(false);
  };

  const scanned = (raw: string) => {
    setCamera(false);
    const real = normalizeCode(raw);
    if (!real) return setStatus(lookupMessage("bad_code"));
    setCode(real);
    void lookup(real);
  };

  /** A tap on the bar. The other tab comes back as it was left, at the same place. A read that is running keeps its line and its Cancel button. */
  const openTab = (tab: EntryMode) => {
    if (tab === mode) return window.scrollTo({ top: 0 });
    scrolled.current[mode] = window.scrollY;
    setMode(tab);
    setMoved("");
    if (!busy) setStatus("");
    requestAnimationFrame(() => window.scrollTo({ top: scrolled.current[tab], behavior: "instant" }));
  };

  const fixIt = () => {
    setTyping((t) => ({ ...t, [mode]: true }));
    requestAnimationFrame(() => document.getElementById("entry")?.scrollIntoView({ block: "start" }));
  };


  const stopAsking = () => stopAsk.current?.abort();
  // While a request runs, the line says what is running. Otherwise it is whatever the last action left.
  const shown = asking ? waitLine(asking.kind, now - asking.since) : status;

  const rules = useMemo(() => activeRules(profile), [profile]);
  const displayName = [product.brand.trim(), product.name.trim()].filter(Boolean).join(" ");
  const dishes = mode === "menu" ? parseMenu(menuText) : [];
  const leftOut = mode === "menu" ? menuOverflow(menuText) : 0;
  // What was looked up since the photo was read. The reader's own list comes with the photo and follows the name it read.
  const plateFound = meal ? plateMade[norm(mealDishName(meal)).trim()] : undefined;
  const mealDish = meal ? mealItem(meal, usualOf(plateFound)) : null;
  const mealResult = mealDish ? checkItem(mealDish, rules, profile, "meal") : null;
  const results: ItemResult[] = meal
    ? mealResult
      ? [mealResult]
      : []
    : mode === "product"
      ? displayName || product.text.trim()
        ? [productResult(product, rules, profile, tagsFor(tagged, product.name))]
        : []
      : dishes.map((d) => checkItem({ ...d, hints: forDish(hints, d, dishes), usual: usualOf(heldFor(made, d, dishes)) }, rules, profile, "menu"));
  // False while the box holds only what a photo read without an ingredient list.
  const ingredientsRead = unread === null || product.text !== unread;
  const productChecked = ingredientsChecked(product.text, ingredientsRead);

  const recallState: RecallState = recalls.key === recallKey(product.brand, product.name) ? recalls.state : { status: "idle" };

  // What would be saved: the product as it is on screen. `noList` keeps wording from a photo without an ingredient list from ever counting as one.
  const toSave = { brand: product.brand, name: product.name, text: product.text, tagged: tagsFor(tagged, product.name), noList: !ingredientsRead };
  const savedState = kitchenState(kitchen, toSave);
  const saveToKitchen = () => {
    const made = addToKitchen(kitchen, toSave, new Date().toISOString());
    const kept = made.outcome === "added" || made.outcome === "updated" ? writeKitchen(made.items) : true;
    setSaved({ key: recallKey(product.brand, product.name), text: product.text, message: kitchenSaveMessage(kept ? made.outcome : "failed") });
  };
  const savedNote = saved && saved.key === recallKey(product.brand, product.name) && saved.text === product.text ? saved.message : "";
  const save = !meal && mode === "product" && savedState !== "unnamed" ? <SaveToKitchen state={savedState} message={savedNote} onSave={saveToKitchen} /> : undefined;
  // The brand is left out here too: a brand name is not a food.
  const outbreakEntries = meal
    ? mealDish
      ? [{ label: mealDish.name, name: mealDish.name, text: mealDish.text }]
      : []
    : mode === "product"
      ? [{ label: displayName || "This product", name: product.name, text: product.text }]
      : dishes.map((d) => ({ label: d.name, name: d.name, text: d.text }));

  const strips =
    results.length > 0 ? (
      <div className="strips">
        {!meal && leftOut > 0 && (
          <p className="item__note">
            Only the first {MENU_MAX_LINES} dishes of this menu were checked. {leftOut} more {leftOut === 1 ? "dish was" : "dishes were"} left out.
            Check the rest separately.
          </p>
        )}
        {!meal && mode === "product" && displayName && (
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
          nameOnly={!meal && mode === "product" && !productChecked}
          onCheck={retryOutbreaks}
        />
      </div>
    ) : null;

  if (showSetup) {
    return (
      <Setup
        key={showSetup}
        profile={profile}
        firstTime={showSetup === "first"}
        onSave={(p) => {
          updateProfile(p);
          saveSetupDone();
        }}
        onSkip={() => {
          saveSetupDone();
          setSetup("closed");
        }}
        onClose={() => setSetup("closed")}
      />
    );
  }

  return (
    <>
      {/* Until the phone has said whether this is a first visit, both screens are on the page and CSS shows one of them. */}
      {!inBrowser && <Setup boot profile={EMPTY_PROFILE} firstTime onSave={nothing} onSkip={nothing} onClose={nothing} />}
      <div className={inBrowser ? "withtabs" : "mainview"}>
        <Hero
          chip={profileChip(profile)}
          busy={busy}
          tab={mode}
          onScan={() => setCamera(true)}
          onProfile={() => setSetup("edit")}
          photo={
            // Shown until the site says photo reading is off, so the button is there from the first moment and nothing moves.
            photo !== false ? (
              <PhotoButton
                id={PHOTO_INPUT}
                label="Take photo"
                className="scanbtn"
                icon={<CameraIcon />}
                disabled={busy}
                onFile={(file) => withPasscode({ kind: "photo", file })}
              />
            ) : undefined
          }
          label={
            photo !== false ? (
              <PhotoButton
                id={PHOTO_INPUT}
                label="Photograph the label"
                className="act"
                disabled={busy}
                onFile={(file) => withPasscode({ kind: "photo", file })}
              />
            ) : undefined
          }
          status={shown}
          working={asking ? { elapsed: elapsedLabel(now - asking.since), onCancel: stopAsking } : undefined}
          note={
            <>
              {photo !== false && (
                <p className="hint">
                  Keep other people out of a photo. Photos go to Claude to be read and aren&apos;t stored. Your profile is never sent.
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
          <ScanPanel
            key={mode}
            mode={mode}
            // With photo reading off, typing is all the second tab has, so its form starts open.
            open={typing[mode] || (mode === "menu" && photo === false)}
            onOpen={(open) => setTyping((t) => (t[mode] === open ? t : { ...t, [mode]: open }))}
            product={product}
            onProduct={(p) => {
              setProduct(p);
              setMoved("");
              setPick((k) => ({ ...k, product: null }));
            }}
            menuText={menuText}
            onMenuText={(t) => {
              setMenuText(t);
              setMeal(null);
              setMoved("");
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
              setMoved("");
              setPick((k) => ({ ...k, product: id }));
              showAnswer();
            }}
            onPickMenu={(id) => {
              const s = SAMPLES.menu.find((x) => x.id === id);
              if (!s) return;
              setMenuText(s.text);
              setMeal(null);
              setHints({});
              setMade({});
              setStatus("");
              setMoved("");
              setPick((k) => ({ ...k, menu: id }));
              showAnswer();
            }}
            barcode={<BarcodeEntry busy={busy} value={code} onValue={setCode} onLookup={(c) => void lookup(c)} />}
            note={
              mode === "product" && offUrl ? (
                <p className="source-line">
                  From{" "}
                  <a href={offUrl} target="_blank" rel="noreferrer">
                    {sourceNote(source).site}
                  </a>
                  . {sourceNote(source).caution}
                </p>
              ) : undefined
            }
          />
          <SafetyNotice />
          {mode === "product" && kitchen.length > 0 && (
            <KitchenStrip
              count={kitchen.length}
              headline={kitchenHeadline(
                kitchen,
                kitchenCheck.busy ? { status: "loading" } : kitchenCheck.recalls,
                kitchenCheck.recalls.status === "done" ? fmtTime(kitchenCheck.recalls.checkedAt) : "",
              )}
            />
          )}
          <div className="work">
            {/* Nothing here until there is a result, so a tab nobody has used yet is one screen. */}
            {(meal || results.length > 0) && (
            <Results mode={meal ? "meal" : mode} results={results} profile={profile} rules={rules} strips={strips} save={save} ingredientsRead={ingredientsRead}
              moved={moved}
              onFix={fixIt}
              tools={
                photo && mode === "menu" && !meal ? (
                  <>
                    <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => withPasscode({ kind: "infer" })}>
                      Ask Claude what&apos;s likely in each dish
                    </button>
                    {/* The header has the same button and the same line. These are for someone working down here, so the line isn't read out twice. */}
                    {asking && (
                      <button type="button" className="btn btn--ghost" onClick={stopAsking}>
                        Cancel
                      </button>
                    )}
                    {shown && (
                      <p className="status" aria-hidden="true">
                        {shown}
                      </p>
                    )}
                  </>
                ) : undefined
              }
              onPhoto={photo ? () => document.getElementById(PHOTO_INPUT)?.click() : undefined}
              made={
                !meal && mode === "menu"
                  ? (i) => {
                      const d = dishes[i];
                      const m = heldFor(made, d, dishes);
                      return m ? (
                        <DishFoods usual={usualOf(m)} recipe={m.recipe} rules={rules} />
                      ) : (
                        <div>
                          <button type="button" className="meal__change" disabled={busy} aria-label={`What's usually in it? ${d.name}`} onClick={() => withPasscode({ kind: "dish", dish: d, among: dishes })}>
                            What&apos;s usually in it?
                          </button>
                        </div>
                      );
                    }
                  : undefined
              }
              meal={
                meal ? (
                  <MealCard
                    key={mealNo}
                    meal={meal}
                    result={mealResult}
                    blind={mealResult ? mealBlindSpots(rules, mealResult.flags, mealFoodNames(meal), meal.foods.filter((f) => !f.sure).map((f) => f.name), mealDishName(meal)) : []}
                    rules={rules}
                    usual={mealDish?.usual}
                    second={
                      photo && plateShot ? (
                        <PhotoButton id="scan-second" label="Add a second photo" ghost disabled={busy} onFile={(file) => withPasscode({ kind: "second", file })} />
                      ) : undefined
                    }
                    recipe={plateFound?.recipe ?? null}
                    more={
                      // The reader's list came with the dish it named. A dish typed in its place has none until someone asks.
                      mealDish && photo && !mealAsRead(meal) && !plateFound?.claude.length ? (
                        <div>
                          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => withPasscode({ kind: "dish", dish: { name: mealDish.name, text: "" }, among: [] })}>
                            What&apos;s usually in it?
                          </button>
                        </div>
                      ) : undefined
                    }
                    onAction={(a) => {
                      const next = mealReduce(meal, a);
                      setMeal(next);
                      if (next.step === "done" && meal.step !== "done") void loadPlateRecipe(mealDishName(next));
                      if (next.step !== meal.step) setStatus(next.step === "done" ? "Checked the photo and the dish name. The result is below." : "");
                    }}
                  />
                ) : undefined
              }
            />
            )}
            <p className="rules-link">
              <Link href="/kitchen">My kitchen</Link>
              <Link href="/rules">See every rule and where it comes from</Link>
            </p>
          </div>
        </main>
        <TabBar tab={mode} photo={photo !== false} onTab={openTab} />
      </div>

      {camera && <BarcodeCamera onCode={scanned} onPhoto={photo ? photoInstead : undefined} onClose={() => setCamera(false)} />}
      {prompt && (
        <PasscodePrompt
          message={prompt.message}
          onCancel={() => {
            // Nothing was sent. Say so, and say what still works without the passcode.
            setStatus(noPasscodeMessage(prompt.pending.kind === "photo" || prompt.pending.kind === "second" ? prompt.pending.kind : "menu"));
            setPrompt(null);
          }}
          onSubmit={(code) => {
            const pending = prompt.pending;
            savePasscode(code);
            setPasscode(code);
            setPrompt(null);
            run(pending, code);
          }}
        />
      )}
    </>
  );
}
