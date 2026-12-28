// An unlisted page's content as the pages read it from the API. Runs on
// Node's built-in type stripping (Node >= 22.18).

import { test } from "node:test";
import assert from "node:assert/strict";
import { displayAddress, fetchPage, groupLinks, pageUrl, paragraphs } from "../../src/lib/pages.ts";

const respond = (status, body) => async () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("a page is read from its route on the API", async () => {
  let asked = "";
  const got = await fetchPage("https://api.example.com/", "links", async (url) => {
    asked = url;
    return respond(200, {
      data: { page: "links", text: "Hi", links: [{ label: "A", url: "https://a.example" }] },
    })();
  });
  assert.equal(asked, "https://api.example.com/v1/pages/links");
  assert.deepEqual(got, { page: "links", text: "Hi", links: [{ label: "A", url: "https://a.example" }] });
  assert.equal(pageUrl("https://api.example.com", "libby"), "https://api.example.com/v1/pages/libby");
});

test("a link that is not https, or has no label, is left out", async () => {
  const got = await fetchPage(
    "https://api.example.com",
    "links",
    respond(200, {
      data: {
        page: "links",
        text: "",
        links: [
          { label: "Plain", url: "http://a.example" },
          { label: " ", url: "https://b.example" },
          { label: "Script", url: "javascript:alert(1)" },
          "https://c.example",
          { label: "Kept", url: "https://d.example" },
        ],
      },
    }),
  );
  assert.deepEqual(got.links, [{ label: "Kept", url: "https://d.example" }]);
});

test("a page that cannot be read is null", async () => {
  assert.equal(await fetchPage("", "links"), null);
  assert.equal(await fetchPage("https://api.example.com", "nothing", respond(404, { error: { code: "not_found" } })), null);
  assert.equal(await fetchPage("https://api.example.com", "links", respond(200, { nope: true })), null);
  assert.equal(
    await fetchPage("https://api.example.com", "links", async () => {
      throw new TypeError("offline");
    }),
    null,
  );
});

test("missing fields read as empty", async () => {
  const got = await fetchPage("https://api.example.com", "libby", respond(200, { data: {} }));
  assert.deepEqual(got, { page: "libby", text: "", links: [] });
});

test("text splits into paragraphs on blank lines", () => {
  assert.deepEqual(paragraphs("One\nstill one\n\n  Two  \n\n\n"), ["One\nstill one", "Two"]);
  assert.deepEqual(paragraphs(""), []);
});

test("a link keeps its group, trimmed; an empty group is none", async () => {
  const got = await fetchPage(
    "https://api.example.com",
    "links",
    respond(200, {
      data: {
        page: "links",
        text: "",
        links: [
          { label: "A", url: "https://a.example", group: " WCS " },
          { label: "B", url: "https://b.example", group: "" },
          { label: "C", url: "https://c.example", group: 7 },
        ],
      },
    }),
  );
  assert.deepEqual(got.links, [
    { label: "A", url: "https://a.example", group: "WCS" },
    { label: "B", url: "https://b.example" },
    { label: "C", url: "https://c.example" },
  ]);
});

test("links group by heading in the order the groups first appear, ungrouped first", () => {
  const links = [
    { label: "Lessons", url: "https://1.example", group: "WCS" },
    { label: "Code", url: "https://2.example", group: "Software" },
    { label: "Loose", url: "https://3.example" },
    { label: "Events", url: "https://4.example", group: "WCS" },
    { label: "Misc", url: "https://5.example", group: "Other" },
  ];
  assert.deepEqual(
    groupLinks(links).map((g) => [g.group, g.links.map((l) => l.label)]),
    [
      [null, ["Loose"]],
      ["WCS", ["Lessons", "Events"]],
      ["Software", ["Code"]],
      ["Other", ["Misc"]],
    ],
  );
  assert.deepEqual(groupLinks([]), []);
});

test("displayAddress leaves out the scheme, www, the query and the last slash", () => {
  assert.equal(displayAddress("https://www.a.example/"), "a.example");
  assert.equal(displayAddress("https://a.example/b/c/?d=1"), "a.example/b/c");
});
