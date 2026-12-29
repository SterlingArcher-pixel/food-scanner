import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import Results from "@/components/Results";
import { fitDishes, inferPrompt, normalizeScan, scanPrompt } from "@/lib/claude";
import { MENU_MAX_LINES } from "@/lib/limits";
import { SAMPLES } from "@/lib/rules/data";
import { activeRules, checkItem, parseMenu } from "@/lib/rules/engine";
import type { Item, Profile } from "@/lib/rules/types";
import { forDish, menuOverflow, menuTextFromScan, scanToMenu } from "@/lib/scan-apply";

/* Every menu line here is made up. The real menu lines are in tests/miss. */

const xr: Profile = { meds: ["tacxr"], team: "" };
const check = (item: Item, mode: "menu" | "meal" | "product" = "menu") => checkItem(item, activeRules(xr), xr, mode);
const flags = (item: Item) => check(item).flags.map((f) => [f.rule.id, f.level, f.evidence]);
const under = (section: string, line: string) => ({ ...parseMenu(line)[0], section });

describe("headings in a typed or pasted menu", () => {
  test("a line that ends in a colon is a heading, and every dish below it carries it", () => {
    expect(parseMenu("Cold Subs:\nTurkey - lettuce, tomato\nHam\nHot Subs:\nMeatball - marinara")).toEqual([
      { name: "Turkey", text: "lettuce, tomato", section: "Cold Subs" },
      { name: "Ham", text: "", section: "Cold Subs" },
      { name: "Meatball", text: "marinara", section: "Hot Subs" },
    ]);
  });

  test("a dish typed as name, colon, description is still a dish", () => {
    expect(parseMenu("Soup of the day: tomato basil")).toEqual([{ name: "Soup of the day", text: "tomato basil" }]);
  });

  test("dishes above the first heading carry none", () => {
    expect(parseMenu("Bread basket\nSides:\nFries")).toEqual([
      { name: "Bread basket", text: "" },
      { name: "Fries", text: "", section: "Sides" },
    ]);
  });

  test("a divider line ends the heading and is not a dish", () => {
    expect(parseMenu("Sides:\nFries\n---\nCoffee\n* * *\nTea")).toEqual([
      { name: "Fries", text: "", section: "Sides" },
      { name: "Coffee", text: "" },
      { name: "Tea", text: "" },
    ]);
  });

  test("a heading is tidied: list marks and spare colons go, and it stops at 80 characters", () => {
    expect(parseMenu("2. SPIRIT FREE ::\nNogroni")[0].section).toBe("SPIRIT FREE");
    expect(parseMenu("• Raw Bar:\nOysters")[0].section).toBe("Raw Bar");
    expect(parseMenu("x".repeat(120) + ":\nSoup")[0].section).toHaveLength(80);
  });

  test("a colon alone clears the heading, like a divider", () => {
    expect(parseMenu("Sides:\nFries\n:\nCoffee")).toEqual([
      { name: "Fries", text: "", section: "Sides" },
      { name: "Coffee", text: "" },
    ]);
  });

  test("headings don't count toward the dish limit, and the left-out count agrees", () => {
    const dishes = (from: number, n: number) => Array.from({ length: n }, (_, i) => "Dish " + (from + i));
    const text = ["Starters:", ...dishes(1, 30), "Mains:", ...dishes(31, 30), "Desserts:", ...dishes(61, 5)].join("\n");
    const read = parseMenu(text);
    expect(read).toHaveLength(MENU_MAX_LINES);
    expect(read[59]).toEqual({ name: "Dish 60", text: "", section: "Mains" });
    expect(menuOverflow(text)).toBe(5);
  });
});

