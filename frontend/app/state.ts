import { create } from "zustand";
import { z } from "zod";
export type Fields = Record<string, string | boolean | number | null>;
export type Part = {
  id: string;
  kind: string;
  label: string;
  position: { x: number; y: number };
  instances: number;
  rps: number;
  online: boolean;
} & Record<string, unknown>;
export type Wire = Fields & {
  id: string;
  source: string;
  target: string;
  mode: string;
};
export type Graph = {
  name: string;
  version: number;
  nodes: Part[];
  edges: Wire[];
  load: Fields;
};
export type Template = { goal: string; difficulty: string; graph: Graph };
export const blank = (): Graph => ({
  name: "Untitled design",
  nodes: [],
  edges: [],
  version: 1,
  load: { ...useDesign.getState().graph?.load, target: null, failure: "none" },
});
export async function api(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
  progress?: (s: string) => void,
) {
  const res = await fetch("/api/v1" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Design": "1",
      "X-Request-ID": crypto.randomUUID(),
      ...(method === "POST" ? { "Idempotency-Key": crypto.randomUUID() } : {}),
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))).detail;
    throw Error(
      typeof detail === "string"
        ? detail
        : detail?.[0]?.msg || "Request failed · " + res.status,
    );
  }
  if (progress && res.body) {
    const stream = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await stream.read();
      if (done) throw Error("Review interrupted");
      buffer += value;
      const lines = buffer.split("\n\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line.slice(5));
        if (event.error) throw Error(event.error);
        if (event.result) return event.result;
        progress(event.stage);
      }
    }
  }
  return res.json();
}
export async function read(file: File) {
  if (file.size > 100000) throw Error("Use a JSON file under 100 KB");
  return api(
    "/import",
    z
      .object({
        name: z.string().min(1),
        nodes: z
          .array(z.object({ id: z.string(), kind: z.string() }).passthrough())
          .max(50),
        edges: z.array(z.unknown()).max(100),
      })
      .passthrough()
      .parse(JSON.parse(await file.text())),
  );
}
type Store = {
  graph?: Graph;
  id: string;
  groups: Record<string, string>;
  past: Graph[];
  future: Graph[];
  open: (graph: Graph, id?: string) => void;
  edit: (change: Partial<Graph>, record?: boolean) => void;
  travel: (undo: boolean) => void;
};
export const useDesign = create<Store>((set) => ({
  groups: {},
  past: [],
  future: [],
  id: "",
  open: (graph, id = "") => set({ graph, id, past: [], future: [] }),
  edit: (change, record = true) =>
    set((s) => ({
      graph: { ...s.graph!, ...change },
      ...(record ? { past: [...s.past.slice(-59), s.graph!], future: [] } : {}),
    })),
  travel: (undo) =>
    set((s) => {
      const src = undo ? s.past : s.future;
      if (!src.length) return {};
      return {
        graph: src.at(-1),
        past: undo ? src.slice(0, -1) : [...s.past, s.graph!],
        future: undo ? [...s.future, s.graph!] : src.slice(0, -1),
      };
    }),
}));
