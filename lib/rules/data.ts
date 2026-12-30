/* Rule list, sources and samples. Ported from the Claude demo page; the swap cautions were added afterwards. */
import type { Evidence, MedId, Rule, Source } from "./types";

export const SRC: Record<string, Source> = {
  cdc:  {short:"CDC safer food choices", name:"CDC: Safer food choices for people with weakened immune systems", url:"https://www.cdc.gov/food-safety/foods/weakened-immune-systems.html"},
  lis:  {short:"CDC on preventing Listeria", name:"CDC: Preventing Listeria infection, its list of foods to avoid and what to choose instead (updated December 2026)", url:"https://www.cdc.gov/listeria/prevention/index.html"},
  tch:  {short:"Texas Children's transplant sheet", name:"Texas Children's Hospital: food and drug interaction sheet for cyclosporine, sirolimus and tacrolimus", url:"https://www.texaschildrens.org/sites/tc/files/uploads/documents/tranplant/TRANSP-DNICyclosporine-FruitSheet-2024.pdf"},
  uw:   {short:"UW Medicine transplant manual", name:"UW Medicine heart transplant manual: tacrolimus", url:"https://healthonline.washington.edu/sites/default/files/record_pdfs/Heart-Transplant-Tacrolimus.pdf", only:["tac"]},
  ucla: {short:"UCLA Health kidney program", name:"UCLA Health CORE Kidney: tacrolimus interactions", url:"https://uclahealth.org/programs/core-kidney/patient-resources/nutrition/tacrolimus-interactions", only:["tac"]},
  sjwTac: {short:"Tacrolimus and St. John's wort study", name:"Study of St John's wort taken with tacrolimus by kidney transplant patients (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/12637655/", only:["tac"]},
  sjwCyc: {short:"Cyclosporine and St. John's wort review", name:"Systematic review of St John's wort taken with cyclosporine (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/11888457", only:["cyc"]},
  turmericCase: {short:"Turmeric and tacrolimus case report", name:"Case report: probable interaction between turmeric and tacrolimus, with acute kidney injury, after a high daily intake of turmeric (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/28104136/", only:["tac"]},
  /* Studies read on PubMed on 28 December 2026. docs/decisions.md says what each one found and how small it was. */
  cbdTac: {short:"Tacrolimus and CBD study", name:"Study of CBD (cannabidiol) taken with tacrolimus by 12 healthy volunteers (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/39601108/", only:["tac"]},
  berbCyc: {short:"Cyclosporine and berberine trial", name:"Trial of berberine taken with cyclosporine by kidney transplant patients (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/16133554/"},
  berbTac: {short:"Tacrolimus and berberine case report", name:"Case report: tacrolimus and berberine taken together by a child with nephrotic syndrome (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/23765408/", only:["tac"]},
  berbReview: {short:"Berberine and medicines review", name:"Review of berberine and prescription medicines, 2026 (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/42653808/"},
  pomCyc: {short:"Cyclosporine and pomelo study", name:"Study of pomelo juice taken with cyclosporine by 12 healthy volunteers (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/16513449/", only:["cyc"]},
  pomTac: {short:"Tacrolimus and pomelo case report", name:"Case report: higher tacrolimus level after pomelo in a kidney transplant patient (PubMed)", url:"https://pubmed.ncbi.nlm.nih.gov/12698101/", only:["tac"]},
  tacLabel: {short:"FDA label for tacrolimus", name:"FDA prescribing information for Prograf (tacrolimus), sections 5.17 and 7.3", url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/050708s055,210115s007lbl.pdf", only:["tac"]},
  cycLabel: {short:"FDA label for cyclosporine", name:"FDA prescribing information for Neoral (cyclosporine)", url:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=94461af3-11f1-4670-95d4-2965b9538ae3", only:["cyc"]},
  sirLabel: {short:"FDA label for sirolimus", name:"FDA prescribing information for sirolimus tablets", url:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=5908cd1a-fc5a-462f-99ed-1d8983e253c9", only:["sir"]},
  evrLabel: {short:"FDA label for everolimus", name:"FDA Medication Guide for Zortress (everolimus)", url:"https://dailymed.nlm.nih.gov/dailymed/medguide.cfm?setid=e082a024-7850-400b-a5c2-2a140612562a", only:["evr"]},
  mycLabel: {short:"FDA label for CellCept", name:"FDA prescribing information for CellCept (mycophenolate mofetil), section 7.1", url:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=37241e87-4af4-4dc3-a1aa-ea6f20d8dc40", only:["myc"]},
  myfLabel: {short:"FDA label for Myfortic", name:"FDA prescribing information for Myfortic (mycophenolic acid), section 7.1", url:"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=eed26501-890d-4ff6-88e7-6dbea4726e53", only:["myc"]},
  envLabel: {short:"FDA label for Envarsus XR", name:"FDA prescribing information for Envarsus XR (tacrolimus extended-release tablets)", url:"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=de2315b0-6344-43ac-9aea-3e3b68d828e7", only:["tacxr"]},
  astLabel: {short:"FDA label for Astagraf XL", name:"FDA prescribing information for Astagraf XL (tacrolimus extended-release capsules)", url:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=550a5cd4-fbf2-4c09-b577-6bde8fcbdf6e", only:["tacxr"]},
  kcl:  {short:"FDA guidance on the name potassium salt", name:"FDA guidance for industry: The Use of an Alternate Name for Potassium Chloride in Food Labeling (December 2020)", url:"https://www.fda.gov/regulatory-information/search-fda-guidance-documents/guidance-industry-use-alternate-name-potassium-chloride-food-labeling"},
  /* Added December 2026. Each was read that day; docs/decisions.md records what each one names. */
  usda: {short:"USDA guide for people at risk", name:"USDA Food Safety and Inspection Service: Food Safety, A Need-to-Know Guide for Those at Risk (revised 2019, updated March 2025)", url:"https://www.fsis.usda.gov/sites/default/files/media_file/2021-04/at-risk-booklet.pdf"},
  fdaGf: {short:"FDA on grapefruit and medicines", name:"FDA consumer update: Grapefruit Juice and Some Drugs Don't Mix (current as of July 2021)", url:"https://www.fda.gov/consumers/consumer-updates/grapefruit-juice-and-some-drugs-dont-mix"},
  nkf:  {short:"National Kidney Foundation", name:"National Kidney Foundation: Diet After Kidney Transplant (updated October 2024)", url:"https://kidney.org/kidney-topics/diet-after-kidney-transplant"},
  uchi: {short:"UChicago Medicine", name:"UChicago Medicine: Food safety and foods to avoid after an organ transplant (January 2020)", url:"https://www.uchicagomedicine.org/forefront/transplant-articles/2020/january/safe-preparation-and-foods-to-avoid-after-an-organ-transplant"},
  chp:  {short:"UPMC Children's Hospital of Pittsburgh", name:"UPMC Children's Hospital of Pittsburgh: Food Safety After Liver Transplant", url:"https://chp.edu/our-services/transplant/liver/patient-family-resources/liver-transplant-safety/food-safety"},
  penn: {short:"Penn Medicine", name:"Penn Medicine: Practicing food safety after transplant (July 2018)", url:"https://pennmedicine.org/updates/blogs/transplant-update/2018/july/practicing-food-safety-after-transplant"},
  nccih: {short:"NIH on St. John's wort", name:"NIH National Center for Complementary and Integrative Health: St. John's Wort", url:"https://nccih.nih.gov/health/stjohnswort/ataglance.htm", only:["cyc"]},
  team: {short:"Your care team's list", name:"Your care team's list"}
};

export const MEDS: { id: MedId; name: string; alias: string[] }[] = [
  {id:"tac", name:"Tacrolimus",   alias:["tacrolimus","prograf","envarsus","astagraf","fk506","fk-506"]},
  {id:"tacxr", name:"Tacrolimus extended-release", alias:["envarsus","astagraf"]},
  {id:"cyc", name:"Cyclosporine", alias:["cyclosporine","cyclosporin","ciclosporin","neoral","gengraf","sandimmune"]},
  {id:"sir", name:"Sirolimus",    alias:["sirolimus","rapamune","rapamycin"]},
  {id:"evr", name:"Everolimus",   alias:["everolimus","zortress"]},
  {id:"myc", name:"Mycophenolate", alias:["mycophenolate","mycophenolic acid","cellcept","myfortic"]},
  {id:"oth", name:"Something not on this list", alias:[]}
];
const CNI: MedId[] = ["tac","cyc","sir"];
/* The hospital sheets name no fruit that is OK in place of these, and one lists more citrus than this page flags.
   So these rules carry a caution, not a "safer choice". Each rule that uses one must cite the Texas Children's sheet. */
const FRUIT_SWAP = "Don't assume a similar fruit or juice is fine. The Texas Children's sheet behind this flag also lists \"other oranges\" such as clementines and tangerines, and it names no fruit that's OK in its place. Ask your transplant pharmacist or dietitian what to have instead.";
const HERBAL_SWAP = "Don't swap in another herbal product on your own. The Texas Children's sheet says to speak to your dietitian and pharmacist before taking any herbal or vitamin product.";
const GRAPEFRUIT_TERMS = ["grapefruit","toronja","pamplemousse","citrus paradisi","pompelmo"];
const POMELO_TERMS = ["pomelo","pummelo","shaddock","citrus maxima","citrus grandis","pomello","jabong"];
const CBD_TERMS = ["cannabidiol","cbd","hemp extract"];
/* Berberine and the plants supplements take it from. Barberries, the sour fruit in Persian rice, are left out: they are food, not the root. */
const BERBERINE_TERMS = ["berberine","berberis","barberry root","barberry bark","barberry extract","coptis","goldthread","huang lian","oregon grape root"];
/* A shop or a menu often leaves "milk" out: "raw goat cheese", "raw sharp cheddar". Each is cheese made from raw milk. */
const RAW_CHEESES = ["raw goats milk","raw sheeps milk","raw cows milk","raw goat cheese","raw goat's cheese","raw goats cheese","raw sheep cheese","raw sheep's cheese","raw cow cheese","raw cheddar","raw sharp cheddar","raw extra sharp cheddar","raw mild cheddar","raw aged cheddar","raw gouda","raw feta","raw gruyere","raw parmesan","raw manchego","raw mozzarella","raw colby","raw monterey jack","raw jack cheese","raw swiss cheese","raw blue cheese"];
const SJW_TERMS = ["st john's wort","st. john's wort","st johns wort","st. johns wort","saint john's wort","saint johns wort","hypericum","klamath weed","goatweed","hierba de san juan","millepertuis","johanniskraut"];
/* Alcoholic drinks only. A food that just carries the word (wine vinegar, bourbon vanilla, vodka sauce, root beer) is left out,
   and so is wine listed among a sauce's ingredients: "white wine, garlic, butter". */
const ALCOHOL_TERMS = ["beer","wine","vodka","whiskey","whisky","bourbon","rum","gin","tequila","mezcal","brandy","cognac","liqueur","liquor","sake","champagne","prosecco","hard cider","hard seltzer","margarita","martini","mimosa","sangria","lager","pilsner","ipa","ale","stout","alc/vol","alcohol by volume","alcoholic",
  "negroni","mojito","daiquiri","mai tai","cosmopolitan","hot toddy","soju","vermouth","amaretto","absinthe","schnapps","aperol","campari","limoncello","michelada","shandy","radler","bellini","caipirinha","sherry","moscato","chardonnay","merlot","cabernet","pinot","riesling","zinfandel","malbec","sauvignon","shiraz","syrah","grappa","ouzo","pisco","cachaca","calvados","armagnac","paloma","sparkling rose","brut"];
const ALCOHOL_NOT_AFTER = /(?:(?:^|[^a-z])(?:root|ginger|butter|non|virgin)[ -]{0,3}|(?:^|[^a-z])salmon \(|(?:^|[^a-z])alla\s+|non[ -]?alcoholic\s+(?:[a-z'.]+\s+)?|alcohol[ -]free\s+(?:[a-z'.]+\s+)?|zero[ -]proof\s+(?:[a-z'.]+\s+)?|0\.5%\s+|(?:braised|cooked|simmered|steamed|poached|marinated|stewed|sauteed|deglazed) (?:in|with) (?:[a-z]+ )?)$/;
const ALCOHOL_NOT_BEFORE = /^(?:'s(?![a-z])|, (?:garlic|butter|shallots?|onions?|herbs?|cream|tomato(?:es)?|broth|stock|parsley|thyme|capers)(?![a-z])|[ -]?\(?(?:n\/?a(?![a-z0-9])|non[ -]?alc|alcohol[ -]free|0\.0)|[ -]?[a-z]+ (?:vineg|vinai|dress)|[ -]?(?:vinegar|vinaigrette|dressing|vanilla|sauce|batter|braised|glaze|reduction|cake|raisin|extract|flavor|flavour|cheese|pizza|flatbread|marinated|butter|chicken|bbq|barbecue|caramel|street))/;
const LIMIT = "UCLA's kidney program lists this as a food to limit with tacrolimus. Centers differ, so ask your team how much is OK.";
/* A medication flag says Avoid only when the drug's FDA label is behind it. A rule that rests on a hospital handout alone is a check,
   is marked handout, and shows as "Ask your team". */
const HANDOUT = " This comes from hospital handouts, so ask your team whether it applies to you.";

export const RULES: Rule[] = [
  /* Medication rules: foods */
  {id:"grapefruit", kind:"drug", label:"Grapefruit", action:"avoid", meds:CNI, terms:GRAPEFRUIT_TERMS,
   why:"Transplant centers say to avoid grapefruit in any form with {med}. It can raise the amount of the drug in your blood.",
   swapNote:FRUIT_SWAP, ask:"Is there grapefruit or grapefruit juice in this?", src:["tacLabel","cycLabel","sirLabel","fdaGf","tch","uw","nkf","uchi"], ai:"grapefruit or grapefruit juice"},
  {id:"pomegranate", kind:"drug", label:"Pomegranate", action:"check", handout:true, meds:CNI, terms:["pomegranate","punica granatum","jugo de granada"],
   why:"Transplant centers list pomegranate and its juice as something to avoid with {med}." + HANDOUT,
   swapNote:FRUIT_SWAP, ask:"Is there pomegranate or real grenadine in this?", src:["tch","uw","nkf","uchi"], ai:"pomegranate or pomegranate juice, including real grenadine"},
  {id:"seville", kind:"drug", label:"Seville orange", action:"check", handout:true, meds:CNI, terms:["seville orange","bitter orange","sour orange","citrus aurantium","bigarade","naranja agria","naranja amarga","orange amere","arancia amara"],
   why:"Texas Children's transplant sheet lists it next to grapefruit as a fruit to avoid with {med}." + HANDOUT,
   swapNote:FRUIT_SWAP, ask:"Is this made with Seville or bitter orange?", src:["tch","fdaGf","nkf"], ai:"Seville (bitter) orange, as in traditional marmalade"},
  {id:"starfruit", kind:"drug", label:"Star fruit", action:"check", handout:true, meds:CNI, terms:["star fruit","carambola","averrhoa"],
   why:"Texas Children's transplant sheet lists it next to grapefruit as a fruit to avoid with {med}." + HANDOUT,
   swapNote:FRUIT_SWAP, ask:"Is there star fruit in this?", src:["tch"], ai:"star fruit (carambola)"},
  {id:"pomelo", kind:"drug", label:"Pomelo", action:"check", handout:true, meds:["tac"], terms:POMELO_TERMS,
   why:LIMIT + " A published case of a higher tacrolimus level followed eating pomelo.", ask:"Is there pomelo in this?", src:["ucla","pomTac","fdaGf"], ai:"pomelo"},
  {id:"pomelo_cyc", sameAs:"pomelo", kind:"drug", label:"Pomelo", action:"check", handout:true, meds:["cyc"], terms:POMELO_TERMS,
   why:"Pomelo is a close relative of grapefruit. In a study of 12 healthy volunteers, a glass of pomelo juice raised the amount of cyclosporine in the blood by about a fifth. Ask your team whether you should have it.",
   ask:"Is there pomelo in this?", src:["pomCyc","fdaGf"], ai:"pomelo"},
  {id:"clementine", kind:"drug", label:"Clementine, tangerine or mandarin orange", action:"check", handout:true, meds:CNI, terms:["clementine","tangerine","mandarin orange","mandarin juice","cuties","satsuma","mandarin segments","mandarine","mandarin"],
   // Mandarin is also the language, a style of Chinese cooking and a common restaurant name, none of which is the fruit.
   termNotBefore:{mandarin:/^[ -]?(?:chinese|oriental|style|cuisine|kitchen|restaurant|garden|house|palace|express|language|dynasty|wok|bistro|cafe|buffet|grill|chicken(?! salad)|beef|pork|duck|noodles?|pancakes?)/},
   why:"Texas Children's transplant sheet lists clementines, tangerines and Cuties with the oranges to avoid with {med}. UCLA's kidney program says to limit clementines with tacrolimus. Centers differ, so ask your team.",
   ask:"Is there clementine, tangerine or mandarin orange in this?", src:["tch","ucla"], ai:"clementine, tangerine or mandarin orange"},
  {id:"listed_juice", kind:"drug", label:"Juice on a transplant center's avoid list", action:"check", handout:true, listed:true, meds:CNI, terms:["noni","black mulberry juice","black raspberry juice","wild grape juice"],
   why:"Texas Children's transplant sheet lists noni, black mulberry, black raspberry and wild grape juice among the drinks to avoid with {med}." + HANDOUT,
   ask:"Is there noni, black mulberry, black raspberry or wild grape juice in this?", src:["tch"], ai:"noni, black mulberry, black raspberry or wild grape juice"},
  /* Turmeric and ginger: UCLA says to limit them without saying how much. They are flagged where they are the main ingredient, not where they season food. */
  {id:"turmeric", kind:"drug", label:"Turmeric", action:"check", handout:true, meds:["tac"], terms:["turmeric","curcumin","curcuma","haldi"],
   doseOnly:{name:/(?<![a-z])(?:turmeric|curcum[a-z]*|haldi)(?![a-z])[^|]*?(?:shot|juice|tonic|elixir|extract|powder|root|paste|capsule|supplement|tablet|gumm|drops|tincture|concentrate|tea|latte)|(?:ground|organic|pure|fresh|dried|whole)\s+(?:turmeric|haldi)|curcumin|golden milk|^(?:turmeric|haldi)$/},
   why:"UCLA's kidney program lists turmeric as a food to limit with tacrolimus, without saying how much. A published case of high tacrolimus levels followed a large daily amount of turmeric. This is flagged because turmeric is the main ingredient here, as in a supplement, shot or tea, or the spice itself. Ask your team how much is OK.",
   ask:"How much turmeric is in this?", src:["ucla","turmericCase"], ai:"turmeric as a supplement, a shot, juice or tea, or the spice itself"},
  {id:"ginger", kind:"drug", label:"Ginger", action:"check", handout:true, meds:["tac"], terms:["ginger","zingiber","gingerbread","gingersnap","jengibre","gingembre"],
   doseOnly:{name:/(?<![a-z])ginger(?![a-z])[^|]*?(?:shot|juice|tonic|elixir|extract|powder|root|paste|capsule|supplement|tablet|gumm|drops|tincture|concentrate|tea|chews?)|(?:ground|organic|pure|fresh|dried|crystallized|candied)\s+ginger(?![a-z])|^ginger$/},
   why:"UCLA's kidney program lists ginger as a food to limit with tacrolimus, without saying how much. This is flagged because ginger is the main ingredient here, as in a supplement, shot or tea, or the root itself. Ask your team how much is OK.",
   ask:"How much ginger is in this?", src:["ucla"], ai:"ginger as a supplement, a shot, juice or tea, or the root itself"},
  {id:"potassium_chloride", listed:true, kind:"drug", label:"Potassium chloride (potassium salt)", action:"check", meds:["tac"], terms:["potassium chloride","potassium salt"],
   why:"UCLA's kidney program says tacrolimus can make potassium build up and tells patients to limit it. Potassium chloride is a salt substitute that adds potassium, and labels may call it potassium salt. The amount varies widely between products, so ask your team how much potassium is OK for you.",
   ask:"Is this made with a salt substitute?", src:["ucla","kcl"], ai:"potassium chloride, also labeled potassium salt, as used in salt substitutes and reduced-sodium foods"},
  {id:"potassium_chloride_cyc", sameAs:"potassium_chloride", listed:true, kind:"drug", label:"Potassium chloride (potassium salt)", action:"check", meds:["cyc"], terms:["potassium chloride","potassium salt"],
   why:"The FDA label for cyclosporine warns that the drug can raise potassium and advises caution with potassium-rich diets. Potassium chloride is a salt substitute that adds potassium, and labels may call it potassium salt. The amount varies widely between products, so ask your team how much potassium is OK for you.",
   ask:"Is this made with a salt substitute?", src:["cycLabel","kcl"], ai:"potassium chloride, also labeled potassium salt, as used in salt substitutes and reduced-sodium foods"},
  /* Medication rules: supplements and herbals */
  {id:"cbd", kind:"drug", label:"CBD (cannabidiol)", action:"check", meds:["tac"], terms:CBD_TERMS,
   why:"The FDA label for {med} says CBD may raise the amount of the drug in your blood. In a study of 12 healthy volunteers, a high, prescription-size dose of CBD roughly tripled it. That study didn't test smaller amounts. Don't start it without talking to your transplant team: they may need to check your level and change your dose.",
   ask:"Is there CBD or hemp extract in this?", src:["tacLabel","cbdTac"], ai:"cannabidiol (CBD) or hemp extract"},
  {id:"cbd_label", sameAs:"cbd", kind:"drug", label:"CBD (cannabidiol)", action:"check", meds:["sir","evr"], unless:["tac"], terms:CBD_TERMS,
   why:"The FDA label for {med} says CBD may raise the amount of the drug in your blood. It tells prescribers to watch the level closely and consider lowering the dose. Tell your care team before you use it.",
   ask:"Is there CBD or hemp extract in this?", src:["sirLabel","evrLabel"], ai:"cannabidiol (CBD) or hemp extract"},
  /* Berberine: the one good trial was with cyclosporine. The other two are broken down by the same enzyme, so they get the flag and are told it wasn't their drug. */
  {id:"berberine", kind:"drug", label:"Berberine", action:"check", handout:true, meds:["tac","sir"], unless:["cyc"], terms:BERBERINE_TERMS,
   why:"A trial in kidney transplant patients found berberine raised cyclosporine levels. Your body breaks down {med} in much the same way, though a trial hasn't tested the two together. Ask your team before you take it.",
   ask:"Is there berberine in this?", src:["berbCyc","berbTac","berbReview"], ai:"berberine, as a supplement or as barberry root, coptis (goldthread) or Oregon grape root"},
  {id:"berberine_cyc", sameAs:"berberine", kind:"drug", label:"Berberine", action:"check", handout:true, meds:["cyc"], terms:BERBERINE_TERMS,
   why:"In a trial of 104 kidney transplant patients, those taking berberine ended up with cyclosporine levels about 29% higher than those who weren't. Ask your team before you take it.",
   ask:"Is there berberine in this?", src:["berbCyc","berbReview"], ai:"berberine, as a supplement or as barberry root, coptis (goldthread) or Oregon grape root"},
  {id:"orlistat", kind:"drug", label:"Orlistat (alli, Xenical)", action:"avoid", meds:["cyc"], terms:["orlistat","xenical","alli"],
   why:"The FDA label for cyclosporine says orlistat lowers how much cyclosporine is absorbed and should be avoided.",
   src:["cycLabel"], ai:"orlistat, the weight-loss drug sold as alli"},
  {id:"antacid", kind:"drug", label:"Antacid with magnesium or aluminum", action:"check", meds:["myc"], terms:["magnesium hydroxide","aluminum hydroxide","aluminium hydroxide","milk of magnesia","magaldrate"],
   why:"The FDA labels for CellCept and Myfortic say antacids with magnesium or aluminum lower how much of the drug you absorb, so don't take them at the same time. For CellCept, take the antacid at least 2 hours after the dose. The Myfortic label doesn't give a number of hours, so ask your pharmacist.",
   src:["mycLabel","myfLabel"], ai:"an antacid with magnesium hydroxide or aluminum hydroxide"},
  /* Medication rules: alcohol and label-only grapefruit */
  {id:"alcohol_xr", kind:"drug", label:"Alcohol", action:"avoid", meds:["tacxr"], terms:ALCOHOL_TERMS, notAfter:ALCOHOL_NOT_AFTER, notBefore:ALCOHOL_NOT_BEFORE,
   // On a sushi menu sake is salmon: sake nigiri, sake ikura don.
   // The labels say alcoholic beverages. On a package that means the drink itself: alcohol in the name, as the first ingredient, or an alcohol statement. Wine cured into salami is not a drink.
   doseOnly:{supplements:false, menu:"terms", anywhere:/alc\.?\s?\/\s?vol|alcohol by volume|\d+(?:\.\d+)?\s?% alc|\d+\s?proof/},
   termNotBefore:{sake:/^[ -]?(?:[|\/]\s*)?\(?(?:[a-z]+ )?(?:ikura|don|nigiri|sashimi|maki|roll|toro|belly|kama|onigiri|salmon|skin)(?![a-z])/},
   why:"The FDA labels for Envarsus XR and Astagraf XL say to avoid alcoholic drinks. Alcohol may change how fast the drug is released.",
   ask:"Is this a drink, or is the alcohol cooked into the dish?", src:["envLabel","astLabel"], ai:"an alcoholic drink such as beer, wine, a cocktail or spirits"},
  {id:"grapefruit_label", sameAs:"grapefruit", kind:"drug", label:"Grapefruit", action:"avoid", meds:["evr"], unless:CNI, terms:GRAPEFRUIT_TERMS,
   why:"The FDA label for {med} says to avoid grapefruit and grapefruit juice during treatment.",
   ask:"Is there grapefruit or grapefruit juice in this?", src:["evrLabel","fdaGf"], ai:"grapefruit or grapefruit juice"},
  {id:"sjw", kind:"drug", label:"St. John's wort", action:"avoid", meds:CNI,
   terms:SJW_TERMS,
   why:"Transplant centers say to avoid St. John's wort with {med}. Studies of tacrolimus and cyclosporine found it lowers the drug level in the blood, which risks rejection.",
   swapNote:HERBAL_SWAP, ask:"Does this contain St. John's wort?", src:["tacLabel","cycLabel","sirLabel","tch","sjwTac","sjwCyc","nccih","nkf"], ai:"St. John's wort (Hypericum)"},
  {id:"sjw_label", sameAs:"sjw", kind:"drug", label:"St. John's wort", action:"check", meds:["evr"], unless:CNI, terms:SJW_TERMS,
   why:"The Medication Guide for {med} lists St. John's wort among the things to tell your doctor you take.",
   ask:"Does this contain St. John's wort?", src:["evrLabel"], ai:"St. John's wort (Hypericum)"},
  {id:"schisandra", kind:"drug", label:"Schisandra", action:"avoid", meds:CNI, terms:["schisandra","shisandra","schizandra","wuweizi","magnolia fruit","magnolia berry","omija","five flavor berry","five flavor fruit","wu wei zi"],
   why:"Texas Children's transplant sheet lists Schisandra extract among the herbal products to avoid with {med}. The FDA label for tacrolimus names it as something that may raise the level of that drug.",
   ask:"Is there Schisandra in this?", src:["tch","tacLabel"], ai:"schisandra (wuweizi, magnolia berry)"},
  {id:"herbal", kind:"drug", label:"Herbal product on a transplant center's avoid list", action:"check", handout:true, listed:true, meds:CNI,
   terms:["black cohosh","red clover","licorice root","red yeast rice","green tea extract","chamomile","valerian","ginseng","echinacea","goldenseal",
          /* the same herbs as printed on supplement labels */
          "actaea racemosa","cimicifuga","trifolium pratense","glycyrrhiza","monascus","camellia sinensis extract","camellia sinensis leaf extract","matricaria","chamaemelum","valeriana","panax","hydrastis","liquorice root","camomile","purple coneflower","golden seal","equinacea","monacolin",
          /* the marker compounds a green tea extract is standardized to, printed when the label doesn't say "extract" */
          "egcg","epigallocatechin"],
   why:"Texas Children's transplant sheet names this among the herbal products to avoid with {med}, because herbals can interact with the drug. It says to talk to your dietitian and pharmacist before taking any herbal or vitamin product.",
   ask:"Which herbs are in this?", src:["tch","nkf"], ai:"an herbal product such as ginseng, echinacea, goldenseal, valerian, chamomile, black cohosh, red clover, licorice root, red yeast rice or green tea extract"},
  /* The National Kidney Foundation's list names herbs and herbal teas the hospital sheets don't. It is not a drug label, so this shows as "Ask your team".
     It also names green tea. Brewed green tea was left unflagged on purpose earlier (the hospital sheet names the extract), so that stays a decision for the owner. */
  {id:"herbal_nkf", kind:"drug", label:"Herbal tea or herb on the National Kidney Foundation's list", action:"check", handout:true, listed:true, meds:CNI,
   terms:["feverfew","tanacetum parthenium","dandelion root","dandelion tea","dandelion extract","peppermint tea"],
   why:"The National Kidney Foundation lists this among the herbs and herbal teas that can affect anti-rejection medicines. Ask your team whether it applies to you.",
   ask:"Is there peppermint tea, dandelion or feverfew in this?", src:["nkf"], ai:"peppermint tea, dandelion root or dandelion tea, or feverfew"},
  /* Food-safety rules */
  {id:"deli_meat", kind:"food", label:"Deli meat, cold cuts or hot dogs", action:"check",
   terms:["deli meat","deli turkey","deli ham","deli chicken","deli beef","deli roast beef","deli slice","deli sliced","lunch meat","luncheon meat","cold cut","salami","prosciutto","pepperoni","bologna","mortadella","capicola","soppressata","hot dog","frankfurter","pastrami","summer sausage","dry sausage","liverwurst","bresaola","capocollo","speck","serrano ham","jamon serrano","jamon iberico","saucisson","landjaeger","nduja","finocchiona","braunschweiger","head cheese","olive loaf","baloney","hotdog","teewurst","mettwurst","salumi","cured meat","fermented sausage","sopressata","lunchmeat","shaved turkey","shaved ham","shaved roast beef","shaved chicken","deli shaved","frank","wiener","corned beef"],
   // A frank is a hot dog; Frank's RedHot, a restaurant named for a Frank and the Frank Family winery are not. A Wiener schnitzel is a veal cutlet. Corned beef hash is cooked.
   // Speck is a cured ham. "Specks" are what pepper leaves on an egg.
   noPlural:["speck"],
   termNotBefore:{frank:/^(?:'s(?![a-z])|[ -]?red ?hot|[ -]family(?![a-z]))/, wiener:/^[ -]?(?:schnitzel|melange)/, "corned beef":/^[ -]?(?:hash|and cabbage|& cabbage|n cabbage)/},
   why:"Deli meat, cold cuts, hot dogs and dry sausages are a riskier choice when they're eaten unheated.",
   safer:"The same meat heated to 165°F or until steaming hot.", ask:"Can you heat the meat until it's steaming?", src:["cdc","lis","usda","chp"], ai:"cold deli meat, cold cuts, cured sausage or hot dogs served unheated"},
  {id:"pate", kind:"food", label:"Pâté or meat spread", action:"check", terms:["pate","meat spread","liver spread","rillettes","liver mousse","chopped liver","terrine"], notAfter:/(?:vegetable|veggie|vegan|vegetarian|fruit|chocolate|mushroom|lentil|walnut)\s+$/,
   why:"Refrigerated pâté and meat spreads are a riskier choice.",
   safer:"Shelf-stable pâté in a sealed container.", ask:"Can I get this without the pâté?", src:["cdc","lis","usda"], ai:"pâté or a refrigerated meat spread"},
  {id:"deli_salad", kind:"food", label:"Premade deli salad", action:"check", terms:["coleslaw","potato salad","tuna salad","chicken salad","egg salad","seafood salad","macaroni salad","pasta salad","ham salad","crab salad","shrimp salad","krab salad","lobster salad"],
   // A grilled or minced chicken salad is a plated salad made to order, not a premade deli salad.
   notAfter:/(?:minced|grilled|warm|crispy|fried|blackened|seared|roasted|bbq|jerk|buffalo|teriyaki|asian|chinese|thai|cajun)\s+$/,
   why:"Premade deli salads such as coleslaw and potato, tuna, chicken or egg salad are a riskier choice.",
   safer:"A deli salad made at home.", ask:"Can I swap this for a cooked side?", src:["cdc","lis","usda"], ai:"premade deli salad such as coleslaw or potato, tuna, chicken or egg salad"},
  {id:"sprouts", kind:"food", label:"Raw sprouts", action:"avoid", terms:["sprout","alfalfa"], notAfter:/brussels?\s*$/,
   // Dried sprout powder or extract, and alfalfa leaf, are not raw sprouts. The engine sees 14 characters after a match, so these are word starts.
   notBefore:/^[ -]?(?:sprouts?[ -]?)?(?:powd|pdr|extr|conc|leaf|leav)/,
   why:"Raw or lightly cooked sprouts are a riskier choice.",
   safer:"Sprouts cooked until steaming hot.", ask:"Can I get it without sprouts, or with them cooked through?", src:["cdc","lis","usda","nkf","penn"], ai:"raw or lightly cooked sprouts such as alfalfa or bean sprouts"},
  {id:"unpasteurized", kind:"food", label:"Unpasteurized milk, cheese or juice", action:"avoid", terms:["unpasteurized","unpasteurised","raw milk","raw cream","not pasteurized","not pasteurised","non pasteurized","non pasteurised",
         // FDA's warning on untreated juice says "has not been pasteurized" (21 CFR 101.17(g)).
         "not been pasteurized","not been pasteurised","not yet pasteurized","never pasteurized","isn't pasteurized","hasn't been pasteurized","haven't been pasteurized","sin pasteurizar","lait cru","leche cruda","raw goat milk","raw goat's milk","raw sheep milk","raw sheep's milk","raw cow milk","raw cow's milk","raw yogurt","raw kefir","raw butter","raw cheese","raw juice","raw cider","raw apple cider",...RAW_CHEESES,"latte crudo","rohmilch","leche bronca"],
   why:"Unpasteurized milk, dairy made from it, and unpasteurized juice or cider are riskier choices.",
   safer:"The pasteurized version.", ask:"Is this pasteurized?", src:["cdc","lis","usda","nkf","chp","penn"], ai:"unpasteurized (raw) milk, cheese, juice or cider"},
  {id:"soft_cheese", kind:"food", label:"Soft or blue-veined cheese", action:"check", terms:["brie","camembert","blue cheese","bleu cheese","gorgonzola","roquefort","blue veined","stilton","danish blue","cambozola","cabrales","bleu d'auvergne","fourme d'ambert","saint agur","dolcelatte","maytag blue"],
   why:"Soft cheese made from unpasteurized milk is a riskier choice.",
   safer:"Pasteurized soft cheese heated to 165°F or until steaming hot, or a hard cheese made from pasteurized milk.", ask:"Is the cheese pasteurized, and can it be served hot?", src:["cdc","lis","usda","chp"], ai:"soft or blue-veined cheese such as brie, camembert or blue cheese"},
  {id:"queso_fresco", kind:"food", label:"Queso fresco-type cheese", action:"avoid", terms:["queso fresco","queso blanco","queso panela","requeson"],
   why:"CDC lists queso fresco-type cheese as a riskier choice whether or not the milk was pasteurized.",
   safer:"A hard cheese, or cottage, cream, string, feta or mozzarella cheese, made from pasteurized milk.", ask:"Can I get it without the queso fresco?", src:["cdc","lis","usda"], ai:"queso fresco, queso blanco or a similar fresh cheese"},
  {id:"raw_egg", kind:"food", label:"Raw or runny egg", action:"avoid", terms:["raw egg","runny egg","runny yolk","poached egg","soft boiled egg","over easy","sunny side","over medium","soft cooked egg","soft egg","jammy egg","onsen egg","onsen tamago","coddled egg","dippy egg","raw yolk"],
   why:"Raw or runny eggs, and foods made with them, are a riskier choice.",
   safer:"Eggs cooked until the yolk and white are firm, or pasteurized eggs in foods that aren't cooked.", ask:"Is this made with raw egg, or can the eggs be cooked firm?", src:["cdc","usda","nkf","chp","penn"], ai:"raw or undercooked egg, as in some dressings, sauces and desserts, or a runny yolk"},
  {id:"raw_fish", kind:"food", label:"Raw or undercooked fish or shellfish", action:"avoid",
   terms:["sashimi","ceviche","crudo","poke","nigiri","gravlax","tuna tartare","salmon tartare","raw oyster","oysters on the half shell","raw bar","raw fish","raw tuna","raw salmon","raw shellfish","raw clam","aguachile","tiradito","kinilaw","cebiche","seviche","poisson cru","lomi lomi","raw scallop","raw mussel","raw shrimp","raw prawn","raw crab","raw seafood","amaebi","gejang","clams on the half shell","oyster shooter","hamachi tartare","yellowtail tartare","scallop tartare","ahi tartare","fish tartare"],
   why:"Raw or undercooked fish and shellfish are a riskier choice.",
   safer:"Fish cooked to 145°F or until it flakes, shellfish cooked until the shells open, or canned fish.", ask:"Is there a fully cooked version?", src:["cdc","usda","nkf","chp","penn"], ai:"raw or undercooked fish or shellfish"},
  {id:"smoked_fish", kind:"food", label:"Refrigerated smoked fish", action:"avoid", terms:["lox","smoked salmon","smoked trout","smoked whitefish","smoked mackerel","smoked fish","nova salmon","nova lox","nova style","kippered","smoked seafood","smoked sable","smoked sablefish","smoked sturgeon","smoked herring","smoked eel","smoked bluefish","smoked tuna","nova scotia salmon","kipper","salmon jerky","fish jerky","smoked rainbow trout","smoked steelhead","smoked sockeye","smoked king salmon","smoked coho","smoked atlantic salmon","smoked arctic char","smoked cod","smoked haddock","smoked halibut","finnan haddie"],
   why:"Refrigerated smoked seafood is a riskier choice unless it's in a cooked dish.",
   safer:"Shelf-stable smoked fish in airtight packaging, or smoked fish cooked into a dish.", ask:"Is the smoked fish served cold, or cooked into the dish?", src:["cdc","lis","usda"], ai:"cold smoked fish such as lox or nova"},
  {id:"raw_meat", kind:"food", label:"Raw or undercooked meat", action:"avoid", terms:["steak tartare","beef tartare","carpaccio","raw beef","medium rare","rare steak","served rare","cooked rare","blue rare","kibbeh nayyeh","kibbe nayyeh","kibbeh nayeh","yukhoe","yukhwe","steak tartar","beef tartar","veal tartare","lamb tartare","venison tartare","bison tartare","pork tartare","pork tartar","elk tartare","duck tartare","chicken tartare","rare roast beef","rare burger","rare hamburger","carne cruda","carne apache","gored gored","tere siga","mettbrotchen","hackepeter","cannibal sandwich","tiger meat","basashi","torisashi","yuk hoe","yook hoe"],
   why:"Raw or undercooked meat and poultry are riskier choices.",
   safer:"Ground meat cooked to 160°F, whole cuts to 145°F with a 3-minute rest, poultry to 165°F.", ask:"Can it be cooked through, to 160°F for ground meat?", src:["cdc","usda","nkf","chp","penn"], ai:"raw or undercooked meat or poultry, such as a rare burger, tartare or carpaccio"},
  {id:"raw_dough", kind:"food", label:"Raw dough or batter", action:"check", terms:["cookie dough","raw dough","raw batter","cake batter","brownie batter","raw flour","unbaked dough"],
   why:"Raw dough or batter made with uncooked flour is a riskier choice.",
   safer:"Dough labeled edible or safe to eat raw, or dough baked following the package directions.", ask:"Is the dough heat-treated or baked?", src:["cdc","chp"], ai:"raw dough or batter made with uncooked flour"},
  {id:"melon", kind:"food", label:"Cut melon", action:"check", terms:["melon","cantaloupe","honeydew","watermelon","muskmelon","rockmelon","honey dew","casaba"],
   // Bitter melon and winter melon are gourds cooked as vegetables.
   notAfter:/(?:^|[^a-z])(?:bitter|winter|wax|fuzzy|hairy)[ -]?$/,
   // Melon de Bourgogne and Melon Blanc are wine grapes, and a wine list names one before its maker.
   notBefore:/^(?: de bourgogne| blanc|[ -]radish(?:es)?|, (?:domaine|chateau))(?![a-z])/,
   why:"Cut melon is a riskier choice once it has sat out for more than 2 hours.",
   safer:"Melon that was just cut, or cut melon kept cold for 7 days or less.", ask:"When was the fruit cut, and has it been kept cold?", src:["cdc","lis"], ai:"pre-cut melon"},
  {id:"enoki", kind:"food", label:"Raw enoki mushrooms", action:"check", terms:["enoki","enokitake","golden needle mushroom"],
   why:"CDC says people at higher risk for Listeria should not eat enoki mushrooms raw.",
   safer:"Enoki mushrooms cooked thoroughly.", ask:"Are the enoki mushrooms cooked through?", src:["lis"], ai:"enoki mushrooms served raw or only lightly cooked"}
];

/* Dish names that usually imply an ingredient the menu doesn't print. Menu mode only. */
/** Sliced turkey or ham with the bread it comes on. The bread can be in a dish's description, but only where it says "on ciabatta": a ham plate with a choice of croissant isn't a sandwich. */
const SANDWICH_BREAD = "(?:ciabatta|focaccia|baguette|croissant|panini|hoagie|wrap|sub|rye|sourdough|pumpernickel|brioche|bagel|pretzel roll|kaiser roll)";
const READY_SANDWICH = new RegExp(
  `(?<![a-z])(?:turkey|ham)(?![a-z])[^|]*(?<![a-z])${SANDWICH_BREAD}(?![a-z])|(?<![a-z])${SANDWICH_BREAD}(?![a-z])[^|]*(?<![a-z])(?:turkey|ham)(?![a-z])|(?<![a-z])(?:turkey|ham)(?![a-z]).{0,80}(?<![a-z])on (?:(?:a|an|our|house|toasted|grilled|fresh|warm|whole|grain) )*(?:${SANDWICH_BREAD}|wheat|white|multigrain|roll|bun)(?![a-z])`,
);
const NOT_SLICED = /burger|meatball|patt(?:y|ies)|ground turkey|turkey (?:bacon|sausage|pepperoni|chili|jerky|leg|gravy)|vegan|vegetarian|veggie|plant[- ]based|meatless|tofu|imitation|(?<![a-z])ham (?:and|&|n) eggs?(?![a-z])/;

export const INFER: { /** Also read from a package's own name, where there is no recipe to go by. */ package?: true; re: RegExp; not?: RegExp; /** Stops the line being read from a menu heading that fits this. */ notHeading?: RegExp; id: string; why: string }[] = [
  {re:/caesar/, id:"raw_egg", why:"Caesar dressing is traditionally made with raw egg yolk."},
  {re:/hollandaise|benedict|bearnaise|eggs? florentine|eggs? royale|eggs? sardou/, id:"raw_egg", why:"Hollandaise-style sauces are made with lightly cooked egg yolk."},
  {re:/aioli|house[- ]?made mayo|homemade mayo/, id:"raw_egg", why:"House-made aioli and mayonnaise often start with raw egg yolk."},
  {re:/tiramisu|mousse|eggnog/, id:"raw_egg", why:"The classic recipe uses raw egg."},
  {re:/carbonara/, id:"raw_egg", why:"Carbonara sauce is made with egg that is only lightly cooked by the hot pasta."},
  {re:/^(?=.*egg whites?)(?=.*(?:bitters?|syrup|soda|(^|[^a-z])sour|fizz|flip|shaken|cocktail|mocktail|0\.0|amaro|liqueur|vermouth|(^|[^a-z])gin([^a-z]|$)|(^|[^a-z])rum([^a-z]|$)|whiske?y|bourbon|vodka|tequila|mezcal|pisco|brandy|cognac))/, id:"raw_egg", why:"Egg white shaken into a drink is raw."},
  {re:/^(?=.*quail eggs?)(?=.*(?:(^|[^a-z])uni([^a-z]|$)|sea urchin|sushi|nigiri|gunkan|shooter|ikura|tobiko|masago|tartare|yukhoe))/, not:/fried|cooked|boiled|deviled|pickled|scotch/, id:"raw_egg", why:"Quail egg on sushi or tartare is usually served raw."},
  {re:/pisco sour|clover club|ramos fizz|ramos gin fizz|new york sour|porto flip|whiskey sour|whisky sour/, not:/frozen|slush/, id:"raw_egg", why:"This drink is usually shaken with raw egg white, or made with a raw yolk."},
  {re:/(?<![a-z])(?:kai ?da?o|kai ?dow|khai ?dao)(?![a-z])/, id:"raw_egg", why:"A Thai fried egg is usually served with a runny yolk."},
  {re:/(?<![a-z])chupe(?![a-z])/, id:"raw_egg", why:"Chupe is traditionally finished with an egg poached in the soup, often left soft."},
  {re:/shakshuka|huevos rancheros|croque madame|loco moco|lyonnaise salad|salade lyonnaise|bibimbap/, id:"raw_egg", why:"Usually served with a runny egg."},
  {re:/ramen|tsukemen/, id:"raw_egg", why:"Usually topped with a soft-boiled egg."},
  {re:/sukiyaki|tamago kake/, id:"raw_egg", why:"Traditionally eaten with raw egg."},
  {re:/zabaglione|sabayon|semifreddo/, id:"raw_egg", why:"The classic recipe uses egg that is raw or only lightly cooked."},
  {re:/home ?made ice[- ]?cream|house[- ]?made ice[- ]?cream/, id:"raw_egg", why:"Homemade ice cream is often made with raw egg."},
  // A roll named for its vegetables is not raw fish, and neither is futomaki, a thick roll of egg and vegetables.
  {re:/sushi|maki|spicy tuna|rainbow roll|chirashi|hand roll|omakase|kaisen ?don|tekka ?don|(?:tuna|salmon|yellowtail|toro|albacore)(?: [a-z]+)? roll|hamachi/, not:/^(?![^|]*(?:tuna|salmon|yellowtail|toro|albacore|hamachi|sashimi|(?<![a-z])raw(?![a-z])))[^|]*(?:futo ?maki|veg(?:gie|etable|etarian|an)(?![a-z]))/, id:"raw_fish", why:"Usually made with raw fish."},
  {re:/(^|[^a-z])uni([^a-z]|$)|sea urchin/, not:/pasta|butter|risotto|baked|grilled|cooked|roasted|linguine|spaghetti/, id:"raw_fish", why:"Sea urchin (uni) is usually served raw."},
  {re:/hotate|scallop (?:crudo|sashimi|nigiri)/, not:/grilled|seared|fried|baked|butter|cooked|roasted/, id:"raw_fish", why:"Hotate is scallop, usually served raw as sashimi."},
  {re:/little ?necks?|cherry ?stones?|top ?necks?/, not:/steamed|baked|fried|casino|oreganata|chowder|linguine|pasta|grilled|roasted|stuffed|broth|wine|garlic|cooked/, id:"raw_fish", why:"Littleneck and cherrystone clams are often served raw on the half shell."},
  {re:/masago|tobiko|ikura|salmon roe|flying fish roe/, id:"raw_fish", why:"Fish roe on sushi is served raw."},
  {re:/seafood tower|shellfish tower|fruits de mer/, id:"raw_fish", why:"Usually built around raw oysters and clams."},
  {re:/tuna steak/, id:"raw_fish", why:"Tuna steaks are usually seared and left rare in the middle."},
  {re:/oyster/, not:/fried|grilled|rockefeller|baked|roasted|steamed|stew|chowder|po.?boy/, id:"raw_fish", why:"Oysters are usually served raw unless the menu says otherwise."},
  // A raw bar often prints only the oyster's own name. The beer, the beef and the ramen that share one are left out.
  {re:/(?<![a-z])(?:blue ?points?|kumamotos?|malpeques?|wellfleets?|beausoleils?|kusshis?|shigokus?|duxbury|fanny bays?|hama hamas?|raspberry points?|rappahannocks?|pemaquids?|east beach blondes?|totten inlets?|island creeks?)(?![a-z])/,
   not:/fried|grilled|rockefeller|baked|roasted|steamed|stew|chowder|po.?boy|casino|beer|lager|(?<![a-z])(?:ales?|ipa|cod|wine)(?![a-z])|pilsner|stout|brew|wagyu|beef|pork|ramen|noodle|tonkotsu|clam|scallop|lobster|mussel|crab|cranberr|vineyard/, id:"raw_fish", why:"This is the name of a kind of oyster, and oysters listed by name are usually served raw."},
  {re:/seared (ahi|tuna)|tataki|ahi tuna/, not:/(beef|wagyu|chicken|venison|duck) tataki/, id:"raw_fish", why:"Seared tuna is usually left raw in the middle."},
  {re:/whitefish salad/, id:"smoked_fish", why:"Whitefish salad is made from smoked whitefish."},
  {re:/philadelphia roll|philly roll|eggs? royale/, id:"smoked_fish", why:"Made with smoked salmon."},
  {re:/burger|slider|patty melt/, not:/veggie|vegan|black bean|plant[- ]based|impossible|beyond|well[- ]done|(?<![a-z])(?:chicken|turkey|fish|salmon|tuna|shrimp|crab|cod|falafel|portobello|mushroom)(?: patty)? (?:burgers?|sliders?)(?![a-z])/, id:"raw_meat", why:"Burgers are often cooked to medium."},
  {re:/beef tataki|wagyu tataki|chicken tataki|venison tataki|duck tataki/, id:"raw_meat", why:"Tataki is seared on the outside and left raw in the middle."},
  {re:/prime rib|roast beef|beef wellington|duck breast|magret|rack of lamb|lamb chop/, id:"raw_meat", why:"Often served rare or medium rare."},
  {re:/nam ?tok|waterfall beef|crying tiger|suea rong hai/, id:"raw_meat", why:"Thai grilled beef salads are usually made with beef left pink."},
  {re:/kitfo/, id:"raw_meat", why:"Kitfo is traditionally served raw or only warmed."},
  // In a heading, "Kids Club" and "Supper Club" are not sandwiches. "Clubs" and "Club Sandwiches" are.
  {re:/(?<!clover )club(?! soda)|italian sub|hoagie|charcuterie|antipasto|muffuletta|turkey sandwich|ham sandwich|ham and cheese|cubano|cuban sandwich|reuben|chef salad|ploughman|banh mi/, notHeading:/(?<![a-z])club(?![a-z])(?! (?:sandwich|sub|wrap))/, id:"deli_meat", why:"Usually built with cold deli meat."},
  // A tray that never says what is on it. "BBQ meat platter" and "crab cake sandwich platter" say something else.
  {package:true, re:/(?<![a-z])(?:deli|cold cuts?) (?:platters?|trays?|boards?|plates?|sandwich(?:es)?|wraps?|subs?)(?![a-z])|(?<![a-z])meats? (?:and|&|n'?|\+) cheeses? (?:trays?|platters?|boards?|plates?|box(?:es)?)(?![a-z])|^(?:(?:assorted|mixed|party|mini|finger) )*sandwich(?:es)? (?:platters?|trays?)(?= \||$)/, not:/veg(?:gie|an|etarian)|grilled/, notHeading:/deli|sandwich|meat|cold cut/, id:"deli_meat", why:"Usually built with cold deli meat."},
  // A deli-counter brand named in the line itself. "Boar's Head dill pickle" names no meat, so it isn't matched.
  {package:true, re:READY_SANDWICH, not:NOT_SLICED, id:"deli_meat", why:"A ready-made sandwich with turkey or ham is usually built with cold, sliced deli meat."},
  {re:/(?:boar'?s head|dietz (?:&|and) watson)(?: [a-z'-]+){0,3} (?:turkey|ham|chicken|beef|pastrami|salami|bologna|london broil)(?![a-z])/, id:"deli_meat", why:"The brand named here sells sliced deli meat, so this is most likely a cold cut."},
  {re:/banh mi/, id:"pate", why:"Traditionally spread with pâté."},
  {re:/(?<![a-z])(?<!(?:passion|dragon|star|bread|kiwi) )fruit (salad|cup|plate|bowl)|seasonal fruit|fruit platter|fruit tray|fruit skewer|fruit kabob/, not:/ \| .*(?:apple|banana|berr|grape|kiwi|mango|orange|peach|pear|papaya|cherr|citrus|plum|fig|pomegranate|guava|lychee|clementine|tangerine)/, id:"melon", why:"Fruit cups usually include cut melon."},
  {re:/fresh[- ]squeezed|freshly squeezed|fresh[- ]pressed|cold[- ]pressed|fresh juice|house[- ]?made juice|pressed juice|green juice|wheatgrass/, id:"unpasteurized", why:"Fresh-squeezed juice is usually unpasteurized."},
  {re:/^(?=[^|]*juice)(?=.*fresh)/, id:"unpasteurized", why:"Juice made with fresh fruit at a restaurant is often unpasteurized, and juice sold by the glass needs no warning label."},
  {re:/paloma|greyhound|salty dog|sea breeze|hemingway special|hemingway daiquiri|papa doble|brown derby|cantarito/, id:"grapefruit", why:"This drink is made with grapefruit juice or grapefruit soda."},
  {re:/tequila sunrise|shirley temple|grenadine|mary pickford|monkey gland|jack rose|roy rogers|dirty shirley/, id:"pomegranate", why:"Grenadine is traditionally pomegranate syrup, though many brands no longer use any."},
  {re:/fesenjan|fesenjoon|muhammara|chiles? en nogada/, id:"pomegranate", why:"Traditionally made with pomegranate molasses or seeds."},
  {re:/marmalade/, not:/(?:jalapeno|pepper|chil[ei]|onion|bacon|tomato|fig|ginger|lemon|lime|grapefruit|cherry|apricot|strawberr|raspberr|blackberr|blood orange|yuzu|kumquat|quince|rhubarb|carrot|beet|shallot|garlic)[ -]marmalade/, id:"seville", why:"Traditional marmalade is made from Seville oranges."},
  {re:/cochinita pibil|pollo pibil|mojo criollo|mojo pork|mojo chicken|cuban mojo|lechon asado/, id:"seville", why:"The traditional marinade uses sour (Seville) orange juice."},
  {re:/ambrosia|chinese chicken salad|mandarin chicken salad/, not:/ambrosia apple/, id:"clementine", why:"Usually made with canned mandarin oranges."},
  {re:/pad thai|(^|[^a-z])pho([^a-z]|$)/, id:"sprouts", why:"Often served with raw bean sprouts."},
  {re:/^[^|]*(?<![a-z])(?:turmeric|curcumin|haldi)(?![a-z])[^|]*(?:shot|juice|tonic|elixir|tea|latte|milk|lemonade)|golden milk|haldi doodh|(?<![a-z])jamu(?![a-z])|^(?=[^|]*(?:(?<![a-z])shots?(?![a-z])|tonic|elixir|wellness|immunity))(?=.*(?:turmeric|curcumin))/, id:"turmeric", why:"A drink made mostly of turmeric holds far more than a dish seasoned with it."},
  {re:/^[^|]*(?<![a-z])ginger(?![a-z])[^|]*(?:shot|juice|tonic|elixir|(?<![a-z])tea(?![a-z]))|^(?=[^|]*(?:(?<![a-z])shots?(?![a-z])|tonic|elixir|wellness|immunity))(?=.*(?<![a-z])ginger(?![a-z]))/, id:"ginger", why:"A drink made mostly of ginger holds far more than a dish seasoned with it."},
  {re:/(?<![a-z])cobb(?![a-z])|wedge salad|buffalo wing/, id:"soft_cheese", why:"Usually served with blue cheese."},
  {re:/cheese plate|cheese board|cheese course/, id:"soft_cheese", why:"Cheese boards usually include a soft or blue cheese."},
  {re:/(^|[^a-z])sopes?([^a-z]|$)|huarache|tlacoyo|chilaquiles|enfrijoladas/, id:"queso_fresco", why:"Usually topped with crumbled queso fresco or a similar fresh cheese."},
];

/* ---------- Menu headings ----------
   A menu line often leaves out what its heading already said: "Turkey" under Cold Sandwiches, "Chicago Style" under Franks.
   Every pattern here reads the heading after norm(): lower case, no accents, straight apostrophes, no punctuation at either end. */

/** One part of a heading that means hot dogs: "Franks", "Specialty Dogs". Veggie dogs and a menu for the dog under the table are not. */
const HOT_DOG_PART = /^(?!.*(?:veg|plant|tofu|meatless|soy|(?:^| )for ))(?:[a-z'.-]+ ){0,3}(?:franks?|frankfurters?|hot ?dogs?|wieners?|dogs)$/;
/** One part of a heading that means alcoholic drinks without naming one: "Cocktails", "Draft", "Bottled & Canned", "Straight Up", or a wine list's "Italian Reds". Egg whites are not wine. */
const ALCOHOL_PART = /^(?!.*(?:water|soda|juice|sauce|dressing|milk|shrimp|seafood|fruit|crab|lobster|oyster|prawn|marisco|camaron|mock))(?:[a-z'.-]+ ){0,3}(?:cocktails?|spirits|liquors?|draft|draught|on tap|taps|bottles?|bottled|cans|canned|by the glass|by the bottle|straight up|on the rocks|aperitifs?|digestifs?|nightcaps?)$|^(?:red|white|rose|sparkling|bubbles)$|^(?!.*(?:^| )egg)(?:[a-z'.-]+ ){0,2}(?:reds|whites|roses)$/;
/** A heading that says the sandwiches under it are built on sliced deli meat. Plain "Sandwiches" is not one. */
const DELI_HEADING = /(?:^| )cold (?:cut )?(?:sandwich(?:es)?|subs?|cuts?|hero(?:e?s)?|hoagies?|grinders?|wraps?|wedges?)(?: |$)|(?:^| )deli(?:catessen)?(?: |$)|boar'?s head|dietz (?:&|and) watson/;
/** Meat cooked to order, or a deli salad, which has its own rule. Neither is sliced deli meat. */
const NOT_DELI_MEAT = /(?<![a-z])(?:grilled|fried|cutlets?|parm|parmigiana|pulled|meatballs?|cheesesteaks?|burgers?|tenders?|wings?|nuggets?|rotisserie|bbq|barbecued?|crispy|breaded|blackened|seared|braised|soup|(?:chicken|turkey|ham|egg|tuna) salad)(?![a-z])/;

/**
 * A heading that names a flagged food hands it down: every dish under it is asked about that food, unless the dish's own line
 * already raised it. "Names" means the rule's own words are in the heading ("Sashimi", "Wine by the Glass"), or a typical-recipe
 * line matches it ("Ramen", "Burgers"), or one of the heading words below does. A heading that joins two things with "and" or "&"
 * counts only when each part does. Everything a heading hands down shows as "ask", never more.
 */
export const HEADING_WORDS: Record<string, RegExp> = {deli_meat:HOT_DOG_PART, alcohol_xr:ALCOHOL_PART};

/**
 * Where the heading and the dish's own words must both fit. `line` and `not` read the dish's name and description.
 * These also show as "ask".
 */
export const HEADINGS: { heading: RegExp; line?: RegExp; not?: RegExp; id: string; why: string }[] = [
  {heading:DELI_HEADING, line:/(?<![a-z])(?:turkey|ham|chicken|beef|pork|london broil|top round|tongue)(?![a-z])/, not:NOT_DELI_MEAT, id:"deli_meat",
   why:'It\'s listed under "{heading}", so the meat is most likely sliced deli meat.'},
  {heading:DELI_HEADING, line:/^(?:[a-z]+ )?tuna(?: fish)?(?: (?:sandwich|sub|hoagie|hero|wrap))? \|/, not:/melt|seared|ahi|grilled|steak|tataki|poke|sashimi|tartare/, id:"deli_salad",
   why:'It\'s listed under "{heading}", and tuna in a cold sandwich is tuna salad.'},
];

/**
 * Dishes a heading's flag doesn't reach. `name` reads the dish's name alone. `text` reads its name and description.
 * `heading` reads the heading itself: one that says cooked or vegetarian hands down nothing about raw fish.
 * Only what is plainly cooked, meatless or alcohol-free is here. A dish left in gets a question, which costs little.
 */
export const HEADING_NOT: Record<string, { name?: RegExp; text?: RegExp; heading?: RegExp }> = {
  raw_fish: {
    heading:/(?<![a-z])(?:cooked|vegetarian|vegan|veggie|vegetable|tempura|fried|baked|grilled)(?![a-z])/,
    text:/(?<![a-z])cooked(?![a-z])/,
    // Cooked by the usual way of serving it: shrimp (but not sweet shrimp or spot prawn), crab, lobster, eel, egg. Then a name of nothing but vegetables.
    // Octopus is left in: it is usually boiled, but takowasa is raw octopus, and a question costs little.
    name:/(?<![a-z])(?:cocktail|california|caterpillar|philadelphia|philly|eel|unagi|anago|tamago|inari|tofu|vegetable|veggie|vegetarian|vegan|tempura|fried|baked|grilled|steamed|boiled|broiled|smoked|chilled|lobster|crab|kani|imitation|(?<!sweet |ama |botan |spot |raw )(?:shrimp|ebi|prawns?))(?![a-z])|^(?:(?:asparagus|avocado|cucumber|pumpkin|sweet potato|yam|kampyo|kanpyo|oshinko|natto|shiitake|mushroom|spinach|carrot|kappa|ume|shiso|pickle|radish|daikon|gobo|squash|zucchini|mango|plain)(?: (?:&|and))? ?)+(?:roll|maki|temp|tempura|hand roll)?$/,
  },
  // Only a no-alcohol mark excuses a drink. A soft drink's name doesn't: sweet tea vodka sits under Vodka, a Long Island Iced Tea under Cocktails.
  alcohol_xr: {
    text:/non[- ]?alcoholic|alcohol[- ]free|(?<![a-z])n\/?a(?![a-z])|(?<![a-z0-9.])0\.0|zero[- ]?proof|mocktail|(?<![a-z])virgin(?![a-z])/,
  },
  deli_meat: {
    text:/veg(?:gie|an|etarian)|plant[- ]based|tofu|meatless|impossible|beyond|(?<![a-z])soy(?![a-z])|non[- ]?meat|meat[- ]?free/,
    // A side listed with the dogs: a name that ends as one. "Slaw Dog" ends as a dog, so it stays.
    name:/(?<![a-z])(?:fries|rings|tots|chips|pretzels?|slaw|coleslaw|sodas?|shakes?|lemonade|drinks?)[^a-z]*$/,
  },
};

/** A heading that lists extras, not dishes: "Burger Add-Ons", "Toppings", "Build Your Own". Nothing is read into the lines under it. */
export const EXTRAS_HEADING = /add[- ]?on'?s?(?![a-z])|toppings?|(?<![a-z])extras?(?![a-z])|additions?|substitut|upgrades?|modifiers?|(?:build|create|make) your own|choose your|choice of|(?<![a-z])sauces(?![a-z])|dressings/;

/**
 * A heading, or one part of a heading joined by "and" or "&", that says the drinks under it have no alcohol.
 * It is four words at most and makes no offer: "Low & No" is not one, and neither is "Make it a mocktail with a zero-proof spirit",
 * a line real menus print above their cocktails.
 */
const NO_ALCOHOL_HEADING = /^(?=(?:\S+\s+){0,3}\S+$)(?!.*(?<![a-z])(?:low|lower|light|lite|session|reduced|make|available|options?|ask|request|substitut[a-z]*|upon|add|with|can|any|versions?)(?![a-z])).*(?:spirit[\s-]*free|zero[\s-]*proof|0[\s-]*proof|non[\s-]*alcoholic|alcohol[\s-]*free|no[\s-]+alcohol|(?<![a-z])mocktails?(?![a-z])|(?<![a-z])n\/a(?![a-z])|(?<![a-z])virgin(?![a-z])|booze[\s-]*free|no[\s-]+booze|temperance|(?<![a-z])sober(?![a-z])|zero[\s-]*abv|(?<![a-z0-9.])0(?:\.0)?% ?abv)/;

/**
 * The only ways a heading takes a flag away. Each needs every part of the heading to say so, and each leaves `note` on the dish:
 * a heading that was read wrong must never hide a flag without a trace. `only` narrows a drop to flags raised by those words alone,
 * `line` to dishes whose name and description fit, and `unless` rules it out when the heading, at any level, fits.
 */
export const HEADING_DROPS: { heading: RegExp; unless?: RegExp; id: string; note: string; only?: RegExp; line?: RegExp }[] = [
  {heading:NO_ALCOHOL_HEADING, id:"alcohol_xr", note:'It\'s listed under "{heading}", so the alcohol flag was dropped. Check with your server that it has no alcohol.'},
  // Sake is also the Japanese word for salmon. `line` keeps this to a dish named just "Sake", and `only` to a line whose every
  // alcohol word is sake. "Hot Sake" is the drink, and so is sake under a heading that, at any level, is about drinks or names sake.
  {heading:/(?<![a-z])(?:nigiri|sashimi|sushi|maki|rolls?|hand ?rolls?|temaki|chirashi|donburi)(?![a-z])/,
   unless:/drink|beverage|cocktail|wine|beer|spirit|bottle|carafe|flight|pairing|(?<![a-z])sake/,
   only:/^sakes?$/, line:/^sake[^a-z|]*\|/, id:"alcohol_xr",
   note:'It\'s listed under "{heading}", where sake is the word for salmon, so the alcohol flag was dropped. If it\'s the drink, the flag applies.'},
];

export const SAMPLES: {
  product: { id: string; chip: string; name: string; text: string }[];
  menu: { id: string; chip: string; text: string }[];
} = {
  product: [
    {id:"juice", chip:"Citrus juice blend", name:"Sunrise Citrus Blend juice", text:"Filtered water, orange juice concentrate, grapefruit juice concentrate, pomegranate juice concentrate, natural flavors, ascorbic acid (vitamin C). Pasteurized."},
    {id:"turkey", chip:"Deli turkey", name:"Oven Roasted Deli Turkey slices", text:"Turkey breast, water, contains 2% or less of salt, sugar, sodium phosphate, carrageenan, sodium nitrite. Fully cooked. Keep refrigerated."},
    {id:"queso", chip:"Queso fresco", name:"Casa Verde Queso Fresco", text:"Pasteurized whole milk, salt, enzymes, cheese cultures."},
    {id:"salmon", chip:"Smoked salmon", name:"Harbor Nova-Style Smoked Salmon", text:"Atlantic salmon, salt, sugar, natural hardwood smoke. Keep refrigerated."},
    {id:"kombucha", chip:"Kombucha", name:"Ginger Kombucha", text:"Filtered water, kombucha culture, cane sugar, ginger juice, black tea. Raw and unpasteurized."},
    {id:"herbal", chip:"Herbal capsules", name:"Calm Mood herbal capsules", text:"St. John's wort extract (Hypericum perforatum) 300 mg, ginseng root 100 mg. Other ingredients: vegetable cellulose capsule, rice flour."},
    {id:"dough", chip:"Edible cookie dough", name:"Spoonable Cookie Dough", text:"Heat-treated flour, brown sugar, butter, chocolate chips, pasteurized eggs, vanilla, salt. Safe to eat raw."},
    {id:"bar", chip:"Granola bar", name:"Oat & Honey Granola Bars", text:"Whole grain oats, honey, sunflower oil, brown rice syrup, sea salt."}
  ],
  menu: [
    {id:"brunch", chip:"Brunch menu", text:"Classic Eggs Benedict - poached eggs, Canadian bacon, hollandaise, English muffin\nBagel & Lox - nova salmon, cream cheese, capers, red onion\nCaesar Salad - romaine, parmesan, croutons, house dressing\nTurkey Club - roasted turkey, bacon, lettuce, tomato, alfalfa sprouts\nFruit Cup - seasonal fruit\nButtermilk Pancakes - maple syrup, whipped butter\nPaloma - tequila, lime, soda\nFresh-Squeezed Orange Juice\nAvocado Toast - sourdough, chili flakes, lemon"},
    {id:"sushi", chip:"Sushi bar menu", text:"Tuna Poke Bowl - ahi tuna, rice, avocado, seaweed\nSpicy Tuna Roll\nShrimp Tempura Roll - fried shrimp, cucumber, eel sauce\nSalmon Sashimi\nChicken Teriyaki - grilled chicken, steamed rice, broccoli\nMiso Soup - tofu, scallion, wakame\nPad Thai - rice noodles, egg, peanuts, lime\nEdamame"},
    {id:"deli", chip:"Deli counter menu", text:"Italian Sub - salami, capicola, provolone, lettuce, oil and vinegar\nHot Pastrami on Rye - steamed pastrami, mustard\nChicken Salad Sandwich\nCobb Salad - chicken, bacon, egg, avocado, tomato\nGrilled Cheese & Tomato Soup\nColeslaw\nPomegranate Iced Tea\nBurger - cheddar, pickles, special sauce"},
    // A menu whose lines lean on their headings: none of these dishes says what it is by itself.
    {id:"headings", chip:"Menu with headings", text:"Cold Subs:\nTurkey - lettuce, tomato, mayo\nTuna\nVeggie - hummus, cucumber\nHot Dogs:\nConey Island - chili, onions, mustard\nSashimi:\nYellowtail\nSea Bream\nZero Proof:\nFaux Negroni - botanical spirit, red bitter\nWine by the Glass:\nColle Alto, Toscana 2022"}
  ]
};

export const EVIDENCE: Record<Evidence, string> = {label:"Confirmed from label", name:"From the product name", category:"From its Open Food Facts category", menu:"Stated on the menu", typical:"Likely, from the typical recipe", usda:"Likely, from USDA's recipe", ai:"Likely, an AI guess", heading:"Likely, from the menu heading", dish:"Named in the dish", seen:"Seen in the photo", unsure:"Not sure from the photo"};