describe("headings read from a menu photo", () => {
  const ids = ["raw_egg"];

  test("the reader keeps the heading each dish sits under, trimmed and capped", () => {
    const r = normalizeScan(
      {
        kind: "menu",
        items: [
          { section: "  Cold   Subs ", name: "Turkey", text: "", likely: [] },
          { section: 7, name: "Soup", text: "", likely: [] },
          { name: "Bread", text: "", likely: [] },
          { section: "y".repeat(200), name: "Pie", text: "", likely: [] },
        ],
      },
      ids,
    );
    expect(r.kind).toBe("menu");
    if (r.kind !== "menu") return;
    expect(r.items.map((i) => i.section)).toEqual(["Cold Subs", "", "", "y".repeat(80)]);
  });

  test("the photo prompt asks for each dish's heading, and for an empty one when it can't tell", () => {
    const p = scanPrompt([{ id: "raw_egg", ai: "raw or undercooked egg" }]);
    expect(p).toContain('"section"');
    expect(p).toMatch(/empty string when [^.\n]*cannot tell which heading/);
    expect(p).toContain('"Raw Bar > Oysters"');
  });

  test("each heading is written once above its dishes, and the menu reader gets the same dishes back", () => {
    const items = [
      { section: "Cold Subs", name: "Turkey", text: "lettuce, tomato" },
      { section: "Cold Subs", name: "Ham", text: "" },
      { section: "Hot Dogs", name: "Coney", text: "chili, onion" },
    ];
    const text = menuTextFromScan(items);
    expect(text).toBe("Cold Subs:\nTurkey - lettuce, tomato\nHam\nHot Dogs:\nConey - chili, onion");
    expect(parseMenu(text)).toEqual(items.map((i) => ({ name: i.name, text: i.text, section: i.section })));
  });

  test("a dish with no heading that follows one with a heading is cut off from it", () => {
    const text = menuTextFromScan([
      { section: "", name: "Bread", text: "" },
      { section: "Zero Proof", name: "Nogroni", text: "" },
      { section: "", name: "House Red", text: "" },
    ]);
    expect(text).toBe("Bread\nZero Proof:\nNogroni\n---\nHouse Red");
    expect(parseMenu(text).map((d) => d.section)).toEqual([undefined, "Zero Proof", undefined]);
  });

  test("neither a dish name nor a heading can be misread as the other", () => {
    // A dish whose name ends in a colon would otherwise turn into a heading and never be checked.
    const text = menuTextFromScan([
      { section: "Soups:", name: "Soup of the day:", text: "" },
      { section: "Soups:", name: "Chowder", text: "" },
    ]);
    expect(text).toBe("Soups:\nSoup of the day\nChowder");
    expect(parseMenu(text).map((d) => d.name)).toEqual(["Soup of the day", "Chowder"]);
  });
});

describe("what a menu photo puts on the screen", () => {
  const dish = (section: string, name: string, likely: { concept: string; why: string }[] = []) => ({ section, name, text: "", likely });

  test("the menu text carries the headings, and Claude's likely ingredients stay with their dish", () => {
    const r = scanToMenu({
      kind: "menu",
      truncated: false,
      items: [dish("Brunch", "Caesar", [{ concept: "raw_egg", why: "dressing" }]), dish("Brunch", "Toast"), dish("Drinks", "Mimosa")],
    });
    expect(r.text).toBe("Brunch:\nCaesar\nToast\nDrinks:\nMimosa");
    const menu = parseMenu(r.text);
    expect(menu.map((d) => forDish(r.hints, d, menu).map((h) => h.why))).toEqual(menu.map((d) => (d.name === "Caesar" ? ["dressing"] : [])));
    expect(menu.some((d) => d.name === "Caesar")).toBe(true);
  });

  test("the message counts the dishes and the headings, and asks for both to be checked", () => {
    const two = scanToMenu({ kind: "menu", truncated: false, items: [dish("Brunch", "Caesar"), dish("Brunch", "Toast"), dish("Drinks", "Mimosa")] });
    expect(two.status).toBe("Read 3 dishes under 2 headings. Check the list below against the menu, headings included.");
    const one = scanToMenu({ kind: "menu", truncated: false, items: [dish("Brunch", "Caesar")] });
    expect(one.status).toBe("Read 1 dish under 1 heading. Check the list below against the menu, headings included.");
  });

  test("a menu with no headings gets the message it always had", () => {
    const r = scanToMenu({ kind: "menu", truncated: false, items: [dish("", "Caesar"), dish("", "Toast")] });
    expect(r.status).toBe("Read 2 dishes. Check the list below against the menu.");
    expect(r.text).toBe("Caesar\nToast");
  });

  test("a photo with more dishes than the limit still says the rest weren't read", () => {
    const r = scanToMenu({ kind: "menu", truncated: true, items: [dish("Brunch", "Caesar")] });
    expect(r.status).toBe("Read the first 40 dishes. The photo had more, and those weren't read. Photograph the rest separately.");
  });
});

