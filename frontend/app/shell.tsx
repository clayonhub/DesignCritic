"use client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  Blocks,
  Moon,
  Sun,
  ArrowRight,
  Play,
  PanelsTopLeft,
  Activity,
  Mic,
  LayoutGrid,
  Layers,
  Database,
  Server,
  Network,
  HardDrive,
  Brain,
  Cpu,
  Logs,
  Monitor,
} from "lucide-react";
import { api, Graph, Part, Template, blank, useDesign } from "./state";
import Editor from "./editor";
import { Records } from "./reports";
import { Plate } from "./plate";
const client = new QueryClient();
export function Glyph({ kind }: { kind: string }) {
  const groups = useDesign((s) => s.groups);
  const Icon =
    (
      {
        Clients: Monitor,
        Networking: Network,
        Compute: Server,
        Databases: Database,
        Caching: Layers,
        Messaging: Logs,
        Storage: HardDrive,
        Observability: Activity,
        "AI infrastructure": Brain,
      } as const
    )[groups[kind] as "Compute"] || Cpu;
  return (
    <span className="glyph" aria-hidden="true">
      <Icon size={18} />
    </span>
  );
}
function Preview({ graph }: { graph: Graph }) {
  const split = graph.edges.some((edge) => edge.percent === 50);
  return (
    <div className={split ? "preview split" : "preview"}>
      {graph.nodes.map((n) => (
        <div className="mini" key={n.id}>
          <Glyph kind={n.kind} />
          <small title={n.kind}>{n.label}</small>
        </div>
      ))}
    </div>
  );
}
function App() {
  const account = useRef<HTMLDialogElement>(null);
  const [logoutError, setLogoutError] = useState(false);
  const [page, go] = useState("Home"),
    [dark, theme] = useState(false),
    [error, fail] = useState("");
  const { data, isError, refetch } = useQuery<{
    catalog: Part[];
    templates: Template[];
    groups: Record<string, string>;
    oauth: boolean;
    authenticated: boolean;
    google: boolean;
    liveAI: boolean;
  }>({ queryKey: ["library"], queryFn: () => api("/components") });
  const { open, graph } = useDesign();
  function navigate(p: string) {
    location.hash = p;
    go(p);
  }
  function start(g: Graph, id = "", p = "Playground") {
    open(g, id);
    navigate(p);
  }
  useEffect(() => {
    if (!data) return;
    useDesign.setState({ groups: data.groups });
    if (!useDesign.getState().graph) open(data.templates[0].graph);
    const sync = () => {
      const hash = location.hash.slice(1);
      if (hash.startsWith("share/"))
        api("/" + hash)
          .then((g) => {
            open(g);
            go("Shared");
          })
          .catch((e) => fail(e.message));
      else go(hash || "Home");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [data, open]);
  if (!data || !graph || error)
    return (
      <main className="center">
        {error ||
          (isError ? (
            <button onClick={() => refetch()}>
              Library unavailable · Retry
            </button>
          ) : (
            "Loading architecture lab…"
          ))}
      </main>
    );
  return (
    <main className={dark ? "dark" : ""}>
      <header>
        <button className="brand" onClick={() => navigate("Home")}>
          <svg viewBox="0 0 34 36" fill="currentColor" aria-hidden="true">
            <path d="M1 9 17 1l16 8-16 8zM1 13l16 8 16-8v6l-16 8-16-8zM1 23l16 8 16-8v4l-16 8-16-8z" />
          </svg>
          DesignCritic
        </button>
        <nav aria-label="Main navigation">
          {[
            "Playground",
            "Templates",
            "Interview",
            "Dashboard",
            "Evaluations",
          ].map((p, i) => {
            const Icon = [PanelsTopLeft, LayoutGrid, Mic, Blocks, Activity][i];
            return (
              <button
                key={p}
                className={page === p ? "active" : ""}
                aria-current={page === p ? "page" : undefined}
                onClick={() => navigate(p)}
              >
                <Icon size={15} />
                {p}
              </button>
            );
          })}
        </nav>
        <div className="spacer" />
        <button
          title="Switch theme"
          aria-pressed={dark}
          onClick={() => theme(!dark)}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
        <button onClick={() => account.current?.showModal()}>
          {data.authenticated ? "Account" : data.oauth ? "Sign in" : "Guest"}
        </button>
        <dialog ref={account} className="account-panel" aria-labelledby="account-title">
          <form method="dialog">
            <h2 id="account-title">{data.authenticated ? "Your account" : "Guest workspace"}</h2>
            {data.authenticated ? (
              <>
                <p>You’re signed in. Save your changes before signing out.</p>
                <button type="button" onClick={async () => {
                  try {
                    await api("/logout", {});
                    history.replaceState(null, "", "/");
                    location.reload();
                  } catch { setLogoutError(true); }
                }}>Sign out</button>
                {logoutError && <p role="alert">Sign out failed. Please try again.</p>}
              </>
            ) : (
              <>
                <p>Your saved designs are linked to a guest cookie in this browser. Export a copy before clearing cookies or switching devices.</p>
                {data.oauth ? (
                  <>
                    <p>Guest designs won’t transfer when you sign in.</p>
                    <a href="/api/v1/login">{data.google ? "Sign in with Google" : "Sign in"}</a>
                  </>
                ) : <p><strong>Google sign-in</strong> · Coming soon</p>}
              </>
            )}
            {!data.liveAI && <p><strong>AI reviews</strong> · Paid feature coming soon. Rule-based reviews are free.</p>}
            <button className="primary">Close</button>
          </form>
        </dialog>
      </header>
      {page === "Home" ? (
        <section className="home">
          <div className="hero">
            <div className="intro">
              <b className="eyebrow">SYSTEM DESIGN PLAYGROUND</b>
              <h1>
                Design a system.
                <br />
                <em>See where it breaks.</em>
              </h1>
              <p>
                Wire up services, inject failures and test improvements against
                the same workload.
              </p>
              <div className="row">
                <button
                  className="primary"
                  onClick={() => navigate("Playground")}
                >
                  <Play />
                  Try Playground
                </button>
                <button onClick={() => start(blank(), "", "Interview")}>
                  Start Interview
                </button>
              </div>
              {process.env.NEXT_PUBLIC_GITHUB && (
                <a href={process.env.NEXT_PUBLIC_GITHUB}>GitHub</a>
              )}
            </div>
            <figure className="feature">
              <figcaption>
                <span className="folio">Fig. 01</span>
                <h2>{data.templates[0].graph.name}</h2>
                <span className="folio">
                  {data.templates[0].graph.nodes.length} nodes
                </span>
              </figcaption>
              <Plate graph={data.templates[0].graph} />
              <button onClick={() => start(data.templates[0].graph)}>
                Test 3,000 requests / sec <ArrowRight />
              </button>
            </figure>
          </div>
          <div className="index-strip">
            <span className="folio">Template index</span>
            <div>
              {data.templates.slice(1, 4).map((t, i) => (
                <span key={t.graph.name}>
                  <sup>0{i + 2}</sup>
                  {t.graph.name}
                </span>
              ))}
            </div>
            <button onClick={() => navigate("Templates")}>
              Explore Templates <ArrowRight />
            </button>
          </div>
        </section>
      ) : page === "Templates" ? (
        <section className="scroll templates">
          <span className="eyebrow">02 / Library</span>
          <h1>Architecture templates</h1>
          <div className="gallery">
            {data.templates.map((t, i) => (
              <article className="card" key={t.graph.name}>
                <span className="folio">{String(i + 1).padStart(2, "0")}</span>
                <Preview graph={t.graph} />
                <small>
                  {t.difficulty} · {t.graph.load.rps} RPS
                </small>
                <h2>{t.graph.name}</h2>
                <p>{t.goal}</p>
                <button onClick={() => start(t.graph)}>
                  Open design <ArrowRight />
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : ["Playground", "Shared", "Interview"].includes(page) ? (
        <Editor key={page} page={page} {...data} />
      ) : (
        <Records page={page} start={start} />
      )}
    </main>
  );
}
export default function Page() {
  return (
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}
