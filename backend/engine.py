"""One-second fluid buckets and request-level discrete events."""

import math, random
from collections import defaultdict
from statistics import mean
import networkx as nx
import simpy
from domain import Graph


def roots(g):
    return [n.id for n in g.nodes if n.group == "Clients"]


def active(w, t):
    return w.failure != "none" and w.start <= t < w.start + w.duration


def capacity(n, read, count=None):
    c = n.rps
    if n.db:
        c = min(
            c,
            n.pool * 1000 / n.latency,
            n.reads / read if read else c,
            n.writes / (1 - read) if read < 1 else c,
        )
    return (
        c
        * (n.instances if count is None else count)
        * (n.consumers if n.mq else 1)
        * n.online
    )


def frame(g, t):
    w = g.load
    fault = w.failure if active(w, t) else "none"
    target = g.index.get(w.target)
    rates = {}
    delays = {}
    for n in g.nodes:
        hit = n == target
        rate = capacity(n, w.read)
        if (
            hit
            and fault == "outage"
            or fault == "domain"
            and target
            and n.domain == target.domain
        ):
            rate = (
                capacity(n, w.read, n.instances // 2)
                if fault == "domain" and n.multiZone
                else 0
            )
        elif hit and fault == "replica":
            rate = capacity(n, w.read, n.instances - 1) if not n.db or n.failover else 0
        elif hit and fault in ("capacity", "overload"):
            rate *= 1 - w.reduction if fault == "capacity" else 0.1
        rates[n.id] = rate
        delays[n.id] = n.latency + (250 if hit and fault == "latency" else 0)
    return rates, delays, w.rps * (3 if fault == "spike" else 1)


def paths(edges, rates):
    routes = [e for e in edges if e.mode == "route"]
    live = [e for e in routes if rates[e.target]]
    if not live:
        live = [e for e in edges if e.mode == "fallback"] or routes
    total = sum(e.percent for e in live)
    return [(e, e.percent / total) for e in live] + [
        (e, 1) for e in edges if e.mode in ("fanout", "async")
    ]


def prepare(g):
    net = g.network()
    if not roots(g):
        raise ValueError("Add a client entry point")
    if not nx.is_directed_acyclic_graph(net):
        raise ValueError("Simulation requires an acyclic graph")
    w = g.load
    if w.failure != "none" and (
        w.start >= w.seconds or w.failure != "spike" and not w.target
    ):
        raise ValueError("Select a failure target and start within the run")
    out = {i: [e for e in g.edges if e.source == i] for i in net}
    for es in out.values():
        total = sum(e.percent for e in es if e.mode == "route")
        if total and abs(total - 100) > 0.001:
            raise ValueError("Outgoing route percentages must total 100")
        if any(e.mode == "fallback" for e in es) and not total:
            raise ValueError("Fallback requires a primary route")
    return list(nx.topological_sort(net)), out


def estimate(g, t=0, backlog=None):
    order, out = prepare(g)
    w = g.load
    idx = g.index
    cap, delay, arrival = frame(g, t)
    demand = dict.fromkeys(order, 0.0)
    for i in roots(g):
        demand[i] = arrival / len(roots(g))
    if backlog is None:
        backlog = defaultdict(float)
    usage = {}
    accept = {}
    links = {}
    queue = 0
    growth = {}
    hits = 0
    for i in order:
        n = idx[i]
        d = demand[i]
        c = cap[i]
        usage[i] = d / c if c else 0
        sent = min(d, c)
        links[i] = paths(out[i], cap)
        if n.mq:
            drain = min((cap[e.target] / p for e, p in links[i]), default=c)
            growth[i] = sent - drain
            consumed = min(drain, c, backlog[i] + sent)
            stored = min(n.queue, backlog[i] + sent - consumed)
            sent_in = stored + consumed - backlog[i]
            backlog[i] = stored
            queue += stored
            sent = consumed
            accept[i] = sent_in / d if d else 1
        else:
            accept[i] = sent / d if d else 1
        if n.cache:
            hits += sent * n.hit * w.read
            sent *= 1 - n.hit * w.read
        for e, p in links[i]:
            demand[e.target] += sent * p
    ok = {}
    ms = {}
    for i in reversed(order):
        n = idx[i]
        ratio = 1 - n.hit * w.read if n.cache else 1
        routed = 0
        has = False
        all_ok = 1
        tail = 0
        route_ms = 0
        for e, p in links[i]:
            if e.mode == "async" or n.mq:
                continue
            cost = ms[e.target] + e.delay + w.payloadKB * 0.01
            success = ok[e.target] if not e.timeout or cost <= e.timeout else 0
            if e.mode == "fanout":
                all_ok *= success
                tail = max(tail, cost)
            else:
                has = True
                routed += success * p
                route_ms += cost * p
        ok[i] = accept[i] * (1 - ratio + ratio * all_ok * (routed if has else 1))
        ms[i] = delay[i] + max(tail, route_ms) * ratio
    latency = mean(ms[i] for i in roots(g))
    success = min(
        arrival, arrival * mean(ok[i] for i in roots(g)), w.concurrency * 1000 / latency
    )
    return dict(
        second=t,
        incoming=arrival,
        success=round(success, 4),
        errors=round(arrival - success, 4),
        latency=round(latency, 3),
        queue=queue,
        usage=usage,
        demand=demand,
        growth=growth,
        hits=hits,
        capacity=cap,
        fault=active(w, t),
    )


def events(g):
    order, out = prepare(g)
    w = g.load
    idx = g.index
    env = simpy.Environment()
    rng = random.Random(w.seed)
    frames = [frame(g, t) for t in range(w.seconds)]
    if sum(f[2] for f in frames) > 60000:
        raise ValueError("SimPy limit is 60,000 arrivals. Reduce traffic or duration.")
    resources = {
        i: simpy.Resource(
            env, max(1, math.ceil(capacity(n, w.read) * n.latency / 1000))
        )
        for i, n in idx.items()
    }
    rows = [
        dict(
            second=t,
            incoming=a,
            success=0,
            errors=0,
            latency=0,
            queue=0,
            usage=dict.fromkeys(order, 0.0),
            fault=active(w, t),
        )
        for t, (_, _, a) in enumerate(frames)
    ]
    times = []
    pending = 0
    steps = 0

    def tick():
        return min(int(env.now), w.seconds - 1)

    def visit(i, read):
        nonlocal steps
        steps += 1
        if steps > 300000:
            raise ValueError("Simulation work limit exceeded")
        n = idx[i]
        r = resources[i]
        caps, delay, _ = frames[tick()]
        c = caps[i]
        if not c or n.mq and len(r.queue) >= n.queue:
            return False
        rows[tick()]["usage"][i] += 1 / c
        with r.request() as req:
            yield req
            current = frames[tick()][0][i]
            if not current:
                return False
            service = max(delay[i] / 1000, r.capacity / current)
            yield env.timeout(service)
            if not frames[tick()][0][i]:
                return False
        if n.cache and read and rng.random() < n.hit:
            return True
        roll = rng.random()
        tasks = []
        for e, p in paths(out[i], frames[tick()][0]):
            if e.mode in ("route", "fallback"):
                before = roll
                roll -= p
                if not (before >= 0 and roll < 0):
                    continue
            task = env.process(send(e, read))
            if e.mode != "async" and not n.mq:
                tasks.append(task)
        if not tasks:
            return True
        results = yield env.all_of(tasks)
        return all(results.values())

    def send(e, read):
        for _ in range(e.retries + 1):
            start = env.now
            yield env.timeout((e.delay + w.payloadKB * 0.01) / 1000)
            done = yield env.process(visit(e.target, read))
            if done and (not e.timeout or (env.now - start) * 1000 <= e.timeout):
                return True
        return False

    def request(i):
        nonlocal pending
        start = env.now
        ok = yield env.process(visit(i, rng.random() < w.read))
        pending -= 1
        row = rows[tick()]
        if ok:
            row["success"] += 1
            elapsed = (env.now - start) * 1000
            times.append(elapsed)
            row["latency"] += elapsed
        else:
            row["errors"] += 1

    def arrivals():
        nonlocal pending
        clients = roots(g)
        for t, (_, _, a) in enumerate(frames):
            for k in range(a):
                yield env.timeout(max(0, t + k / a - env.now))
                if pending < w.concurrency:
                    pending += 1
                    env.process(request(rng.choice(clients)))
                else:
                    rows[t]["errors"] += 1
            yield env.timeout(max(0, t + 0.999999 - env.now))
            rows[t]["queue"] = sum(len(r.queue) for r in resources.values())

    env.process(arrivals())
    env.run(until=w.seconds)
    for row in rows:
        row["latency"] /= max(1, row["success"])
    return rows, sorted(times), pending


def simulate(g: Graph):
    w = g.load
    if w.mode == "SimPy":
        rows, times, pending = events(g)
    else:
        backlog = defaultdict(float)
        rows = [estimate(g, t, backlog) for t in range(w.seconds)]
        times = []
        pending = 0
    usage = {i: max(r["usage"][i] for r in rows) for i in g.index}
    bottleneck = max(usage, key=usage.get)
    total = sum(r["incoming"] for r in rows)
    done = sum(r["success"] for r in rows)
    frames = [frame(g, t) for t in range(w.seconds)]
    failed = [i for i in g.index if any(c[i] == 0 for c, _, _ in frames)]
    degraded = [
        i
        for i, n in g.index.items()
        if i not in failed
        and any(c[i] < capacity(n, w.read) or d[i] > n.latency for c, d, _ in frames)
    ]
    metrics = dict(
        mode=w.mode,
        incoming=total / w.seconds,
        successful=round(done / w.seconds, 2),
        completed=round(done, 2),
        dropped=round(max(0, total - done - pending), 2),
        inFlight=pending,
        errorPercent=round(100 * max(0, total - done - pending) / total, 3),
        meanMs=round(mean(times) if times else mean(r["latency"] for r in rows), 2),
        peakQueue=max(r["queue"] for r in rows),
        bottleneck=bottleneck,
    )
    if times:
        for p in (50, 95, 99):
            metrics[f"p{p}Ms"] = round(times[math.ceil(len(times) * p / 100) - 1], 2)
    if w.mode == "Estimate":
        metrics["capacityRps"] = (
            round(rows[0]["incoming"] / max(rows[0]["usage"].values()), 2)
            if max(rows[0]["usage"].values()) and not failed
            else None
        )
        metrics["cacheHits"] = round(sum(r["hits"] for r in rows), 2)
    if w.failure != "none" and w.start:
        baseline = mean(row["success"] for row in rows[: w.start])
        metrics["recoverySeconds"] = next(
            (
                row["second"] - w.start
                for row in rows[w.start + w.duration :]
                if baseline and row["success"] >= 0.95 * baseline
            ),
            None,
        )
    return dict(
        metrics=metrics, usage=usage, failed=failed, degraded=degraded, timeline=rows
    )
