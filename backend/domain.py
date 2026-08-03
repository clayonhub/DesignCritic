from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
import networkx as nx

groups = {
    "Clients": "Web Client|Mobile Client|External API Client|Traffic Generator",
    "Networking": "DNS|CDN|API Gateway|Load Balancer|Reverse Proxy|Rate Limiter",
    "Compute": "Application Server|Microservice|Authentication Service|Background Worker|Serverless Function",
    "Databases": "PostgreSQL|MySQL|MongoDB|Cassandra|Read Replica|Database Shard|Vector Database",
    "Caching": "Redis|Memcached|In-Memory Cache",
    "Messaging": "Kafka|RabbitMQ|Message Queue|Event Bus",
    "Storage": "Object Storage|File Storage",
    "Observability": "Logging Service|Metrics Collector|Monitoring Service",
    "AI infrastructure": "LLM Gateway|Model Inference Server|Embedding Service|Vector Store",
}
registry = {k: g for g, names in groups.items() for k in names.split("|")}


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


ID = Annotated[str, Field(pattern="^[a-zA-Z0-9_-]{1,48}$")]
Name = Annotated[str, Field(min_length=1, max_length=70)]
Ratio = Annotated[float, Field(ge=0, le=1)]
Rate = Annotated[int, Field(ge=1, le=1000000)]
Ms = Annotated[float, Field(ge=0, le=60000)]


class Position(Schema):
    x: float = Field(ge=-100000, le=100000)
    y: float = Field(ge=-100000, le=100000)


class Node(Schema):
    id: ID
    position: Position
    kind: Name
    label: Name
    instances: int = Field(default=1, ge=1, le=100)
    rps: Rate
    latency: float = Field(gt=0, le=10000)
    hit: Ratio = 0.8
    reads: Rate = 2000
    writes: Rate = 800
    pool: Rate = 100
    queue: Rate = 10000
    consumers: int = Field(default=1, ge=1, le=100)
    domain: Name = "zone-a"
    multiZone: bool = False
    failover: bool = False
    online: bool = True

    @property
    def group(self):
        return registry[self.kind]

    @property
    def cache(self):
        return self.group == "Caching" or self.kind == "CDN"

    @property
    def db(self):
        return self.group == "Databases"

    @property
    def mq(self):
        return self.group == "Messaging"

    @model_validator(mode="after")
    def check(self):
        if self.kind not in registry:
            raise ValueError("Unknown component")
        return self


class Edge(Schema):
    id: ID
    source: ID
    target: ID
    protocol: Literal["HTTP", "HTTPS", "gRPC", "Database", "Pub/sub", "Messaging"] = (
        "HTTPS"
    )
    mode: Literal["route", "fanout", "async", "fallback"] = "route"
    percent: float = Field(default=100, gt=0, le=100)
    delay: Ms = 2
    timeout: Ms = 1000
    retries: int = Field(default=0, ge=0, le=3)


class Load(Schema):
    rps: int = Field(default=3000, ge=1, le=100000)
    seconds: int = Field(default=12, ge=2, le=60)
    read: Ratio = 0.8
    slo: Ms = 200
    concurrency: Rate = 1000
    payloadKB: Rate = 2
    seed: int = Field(default=42, ge=0, le=999999)
    protected: bool = False
    ha: bool = False
    failure: Literal[
        "none",
        "outage",
        "replica",
        "capacity",
        "domain",
        "latency",
        "spike",
        "overload",
    ] = "none"
    target: ID | None = None
    start: int = Field(default=4, ge=0, le=59)
    duration: int = Field(default=4, ge=1, le=60)
    reduction: Ratio = 0.6
    mode: Literal["Estimate", "SimPy"] = "Estimate"


class Graph(Schema):
    version: Literal[1] = 1
    name: Name
    nodes: list[Node] = Field(max_length=50)
    edges: list[Edge] = Field(max_length=100)
    load: Load = Field(default_factory=Load)

    @property
    def index(self):
        return {n.id: n for n in self.nodes}

    def network(self):
        g = nx.DiGraph()
        g.add_nodes_from(self.index)
        g.add_edges_from((e.source, e.target, dict(link=e)) for e in self.edges)
        return g

    @model_validator(mode="after")
    def valid(self):
        if len(self.nodes) != len(self.index) or len({e.id for e in self.edges}) != len(
            self.edges
        ):
            raise ValueError("Duplicate identifiers")
        if len({(e.source, e.target) for e in self.edges}) != len(self.edges):
            raise ValueError("Duplicate connection")
        if (
            any(
                e.source not in self.index or e.target not in self.index
                for e in self.edges
            )
            or self.load.target
            and self.load.target not in self.index
        ):
            raise ValueError("Missing node reference")
        return self


