import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { Table } from "./table";
import { Graph, Fields, api, blank } from "./state";
type Metrics = Record<string, string | number | null>;
type Issue = {
  rule_id: string;
  title: string;
  severity: string;
  recommendation: string;
  evidence: object;
  affected_nodes: string[];
};
export type Report = {
  snapshot: Graph;
  metrics: Metrics;
  issues: Issue[];
  usage: Record<string, number>;
  failed: string[];
  degraded: string[];
  timeline: Record<string, number>[];
  mode: string;
  summary: string;
  patch: { target: string; values: Fields };
  comparison: {
    after: Metrics;
    verdict: string;
    newRisks: string[];
    extraSeedDeltas: number[];
  };
  sources: { title: string; id: string; body: string }[];
  tools: object[];
  scenario: Metrics;
  choice: { citation?: string };
};
function Json({ data }: { data: unknown }) {
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
function MetricsTable({ a, b }: { a: Metrics; b?: Metrics }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Metric</th>
          <th>{b ? "Before" : "Value"}</th>
          {b && <th>After</th>}
        </tr>
      </thead>
      <tbody>
        {Object.entries(a).map(([k, v]) => (
          <tr key={k}>
            <td title={k}>
              {k
                .replace(/([a-z])([A-Z])/g, "$1 $2")
                .replace(/^./, (c) => c.toUpperCase())
                .replace(/Ms$/, "(ms)")
                .replace(/Rps$/, "(RPS)")
                .replace(/ Percent$/, " (%)")}
            </td>
            <td>{v ?? "—"}</td>
            {b && <td>{b[k] ?? "—"}</td>}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
export function Timeline({ result: r }: { result: Report }) {
  const [metric, choose] = useState("success");
  return (
    <div className="chart">
      <div className="row">
        {["success", "errors", "latency", "queue"].map((k, i) => (
          <button
            key={k}
            className={metric === k ? "active" : ""}
            aria-pressed={metric === k}
            onClick={() => choose(k)}
          >
            {
              ["Throughput / s", "Failures / s", "Latency · ms", "Queue depth"][
                i
              ]
            }
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={135}>
        <LineChart data={r.timeline}>
          <CartesianGrid vertical={false} stroke="var(--soft)" />
          <XAxis
            dataKey="second"
            unit="s"
            fontSize={11}
            stroke="var(--muted)"
          />
          <YAxis width={50} fontSize={11} stroke="var(--muted)" />
          <Tooltip
            contentStyle={{
              background: "var(--bg)",
              border: "var(--rule)",
              borderRadius: 0,
            }}
          />
          <Line
            type="stepAfter"
            dataKey={metric}
            strokeWidth={2.5}
            stroke={metric === "errors" ? "var(--bad)" : "var(--accent)"}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Results({
  tab,
  result: r,
  previous,
  fresh,
  apply,
  focus,
}: {
  tab: string;
  result: Report;
  previous?: Report;
  fresh: boolean;
  apply: () => void;
  focus: (t: string) => void;
}) {
  const node = r.snapshot.nodes.find((n) => n.id === r.patch?.target);
  return (
    <>
      {!fresh && <p>Previous design snapshot</p>}
      {tab === "Results" ? (
        r.metrics ? (
          <>
            <MetricsTable
              a={previous?.metrics || r.metrics}
              b={previous ? r.metrics : undefined}
            />
            <h2>Peak demand / capacity</h2>
            {Object.entries(r.usage).map(([id, u]) => (
              <p className="reading" key={id}>
                {r.snapshot.nodes.find((n) => n.id === id)?.label} ·{" "}
                {(100 * u).toFixed(1)}%
              </p>
            ))}
            <details>
              <summary>Simulation log</summary>
              {r.timeline.map((t) => (
                <p className="reading" key={t.second}>
                  {t.second}s · {t.fault ? "Fault active" : "Normal"} ·{" "}
                  {t.success} completed · {t.errors} failed
                </p>
              ))}
            </details>
          </>
        ) : (
          <p>Run a simulation.</p>
        )
      ) : tab === "Validation" ? (
        r.issues?.length ? (
          r.issues.map((f, i) => (
            <article key={i} data-severity={f.severity}>
              <small>
                {f.severity} · {f.rule_id} · {f.affected_nodes.join(", ")}
              </small>
              <h3>{f.title}</h3>
              <p>{f.recommendation}</p>
              <Json data={f.evidence} />
            </article>
          ))
        ) : (
          <p>
            {r.issues
              ? "No findings for this configuration."
              : "Run validation."}
          </p>
        )
      ) : tab === "Review" && r.summary ? (
        <>
          <strong className="report-mode">{r.mode}</strong>
          <p>{r.summary}</p>
          <button className="primary" onClick={() => focus("Recommendations")}>
            Preview recommendation
          </button>
          <button onClick={() => focus("Validation")}>
            {r.issues.length} findings
          </button>
          {Object.keys(r.scenario).length > 0 && (
            <details>
              <summary>Scenario result</summary>
              <MetricsTable a={r.scenario} />
            </details>
          )}
          <h2>Engineering notes</h2>
          {r.sources.length ? (
            r.sources.map((d) => (
              <details key={d.id}>
                <summary>
                  {d.id === r.choice.citation ? "★ " : ""}
                  {d.title} · {d.id}
                </summary>
                <p>{d.body}</p>
              </details>
            ))
          ) : (
            <p>Insufficient evidence</p>
          )}
          <details>
            <summary>MCP tool trace</summary>
            <Json data={r.tools} />
          </details>
        </>
      ) : tab === "Recommendations" && node ? (
        <>
          <strong>
            {node.label} · {node.id}
          </strong>
          <p>
            Instances &nbsp; {node.instances} → {r.patch.values.instances}
          </p>
          <b>{r.comparison.verdict}</b>
          <p>{r.comparison.newRisks.join(", ")}</p>
          {!!r.comparison.extraSeedDeltas?.length && (
            <p>
              Additional seeds · throughput changes of{" "}
              {r.comparison.extraSeedDeltas.join(" and ")} RPS
            </p>
          )}
          <MetricsTable a={r.metrics} b={r.comparison.after} />
          <button className="primary" disabled={!fresh} onClick={apply}>
            Apply change
          </button>
        </>
      ) : (
        <p>Run a review to generate a proposal for a scalable component.</p>
      )}
    </>
  );
}
type Scenario = {
  name: string;
  task: string;
  rps: number;
  slo: number;
  focus: string;
  difficulty: string;
  rubric: string[];
};
export function Interview({
  graph,
  update,
}: {
  graph: Graph;
  update: (p: Fields) => void;
}) {
  const { data } = useQuery<Scenario[]>({
    queryKey: ["scenarios"],
    queryFn: () => api("/interviews"),
  });
  const [idx, pick] = useState(0),
    [time, tick] = useState(0),
    [answer, write] = useState(""),
    [prompt, ask] = useState(""),
    [report, set] = useState<unknown>(),
    [step, next] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (!data) return <p>Loading prompts…</p>;
  const s = data[idx];
  return (
    <>
      <h2>
        Practice · {Math.floor(time / 60)}m {time % 60}s
      </h2>
      <label className="folio" htmlFor="scenario">
        Interview scenario
      </label>
      <select
        id="scenario"
        aria-label="Interview scenario"
        value={idx}
        onChange={(e) => {
          pick(+e.target.value);
          tick(0);
          next(0);
          ask("");
          set(null);
          write("");
          update({ rps: data[+e.target.value].rps });
        }}
      >
        {data.map((s, i) => (
          <option value={i} key={i}>
            {s.name}
          </option>
        ))}
      </select>
      <p>
        {s.difficulty} · {s.task}. Sustain {s.rps} RPS within {s.slo} ms.
      </p>
      <button onClick={() => update({ rps: s.rps })}>Set workload</button>
      <p>Practice prompts</p>
      <strong>
        {
          [
            "Which constraints need clarification?",
            "How will you address " + s.focus + "?",
            "Traffic doubles. What saturates first?",
            "What if " + (graph.nodes.at(-1)?.label || "storage") + " fails?",
          ][step]
        }
      </strong>
      <button
        onClick={() => {
          next((step + 1) % 4);
          if (step === 1) update({ rps: s.rps * 2 });
          if (step === 2 && graph.nodes.length)
            update({ target: graph.nodes.at(-1)!.id, failure: "outage" });
        }}
      >
        Next challenge
      </button>
      <label className="folio" htmlFor="tradeoffs">
        Your response
      </label>
      <textarea
        id="tradeoffs"
        aria-label="Discuss your trade-offs"
        value={answer}
        onChange={(e) => write(e.target.value)}
        placeholder="Discuss your trade-offs"
      />
      <button
        disabled={prompt === "Reviewing…"}
        onClick={async () => {
          ask("Reviewing…");
          try {
            const r = await api("/interviews/message", {
              graph,
              scenario: idx,
              response: answer,
            });
            ask(r.mode + " · " + r.question);
          } catch (e) {
            ask((e as Error).message);
          }
        }}
      >
        Ask for a follow-up
      </button>
      <p>{prompt}</p>
      <button
        className="primary"
        onClick={async () => {
          try {
            set(
              await api("/interviews/finish", {
                graph,
                scenario: idx,
                response: answer,
              }),
            );
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        Finish interview
      </button>
      <p>Heuristic rubric · for practice only</p>
      <p>{s.rubric.join(" · ")}</p>
      <Json data={report} />
      <button onClick={() => (location.hash = "Playground")}>
        Edit in library
      </button>
    </>
  );
}
type History = {
  id: string;
  kind: string;
  parent: string;
  date: string;
  version: number;
  data: { graph: Graph; report?: Report };
};
type Run = {
  date: string;
  results: { id: string; category: string; passed: boolean; ms: number }[];
};
export function Records({
  page,
  start,
}: {
  page: string;
  start: (g: Graph, id?: string) => void;
}) {
  const evals = page === "Evaluations";
  const [filter, search] = useState(""),
    [comparison, compare] = useState<Metrics>(),
    [status, choose] = useState("All"),
    [offset, move] = useState(0);
  const { data, isError } = useQuery({
    queryKey: [page, offset],
    queryFn: () =>
      api(evals ? "/evaluations" : "/architectures?offset=" + offset),
  });
  return (
    <section className="scroll records">
      <span className="eyebrow">{evals ? "05 / Quality" : "04 / History"}</span>
      <h1>{page}</h1>
      <label className="folio" htmlFor="record-filter">
        Search {evals ? "cases" : "records"}
      </label>
      <input
        id="record-filter"
        aria-label="Filter records by any field"
        placeholder="Filter records by any field"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {!evals && (
        <div className="row">
          <button onClick={() => start(blank())}>New design</button>
          <button disabled={!offset} onClick={() => move(offset - 25)}>
            Previous
          </button>
          <button
            disabled={data?.length !== 25}
            onClick={() => move(offset + 25)}
          >
            Next
          </button>
        </div>
      )}
      {!data ? (
        <p>{isError ? "Unable to load records" : "Loading…"}</p>
      ) : evals ? (
        <>
          <p>
            Live model quality, hallucination rate, tokens and cost · Not
            evaluated
          </p>
          {!data.length && <p>Not evaluated</p>}
          <label className="folio" htmlFor="case-status">
            Case status
          </label>
          <select
            id="case-status"
            aria-label="Case status"
            value={status}
            onChange={(e) => choose(e.target.value)}
          >
            {["All", "Passed", "Failed"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {(data as Run[]).map((run, index) => {
            const older: Run | undefined = data[index + 1];
            const regressions = run.results.filter(
              (x) =>
                !x.passed &&
                older?.results.some((y) => y.id === x.id && y.passed),
            );
            const list = run.results.filter(
                (x) =>
                  (status === "All" || x.passed === (status === "Passed")) &&
                  JSON.stringify(x)
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
              ),
              passed = list.filter((x) => x.passed).length;
            return (
              <article className="card" key={run.date}>
                <h2>
                  Deterministic fixtures · {new Date(run.date).toLocaleString()}
                </h2>
                <p>
                  {list.length} cases · {passed} passed · {list.length - passed}{" "}
                  failed · mean{" "}
                  {(
                    list.reduce((a, x) => a + x.ms, 0) /
                    Math.max(1, list.length)
                  ).toFixed(2)}{" "}
                  ms
                </p>
                {older && (
                  <p>{regressions.length} regressions from the preceding run</p>
                )}
                <Table>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Passed</th>
                      <th>Cases</th>
                      <th>Pass rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(list.map((x) => x.category))).map(
                      (k) => {
                        const cases = list.filter((x) => x.category === k),
                          count = cases.filter((x) => x.passed).length;
                        return (
                          <tr key={k}>
                            <td>{k}</td>
                            <td>{count}</td>
                            <td>{cases.length}</td>
                            <td>
                              {((100 * count) / cases.length).toFixed(1)}%
                            </td>
                          </tr>
                        );
                      },
                    )}
                  </tbody>
                </Table>
                {list.map((x) => (
                  <details key={x.id}>
                    <summary>
                      {x.id} · {x.category} · {x.passed ? "Pass" : "Fail"}
                    </summary>
                    <Json data={x} />
                  </details>
                ))}
              </article>
            );
          })}
        </>
      ) : (
        <div className="gallery">
          {!data.length && <p>No saved runs yet.</p>}
          {(data as History[])
            .filter((x) =>
              JSON.stringify(x).toLowerCase().includes(filter.toLowerCase()),
            )
            .map((r) => (
              <article className="card" key={r.id}>
                <small>
                  {r.kind} {r.version || ""} ·{" "}
                  {new Date(r.date).toLocaleString()}
                </small>
                <h2>{r.data.graph.name}</h2>
                {r.data.report?.metrics && (
                  <>
                    <button onClick={() => compare(r.data.report?.metrics)}>
                      Use as baseline
                    </button>
                    {comparison && (
                      <MetricsTable a={comparison} b={r.data.report.metrics} />
                    )}
                  </>
                )}
                <button onClick={() => start(r.data.graph, r.parent || "")}>
                  Open snapshot
                </button>
                {r.data.report && (
                  <details>
                    <summary>Report</summary>
                    <Json data={r.data.report} />
                  </details>
                )}
              </article>
            ))}
        </div>
      )}
    </section>
  );
}
