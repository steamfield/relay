/** What counts as on screen while the header covers the top of the window. */
import { describe, expect, it } from "vitest";
import { enoughInView, shownBelow } from "./in-view";

const HEADER = 64;
const WINDOW = 900;

describe("how much of an element shows below the header", () => {
  it.each([
    ["all of one between the header and the window's end", { top: 100, bottom: 500 }, 400],
    ["none of what the header covers", { top: 0, bottom: 300 }, 236],
    ["none of what is past the window's end", { top: 700, bottom: 1100 }, 200],
    ["the free part of the window for one taller than it", { top: -500, bottom: 2000 }, 836],
    ["nothing of one behind the header", { top: -400, bottom: 50 }, 0],
    ["nothing of one further down the page", { top: 1200, bottom: 1500 }, 0],
  ])("counts %s", (_, box, pixels) => {
    expect(shownBelow(HEADER, box, WINDOW)).toBe(pixels);
  });
});

describe("whether enough of an element shows", () => {
  it("takes half of an element that fits the window", () => {
    expect(enoughInView(200, 400, WINDOW)).toBe(true);
    expect(enoughInView(199, 400, WINDOW)).toBe(false);
  });

  it("takes half a window of an element taller than it", () => {
    expect(enoughInView(450, 3000, WINDOW)).toBe(true);
    expect(enoughInView(449, 3000, WINDOW)).toBe(false);
  });

  it("never takes an element with nothing on screen", () => {
    expect(enoughInView(0, 0, WINDOW)).toBe(false);
  });
});
