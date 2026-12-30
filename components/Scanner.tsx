"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import BarcodeCamera, { type CameraState } from "@/components/BarcodeCamera";
import BarcodeEntry, { BARCODE_FORM } from "@/components/BarcodeEntry";
import BarcodePrint from "@/components/BarcodePrint";
import DishFoods from "@/components/DishFoods";
import HomePaper from "@/components/HomePaper";
import { BarcodeIcon, CameraIcon, KeyboardIcon } from "@/components/Icons";
import MealCard, { MEAL_FORM } from "@/components/MealCard";
import Line from "@/components/Line";
import OutbreakStrip, { type OutbreakState } from "@/components/OutbreakStrip";
import PasscodePrompt from "@/components/PasscodePrompt";
import PhotoButton from "@/components/PhotoButton";
import PhotoPicture from "@/components/PhotoPicture";
import RecallStrip, { type RecallState } from "@/components/RecallStrip";
import Results from "@/components/Results";
import SafetyNotice from "@/components/SafetyNotice";
import SaveToKitchen from "@/components/SaveToKitchen";
import ScanPanel from "@/components/ScanPanel";
import Setup from "@/components/Setup";
import Till, { KeyFace } from "@/components/Till";
import { verdictWords } from "@/components/Verdict";
import type { ScanResult } from "@/lib/claude";
import { addToKitchen, kitchenHeadline, kitchenSaveMessage, kitchenState } from "@/lib/kitchen";
import { MENU_MAX_LINES, PASSCODE_ON } from "@/lib/limits";
import { resizeToJpeg } from "@/lib/image";
import { lookupProduct } from "@/lib/lookup";
import { mealAsRead, mealBlindSpots, mealDishName, mealFoodNames, mealItem, mealReduce, mealSecond, scanToMeal, secondLine, type MealAction, type MealState } from "@/lib/meal";
import { EMPTY_PLATE, lookupMessage, noPasscodeMessage, NOT_FOOD_PHOTO, photoErrorMessage, SECOND_NOT_SAME, sourceNote, waitStopMessage, type AskKind } from "@/lib/messages";
import { CDC_PAGE, cdcNotices } from "@/lib/outbreaks";
import { elapsedLabel, postJson, runBounded, STILL_WAITING_MS, waitLine } from "@/lib/photo-read";
import { printPhoto, type PhotoPrint } from "@/lib/photo-print";
import { profileChip } from "@/lib/profile-label";
import { asOf, fillFromBrowser } from "@/lib/recalls/browser-fallback";
import type { SourceResult } from "@/lib/recalls/match";
import { canMatch } from "@/lib/recalls/match";
import { phoneReaders } from "@/lib/recalls/phone-readers";
import { lookupRecipe, type RecipeAnswer } from "@/lib/recipe-lookup";
import { normalizeCode } from "@/lib/product";
import { ingredientsChecked, recalledFirst, resultState } from "@/lib/result-state";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, norm, parseMenu } from "@/lib/rules/engine";
import type { EntryMode, Hint, Item, ItemResult, Profile, UsualFood } from "@/lib/rules/types";
import { forDish, heldFor, menuOverflow, mergeHints, perDish, productResult, scanToMenu, scanToProduct, tagsFor, type HeldTags, type ProductFields } from "@/lib/scan-apply";
import { needsSetup } from "@/lib/setup";
import { loadPasscode, loadProfile, loadSetupDone, savePasscode, saveProfile, saveSetupDone } from "@/lib/storage";
import { buzz, wantsMotion } from "@/lib/effects";
import { sounds } from "@/lib/sound";
import { answerIsOpen, closeAnswer, openAnswer, useAnswerOpen } from "@/lib/use-answer-screen";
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
type Pending = { kind: "photo"; file: File } | { kind: "second"; file: File } | { kind: "infer" } | { kind: "dish"; dish: Item; among: Item[] };

/** The hidden file picker that other parts of the page open: the camera's "Take a photo instead", and a result with no ingredient list. */
const PHOTO_INPUT = "scan-photo";

/** What is on the paper when it isn't the first screen. "problem" says why there is no answer, and what to do now. */
type Page = "answer" | "type" | "scan" | "problem";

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

/** One of the machine's keys that takes a photo. */
function PhotoKey({ label, sub, wide, disabled, onFile }: { label: string; sub?: string; wide?: boolean; disabled: boolean; onFile: (file: File) => void }) {
  return <PhotoButton id="photo-key" label={label} sub={sub} className={"key" + (wide ? " key--wide" : " key--two")} icon={wide ? undefined : <CameraIcon />} disabled={disabled} onFile={onFile} />;
}

