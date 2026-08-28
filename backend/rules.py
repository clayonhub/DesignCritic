from dataclasses import dataclass, asdict
import networkx as nx
from engine import roots, estimate


@dataclass
class Finding:
    rule_id: str
    title: str
    recommendation: str
    affected_nodes: list[str]
    evidence: dict
    severity: str
    confidence: str
    category: str


def validate(g):
    net = g.network()
    w = g.load
    idx = g.index
    entries = roots(g)
    issues = []

    def flag(code, title, fix, ids=(), severity="Risk", **proof):
        issues.append(
            asdict(
                Finding(
                    code,
                    title,
                    fix,
                    list(ids),
                    proof,
                    severity,
                    "High" if severity == "Error" else "Conditional",
                    {
                        "G": "Integrity",
                        "R": "Reliability",
                        "S": "Scaling",
                        "P": "Performance",
                        "T": "Security",
                    }[code[0]],
                )
            )
        )

    if not entries:
        flag("G01", "Missing entry point", "Add a client.", severity="Error", entries=0)
    reach = set(entries)
    for i in entries:
        reach.update(nx.descendants(net, i))
    sync = net.copy()
    sync.remove_edges_from([(e.source, e.target) for e in g.edges if e.mode == "async"])
    if not nx.is_directed_acyclic_graph(net):
        flag(
            "G02",
            "Synchronous cycle"
            if not nx.is_directed_acyclic_graph(sync)
            else "Unsupported event cycle",
            "Break the loop before simulation.",
            [a for a, b in nx.find_cycle(net)],
            "Error",
            cycle=True,
        )
    try:
        row = estimate(g)
    except ValueError:
        row = None
    for i, n in idx.items():
        ids = [i]
        out = [e for e in g.edges if e.source == i]
        if net.degree(i) == 0:
            flag(
                "G03",
                "Isolated component",
                "Connect or remove it.",
                ids,
                "Error",
                links=0,
            )
        if i not in reach:
            flag(
                "G04",
                "Unreachable infrastructure",
                "Connect a path from a client.",
                ids,
                "Error",
                entries=entries,
            )
            continue
        parts = [e.percent for e in out if e.mode == "route"]
        if parts and abs(sum(parts) - 100) > 0.001:
            flag(
                "G05",
                "Invalid split",
                "Allocate exactly 100%.",
                ids,
                "Error",
                total=sum(parts),
            )
        if not parts and any(e.mode == "fallback" for e in out):
            flag(
                "G06",
                "Orphan fallback",
                "Configure a primary route.",
                ids,
                "Error",
                routes=0,
            )
        if len(parts) > 1 and max(parts) > 4 * min(parts):
            flag(
                "S01",
                "Skewed routing",
                "Compare weights with target capacities.",
                ids,
                "Info",
                weights=parts,
            )
        if i in entries:
            continue
        if not n.online:
            flag("R00", "Offline dependency", "Restore or reroute.", ids, online=False)
        if n.instances == 1 or n.db and not n.failover:
            reduced = net.copy()
            reduced.remove_node(i)
            # Promote explicit fallback paths. Fan-out branches remain mandatory.
            lost = []
            for a in entries:
                if i not in nx.descendants(net, a):
                    continue
                before = {b for b in nx.descendants(net, a) if net.out_degree(b) == 0}
                after = nx.descendants(reduced, a) & before
                required = any(
                    e.target == i
                    and e.mode == "fanout"
                    and nx.has_path(net, a, e.source)
                    for e in g.edges
                )
                if before and (
                    not after
                    or required
                    or any(b != i and b not in after for b in before)
                ):
                    lost.append(a)
            if lost:
                flag(
                    "R01",
                    "Single point of failure",
                    "Test redundant instances and independent failover.",
                    ids,
                    affected_entries=lost,
                    instances=n.instances,
                )
            if w.ha and lost:
                flag(
                    "R02",
                    "Availability objective at risk",
                    "Provide an independent standby.",
                    ids,
                    ha=True,
                )
            if (
                w.ha
                and lost
                and not any(
                    e.mode == "fallback"
                    for e in g.edges
                    if e.source in net.predecessors(i)
                )
            ):
                flag(
                    "R03",
                    "No fallback route",
                    "Consider a degraded response path.",
                    ids,
                    entries=lost,
                )
        if n.db and not n.failover and (n.instances > 1 or w.ha):
            flag(
                "R04",
                "No database promotion",
                "Configure and test promotion.",
                ids,
                instances=n.instances,
            )
        if n.instances > 1 and not n.multiZone and w.ha:
            flag(
                "R05",
                "Shared failure domain",
                "Spread instances across zones.",
                ids,
                domain=n.domain,
            )
        if not row:
            continue
        d = row["demand"][i]
        c = row["capacity"][i]
        if d > c:
            flag(
                "S02",
                "Demand exceeds capacity",
                "Scale or reduce demand.",
                ids,
                demand=d,
                capacity=c,
                excess=d - c,
            )
            if n.db:
                flag(
                    "S03",
                    "Database bottleneck",
                    "Profile queries before scaling storage.",
                    ids,
                    demand=d,
                    capacity=c,
                )
            if any(row["usage"][a] < 1 for a in net.predecessors(i)):
                flag(
                    "S04",
                    "Downstream saturation",
                    "Limit upstream admission.",
                    ids,
                    demand=d,
                    capacity=c,
                )
        if n.db and d * n.latency / 1000 > n.pool * n.instances:
            flag(
                "S05",
                "Connection pressure",
                "Bound concurrency or tune the pool.",
                ids,
                connections=d * n.latency / 1000,
                pool=n.pool * n.instances,
            )
        if n.mq and row["growth"][i] > 0:
            flag(
                "S06",
                "Consumer backlog",
                "Scale consumers or add backpressure.",
                ids,
                growth=row["growth"][i],
            )
        if n.cache and d > c:
            flag(
                "S07",
                "Cache saturation",
                "Partition hot keys.",
                ids,
                demand=d,
                capacity=c,
            )
        if n.cache and d and n.hit * w.read < 0.15:
            flag(
                "P01",
                "Low cache benefit",
                "Check key reuse and read mix.",
                ids,
                "Info",
                effective=n.hit * w.read,
            )
        if n.cache and not out and n.hit < 1:
            flag("S08", "No miss path", "Model the origin.", ids, "Unknown", hit=n.hit)
    if row and row["latency"] > w.slo:
        flag(
            "P02",
            "Latency objective exceeded",
            "Reduce service or transit time.",
            slo=w.slo,
            estimate=row["latency"],
        )
    if nx.is_directed_acyclic_graph(sync):
        path = nx.dag_longest_path(sync)
        if len(path) > 5:
            flag(
                "P03",
                "Long synchronous chain",
                "Move optional work off the response path.",
                path,
                "Info",
                hops=len(path) - 1,
            )
    for e in g.edges:
        a, b = e.source, e.target
        ids = [a, b]
        n = idx[b]
        if a == b or b in entries:
            flag(
                "G07",
                "Invalid upstream path",
                "Route toward a service.",
                ids,
                "Error",
                destination=n.kind,
            )
        if e.protocol == "Database" and not n.db:
            flag(
                "G08",
                "Database protocol mismatch",
                "Use a compatible destination.",
                ids,
                "Error",
                target=n.kind,
            )
        if e.mode != "async" and not e.timeout:
            flag("R06", "Missing timeout", "Bound waiting time.", ids, timeout=0)
        if e.retries >= 2:
            flag(
                "P04",
                "Retry amplification",
                "Use a retry budget and jitter.",
                ids,
                attempts=e.retries + 1,
            )
        if e.retries and not e.timeout:
            flag(
                "T01",
                "Unsafe retries",
                "Require an overall deadline.",
                ids,
                retries=e.retries,
            )
        if idx[a].kind == n.kind and n.group == "Networking":
            flag(
                "P05",
                "Repeated network hop",
                "Check whether both layers are needed.",
                ids,
                "Info",
                delay=e.delay,
            )
        if a in entries and n.db:
            flag(
                "T02",
                "Direct database exposure",
                "Mediate access through a service.",
                ids,
                source=a,
            )
        if a in entries and e.protocol == "HTTP":
            flag("T03", "Plaintext client link", "Use HTTPS.", ids, protocol=e.protocol)
        if (
            a in entries
            and w.rps >= 1000
            and n.kind not in ("Rate Limiter", "API Gateway")
        ):
            flag(
                "T04",
                "Admission policy unknown",
                "Verify edge throttling.",
                ids,
                "Unknown",
                rps=w.rps,
            )
    if w.protected:
        public = net.copy()
        public.remove_nodes_from(
            [i for i, n in idx.items() if n.kind == "Authentication Service"]
        )
        for i in entries:
            exposed = [
                j
                for j in nx.descendants(public, i)
                if idx[j].db or idx[j].group == "Storage"
            ]
            if exposed:
                flag(
                    "T05",
                    "Unverified protected path",
                    "Enforce authentication before data access.",
                    exposed,
                    entry=i,
                )
    return issues
