from domain import Schema, Graph
from pydantic import Field
from engine import simulate
from rules import validate

topics = [
    (
        "URL Shortener",
        "Create aliases and redirect visitors",
        "key collisions",
        "Databases",
    ),
    (
        "Real-Time Chat",
        "Deliver messages and restore conversation history",
        "message order",
        "Messaging",
    ),
    (
        "Notification Service",
        "Schedule and deliver channel alerts",
        "deduplication",
        "Messaging",
    ),
    (
        "Video Streaming",
        "Ingest videos and serve adaptive streams",
        "edge caching",
        "Storage",
    ),
    (
        "Food Delivery",
        "Place orders and dispatch couriers",
        "location freshness",
        "Databases",
    ),
    (
        "E-commerce",
        "Reserve inventory and charge customers",
        "overselling",
        "Databases",
    ),
    (
        "Distributed Rate Limiter",
        "Count and throttle API calls",
        "clock skew",
        "Caching",
    ),
    ("File Storage", "Sync files and share versions", "conflict resolution", "Storage"),
    ("News Feed", "Publish posts and rank timelines", "fan-out cost", "Caching"),
    ("Ride Booking", "Match drivers and confirm fares", "double booking", "Databases"),
    (
        "Logging and Monitoring",
        "Collect telemetry and trigger alerts",
        "retention",
        "Observability",
    ),
    (
        "AI Chat",
        "Stream responses and retrieve context",
        "token costs",
        "AI infrastructure",
    ),
    ("Ticket Booking", "Hold seats and confirm purchases", "hold expiry", "Databases"),
    (
        "Web Crawler",
        "Schedule fetches and deduplicate pages",
        "host politeness",
        "Messaging",
    ),
    (
        "Distributed Job Scheduler",
        "Lease tasks and retry failed work",
        "lease expiry",
        "Messaging",
    ),
]
criteria = [
    "Coverage",
    "Scalability",
    "Reliability",
    "Performance",
    "Data modelling",
    "Security",
    "Cost",
    "Trade-offs",
]
scenarios = [
    dict(
        name=n,
        task=t,
        focus=f,
        group=g,
        rps=(i + 1) * 250,
        slo=200,
        difficulty="Core" if i < 5 else "Advanced",
        rubric=criteria,
    )
    for i, (n, t, f, g) in enumerate(topics)
]


class Answer(Schema):
    graph: Graph
    scenario: int = Field(ge=0, lt=len(topics))
    response: str = Field(max_length=1200)


def assess(a):
    g = a.graph
    s = scenarios[a.scenario]
    m = simulate(g)["metrics"]
    issues = validate(g)
    text = a.response.lower()
    signals = [
        any(n.group == s["group"] for n in g.nodes),
        m["successful"] >= s["rps"] * 0.95,
        not any(x["rule_id"] == "R01" for x in issues),
        m["meanMs"] <= s["slo"],
        any(k in text for k in ("index", "schema", "partition", "key")),
        any(n.kind == "Authentication Service" for n in g.nodes),
        "cost" in text,
        any(k in text for k in ("because", "versus", "trade", "instead")),
    ]
    return dict(
        metrics=m,
        rubric=dict(
            zip(
                criteria,
                ["Evidence found" if x else "Discuss further" for x in signals],
            )
        ),
        followup=f"How would you handle {s['focus']} if {g.index[m['bottleneck']].kind} failed at twice the traffic?",
    )