export default function Scanner({ start }: { /** Which screen to begin on. Only a test asks for one. */ start?: Page }) {
  // The saved profile and passcode live in the browser. Until the person changes one, the saved value is used.
  const inBrowser = useInBrowser();
  const [profileEdit, setProfileEdit] = useState<Profile | null>(null);
  const savedProfile = useMemo(() => (inBrowser ? loadProfile() : EMPTY_PROFILE), [inBrowser]);
  const profile = profileEdit ?? savedProfile;
  // The first-time questions open by themselves on a first visit. "edit" is the same questions, reopened from the header.
  const savedSetupDone = useMemo(() => (inBrowser ? loadSetupDone() : false), [inBrowser]);
  const [setup, setSetup] = useState<"edit" | "closed" | null>(null);
  const showSetup = setup === "closed" ? null : (setup ?? (inBrowser && needsSetup(savedProfile, savedSetupDone) ? "first" : null));
  // The first screen, or one of the others. The page's address holds which of the two it is, so Back works.
  const away = useAnswerOpen() || !!start;
  const [page, setPage] = useState<Page>(start ?? "answer");
  // Counts pieces of paper, so each new answer feeds a new one.
  const [sheet, setSheet] = useState(0);
  const paper = useRef<HTMLElement>(null);
  // A barcode being looked up. The ref holds which lookup is the current one, so one that was cancelled can't answer late.
  const [looking, setLooking] = useState(false);
  const lookingNow = useRef<symbol | null>(null);
  // What the answer is about: a product, or a plate or a menu. Each is kept while the other is on the paper.
  const [mode, setMode] = useState<EntryMode>("product");
  // A photo of a plate. While it is set, its card stands in for the typed menu.
  const [plate, setMeal] = useState<MealState | null>(null);
  const meal = mode === "menu" ? plate : null;
  // What the plate's card holds at this moment, for an answer that arrives after it has changed.
  const mealNow = useRef(plate);
  useEffect(() => {
    mealNow.current = plate;
  }, [plate]);
  // The last photo as the machine prints it, and what was tried last, for the way forward when it didn't work.
  const [print, setPrint] = useState<PhotoPrint | null>(null);
  const [tried, setTried] = useState<"barcode" | "photo" | null>(null);
  // How the typing screen was opened: on a barcode number, or to correct an answer.
  const [typing, setTyping] = useState({ number: false, fix: false });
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
  const [cam, setCam] = useState<CameraState>({ waited: false });
  // A number that was scanned or typed, so it can be compared with the package. It prints on the receipt while it is the product's.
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

  /** Puts something other than the first screen on the paper. */
  const show = (next: Page) => {
    setPage(next);
    setSheet((n) => n + 1);
    openAnswer();
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  /** Tears off this receipt and goes back to the first screen. */
  const tear = () => {
    sounds.tear();
    buzz([8, 24, 8]);
    if (!paper.current || !wantsMotion()) return closeAnswer();
    paper.current.dataset.tear = "";
    setTimeout(closeAnswer, 320);
  };

  /** Stops whatever is running, as Cancel does. A barcode lookup can't be called off, so its answer is ignored when it comes. */
  const stopAll = useCallback(() => {
    stopAsk.current?.abort();
    if (!lookingNow.current) return;
    lookingNow.current = null;
    setLooking(false);
    setBusy(false);
  }, []);
  // Back on the phone or in the browser: the first screen again, with nothing left running behind it.
  useEffect(() => {
    const left = () => {
      if (answerIsOpen()) return;
      stopAll();
      setStatus("");
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    window.addEventListener("popstate", left);
    return () => window.removeEventListener("popstate", left);
  }, [stopAll]);

  /** Prints an answer. */
  const arrive = (about: EntryMode, line: string) => {
    setMode(about);
    setStatus(line);
    show("answer");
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
    const mine = Symbol();
    lookingNow.current = mine;
    setBusy(true);
    setLooking(true);
    setTried("barcode");
    setPrint(null);
    // If nothing comes of it, this is the screen that is left.
    show("problem");
    setStatus("Looking up the barcode.");
    // Clear the last product first, so an old result can't be mistaken for this one.
    setMode("product");
    setProduct(EMPTY_PRODUCT);
    setUnread(null);
    setOffUrl("");
    setSource(undefined);
    setTagged(null);
    setPick((k) => ({ ...k, product: null }));
    try {
      const found = await lookupProduct(code);
      if (lookingNow.current !== mine) return;
      if (found.product) {
        setProduct({ brand: found.product.brand, name: found.product.name, text: found.product.ingredients });
        setOffUrl(found.product.url);
        setSource(found.product.source);
        setTagged(found.product.tagged ? { name: found.product.name, hits: found.product.tagged } : null);
        void checkRecallsFor(found.product.brand, found.product.name);
      }
      const line = lookupMessage(found.outcome, found.product?.listed, found.product?.offMarket);
      if (found.product) arrive("product", line);
      else setStatus(line);
    } catch {
      if (lookingNow.current === mine) setStatus(lookupMessage("unreachable"));
    } finally {
      if (lookingNow.current === mine) {
        lookingNow.current = null;
        setBusy(false);
        setLooking(false);
      }
    }
  };

  const applyScan = (scan: ScanResult, shot: SentPhoto | null) => {
    // A photo that wasn't food, or of a plate with nothing left on it, leaves the plate on screen as it was, first photo included.
    if (scan.kind === "meal" || scan.kind === "menu") setPlateShot(scan.kind === "meal" ? shot : null);
    if (scan.kind === "product") {
      // A photo of only the ingredient panel names no product, so one a barcode already found is kept.
      const read = scanToProduct(scan, product);
      setProduct(read.fields);
      setUnread(read.ingredientsRead ? null : read.fields.text);
      setOffUrl("");
      setPick((k) => ({ ...k, product: null }));
      void checkRecallsFor(read.fields.brand, read.fields.name);
      if (read.fields.brand !== product.brand || read.fields.name !== product.name) setCode("");
      arrive("product", read.status);
    } else if (scan.kind === "menu") {
      // The headings go into the menu box with the dishes, so a heading that was read wrong can be seen and fixed there.
      const read = scanToMenu(scan);
      setMeal(null);
      setMenuText(read.text);
      setHints(read.hints);
      setMade({});
      setPick((k) => ({ ...k, menu: null }));
      arrive("menu", read.status);
    } else if (scan.kind === "meal") {
      // Nothing is checked yet. The dish is confirmed first, because its name raises things a photo can't show.
      const read = scanToMeal(scan);
      setMeal(read.meal);
      setMealNo((n) => n + 1);
      arrive("menu", read.status);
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
    setTried("photo");
    setPrint(null);
    // The machine prints the photo while Claude reads it. If nothing comes of the read, the next screen says why.
    void printPhoto(file).then(setPrint);
    show("problem");
    let shot: SentPhoto | null = null;
    const prepare = async () => (shot = await resizeToJpeg(file));
    const j = await ask("photo", "/api/read", prepare, code, { kind: "photo", file });
    try {
      if (j) applyScan(j as ScanResult, shot);
    } catch {
      setStatus(photoErrorMessage(""));
    }
  };

  /** A second photo of the plate on screen. Both are read together, and what comes back is added to the list that is there. */
  const sendSecond = async (file: File, code: string) => {
    if (!meal || !plateShot) return;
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
    arrive("menu", secondLine(now, both));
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

  /** For food without a barcode: open the phone's own camera. The picker has to be opened inside the tap. */
  const photoInstead = () => document.getElementById(PHOTO_INPUT)?.click();

  const scanned = (raw: string) => {
    sounds.beep();
    buzz(20);
    const real = normalizeCode(raw);
    if (!real) {
      setTried("barcode");
      show("problem");
      return setStatus(lookupMessage("bad_code"));
    }
    setCode(real);
    void lookup(real);
  };

  const scan = () => {
    setCam({ waited: false });
    setStatus("");
    show("scan");
  };
  /** The machine's key on the typing screen. The recall lists are asked at the same time. */
  const checkTyped = () => {
    if (mode === "product") void checkRecallsFor(product.brand, product.name);
    arrive(mode, "");
  };
  /** Prints one of the made-up foods, and says that it is one. */
  const printSample = (s: { id: string; name: string; text: string }) => {
    setProduct({ brand: "", name: s.name, text: s.text });
    setUnread(null);
    setOffUrl("");
    setTagged(null);
    setCode("");
    setPrint(null);
    setPick((k) => ({ ...k, product: s.id }));
    arrive("product", "");
  };

  const stopAsking = () => stopAsk.current?.abort();
  // While a request runs, the line says what is running. Otherwise it is whatever the last action left.
  const shown = asking ? waitLine(asking.kind, now - asking.since) : looking ? "Looking up the barcode." : status;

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

  const answered = Boolean(meal) || results.length > 0;
  // A photo or a barcode being read has the paper to itself. A question about what is already printed doesn't.
  const reading = looking || asking?.kind === "photo";
  const here: Page | "home" | "reading" = reading ? "reading" : !away ? "home" : page === "answer" && !answered ? "problem" : page;
  const recalled = !meal && mode === "product" && recallState.status === "done" && recalledFirst(recallState.results);
  const example = !meal && pick[mode] !== null;

  /** The answer in words, for someone who can't see it print. It is said before how the read went. */
  const answerSaid =
    here !== "answer" || results.length === 0
      ? ""
      : results.length > 1
        ? `${results.length} dishes checked. ${results.filter((r) => r.verdict === "avoid").length} to avoid, ${results.filter((r) => r.verdict === "check").length} to ask about or check. `
        : `${verdictWords(meal ? "meal" : mode, results[0], ingredientsRead, recalled).join(". ")}: ${results[0].name}. `;

  /** A clean form. "Fix" on an answer goes to the same form with what was read still in it. */
  const typeFresh = () => {
    setProduct(EMPTY_PRODUCT);
    setUnread(null);
    setOffUrl("");
    setSource(undefined);
    setTagged(null);
    setCode("");
    setMenuText("");
    setMeal(null);
    setHints({});
    setMade({});
    setPrint(null);
    setPick({ product: null, menu: null });
    setMode(here === "problem" && tried === "photo" ? "menu" : "product");
    setTyping({ number: false, fix: false });
    setStatus("");
    show("type");
  };
  const fixIt = () => {
    setTyping({ number: false, fix: true });
    setStatus("");
    show("type");
  };

  // What was scanned or photographed, printed at the foot of its own answer. Something typed has neither.
  const dots = print && tried === "photo" ? <PhotoPicture print={print} /> : undefined;
  const thumb = print && tried === "photo" ? <PhotoPicture print={print} small /> : undefined;
  const bars = offUrl && code ? <BarcodePrint code={code} /> : undefined;

  const typeForm = (
    <ScanPanel
      kind={typing.number ? "number" : mode}
      onKind={(k) => {
        setTyping((t) => ({ ...t, number: k === "number" }));
        setMode(k === "menu" ? "menu" : "product");
      }}
      samples={!typing.fix}
      product={product}
      onProduct={(p) => {
        setProduct(p);
        setPick((k) => ({ ...k, product: null }));
      }}
      menuText={menuText}
      onMenuText={(t) => {
        setMenuText(t);
        setMeal(null);
        setPick((k) => ({ ...k, menu: null }));
      }}
      pick={pick}
      onPickProduct={(id) => {
        const s = SAMPLES.product.find((x) => x.id === id);
        if (s) printSample(s);
      }}
      onPickMenu={(id) => {
        const s = SAMPLES.menu.find((x) => x.id === id);
        if (!s) return;
        setMenuText(s.text);
        setMeal(null);
        setHints({});
        setMade({});
        setPrint(null);
        setPick((k) => ({ ...k, menu: id }));
        arrive("menu", "");
      }}
      barcode={<BarcodeEntry value={code} onValue={setCode} onLookup={(c) => void lookup(c)} />}
    />
  );

  const mealAct = (a: MealAction) => {
    if (!meal) return;
    const next = mealReduce(meal, a);
    setMeal(next);
    if (next.step === meal.step) return;
    setStatus("");
    if (next.step === "done") void loadPlateRecipe(mealDishName(next));
    show("answer");
  };

  const answer = (): ReactNode => (
    <Results
      mode={meal ? "meal" : mode}
      results={results}
      profile={profile}
      rules={rules}
      strips={strips}
      save={example ? undefined : save}
      ingredientsRead={ingredientsRead}
      recalled={recalled}
      example={example}
      said={asking ? "" : status}
      thumb={thumb}
      picture={mode === "product" ? bars : results.length > 1 ? dots : undefined}
      source={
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
      onFix={fixIt}
      tools={
        photo && mode === "menu" && !meal ? (
          <>
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => withPasscode({ kind: "infer" })}>
              Ask Claude what&apos;s likely in each dish
            </button>
            {asking && (
              // The machine shows the same line. This is for someone working up here, so it isn't read out twice.
              <p className="said" aria-hidden="true">
                {shown}
              </p>
            )}
          </>
        ) : undefined
      }
      made={
        mode === "menu"
          ? (i) => {
              const d = dishes[i];
              const m = heldFor(made, d, dishes);
              return m ? (
                <DishFoods usual={usualOf(m)} recipe={m.recipe} rules={rules} />
              ) : (
                <div>
                  <button type="button" className="btn btn--ghost" disabled={busy} aria-label={`What's usually in it? ${d.name}`} onClick={() => withPasscode({ kind: "dish", dish: d, among: dishes })}>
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
            picture={dots}
            thumb={thumb}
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
            onAction={mealAct}
          />
        ) : undefined
      }
    />
  );

  const PRIVATE = "Photos go to Claude to be read and aren't stored. Your medicines stay on this phone.";
  const hasPhoto = photo !== false;
  const onPhoto = (file: File) => withPasscode({ kind: "photo", file });
  const scanKey = (label: string) => (
    <button type="button" className="key key--one" disabled={busy} onClick={scan}>
      <KeyFace icon={<BarcodeIcon />} label={label} sub="Packaged food" />
    </button>
  );
  const twoKeys = (again: boolean) => (
    <>
      {scanKey(again && tried === "barcode" ? "Scan again" : "Scan barcode")}
      {hasPhoto ? (
        <PhotoKey
          label={again && tried === "barcode" ? "Photo of label" : again && tried === "photo" ? "New photo" : "Take photo"}
          sub={again && tried === "barcode" ? "The ingredients side" : "Plate, menu or label"}
          disabled={busy}
          onFile={onPhoto}
        />
      ) : (
        <button type="button" className="key key--two" disabled={busy} onClick={typeFresh}>
          <KeyFace icon={<KeyboardIcon />} label="Type it in" sub="Menu, dish or label" />
        </button>
      )}
    </>
  );
  const needsLabel = mode === "product" && results.length === 1 && hasPhoto && resultState("product", results[0].name, results[0].text, results[0].flags.length, productChecked) !== "no_flags" && !productChecked;
  const typedSomething = mode === "product" ? Boolean(product.name.trim() || product.text.trim()) : dishes.length > 0;
  const back = (
    <button type="button" onClick={closeAnswer}>
      Back
    </button>
  );

  const screens: Record<typeof here, { say: string; body: ReactNode; keys: ReactNode; links?: ReactNode; fine?: string }> = {
    home: {
      say: "Ready when you are",
      body: (
        <HomePaper
          checking={profileChip(profile)}
          photo={hasPhoto}
          saved={
            kitchen.length > 0
              ? {
                  count: kitchen.length,
                  headline: kitchenHeadline(
                    kitchen,
                    kitchenCheck.busy ? { status: "loading" } : kitchenCheck.recalls,
                    kitchenCheck.recalls.status === "done" ? fmtTime(kitchenCheck.recalls.checkedAt) : "",
                  ),
                }
              : undefined
          }
          last={answered ? (meal ? mealDishName(meal) || "Your plate" : results.length > 1 ? `${results.length} dishes` : results[0].name) : undefined}
          onProfile={() => {
            setSetup("edit");
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
          onType={typeFresh}
          onLast={() => {
            setStatus("");
            show("answer");
          }}
          onExample={() => printSample(SAMPLES.product[0])}
        />
      ),
      keys: twoKeys(false),
      fine: hasPhoto ? PRIVATE + " Not medical advice." : undefined,
    },
    scan: {
      say: cam.problem ? "No camera" : "Looking for a barcode",
      body: <BarcodeCamera photo={hasPhoto} onCode={scanned} onState={setCam} />,
      keys: (
        <>
          <button type="button" className={"key key--wide" + (hasPhoto ? " key--side" : "")} onClick={closeAnswer}>
            Cancel
          </button>
          {/* The barcode is the thing to do here, so this stays quiet until one hasn't turned up. */}
          {hasPhoto && (
            <button type="button" className={"key key--wide" + (cam.waited || cam.problem ? "" : " key--quiet")} onClick={photoInstead}>
              Photo instead
            </button>
          )}
        </>
      ),
      fine: hasPhoto ? PRIVATE + " Not medical advice." : undefined,
    },
    reading: {
      say: looking ? "Looking it up" : "Reading photo",
      body: (
        <section className="reading">
          {looking ? (
            <>
              <h1 className="reading__line">Looking up this barcode</h1>
              <BarcodePrint code={code} />
            </>
          ) : (
            <>
              <h1 className="reading__line">{asking && now - asking.since >= STILL_WAITING_MS ? shown : print ? "Looking at what's in it" : "Getting your photo ready"}</h1>
              {print && <PhotoPicture print={print} />}
            </>
          )}
        </section>
      ),
      keys: (
        // Back to the first screen. Leaving it stops the read.
        <button type="button" className="key key--wide" onClick={closeAnswer}>
          Cancel
        </button>
      ),
    },
    type: {
      say: "Type what you have",
      body: typeForm,
      keys: typing.number ? (
        <button type="submit" form={BARCODE_FORM} className="key key--wide" disabled={!code.trim() || busy}>
          Look it up
        </button>
      ) : (
        <button type="button" className="key key--wide" disabled={!typedSomething || busy} onClick={checkTyped}>
          Check it
        </button>
      ),
      links: back,
    },
    problem: {
      say: "Let's try again",
      body: (
        <section className="problem">
          <h1 className="tall">
            <span>{photo === false && !status ? "Photo reading is off" : "No answer yet"}</span>
          </h1>
          <p className="lead">{status || (photo === false ? (photoReason === "weak_passcode" ? "The passcode set for this site is shorter than 12 characters." : "Photo reading isn't switched on for this site yet.") : "Scan a barcode or take a photo to start.")}</p>
          {tried === "barcode" && code && <BarcodePrint code={code} />}
          <nav className="lines lines--nav" aria-label="More">
            <Line label="Type it in" onClick={typeFresh} />
          </nav>
        </section>
      ),
      keys: twoKeys(true),
      links: back,
      fine: hasPhoto ? PRIVATE + " Not medical advice." : undefined,
    },
    answer: {
      say: asking ? shown : meal && meal.step !== "done" ? "One quick question" : "Here's your answer",
      body: (
        <>
          {answer()}
          <SafetyNotice />
        </>
      ),
      keys:
        meal && meal.step !== "done" ? (
          <>
            {meal.step === "ask" && (
              <button type="button" className="key key--wide key--side" disabled={busy} onClick={() => mealAct({ type: "type" })}>
                No
              </button>
            )}
            <button type="submit" form={MEAL_FORM} className="key key--wide" disabled={busy || (meal.step === "type" && !meal.line.trim())}>
              {meal.step === "ask" ? "Yes, check it" : "Check this dish"}
            </button>
          </>
        ) : asking ? (
          <button type="button" className="key key--wide" onClick={stopAsking}>
            Cancel
          </button>
        ) : needsLabel ? (
          <>
            <button type="button" className="key key--wide key--side" onClick={tear}>
              Start over
            </button>
            <PhotoKey label="Photo of label" wide disabled={busy} onFile={onPhoto} />
          </>
        ) : (
          <button type="button" className="key key--wide" onClick={tear}>
            Check another
          </button>
        ),
      links: asking ? undefined : meal && meal.step !== "done" ? back : undefined,
    },
  };
  const current = screens[here];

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
        onClose={() => {
          setSetup("closed");
          window.scrollTo({ top: 0, behavior: "instant" });
        }}
      />
    );
  }

  return (
    <>
      {/* Until the phone has said whether this is a first visit, both screens are on the page and CSS shows one of them. */}
      {!inBrowser && <Setup boot profile={EMPTY_PROFILE} firstTime onSave={nothing} onSkip={nothing} onClose={nothing} />}
      <div className={inBrowser ? "app" : "app mainview"}>
        {/* The one line a screen reader hears about how things are going. It stays on the page from screen to screen, so nothing is missed when they change. */}
        <p className="sr" role="status">
          {answerSaid + shown}
        </p>
        {/* Opened by other buttons, never by itself, so it is out of the way of a keyboard and a screen reader. */}
        <input
          type="file"
          id={PHOTO_INPUT}
          className="sr"
          accept="image/*"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPhoto(file);
          }}
        />
        <Till
          paper={here === "reading" ? "reading" + (print ? "-photo" : "") : here + sheet}
          feed={here === "reading" && print ? "slow" : "quick"}
          screen={here}
          say={current.say}
          time={asking ? elapsedLabel(now - asking.since) : undefined}
          busy={reading || !!asking}
          keys={current.keys}
          links={current.links}
          fine={current.fine}
          paperRef={paper}
        >
          {current.body}
        </Till>
      </div>

      {prompt && (
        <PasscodePrompt
          message={prompt.message}
          onCancel={() => {
            // Nothing was sent. Say so, and say what still works without the passcode.
            const kind = prompt.pending.kind;
            if (kind === "photo") {
              setTried("photo");
              show("problem");
            }
            setStatus(noPasscodeMessage(kind === "photo" || kind === "second" ? kind : "menu"));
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
