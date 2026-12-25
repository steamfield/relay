import { expect, test } from "vitest";
import { foundPage } from "./found-page";

const section = (title: string, url: string, excerpt: string, score = 1) => ({
  title,
  url,
  excerpt,
  weighted_locations: [{ balanced_score: score }],
});
const guide = (...sub_results: ReturnType<typeof section>[]) =>
  foundPage({ url: "/docs/colors/", meta: { title: "Colors" }, sub_results });

test("a heading at the start of the text becomes the title, with its marks", () => {
  const { sections } = guide(
    section("Set the colors", "/docs/colors/#set", "Set the <mark>colors.</mark> Pass an object …"),
  );
  expect(sections).toEqual([
    {
      href: "/docs/colors/#set",
      title: [
        { text: "Set the ", found: false },
        { text: "colors", found: true },
      ],
      excerpt: [{ text: "Pass an object …", found: false }],
    },
  ]);
});

test("a page whose heading is all that matched has no excerpt", () => {
  const page = guide(section("Colors", "/docs/colors/", "<mark>Colors.</mark>"));
  expect(page).toEqual({
    name: "Colors",
    href: "/docs/colors/",
    title: [{ text: "Colors", found: true }],
    excerpt: [],
    sections: [],
  });
});

test("a page is listed itself when only its sections matched, the best three first", () => {
  const page = guide(
    section("One", "#1", "a", 1),
    section("Two", "#2", "b", 4),
    section("Three", "#3", "c", 2),
    section("Four", "#4", "d", 3),
  );
  expect(page.href).toBe("/docs/colors/");
  expect(page.title).toEqual([{ text: "Colors", found: false }]);
  expect(page.sections.map(({ href }) => href)).toEqual(["#2", "#4", "#3"]);
});

test("escaped markup comes back as the characters the guide has", () => {
  const { sections } = guide(section("Names", "#n", "Use <mark>&lt;br/&gt;</mark> &amp; more"));
  expect(sections[0]?.excerpt).toEqual([
    { text: "Use ", found: false },
    { text: "<br/>", found: true },
    { text: " &amp; more", found: false },
  ]);
});
