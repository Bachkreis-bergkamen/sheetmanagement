import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenScore } from "#lib/music/score-reader.ts";
import {
  drawMarksOn,
  pageRule,
  printScore,
  TOUCHES,
  type Pen,
} from "./print.ts";

/** A pen that writes down what it's asked to draw. */
function recorder() {
  const calls: string[] = [];
  const pen = {
    lineWidth: 0,
    lineCap: "butt",
    lineJoin: "miter",
    strokeStyle: "",
    beginPath: () => calls.push("begin"),
    moveTo: (x: number, y: number) => calls.push(`M${x} ${y}`),
    lineTo: (x: number, y: number) => calls.push(`L${x} ${y}`),
    stroke: () => calls.push(`stroke ${pen.strokeStyle}`),
  };
  return { pen: pen as unknown as Pen, calls };
}

describe("drawMarksOn", () => {
  it("draws a stroke where the viewer shows it, in its colour", () => {
    const { pen, calls } = recorder();
    drawMarksOn(
      pen,
      [{ color: "red", points: [0, 0, 0.5, 0.25, 1, 1] }],
      1000,
      2000,
    );
    expect(calls).toEqual([
      "begin",
      "M0 0",
      "L500 500",
      "L1000 2000",
      "stroke #d0342c",
    ]);
    // As thick as in the viewer: 0.32 % of the page's width.
    expect(pen.lineWidth).toBeCloseTo(3.2);
    expect(pen.lineCap).toBe("round");
  });

  it("draws a single point as a dot", () => {
    const { pen, calls } = recorder();
    drawMarksOn(pen, [{ color: "blue", points: [0.5, 0.5] }], 100, 100);
    expect(calls).toEqual(["begin", "M50 50", "L50.01 50", "stroke #1f5fd1"]);
  });

  it("draws a symbol as its lines", () => {
    const { pen, calls } = recorder();
    drawMarksOn(
      pen,
      [{ color: "graphite", points: [0.5, 0.5], symbol: "downbow" }],
      1000,
      1400,
    );
    expect(calls.filter((call) => call === "begin").length).toBeGreaterThan(0);
    expect(calls.at(-1)).toBe("stroke #4a4a4a");
  });

  it("leaves a page without marks alone", () => {
    const { pen, calls } = recorder();
    drawMarksOn(pen, undefined, 100, 100);
    drawMarksOn(pen, [], 100, 100);
    expect(calls).toEqual([]);
  });
});

describe("pageRule", () => {
  it("makes each sheet the part's own size, without margins", () => {
    expect(pageRule(595.276, 841.89)).toBe(
      "@page { size: 595.3pt 841.9pt; margin: 0 }",
    );
  });
});

/** Just enough of a page for printScore: elements that can be added, found and taken off again. */
class Element {
  children: Element[] = [];
  parent: Element | null = null;
  className = "";
  attributes: Record<string, string> = {};
  src = "";
  alt = "";
  textContent = "";
  width = 0;
  height = 0;
  constructor(readonly tag: string) {}
  append(...children: Element[]) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  all(): Element[] {
    return this.children.flatMap((child) => [child, ...child.all()]);
  }
  querySelectorAll(selector: string) {
    return selector === "img"
      ? this.all().filter((element) => element.tag === "img")
      : [];
  }
  getContext() {
    return null;
  }
  toBlob(done: (blob: Blob) => void) {
    done(new Blob(["page"]));
  }
  decode() {
    return Promise.resolve();
  }
}

describe("printScore", () => {
  const head = new Element("head");
  const body = new Element("body");
  const classes = new Set<string>();
  /** The window's listeners, by type and capture as a browser matches them; Node's own EventTarget differs between versions. */
  const listeners = new Map<string, Set<() => void>>();
  const keyOf = (type: string, capture: unknown) =>
    `${type} ${capture === true || (typeof capture === "object" && !!capture && "capture" in capture && capture.capture === true)}`;
  const events = {
    add: (type: string, listener: () => void, capture?: unknown) => {
      const key = keyOf(type, capture);
      listeners.set(key, (listeners.get(key) ?? new Set()).add(listener));
    },
    remove: (type: string, listener: () => void, capture?: unknown) =>
      listeners.get(keyOf(type, capture))?.delete(listener),
    /** Calls each listener once, as the page would for one event, also those taken off meanwhile. */
    dispatchEvent: (event: Event) => {
      for (const key of [`${event.type} true`, `${event.type} false`])
        for (const listener of [...(listeners.get(key) ?? [])]) listener();
    },
  };
  const print = vi.fn();
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  const score = {
    doc: {
      numPages: 2,
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({
          width: 600 * scale,
          height: 800 * scale,
        }),
        render: () => ({ promise: Promise.resolve() }),
      }),
    },
  } as unknown as OpenScore;
  const sheets = () =>
    body.children.filter((element) => element.className === "print-sheets");

  beforeEach(() => {
    head.children = [];
    body.children = [];
    classes.clear();
    listeners.clear();
    print.mockClear();
    revoke.mockClear();
    vi.stubGlobal("window", { print });
    vi.stubGlobal("addEventListener", events.add);
    vi.stubGlobal("removeEventListener", events.remove);
    vi.stubGlobal("document", {
      head,
      body,
      documentElement: {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
        },
      },
      createElement: (tag: string) => new Element(tag),
      querySelectorAll: () =>
        [...head.all(), ...body.all()].filter(
          (element) =>
            element.className === "print-sheets" ||
            "data-print-sheets" in element.attributes,
        ),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the pages after print() comes back, as phones draw their preview later, and takes them off at the next tap", async () => {
    await printScore(score, {});
    expect(print).toHaveBeenCalledOnce();
    expect(sheets()[0]?.children).toHaveLength(2);
    expect(classes.has("printing-score")).toBe(true);
    events.dispatchEvent(new Event("afterprint"));
    expect(sheets()).toHaveLength(1);
    events.dispatchEvent(new Event("pointerdown"));
    expect(sheets()).toHaveLength(0);
    expect(head.children).toHaveLength(0);
    expect(classes.has("printing-score")).toBe(false);
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it.each(TOUCHES)(
    "takes the pages off on %s, and listens no longer after that",
    async (touch) => {
      await printScore(score, {});
      events.dispatchEvent(new Event(touch));
      expect(sheets()).toHaveLength(0);
      await printScore(score, {});
      await printScore(score, {});
      expect(sheets()).toHaveLength(1);
      events.dispatchEvent(new Event(touch));
      expect(sheets()).toHaveLength(0);
      // A listener left behind would take this stand-in off too.
      body.append(
        Object.assign(new Element("div"), { className: "print-sheets" }),
      );
      events.dispatchEvent(new Event(touch));
      expect(sheets()).toHaveLength(1);
    },
  );
});
