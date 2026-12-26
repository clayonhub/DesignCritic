import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Background,
  Handle,
  Position,
  Controls,
  MiniMap,
  MarkerType,
  NodeProps,
  Node,
} from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  Search,
  Plus,
  Save,
  Download,
  Upload,
  ImageDown,
  Share2,
  Undo2,
  Redo2,
  Workflow,
  PanelLeft,
  PanelRight,
  Play,
  ScanText,
  ShieldCheck,
  Copy,
  Trash2,
  ChevronDown,
  GripVertical,
  Settings2,
  ChartNoAxesCombined,
  Lightbulb,
} from "lucide-react";
import {
  api,
  Graph,
  Fields,
  Part,
  Template,
  read,
  useDesign,
  blank,
} from "./state";
import { Glyph } from "./shell";
import { Results, Report, Interview, Timeline } from "./reports";
const uid = () => crypto.randomUUID();
type Payload = { part: Part; status: string; usage?: number };
function Block({
  data: { part: n, status, usage },
  selected,
}: NodeProps<Node<Payload>>) {
  return (
    <div className={"block " + status + (selected ? " chosen" : "")}>
      <Handle type="target" position={Position.Left} />
      <div className="row">
        <Glyph kind={n.kind} />
        <strong title={n.label}>{n.label}</strong>
        <i
          className="dot"
          role="img"
          aria-label={
            status === "failed"
              ? "Failed"
              : status === "hot"
                ? "Degraded or saturated"
                : "Healthy"
          }
        />
      </div>
      <div className="row meta">
        <span>
          {n.instances} × {n.rps.toLocaleString("en-US")} rps
        </span>
        <b>{usage === undefined ? "" : Math.round(usage * 100) + "%"}</b>
      </div>
      {usage !== undefined && (
        <div className="meter">
          <div style={{ width: Math.min(100, usage * 100) + "%" }} />
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const types = { part: Block };
const choices: Record<string, string[]> = {
  protocol: ["HTTP", "HTTPS", "gRPC", "Database", "Pub/sub", "Messaging"],
  mode: ["route", "fanout", "async", "fallback"],
  failure: [
    "none",
    "outage",
    "replica",
    "capacity",
    "domain",
    "latency",
    "spike",
    "overload",
  ],
};
const labels: Record<string, string> = {
  rps: "RPS",
  latency: "Service (ms)",
  delay: "Delay (ms)",
  timeout: "Timeout (ms)",
  slo: "Latency SLO (ms)",
  read: "Read fraction",
  hit: "Hit fraction",
  ha: "High availability",
  payloadKB: "Payload (KB)",
  seconds: "Duration (s)",
  start: "Starts at (s)",
  duration: "Fault length (s)",
  multiZone: "Multiple zones",
  queue: "Queue limit",
  percent: "Route %",
  reads: "Reads / s",
  writes: "Writes / s",
  pool: "Pool size",
};
function Form({
  value,
  keys,
  change,
  nodes,
}: {
  value: Fields;
  keys: string[];
  change: (v: Fields) => void;
  nodes?: Part[];
}) {
  return (
    <>
      {keys.map((k) => {
        const v = value[k];
        const opts =
          k === "target"
            ? nodes?.map((n) => n.id)
            : k === "mode" && nodes
              ? ["Estimate", "SimPy"]
              : choices[k];
        return (
          <label key={k}>
            {labels[k] || k[0].toUpperCase() + k.slice(1)}
            {opts ? (
              <select
                value={String(v ?? "")}
                onChange={(e) => change({ [k]: e.target.value || null })}
              >
                {k === "target" && <option value="">Select…</option>}
                {opts.map((o) => (
                  <option key={o} value={o}>
                    {nodes?.find((n) => n.id === o)?.label || o}
                  </option>
                ))}
              </select>
            ) : typeof v === "boolean" ? (
              <input
                type="checkbox"
                checked={v}
                onChange={() => change({ [k]: !v })}
              />
            ) : (
              <input
                step="any"
                type={typeof v === "number" ? "number" : "text"}
                value={String(v ?? "")}
                onChange={(e) =>
                  change({
                    [k]:
                      typeof v === "number"
                        ? Number(e.target.value)
                        : e.target.value,
                  })
                }
              />
            )}
          </label>
        );
      })}
    </>
  );
}
type Props = { catalog: Part[]; templates: Template[]; page: string; liveAI: boolean };
export default function Editor(p: Props) {
  return (
    <ReactFlowProvider>
      <Studio {...p} />
    </ReactFlowProvider>
  );
}
function Studio({ catalog, templates, page, liveAI }: Props) {
  useEffect(() => {
    if (innerWidth <= 950) {
      L(false);
      R(false);
    }
  }, []);
  const { graph, id, groups, open, edit, travel, past, future } = useDesign(),
    g = graph!,
    { nodes, edges, load } = g;
  const flow = useReactFlow(),
    file = useRef<HTMLInputElement>(null);
  const [selection, select] = useState<string[]>([]),
    [tab, show] = useState("Properties"),
    [query, search] = useState(""),
    [busy, setBusy] = useState(""),
    [msg, tell] = useState(""),
    [left, L] = useState(true),
    [right, R] = useState(true),
    [bottom, B] = useState(true),
    [result, set] = useState<Report>(),
    [previous, compare] = useState<Report>(),
    [question, ask] = useState("");
  const readonly = page === "Shared",
    part = nodes.find((n) => selection.includes(n.id)),
    wire = edges.find((e) => selection.includes(e.id)),
    group = groups[part?.kind || ""];
  const focus = (t: string) => {
    show(t);
    if (innerWidth <= 950) L(false);
    R(true);
  };
  function fit() {
    setTimeout(() => flow.fitView({ padding: 0.12, maxZoom: 1.15 }), 90);
  }
  function replace(graph: Graph) {
    open(graph);
    select([]);
    set(undefined);
    compare(undefined);
    fit();
  }
  function add(n: Part, position?: Part["position"]) {
    const item = {
      ...n,
      id: uid(),
      position:
        position ||
        flow.screenToFlowPosition({
          x: innerWidth / 2 + Math.random() * 60,
          y: innerHeight * 0.36,
        }),
    };
    edit({ nodes: [...nodes, item] });
    select([item.id]);
    focus("Properties");
  }
  function remove() {
    if (readonly) return;
    edit({
      nodes: nodes.filter((n) => !selection.includes(n.id)),
      edges: edges.filter(
        (e) => ![e.id, e.source, e.target].some((i) => selection.includes(i)),
      ),
      load: selection.includes(String(load.target))
        ? { ...load, target: null, failure: "none" }
        : load,
    });
    select([]);
  }
  function copy() {
    if (part) add(part, { x: part.position.x + 24, y: part.position.y + 100 });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        readonly ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "Delete" || e.key === "Backspace") remove();
      if ((e.ctrlKey || e.metaKey) && ["z", "y", "d", "s"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "s") run("save");
        else if (e.key === "d") copy();
        else travel(e.key === "z" && !e.shiftKey);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function run(action: string, f?: File) {
    tell("");
    setBusy(action);
    try {
      if (action === "import" && f) {
        replace(await read(f));
        return;
      }
      if (action === "json" || action === "png") {
        const a = document.createElement("a");
        a.download = g.name + "." + action;
        a.href =
          action === "png"
            ? await toPng(document.querySelector(".react-flow")! as HTMLElement)
            : "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(g, null, 2));
        a.click();
        return;
      }
      if (action === "save") {
        const data = await api(
          "/architectures" + (id ? "/" + id : ""),
          g,
          id ? "PATCH" : "POST",
        );
        useDesign.setState({ id: data.id });
        tell("Saved · version " + data.version);
        return;
      }
      if (action === "share") {
        const { token } = await api("/share", g);
        const url = location.origin + "/#share/" + token;
        tell(url);
        await navigator.clipboard?.writeText(url);
        return;
      }
      const data: Report = await api(
        "/" + action,
        { graph: g, question: action === "review" ? question : "" },
        "POST",
        action === "review" ? setBusy : undefined,
      );
      if (result?.metrics && action === "simulate") compare(result);
      set({ ...data, snapshot: g });
      focus(
        (
          {
            review: "Review",
            simulate: "Results",
            validate: "Validation",
          } as Record<string, string>
        )[action],
      );
      B(true);
      if (data.metrics && !result?.metrics) fit();
    } catch (e) {
      tell((e as Error).message.slice(0, 240));
    } finally {
      setBusy("");
    }
  }
  const tools: [string, typeof Plus, () => void, boolean?][] = [
    ["New design", Plus, () => replace(blank())],
    ["Save", Save, () => run("save")],
    ["Import JSON", Upload, () => file.current?.click()],
    ["Export JSON", Download, () => run("json")],
    ["Export PNG", ImageDown, () => run("png")],
    ["Share", Share2, () => run("share")],
  ];
  const fresh = result?.snapshot === g;
  const update = (patch: Fields) => edit({ load: { ...load, ...patch } });
  return (
    <div className="studio">
      <div className="bar">
        <input
          aria-label="Architecture name"
          disabled={readonly}
          value={g.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
        <input
          hidden
          type="file"
          accept=".json"
          ref={file}
          onChange={(e) => {
            if (e.target.files?.[0]) run("import", e.target.files[0]);
            e.target.value = "";
          }}
        />
        {readonly ? (
          <button
            onClick={() => {
              replace(g);
              location.hash = "Playground";
            }}
          >
            Copy to playground
          </button>
        ) : (
          <>
            {tools.map(([name, I, fn]) => (
              <button disabled={!!busy} key={name} title={name} onClick={fn}>
                <I />
              </button>
            ))}
            <span className="spacer" />
            <button disabled={!!busy} onClick={() => run("validate")}>
              <ShieldCheck />
              Validate
            </button>
            <button
              className="review-action"
              disabled={!!busy}
              onClick={() => run("review")}
            >
              <ScanText />
              {liveAI ? "AI Review" : "Free review"}
            </button>
            <button
              disabled={!!busy}
              className="primary"
              onClick={() => run("simulate")}
            >
              <Play />
              Simulate
            </button>
          </>
        )}
      </div>
      {(msg || busy) && (
        <button role="status" className="toast" onClick={() => tell("")}>
          {busy ? busy + "…" : msg + "  ×"}
        </button>
      )}
      <div className="workspace">
        {!readonly && (
          <aside hidden={!left} aria-label="Component library">
            {page === "Interview" && <Interview graph={g} update={update} />}
            <>
              <h2>Components</h2>
              <div className="search">
                <Search />
                <input
                  aria-label="Search library"
                  placeholder="Search library"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <select
                aria-label="Templates"
                value=""
                onChange={(e) => replace(templates[+e.target.value].graph)}
              >
                <option value="" disabled>
                  Load template…
                </option>
                {templates.map((t, i) => (
                  <option key={i} value={i}>
                    {t.graph.name}
                  </option>
                ))}
              </select>
              {Array.from(new Set(Object.values(groups))).map((cat) => {
                const items = catalog.filter(
                  (n) =>
                    groups[n.kind] === cat &&
                    n.kind.toLowerCase().includes(query.toLowerCase()),
                );
                return items.length ? (
                  <details open key={cat}>
                    <summary>
                      {cat}
                      <ChevronDown />
                    </summary>
                    {items.map((n) => (
                      <button
                        key={n.kind}
                        className="library"
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("part", n.kind)
                        }
                        onClick={() => add(n)}
                      >
                        <Glyph kind={n.kind} />
                        {n.kind}
                        <GripVertical />
                      </button>
                    ))}
                  </details>
                ) : null;
              })}
            </>
          </aside>
        )}
        <div className="middle">
          <div
            className="canvas"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const item = catalog.find(
                (n) => n.kind === e.dataTransfer.getData("part"),
              );
              if (item && !readonly)
                add(
                  item,
                  flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
                );
            }}
          >
            <div className="canvas-info">
              <span>{nodes.length} components</span> · {edges.length}{" "}
              connections
            </div>
            <div className="floating">
              <button
                title="Library"
                aria-expanded={left}
                onClick={() => {
                  if (innerWidth <= 950) R(false);
                  L(!left);
                }}
              >
                <PanelLeft />
              </button>
              {!readonly && (
                <>
                  <button
                    title="Undo"
                    disabled={!past.length}
                    onClick={() => travel(true)}
                  >
                    <Undo2 />
                  </button>
                  <button
                    title="Redo"
                    disabled={!future.length}
                    onClick={() => travel(false)}
                  >
                    <Redo2 />
                  </button>
                  <button
                    title="Auto layout"
                    onClick={() => {
                      edit({
                        nodes: nodes.map((n, i) => ({
                          ...n,
                          position: {
                            x: (i % 3) * 260,
                            y: Math.floor(i / 3) * 155,
                          },
                        })),
                      });
                      fit();
                    }}
                  >
                    <Workflow />
                  </button>
                </>
              )}
              <button
                title="Inspector"
                aria-expanded={right}
                onClick={() => {
                  if (innerWidth <= 950) L(false);
                  R(!right);
                }}
              >
                <PanelRight />
              </button>
            </div>
            <ReactFlow
              nodeTypes={types}
              nodes={nodes.map((n) => {
                const usage = fresh ? result?.usage?.[n.id] : undefined;
                return {
                  id: n.id,
                  type: "part",
                  // Match the CSS block until React Flow measures the DOM. The
                  // minimap reads these dimensions directly from the view node.
                  initialWidth: 192,
                  initialHeight: usage === undefined ? 80 : 91,
                  position: n.position,
                  selected: selection.includes(n.id),
                  data: {
                    part: n,
                    usage,
                    status:
                      !n.online || (fresh && result?.failed?.includes(n.id))
                        ? "failed"
                        : (fresh && result?.degraded?.includes(n.id)) ||
                            (usage && usage >= 1)
                          ? "hot"
                          : "",
                  },
                };
              })}
              edges={edges.map((e) => ({
                ...e,
                selected: selection.includes(e.id),
                animated: fresh && !!result?.metrics,
                style: {
                  stroke: selection.includes(e.id)
                    ? "var(--accent)"
                    : fresh && result?.failed?.includes(e.target)
                      ? "var(--bad)"
                      : "var(--edge)",
                  strokeWidth: 2,
                },
                label:
                  e.mode === "route"
                    ? Number(e.percent) < 100
                      ? e.percent + "%"
                      : e.protocol
                    : e.mode,
                markerEnd: {
                  type: MarkerType.ArrowClosed,
                  color: "var(--edge)",
                },
              }))}
              fitView
              fitViewOptions={{ maxZoom: 1.15, padding: 0.12 }}
              snapToGrid
              snapGrid={[10, 10]}
              minZoom={0.08}
              deleteKeyCode={null}
              nodesDraggable={!readonly}
              nodesConnectable={!readonly}
              onNodeDragStart={() => edit({})}
              onNodesChange={(changes) => {
                const positions = new Map(
                  changes.flatMap((c) =>
                    c.type === "position" && c.position
                      ? [[c.id, c.position] as const]
                      : [],
                  ),
                );
                if (positions.size && !readonly)
                  edit(
                    {
                      nodes: nodes.map((n) =>
                        positions.has(n.id)
                          ? { ...n, position: positions.get(n.id)! }
                          : n,
                      ),
                    },
                    false,
                  );
                const sel = changes.filter((c) => c.type === "select");
                if (sel.length)
                  select((ids) =>
                    Array.from(
                      new Set([
                        ...ids.filter((id) => !sel.some((c) => c.id === id)),
                        ...sel.filter((c) => c.selected).map((c) => c.id),
                      ]),
                    ),
                  );
              }}
              onNodeClick={(e, n) => {
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) select([n.id]);
                focus("Properties");
              }}
              onPaneClick={() => {
                select([]);
                focus("Properties");
              }}
              onEdgeClick={(_, e) => {
                select([e.id]);
                focus("Properties");
              }}
              onConnect={({ source, target }) => {
                if (
                  !readonly &&
                  !edges.some((e) => e.source === source && e.target === target)
                )
                  edit({
                    edges: [
                      ...edges,
                      {
                        source,
                        target,
                        id: uid(),
                        mode: "route",
                        percent: 100,
                        delay: 2,
                        timeout: 1000,
                        retries: 0,
                        protocol: "HTTPS",
                      },
                    ],
                  });
              }}
            >
              <Background gap={19} size={1.2} color="var(--grid)" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor="var(--edge)"
                style={{ width: 124, height: 76 }}
              />
            </ReactFlow>
            {!nodes.length && (
              <p className="empty">
                Drag a component here or choose a template
              </p>
            )}
          </div>
          {result?.metrics && (
            <>
              <button
                className="strip"
                aria-expanded={bottom}
                onClick={() => B(!bottom)}
              >
                <ActivityIcon />
                Simulation timeline · {result.metrics.mode}{" "}
                {fresh ? "" : "· Previous run"}
                <ChevronDown />
              </button>
              {bottom && <Timeline result={result} />}
            </>
          )}
        </div>
        {right && (
          <aside className="right" aria-label="Inspector">
            <div className="tabs">
              {[
                "Properties",
                "Validation",
                "Review",
                "Results",
                "Recommendations",
              ].map((name, i) => {
                const Icon = [
                  Settings2,
                  ShieldCheck,
                  ScanText,
                  ChartNoAxesCombined,
                  Lightbulb,
                ][i];
                return (
                  <button
                    key={name}
                    title={name}
                    aria-pressed={tab === name}
                    className={tab === name ? "active" : ""}
                    onClick={() => show(name)}
                  >
                    <Icon />
                  </button>
                );
              })}
            </div>
            {tab === "Properties" ? (
              <fieldset disabled={readonly}>
                {part ? (
                  <>
                    <h2>{part.kind}</h2>
                    <small>{part.id}</small>
                    <Form
                      value={part as unknown as Fields}
                      keys={[
                        "label",
                        "instances",
                        "rps",
                        "latency",
                        "online",
                        "domain",
                        "multiZone",
                        ...(["Caching"].includes(group) || part.kind === "CDN"
                          ? ["hit"]
                          : group === "Databases"
                            ? ["reads", "writes", "pool", "failover"]
                            : group === "Messaging"
                              ? ["queue", "consumers"]
                              : []),
                      ]}
                      change={(v) =>
                        edit({
                          nodes: nodes.map((n) =>
                            n === part ? { ...n, ...v } : n,
                          ),
                        })
                      }
                    />
                    <button onClick={copy}>
                      <Copy />
                      Duplicate
                    </button>
                  </>
                ) : wire ? (
                  <>
                    <h2>Connection</h2>
                    <Form
                      value={wire}
                      keys={[
                        "protocol",
                        "mode",
                        "percent",
                        "delay",
                        "timeout",
                        "retries",
                      ]}
                      change={(v) =>
                        edit({
                          edges: edges.map((e) =>
                            e === wire ? { ...e, ...v } : e,
                          ),
                        })
                      }
                    />
                  </>
                ) : (
                  <>
                    <h2>Workload</h2>
                    <select
                      aria-label="Traffic preset"
                      value=""
                      onChange={(e) => update({ rps: +e.target.value })}
                    >
                      <option value="" disabled>
                        Traffic presets
                      </option>
                      {[
                        "Low traffic",
                        "Startup",
                        "Medium scale",
                        "High traffic",
                        "Flash sale",
                      ].map((p, i) => (
                        <option key={p} value={[20, 250, 1000, 8000, 3000][i]}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <Form
                      nodes={nodes}
                      value={load}
                      keys={[
                        "mode",
                        "rps",
                        "seconds",
                        "read",
                        "slo",
                        "ha",
                        "protected",
                      ]}
                      change={update}
                    />
                    <details>
                      <summary>
                        Advanced
                        <ChevronDown />
                      </summary>
                      <Form
                        value={load}
                        keys={["concurrency", "payloadKB", "seed"]}
                        change={update}
                      />
                    </details>
                    <h2>Failure injection</h2>
                    <Form
                      value={load}
                      nodes={nodes}
                      keys={[
                        "failure",
                        ...(load.failure === "none"
                          ? []
                          : ["target", "start", "duration", "reduction"]),
                      ]}
                      change={update}
                    />
                  </>
                )}
                {(part || wire) && (
                  <button className="danger" onClick={remove}>
                    <Trash2 />
                    Delete
                  </button>
                )}
                <p>
                  Illustrative parameters. Select the canvas to configure
                  traffic and failures.
                </p>
              </fieldset>
            ) : (
              <>
                <h2>{tab}</h2>
                {tab === "Review" && !readonly && (
                  <>
                    {!liveAI && (
                      <div className="review-plan">
                        <strong>AI reviews · Coming soon</strong>
                        <p>Live AI will be a paid feature. Free reviews use architecture rules and engineering notes.</p>
                      </div>
                    )}
                    <label className="folio" htmlFor="review-question">
                      Architecture question
                    </label>
                    <textarea
                      id="review-question"
                      aria-label="Ask about this architecture"
                      placeholder="Ask about this architecture"
                      value={question}
                      onChange={(e) => ask(e.target.value)}
                    />
                    <button disabled={!!busy} onClick={() => run("review")}>
                      Request review
                    </button>
                  </>
                )}
                {result ? (
                  <Results
                    {...{ tab, result, previous, fresh, focus }}
                    apply={async () => {
                      try {
                        const next = await api("/apply", {
                          graph: g,
                          patch: result.patch,
                        });
                        edit(next);
                        compare(result);
                        tell("Change applied · Simulate to compare");
                      } catch (e) {
                        tell((e as Error).message);
                      }
                    }}
                  />
                ) : (
                  <p>
                    Run validation, a simulation or a review to see evidence.
                  </p>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
function ActivityIcon() {
  return <ChartNoAxesCombined />;
}