describe("asking Claude about a typed menu", () => {
  const concepts = [{ id: "raw_egg", ai: "raw or undercooked egg" }];
  const dishes = [
    { name: "Turkey", text: "lettuce", section: "Cold Subs" },
    { name: "Ham", text: "", section: "Cold Subs" },
    { name: "Coney", text: "", section: "Hot Dogs" },
    { name: "Coffee", text: "" },
  ];

  test("the prompt prints each heading once, in brackets, and numbers only the dishes", () => {
    const q = inferPrompt(concepts, dishes);
    expect(q).toContain("[Cold Subs]\n1. Turkey - lettuce\n2. Ham\n[Hot Dogs]\n3. Coney\n[no heading]\n4. Coffee");
    expect(q.match(/\[Cold Subs\]/g)).toHaveLength(1);
    expect(q).toMatch(/square brackets/);
  });

  test("the size limit counts the heading lines too", () => {
    const long = Array.from({ length: 20 }, (_, i) => ({ name: "Dish " + i, text: "", section: "S".repeat(60) + i }));
    const plain = long.map(({ name, text }) => ({ name, text }));
    expect(fitDishes(plain, 400)).toBeGreaterThan(fitDishes(long, 400));
  });
});

describe("what a heading adds", () => {
  test("under a hot dog heading every line asks about deli meat, and says the heading is why", () => {
    for (const heading of ["Hot Dogs", "FRANKS", "All Beef Hot Dogs", "Specialty Dogs"]) {
      const r = check(under(heading, "Coney Island - chili, onions, mustard"));
      expect(r.flags.map((f) => [f.rule.id, f.level, f.evidence]), heading).toEqual([["deli_meat", "ask", "heading"]]);
      expect(r.flags[0].inferWhy).toContain(`"${heading}"`);
      expect(r.flags[0].ask).toBe("Can you heat the meat until it's steaming?");
    }
  });

  test("a heading that mixes hot dogs with something else adds nothing, and neither does a meatless one", () => {
    expect(flags(under("Burgers & Dogs", "The Classic - lettuce, tomato, pickles"))).toEqual([]);
    expect(flags(under("Sausages and Hot Dogs", "The Classic - peppers and onions"))).toEqual([]);
    expect(flags(under("Veggie Dogs", "The Classic - mustard, relish"))).toEqual([]);
    expect(flags(under("Hot Dogs", "Garden Dog - plant-based frank, relish")).map((f) => f[2])).not.toContain("heading");
    expect(flags(under("For the Dogs", "Pup Patty"))).toEqual([]);
  });

  test("under a cold sandwich or deli heading, a line that names a deli meat asks about it", () => {
    for (const heading of ["Cold Sandwiches", "COLD SUBS", "Deli Sandwiches", "From the Deli", "Boar's Head Favorites"]) {
      for (const line of ["Turkey - lettuce, tomato, mayo", "Ham & Swiss", "Roast Beef - horseradish", "Buffalo Chicken - ranch"]) {
        const got = flags(under(heading, line)).filter((f) => f[0] === "deli_meat");
        expect(got, heading + " / " + line).toEqual([["deli_meat", "ask", "heading"]]);
      }
    }
  });

  test("under the same headings, a line with no deli meat is left alone", () => {
    for (const line of ["BLT", "Veggie - hummus, cucumber, sprouted wheat bread", "Egg Salad", "Caprese - tomato, mozzarella, basil"]) {
      expect(flags(under("Cold Sandwiches", line)).map((f) => f[0]), line).not.toContain("deli_meat");
    }
  });

  test("meat that is cooked to order isn't called deli meat, whatever the heading", () => {
    for (const line of ["Grilled Chicken - pesto", "Chicken Cutlet - fried, with broccoli rabe", "Pulled Pork", "Chicken Parm", "Beef Burger"]) {
      expect(flags(under("Deli Sandwiches", line)).map((f) => f[0]), line).not.toContain("deli_meat");
    }
    // Chicken salad is a deli salad, and is flagged as one. It doesn't get a second flag as deli meat.
    expect(flags(under("Deli Sandwiches", "Chicken Salad")).map((f) => f[0])).toEqual(["deli_salad"]);
  });

  test("under a cold sandwich heading, plain tuna is tuna salad", () => {
    expect(flags(under("Cold Sandwiches", "Tuna - celery, a little lemon"))).toEqual([["deli_salad", "ask", "heading"]]);
    expect(flags(under("Cold Subs", "Tuna Fish Sub"))).toEqual([["deli_salad", "ask", "heading"]]);
    expect(flags(under("Cold Sandwiches", "Seared Ahi Tuna - wasabi mayo")).map((f) => f[0])).not.toContain("deli_salad");
    expect(flags(under("Sandwiches", "Tuna Melt - cheddar"))).toEqual([]);
  });

  test("without the heading, the same lines raise nothing", () => {
    for (const line of ["Coney Island - chili, onions, mustard", "Turkey - lettuce, tomato, mayo", "Tuna - celery, a little lemon"]) {
      expect(flags(parseMenu(line)[0]), line).toEqual([]);
    }
    expect(flags(under("Sides", "Turkey - lettuce, tomato, mayo"))).toEqual([]);
  });

  test("words printed on the line still come first: salami under a deli heading is stated, not guessed", () => {
    expect(flags(under("Cold Sandwiches", "Salami - provolone"))).toEqual([["deli_meat", "check", "menu"]]);
  });

  test("a deli brand in the line itself marks the meat as deli meat, under any heading or none", () => {
    expect(flags(under("Salads", "Cobb - egg, Boar's Head blazing buffalo chicken, blue cheese")).filter((f) => f[0] === "deli_meat")).toEqual([
      ["deli_meat", "ask", "typical"],
    ]);
    expect(flags(parseMenu("Garden Wrap - Dietz & Watson oven roasted turkey, greens")[0]).map((f) => f[0])).toContain("deli_meat");
    expect(flags(parseMenu("Pickle Spear - Boar's Head dill pickle")[0])).toEqual([]);
  });

  test("a heading means nothing on a package or a plate", () => {
    expect(check({ name: "Coney Island", text: "chili, onions, mustard", section: "Hot Dogs" }, "product").flags).toEqual([]);
    expect(check({ name: "Coney Island", text: "chili, onions, mustard", section: "Hot Dogs" }, "meal").flags).toEqual([]);
  });

  test("the card says the flag comes from the heading", () => {
    const flag = check(under("Hot Dogs", "Coney Island - chili, onions, mustard")).flags[0];
    const html = renderToStaticMarkup(createElement(FlagCard, { flag }));
    expect(html).toContain("Likely, from the menu heading");
    expect(html).toContain("&quot;Hot Dogs&quot;");
    expect(html).toMatch(/<span class="flag__level">Ask<\/span>/);
  });
});

