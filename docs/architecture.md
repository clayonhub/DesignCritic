# Engineering notes

## Data model

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticates
  USERS ||--o{ RECORDS : owns
  RECORDS o|--o{ RECORDS : versions
  USERS {
    string id PK
    string subject UK
    timestamp created
  }
  SESSIONS {
    string id PK
    string owner FK
    integer expires
  }
  RECORDS {
    string id PK
    string owner FK
    string parent FK
    integer version
    string kind
    json data
    timestamp created
  }
  KNOWLEDGE {
    string id PK
    text body
    vector embedding
  }
```

A design is a parent record. The PostgreSQL transaction locks it during version allocation. Unique parent, kind and version prevent duplicate numbers. Simulation, metrics, findings, review and recommendation evidence are stored in the corresponding JSON reports. Other record kinds include share, interview, response, tool, usage, feedback and evaluation. Sessions expire after 30 days. Anonymous sessions use a user row without an OIDC subject. The knowledge index has a separate idempotent ingestion command.

## Graph algorithms

Schema validation checks references, duplicate identifiers, bounded values and supported types before analysis. NetworkX computes descendants of clients for reachability and a longest path on the synchronous DAG. Cycles generate findings and block execution. For candidate dependencies the validator removes a node from a copy and compares reachable terminal sets, accounting for instances, promotion and direct mandatory fan-out. This is a structural heuristic. Indirect fallback, independent asynchronous endpoints, common-mode losses and shared infrastructure can produce false positives or negatives. Model an outage for the actual throughput impact.

## Simulation

Time is in seconds internally. Configured processing and network times are milliseconds. All rates are per second. The registry uses synthetic service classes. DNS, file storage, AI inference and observability endpoints, for example, are capacity-limited processors. Protocol names inform validation and do not simulate a protocol stack.

- The analytical engine traverses the DAG in topological order for each second. Clients split traffic equally. Each service forwards the smaller of capacity and demand. Capacity is instance count times configured rate. Databases also cap the rate by read limit divided by read fraction, write limit divided by write fraction, and pool size divided by service seconds. Zero fractions omit their corresponding constraint. Broker consumer count multiplies the service ceiling.
- Active route weights are normalized after removing unavailable immediate targets. Primary percentages must total 100. Fallback takes over if all primary targets fail. Fan-out sends one copy per link. Synchronous branches all have to succeed under an independence approximation. The slowest fan-out branch competes with weighted route latency. Async dispatch and broker delivery are outside foreground completion.
- Demand divided by capacity describes pressure and may exceed 100%. Offline nodes show failure separately. Cache hits are demand served times read fraction times hit fraction. Downstream misses assume the configured read mix at each new tier. Queue depth carries over between buckets, bounded by storage. A 2,000/s producer and 1,200/s consumer add 800 queued messages per second until saturation. Queue growth does not measure durability.
- Backward propagation combines service admission, route probabilities and synchronous timeouts. The concurrency ceiling is concurrency divided by estimated response seconds. Analytical capacity is first-bucket arrivals divided by peak demand ratio. It is approximate under cascading limits. Analytical latency excludes waiting and retry amplification. Use SimPy for retries and percentiles.
- SimPy schedules evenly spaced arrivals with seeded selection of clients, reads, hits and routes. Resources have at least one slot, rounded up from service seconds times nominal rate. Occupancy is at least slots divided by current capacity. This rounds service time upward at low capacities. Queue wait contributes to response times. Each retry occurs after a failed attempt or an elapsed deadline, without cancellation of an already executed operation. Latency percentiles use nearest rank among successful completions. Averages in empty buckets are zero. In-flight foreground work remains separate at the horizon. Fire-and-forget delivery failures do not count as foreground failures. The event model bounds broker admission queues, while downstream resource queues can grow up to the run work limit.
- Synthetic faults apply on a half-open interval. Domain outages leave half the instances in multi-zone nodes, rounded down. Replica loss disables a database without promotion. Latency adds 250 ms to the affected service, overload leaves 10% capacity and spikes triple arrivals. Recovery measures seconds from injection until the first post-fault bucket at 95% of pre-fault throughput. A null value means recovery could not be established. Failure colors summarize any affected bucket.
- Limits are 50 nodes, 100 edges, 60 seconds, 60,000 SimPy arrivals and 300,000 component visits. SimPy admission, asynchronous work and retries are approximations. No cloud traffic is generated. There is no CPU, disk, network topology, transaction or replication consistency model.

## Review

```mermaid
sequenceDiagram
  participant UI
  participant API
  participant Graph as LangGraph
  participant Tools as Private MCP
  participant Provider
  UI->>API: Graph and bounded question
  API->>API: Identity, schema and guard checks
  API->>Graph: Bind owned context
  Graph->>Tools: get_architecture, validate_architecture
  Graph->>Tools: simulate_traffic, search_design_knowledge
  Graph-->>API: Progress events
  opt Scenario
    Graph->>Tools: simulate_failure or compare_architectures
  end
  opt Configured and within budget
    Graph->>Provider: Select candidate and source
    Provider-->>Graph: JSON IDs
    Graph->>Graph: Check allowed IDs
  end
  opt Candidate exists
    Graph->>Tools: propose_architecture_patch, compare_architectures
  end
  Graph-->>API: Computed summary and evidence
  API-->>UI: SSE final report
```

The remaining MCP tools are get_component_details for one bound node, find_single_points_of_failure for removal findings, find_bottlenecks for first-bucket pressure, estimate_capacity for the fluid bucket and get_simulation_results for an owner-scoped stored report. FastMCP runs over its client transport inside the application. It has no listening socket. Tool inputs use annotated Python parameters and Pydantic patches. Outputs use dictionary contracts checked by fixtures. Tool names and argument generation are controlled by code, with eight calls, twelve graph steps, 18 seconds per call and 50 seconds per streamed workflow. These timeouts do not forcibly terminate worker threads.

The question parser recognizes numeric RPS, flash sales, service failure and adding two app instances. Other questions inform knowledge search and optional target selection. Supported live output is deliberately narrow. The model cannot write patches, metrics, prose or executable commands. Candidate and citation IDs must belong to this run. Invalid selections fall back to the deterministic highest-pressure eligible target. The UI renders strings through React.

## Recommendation validation

```mermaid
sequenceDiagram
  participant Tools
  participant Copy
  participant UI
  participant API
  Tools->>Copy: Check version hash and apply typed action
  Copy->>Copy: Validate graph, rerun same workload
  Copy-->>Tools: Compare throughput, latency and new findings
  Tools-->>UI: Preview change and verdict
  UI->>API: Explicit approval with graph and patch
  API->>API: Check hash and schema again
  API-->>UI: New editable graph
  UI->>API: Save version on request
```

The patch parser supports adding, updating and removing nodes and edges. Automatic suggestions only change instance counts. The digest protects against accidental stale edits and does not authenticate a user. The apply route is stateless. Existing saved versions remain immutable. Small SimPy comparisons with nominal arrivals up to 4,000 also compare two more seeds. Divergent directions are inconclusive.

## Retrieval

Bundled notes are original sections in notes.md. Each heading starts a chunk identified by ordinal. SQLite ranks title and body token overlap. PostgreSQL uses English full-text search. With EMBED_KEY, ingestion also generates 1,536-dimensional OpenAI embeddings and queries order by cosine distance. Reciprocal rank fusion adds 1/(60 + rank) per candidate list. Exact heading preference is configurable with RERANK. Three notes at most are returned. Citation IDs refer only to these sections. Re-ingest after edits. Keep note order stable to preserve IDs.

## Evaluation

evaluate.py defines parameterized fixtures in source control and records one row per run. Architecture cases check 12 throughput and 12 connectivity expectations plus cache misses. Twenty MCP contract probes inspect keys or expected errors. Fifteen retrieval cases check first-ranked title matches. Fifteen guard cases require rejection. Fifteen scaling cases compare simulated throughput and ten interview cases check rubric signals. The UI divides passed fixtures by executed fixtures per category, shows wall time and compares failed IDs with the prior run. No skipped tests contribute. These are small synthetic checks. Exact heading lookup is easier than semantic retrieval. MCP contract success does not demonstrate autonomous tool selection.

live_eval.py is an optional, separately billed DeepEval faithfulness probe of a live selection with a computed summary. It requires DeepEval installed separately, JUDGE_MODEL and the judge provider credentials. Results print locally. No live comparison matrix has been measured.
