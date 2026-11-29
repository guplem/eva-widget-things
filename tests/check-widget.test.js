// The schema check of scripts/check-widget.js, on a copy of this widget with one change.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { checkWidget } from "../scripts/check-widget.js";

const widget = fileURLToPath(new URL("..", import.meta.url));
const copies = [];

after(async () => {
  await Promise.all(copies.map((folder) => rm(folder, { recursive: true, force: true })));
});

/**
 * A copy of the widget files that the check reads, with one more input that writes: a folder with
 * the data schema `schemas/notes.json`. The widget itself writes nothing, so the test brings the
 * schema, and `change` applies to it.
 */
async function copyWith(change) {
  const folder = await mkdtemp(join(tmpdir(), "widget-"));
  copies.push(folder);
  await cp(join(widget, "config.json"), join(folder, "config.json"));
  const manifest = JSON.parse(await readFile(join(widget, "eva-widget.json"), "utf8"));
  manifest.inputs = [
    ...(manifest.inputs ?? []),
    {
      id: "notes",
      type: "folder",
      label: "Notes",
      description: "A folder of notes.",
      why: "The test writes notes.",
      required: false,
      access: "write",
      schema: "schemas/notes.json",
      files: "*.json",
    },
  ];
  await writeFile(join(folder, "eva-widget.json"), JSON.stringify(manifest));
  const schema = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    properties: { note: { type: "string" } },
  };
  change(schema);
  await mkdir(join(folder, "schemas"));
  await writeFile(join(folder, "schemas", "notes.json"), JSON.stringify(schema));
  await mkdir(join(folder, "data", "notes"), { recursive: true });
  await writeFile(join(folder, "data", "notes", "index.json"), "[]");
  return folder;
}

test("the widget follows the contract", async () => {
  assert.deepEqual(await checkWidget(widget), []);
});

test("an abbreviation fails, with its name", async () => {
  const folder = await copyWith((schema) => {
    schema.properties.loc = { type: "string" };
  });
  assert.deepEqual(await checkWidget(folder), [
    'schemas/notes.json: the field name "loc" breaks the naming rules (camelCase, full English words, no abbreviation).',
  ]);
});

test("a name that is not camelCase fails, with its name", async () => {
  const folder = await copyWith((schema) => {
    schema.properties.my_field = { type: "string" };
  });
  const problems = await checkWidget(folder);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /"my_field"/);
});

test("a closed object fails", async () => {
  const folder = await copyWith((schema) => {
    schema.additionalProperties = false;
  });
  assert.match((await checkWidget(folder))[0], /closes the object/);
});