describe("a heading that names a flagged food", () => {
  const why = (item: Item) => check(item).flags[0]?.inferWhy;

  test("the food it names is asked about on every dish under it", () => {
    expect(flags(under("Sashimi", "Tuna - 3 pieces"))).toEqual([["raw_fish", "ask", "heading"]]);
    expect(why(under("Sashimi", "Tuna - 3 pieces"))).toContain('"Sashimi"');
    expect(flags(under("Wine by the Glass", "Chablis - Burgundy"))).toEqual([["alcohol_xr", "ask", "heading"]]);
    expect(flags(under("Smoked Fish", "Sable"))).toEqual([["smoked_fish", "ask", "heading"]]);
  });

  test("a typed heading that holds a flagged word still counts, now for the dishes below it", () => {
    const dishes = parseMenu("Oysters on the Half Shell:\nEast Coast\nWest Coast");
    expect(dishes.map((d) => flags(d))).toEqual([[["raw_fish", "ask", "heading"]], [["raw_fish", "ask", "heading"]]]);
  });

  test("a heading known by its usual recipe counts too, and the card gives that reason", () => {
    expect(flags(under("Ramen", "Tonkotsu - pork broth, chashu"))).toEqual([["raw_egg", "ask", "heading"]]);
    expect(why(under("Ramen", "Tonkotsu - pork broth, chashu"))).toContain("soft-boiled egg");
    expect(flags(under("Burgers", "The Classic - lettuce, tomato"))).toEqual([["raw_meat", "ask", "heading"]]);
    expect(flags(under("Veggie Burgers", "The Classic - lettuce, tomato"))).toEqual([]);
    expect(flags(under("Fresh Juices", "Carrot Apple"))).toEqual([["unpasteurized", "ask", "heading"]]);
  });

  test("a heading that joins two things counts only when both are the flagged food", () => {
    expect(flags(under("Beer & Wine", "Hopyard Gold"))).toEqual([["alcohol_xr", "ask", "heading"]]);
    expect(flags(under("Nigiri & Sashimi", "Sea Bream"))).toEqual([["raw_fish", "ask", "heading"]]);
    expect(flags(under("Beer & Burgers", "Hopyard Gold"))).toEqual([]);
    expect(flags(under("Sushi & Salads", "Sea Bream"))).toEqual([]);
  });

  test("drink headings that hold no drink's name still mean alcohol", () => {
    const headings = ["Cocktails", "Signature Cocktails", "Draft", "On Tap", "Reds", "Sparkling", "Half Bottles", "Bottles, White / Red"];
    // Seen on real menus in set E: a wine list's color with a word in front, a beer list by its container, a cocktail list by how it's served.
    headings.push("Italian Reds", "Bold Reds", "Crisp Whites", "Bottled & Canned", "Straight Up", "On the Rocks");
    for (const heading of headings) {
      expect(flags(under(heading, "Paper Kite - rye, amaro, lemon")), heading).toEqual([["alcohol_xr", "ask", "heading"]]);
    }
    for (const heading of ["Seafood Cocktails", "Bottled Sodas", "Drinks", "Soft Drinks", "Red Sauce Pastas", "Egg Whites", "Canned Sodas"]) {
      expect(flags(under(heading, "Paper Kite - rye, amaro, lemon")), heading).toEqual([]);
    }
  });

  test("a dish that is plainly cooked isn't asked about raw fish", () => {
    expect(flags(under("Raw Bar", "Clams - half dozen"))).toEqual([["raw_fish", "ask", "heading"]]);
    for (const line of ["Shrimp Cocktail", "Freshwater Eel", "Tamago", "Shrimp - cooked", "Vegetable Roll", "California Roll", "Crunchy Tempura Roll"]) {
      expect(flags(under("Nigiri & Sashimi", line)), line).toEqual([]);
    }
    expect(flags(under("Nigiri", "Squid"))).toEqual([["raw_fish", "ask", "heading"]]);
    expect(flags(under("Nigiri", "Sweet Shrimp"))).toEqual([["raw_fish", "ask", "heading"]]);
  });

  test("shellfish that a raw bar or a sushi bar serves cooked isn't asked about, and neither is a roll of only vegetables", () => {
    for (const line of ["Lobster Claws", "Chilled Jumbo Shrimp", "Ebi / Shrimp", "Kani / Snow Crab"]) {
      expect(flags(under("Raw Bar", line)), line).toEqual([]);
    }
    // Octopus is usually boiled, but takowasa is raw octopus, so it still gets the question.
    expect(flags(under("Sushi", "Tako Wasabi"))).toEqual([["raw_fish", "ask", "heading"]]);
    for (const line of ["Cucumber Avocado Roll", "Asparagus Roll", "Pumpkin Asparagus Temp", "Caterpillar Roll"]) {
      expect(flags(under("Sushi Roll", line)), line).toEqual([]);
    }
    // A Philadelphia roll is smoked salmon, which has its own flag. A vegetable beside a fish is still fish.
    expect(flags(under("Sushi Roll", "Philadelphia Roll"))).toEqual([["smoked_fish", "ask", "typical"]]);
    expect(flags(under("Sushi Roll", "Avocado Yellowtail"))).toEqual([["raw_fish", "ask", "heading"]]);
    expect(flags(under("Sushi Roll", "Spot Prawn"))).toEqual([["raw_fish", "ask", "heading"]]);
  });

  test("a heading that says cooked or vegetarian hands nothing down", () => {
    expect(flags(under("Maki - Cooked", "Dragon Roll"))).toEqual([]);
    expect(flags(under("Vegetarian Maki", "Kampyo Roll"))).toEqual([]);
    expect(flags(under("Maki - Raw", "Dragon Roll"))).toEqual([["raw_fish", "ask", "heading"]]);
  });

  test("a drink that says it has no alcohol isn't asked about alcohol", () => {
    for (const line of ["Clearwater Lager NA", "Hopyard Free - non-alcoholic", "Hopyard 0.0%"]) {
      expect(flags(under("Beer", line)), line).toEqual([]);
    }
  });

  test("a soft drink's name doesn't excuse a drink listed with the spirits: sweet tea vodka is vodka", () => {
    expect(flags(under("Vodka", "Porch Sweet Tea"))).toEqual([["alcohol_xr", "ask", "heading"]]);
    expect(flags(under("Cocktails", "Long Island Iced Tea"))).toEqual([["alcohol_xr", "ask", "heading"]]);
  });

  test("a wider heading above the dish's own heading counts too", () => {
    expect(parseMenu("Raw Bar > Oysters:\nBluff Point")[0].section).toBe("Raw Bar > Oysters");
    expect(flags(under("Today's Oysters > East Coast", "Bluff Point - briny, sweet finish"))).toEqual([["raw_fish", "ask", "heading"]]);
    expect(flags(under("East Coast", "Bluff Point - briny, sweet finish"))).toEqual([]);
    expect(flags(under("By the Glass > White", "Colle Alto, Toscana"))).toEqual([["alcohol_xr", "ask", "heading"]]);
    expect(flags(under("Sushi > Cooked", "Dragon Roll"))).toEqual([]);
    const r = check(under("Drinks > Non-Alcoholic", "Faux Negroni - botanical spirit, red bitter"));
    expect(r.flags).toEqual([]);
    expect(r.notes[0]).toContain('"Drinks > Non-Alcoholic"');
  });

  test("a meatless dog, or a side listed with the dogs, isn't called a hot dog", () => {
    for (const line of ["Soy Dog", "Non-Meat Dog", "Veggie Dog", "Chili Cheese Fries", "Onion Rings"]) {
      expect(flags(under("Hot Dogs", line)), line).toEqual([]);
    }
  });

  test("a dog named for its topping is still a hot dog. Only a name that ends as a side is left out", () => {
    expect(flags(under("Hot Dogs", "Slaw Dog - our homemade cole slaw"))).toEqual([["deli_meat", "ask", "heading"]]);
    expect(flags(under("Hot Dogs", "Chili Slaw Dog"))).toEqual([["deli_meat", "ask", "heading"]]);
    expect(flags(under("Hot Dogs", "Chili Cheese Fries*"))).toEqual([]);
    expect(flags(under("Hot Dogs", "Coleslaw")).map((f) => f[0])).toEqual(["deli_salad"]);
  });

  test("a heading for extras hands nothing down", () => {
    for (const heading of ["Burger Add-Ons", "Burger Add On's", "Sashimi Toppings", "Burger Extras", "Build Your Own Burger"]) {
      expect(flags(under(heading, "Cheddar")), heading).toEqual([]);
    }
  });

  test("a no-alcohol heading that also holds a drink's name adds nothing and drops nothing", () => {
    for (const heading of ["N/A Beer", "Non - Alcoholic", "Non Alcoholic Beer", "Zero-Proof Cocktails"]) {
      const r = check(under(heading, "Hopyard Free - cucumber, lemon, soda"));
      expect(r.flags, heading).toEqual([]);
      expect(r.notes, heading).toEqual([]);
    }
  });
});