def component(kind, i=0):
    group = registry[kind]
    rate, ms = {
        "Clients": (100000, 1),
        "Networking": (20000, 2),
        "Compute": (1800, 12),
        "Databases": (900, 9),
        "Caching": (15000, 1),
        "Messaging": (8000, 3),
        "AI infrastructure": (300, 90),
    }.get(group, (4000, 6))
    return Node(
        id=f"n{i}",
        kind=kind,
        label=kind,
        rps=rate,
        latency=ms,
        position=Position(x=i * 278, y=0),
    )


catalog = [component(k) for k in registry]


def template(name, path, goal, rps=800, ha=False):
    nodes = [component(k, i) for i, k in enumerate(path.split("|"))]
    for i, n in enumerate(nodes):
        if ha and i:
            n.instances = 3
            n.multiZone = True
            n.failover = True
        if name == "Flash sale" and n.group == "Compute":
            n.instances = 2
        if n.kind == "Background Worker":
            n.rps = 1200
        if len(nodes) > 4 and i >= 3:
            n.position = Position(x=(5 - i) * 230, y=185)
    edges = [
        Edge(
            id=f"e{i}",
            source=f"n{i}",
            target=n.id,
            protocol="Database" if n.db else "HTTPS",
            mode="async" if n.mq else "route",
        )
        for i, n in enumerate(nodes[1:])
    ]
    return dict(
        goal=goal,
        difficulty="Advanced" if len(nodes) > 4 or ha else "Core",
        graph=Graph(
            name=name,
            nodes=nodes,
            edges=edges,
            load=Load(rps=rps, ha=ha, target=nodes[-1].id),
        ),
    )


templates = [
    template(
        "Flash sale",
        "Web Client|Load Balancer|Application Server|PostgreSQL",
        "Scale checkout storage under peak demand.",
        3000,
    ),
    template(
        "Three tiers",
        "Web Client|Application Server|MySQL",
        "Trace a synchronous read.",
    ),
    template(
        "Balanced web",
        "Mobile Client|Load Balancer|Application Server|MongoDB",
        "Test loss of a backend.",
        2200,
    ),
    template(
        "Checkout",
        "Web Client|API Gateway|Authentication Service|Microservice|PostgreSQL",
        "Budget latency across services.",
    ),
    template(
        "URL shortener",
        "Web Client|Reverse Proxy|Microservice|Redis|Cassandra",
        "Measure cache miss demand.",
        1500,
    ),
    template(
        "Chat",
        "Mobile Client|API Gateway|Microservice|Kafka|Background Worker|Cassandra",
        "Separate delivery from acknowledgement.",
    ),
    template(
        "Video streaming",
        "Web Client|CDN|Object Storage",
        "Compare origin demand with edge hits.",
        9000,
    ),
    template(
        "Notifications",
        "External API Client|Message Queue|Background Worker",
        "Find backlog growth.",
        2000,
    ),
    template(
        "Event pipeline",
        "Traffic Generator|Microservice|Event Bus|Serverless Function",
        "Test asynchronous consumption.",
    ),
    template(
        "AI retrieval",
        "Web Client|LLM Gateway|Embedding Service|Vector Store|Model Inference Server",
        "Budget inference latency.",
        200,
    ),
    template(
        "Multi-zone web",
        "Web Client|Load Balancer|Application Server|PostgreSQL",
        "Test replica failure.",
        1200,
        True,
    ),
    template("Cold cache", "Web Client|Redis|MySQL", "Explore poor hit rates.", 4000),
]
templates[-1]["graph"].nodes[1].hit = 0.05
templates[2]["graph"].nodes[2].instances = 2

flash = templates[0]["graph"]
flash.nodes[2].label = "Checkout A"
flash.nodes[2].instances = 1
flash.nodes[2].position.y = -138
standby = component("Application Server", 4)
standby.label = "Checkout B"
standby.position = Position(x=556, y=138)
standby.domain = "zone-b"
flash.nodes.append(standby)
flash.edges[1].percent = 50
flash.edges.extend(
    [
        Edge(id="e3", source="n1", target="n4", percent=50),
        Edge(id="e4", source="n4", target="n3", protocol="Database"),
    ]
)
