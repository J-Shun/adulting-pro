// Turns a handbook file into data. Handbooks use a small, strict part of
// Markdown (docs/EMERGENCY_HANDBOOK_FORMAT.md): anything else is an error
// naming the file and line, so a mistake stops the tests and the build
// instead of reaching someone in an emergency.
import { z } from "zod";

import { slugSchema } from "@/features/templates/schema";

import {
  frontmatterSchema,
  type Action,
  type Handbook,
  type Step,
  type TextPart,
} from "./schema";

class FormatError extends Error {}

function fail(line: number, message: string): never {
  throw new FormatError(`line ${line}: ${message}`);
}

/**
 * Checks handbook files (path → file text, from import.meta.glob) and
 * returns them in list order. Throws with the path of the first bad file.
 */
export function loadHandbooks(files: Record<string, unknown>): Handbook[] {
  const handbooks = Object.entries(files).map(([path, raw]) => {
    if (typeof raw !== "string") {
      throw new Error(`${path}\nNot read as text: import it with ?raw`);
    }
    try {
      return parseHandbook(slugOf(path), raw);
    } catch (error) {
      if (error instanceof FormatError) {
        throw new Error(`${path}\n${error.message}`);
      }
      throw error;
    }
  });

  const orders = handbooks.map(({ order }) => order);
  handbooks.forEach(({ slug, order }, index) => {
    if (orders.indexOf(order) !== index) {
      throw new Error(`${slug}.md\nAnother handbook also has order ${order}`);
    }
  });
  return handbooks.sort((a, b) => a.order - b.order);
}

function slugOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const result = slugSchema.safeParse(name);
  if (!result.success) {
    throw new Error(`${path}\nName the file lower-case-with-dashes.md`);
  }
  return result.data;
}

export function parseHandbook(slug: string, raw: string): Handbook {
  // Files saved on Windows end lines with \r\n; some editors add a BOM.
  const lines = raw.replace(/^﻿/, "").split(/\r?\n/);
  const { meta, bodyStart } = parseFrontmatter(lines);
  return { slug, ...parseBody(lines, bodyStart), ...meta };
}

function parseFrontmatter(lines: string[]) {
  if (lines[0] !== "---") fail(1, 'Start the file with a "---" line');
  const end = lines.indexOf("---", 1);
  if (end === -1) fail(1, 'Close the frontmatter with a "---" line');

  // "key: value", or "key:" followed by "  - item" lines for a list.
  const values: Record<string, string | string[]> = {};
  // Where each key, and each list item ("sources.0"), was written.
  const lineOf: Record<string, number> = {};
  let list: string[] | undefined;
  for (let i = 1; i < end; i++) {
    const line = lines[i]!;
    if (line.trim() === "") continue;
    const item = /^ {2}- (.+)$/.exec(line);
    if (item) {
      if (!list) fail(i + 1, 'A "  - " item must follow a "key:" line');
      lineOf[`${Object.keys(values).at(-1)}.${list.length}`] = i + 1;
      list.push(item[1]!.trim());
      continue;
    }
    const match = /^([a-z_]+):(?: (.+))?$/.exec(line);
    if (!match) fail(i + 1, 'Write frontmatter as "key: value"');
    const [, key, value] = match as unknown as [string, string, string?];
    if (key in values) fail(i + 1, `"${key}" is written twice`);
    list = value === undefined ? [] : undefined;
    values[key] = list ?? value!.trim();
    lineOf[key] = i + 1;
  }

  const result = frontmatterSchema.safeParse(values);
  if (!result.success) {
    const [key, index] = result.error.issues[0]?.path ?? [];
    const line =
      lineOf[`${String(key)}.${String(index)}`] ?? lineOf[String(key)] ?? 1;
    fail(line, z.prettifyError(result.error));
  }
  const { version, region, sources, verified_at, order } = result.data;
  return {
    meta: { version, region, sources, verifiedAt: verified_at, order },
    bodyStart: end + 1,
  };
}

function parseBody(lines: string[], start: number) {
  let title: string | undefined;
  const intro: TextPart[][] = [];
  const steps: Step[] = [];
  let previousWasText = false;

  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!;
    const number = i + 1;
    const wasText = previousWasText;
    previousWasText = false;
    if (line.trim() === "") continue;

    if (/^\s/.test(line)) {
      fail(number, "Start every line at the left edge (no nested lists)");
    }
    if (line.startsWith("# ")) {
      if (title !== undefined) fail(number, "Only one # title per handbook");
      title = plainText(line.slice(2), number);
      continue;
    }
    if (title === undefined) fail(number, "Begin with a # title");

    if (line.startsWith("## ")) {
      const stepTitle = plainText(line.slice(3), number);
      if (/^(\d|步驟)/.test(stepTitle)) {
        fail(number, "Steps are numbered for you: leave the number out");
      }
      const last = steps.at(-1);
      if (last && last.actions.length === 0) {
        fail(number, "The step before this one has no actions");
      }
      steps.push({ title: stepTitle, actions: [] });
      continue;
    }
    if (line.startsWith("- ")) {
      const step = steps.at(-1);
      if (!step) fail(number, "An action must be under a ## step");
      step.actions.push(parseAction(line.slice(2), number));
      continue;
    }
    if (/^(#|>|\||<|```|[*+] |\d+[.)] )/.test(line)) {
      fail(number, "This Markdown is not supported in handbooks");
    }
    if (steps.length > 0) {
      fail(number, 'Inside a step, every line is a "- " action');
    }
    if (wasText) {
      fail(
        number,
        "Write each paragraph on one line, with blank lines between",
      );
    }
    intro.push(parseInline(line, number));
    previousWasText = true;
  }

  if (title === undefined) fail(lines.length, "There is no # title");
  if (steps.length === 0) fail(lines.length, "There are no ## steps");
  if (steps.at(-1)!.actions.length === 0) {
    fail(lines.length, "The last step has no actions");
  }
  return { title, intro, steps };
}

/** One action is one sentence: it ends the line, and only there. */
function parseAction(source: string, line: number): Action {
  const parts = parseInline(source, line);
  const sentence = parts.map(({ text }) => text).join("");
  if (!/[。！]$/.test(sentence)) {
    fail(line, "End the action with 。 or ！");
  }
  if (/[。！？]/.test(sentence.slice(0, -1))) {
    fail(line, "One sentence per action: split it into two");
  }
  return { parts, key: parts.some(({ strong }) => strong) };
}

function plainText(source: string, line: number): string {
  const parts = parseInline(source, line);
  if (parts.some(({ strong }) => strong)) {
    fail(line, "Titles cannot be bold");
  }
  return parts.map(({ text }) => text).join("");
}

/** Plain text with **bold**; links, code, HTML and the like are refused. */
function parseInline(source: string, line: number): TextPart[] {
  if (/[`<_]|\]\(|(^|[^*])\*($|[^*])/.test(source)) {
    fail(line, "Only **bold** is supported inside text");
  }
  const pieces = source.trim().split("**");
  if (pieces.length % 2 === 0) fail(line, "A ** is not closed");
  return pieces.flatMap((text, index) => {
    const strong = index % 2 === 1;
    if (strong && text.trim() === "") fail(line, "Empty **bold**");
    return text === "" ? [] : [{ text, strong }];
  });
}