describe("words that only look like a flagged food", () => {
  test("sake after salmon is the fish, on a line or in a heading", () => {
    expect(flags(parseMenu("Salmon (Sake)")[0])).toEqual([]);
    expect(flags(under("Sake (Salmon)", "Belly"))).toEqual([]);
    expect(flags(parseMenu("Hot Sake")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
  });

  test("a beer marked NA after its name isn't flagged for alcohol", () => {
    expect(flags(parseMenu("Golden Ale")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(parseMenu("Golden Ale NA")[0])).toEqual([]);
    expect(flags(parseMenu("Hazy IPA (non-alcoholic)")[0])).toEqual([]);
  });

  test("Melon de Bourgogne is a grape, not cut melon", () => {
    expect(flags(parseMenu("Melon de Bourgogne - Loire, 2023")[0])).toEqual([]);
    expect(flags(parseMenu("Melon, Domaine du Bois 2023")[0])).toEqual([]);
    expect(flags(parseMenu("Melon - with prosciutto")[0]).map((f) => f[0])).toContain("melon");
  });

  test("under a sushi heading, sake alone is salmon: the alcohol flag goes, with a note, and the raw fish question stays", () => {
    const r = check(under("Nigiri 2 pc", "Sake*"));
    expect(r.flags.map((f) => [f.rule.id, f.level, f.evidence])).toEqual([["raw_fish", "ask", "heading"]]);
    expect(r.notes).toHaveLength(1);
    expect(r.notes[0]).toContain('"Nigiri 2 pc"');
    expect(r.notes[0]).toMatch(/salmon/);
    // Where the heading itself offers sake to drink, or the line names another drink, nothing is dropped.
    expect(flags(under("Sushi & Sake", "Hot Sake"))).toEqual([["alcohol_xr", "avoid", "menu"]]);
    // Sake with a word in front is the drink, and so is anything under a heading for drinks.
    expect(flags(under("Nigiri", "Hot Sake")).map((f) => f[0])).toContain("alcohol_xr");
    expect(flags(under("Sushi Bar Drinks", "Sake")).map((f) => f[0])).toContain("alcohol_xr");
    expect(flags(under("Sushi Bar > Drinks", "Sake")).map((f) => f[0])).toContain("alcohol_xr");
    expect(flags(under("Sushi > Sake", "Sake")).map((f) => f[0])).toContain("alcohol_xr");
    expect(flags(under("Nigiri", "Sake - with a shot of vodka")).map((f) => f[0])).toContain("alcohol_xr");
    expect(flags(under("Sake", "Nigori"))).toEqual([["alcohol_xr", "ask", "heading"]]);
  });

  test("clams written as two words are still the clams served raw", () => {
    for (const line of ["Little Necks - half dozen", "Top Neck Clams", "Cherry Stone Clams"]) {
      expect(flags(parseMenu(line)[0]), line).toEqual([["raw_fish", "ask", "typical"]]);
    }
  });

  test("sparkling rosé and brut are wine", () => {
    expect(flags(parseMenu("Sparkling Rosé - by the glass")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(parseMenu("Brut, Crémant de Limoux")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(parseMenu("Rose Water Lemonade")[0])).toEqual([]);
  });

  test("wine listed among a sauce's ingredients is cooked in, and isn't flagged as a drink", () => {
    expect(flags(parseMenu("Mussels - white wine, garlic, butter")[0])).toEqual([]);
    expect(flags(parseMenu("Sangria - red wine, brandy, orange")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(parseMenu("House White Wine")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
  });

  test("a club in a heading is a sandwich only when it says so, and a cobbler is not a Cobb salad", () => {
    expect(flags(under("Club Sandwiches", "The Classic - lettuce, tomato"))).toEqual([["deli_meat", "ask", "heading"]]);
    expect(flags(under("Clubs", "The Classic - lettuce, tomato"))).toEqual([["deli_meat", "ask", "heading"]]);
    expect(flags(under("Kids Club", "Mac & Cheese"))).toEqual([]);
    expect(flags(under("Supper Club Favorites", "Pot Roast"))).toEqual([]);
    expect(flags(parseMenu("Peach Cobbler - vanilla ice cream")[0])).toEqual([]);
    expect(flags(under("Cobblers", "Peach"))).toEqual([]);
    expect(flags(parseMenu("Cobb Salad")[0]).map((f) => f[0])).toContain("soft_cheese");
  });

  test("Frank as a family name isn't a hot dog", () => {
    expect(flags(parseMenu("Frank Family, Carneros")[0])).toEqual([]);
    expect(flags(parseMenu("Jumbo Frank")[0])).toEqual([["deli_meat", "check", "menu"]]);
  });

  test("sake beside salmon with a slash between is still the fish", () => {
    expect(flags(parseMenu("Sake / Salmon")[0])).toEqual([]);
  });

  test("a wine sold as non-alcoholic isn't flagged for the grape after it", () => {
    expect(flags(parseMenu("Cabernet Sauvignon")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(parseMenu("J. Lohr, Non-Alcoholic Cabernet Sauvignon")[0])).toEqual([]);
    // The words have to sit together. A note about another version doesn't excuse the drink itself.
    expect(flags(parseMenu("Old Fashioned - bourbon, bitters (non-alcoholic version on request)")[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
  });

  test("a roll that says it's vegetables isn't asked about raw fish for being a maki", () => {
    expect(flags(parseMenu("Veggie Futomaki")[0])).toEqual([]);
    expect(flags(parseMenu("Futo Maki")[0])).toEqual([]);
    expect(flags(parseMenu("Vegetable Maki")[0])).toEqual([]);
    expect(flags(parseMenu("Tuna & Veggie Maki")[0])).toEqual([["raw_fish", "ask", "typical"]]);
    expect(flags(parseMenu("Tekka Maki")[0])).toEqual([["raw_fish", "ask", "typical"]]);
  });
});

describe("what a heading takes away", () => {
  const drink = "Faux Negroni - botanical spirit, red bitter";

  test("with no heading, or an ordinary one, a negroni is flagged for alcohol", () => {
    expect(flags(parseMenu(drink)[0])).toEqual([["alcohol_xr", "avoid", "menu"]]);
    expect(flags(under("Cocktails", drink))).toEqual([["alcohol_xr", "avoid", "menu"]]);
  });

  test("under a heading that says no alcohol, the alcohol flag is dropped and a note says so", () => {
    for (const heading of ["Zero Proof", "SPIRIT FREE", "Mocktails", "Non-Alcoholic", "Non - Alcoholic", "N/A Cocktails", "Alcohol-Free"]) {
      const r = check(under(heading, drink));
      expect(r.flags, heading).toEqual([]);
      expect(r.notes, heading).toHaveLength(1);
      expect(r.notes[0]).toContain(`"${heading}"`);
      expect(r.notes[0]).toMatch(/alcohol flag was dropped/);
      expect(r.notes[0]).toMatch(/[Cc]heck with your server/);
    }
  });

  test("only the alcohol flag goes. Raw egg white in a mocktail is still flagged", () => {
    const r = check(under("Zero Proof", "Garden Sour - botanical gin, lemon, egg white, bitters"));
    expect(r.flags.map((f) => f.rule.id)).toEqual(["raw_egg"]);
    expect(r.notes).toHaveLength(1);
  });

  test("a heading that covers low-alcohol drinks too drops nothing", () => {
    for (const heading of ["Low & No", "Low and No ABV", "Session & Zero Proof", "Light Beers"]) {
      expect(flags(under(heading, drink)), heading).toEqual([["alcohol_xr", "avoid", "menu"]]);
    }
  });

  test("a line that offers a no-alcohol version isn't a no-alcohol heading, even if it was read as one", () => {
    // Real menus print lines like these above the cocktails. Read as a heading, they must not clear the drinks below.
    for (const heading of ["Make it a Mocktail with Zero Proof Spirit", "Non-alcoholic versions available", "Ask about our zero proof options", "Mocktails on request"]) {
      expect(flags(under(heading, drink)), heading).toEqual([["alcohol_xr", "avoid", "menu"]]);
    }
  });

  test("a dish with no alcohol flag to drop gets no note", () => {
    expect(check(under("Zero Proof", "Cucumber Cooler - cucumber, lime, soda")).notes).toEqual([]);
  });

  test("no heading ever removes a flag without leaving a note that names it", () => {
    const headings = ["Zero Proof", "Mocktails", "Cold Sandwiches", "Hot Dogs", "Raw Bar", "Sides", "Kids", "Desserts"];
    // The sample menu with headings is read without them here, so each line starts from what its own words raise.
    const bare = ({ name, text }: Item): Item => ({ name, text });
    const lines = SAMPLES.menu.flatMap((s) => parseMenu(s.text)).map(bare).concat(parseMenu("Mimosa\nHouse Red Wine\nNegroni\nIPA - 6.5%\nSake Flight"));
    expect(lines.length).toBeGreaterThan(20);
    for (const line of lines) {
      const before = check(line).flags.map((f) => f.rule.id);
      for (const section of headings) {
        const after = check({ ...line, section });
        const gone = before.filter((id) => !after.flags.some((f) => f.rule.id === id));
        if (gone.length) expect(after.notes.join(" "), `${section} / ${line.name}`).toContain(`"${section}"`);
        else expect(after.notes).toEqual([]);
      }
    }
  });
});

describe("the sample menu with headings", () => {
  test("every flag on it comes from a heading, and the mocktail keeps its note", () => {
    const sample = SAMPLES.menu.find((m) => m.id === "headings");
    expect(sample).toBeDefined();
    const got = parseMenu(sample!.text).map((d) => [d.name, ...check(d).flags.map((f) => `${f.rule.id}:${f.evidence}`), ...check(d).notes.map(() => "note")]);
    expect(got).toEqual([
      ["Turkey", "deli_meat:heading"],
      ["Tuna", "deli_salad:heading"],
      ["Veggie"],
      ["Coney Island", "deli_meat:heading"],
      ["Yellowtail", "raw_fish:heading"],
      ["Sea Bream", "raw_fish:heading"],
      ["Faux Negroni", "note"],
      ["Colle Alto, Toscana 2022", "alcohol_xr:heading"],
    ]);
  });
});

describe("showing the heading in the results", () => {
  const rules = activeRules(xr);
  const render = (text: string) =>
    renderToStaticMarkup(
      createElement(Results, {
        mode: "menu",
        results: parseMenu(text).map((d) => checkItem(d, rules, xr, "menu")),
        profile: xr,
        rules,
      }),
    );

  test("each heading shows once, above the dishes that sit under it", () => {
    const html = render("Cold Subs:\nTurkey\nHam\nHot Dogs:\nConey");
    expect(html.match(/<h3 class="menu-section">/g)).toHaveLength(2);
    const at = (s: string) => html.indexOf(s);
    expect(at(">Cold Subs</h3>")).toBeGreaterThan(-1);
    expect(at(">Cold Subs</h3>")).toBeLessThan(at(">Turkey<"));
    expect(at(">Ham<")).toBeLessThan(at(">Hot Dogs</h3>"));
    expect(at(">Hot Dogs</h3>")).toBeLessThan(at(">Coney<"));
  });

  test("a dish with no heading after a headed group is set apart, so it doesn't read as part of the group", () => {
    const html = render("Zero Proof:\nNogroni\n---\nHouse Red");
    expect(html.indexOf('class="menu-break"')).toBeGreaterThan(html.indexOf(">Nogroni<"));
    expect(html.indexOf('class="menu-break"')).toBeLessThan(html.indexOf(">House Red<"));
  });

  test("a menu with no headings looks as it did before", () => {
    const html = render("Turkey\nHam");
    expect(html).not.toContain("menu-section");
    expect(html).not.toContain("menu-break");
  });
});
