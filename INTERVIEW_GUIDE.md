# Discussing DesignCritic

Use the flash sale to demonstrate how deterministic calculations constrain model output. Start with [architecture and assumptions](docs/architecture.md). The questions below refer to the code in this repository.

1. **Why Next.js?** The App Router serves the React entry point and a same-origin proxy forwards API calls. Hash navigation preserves the editable workspace.
2. **Why React Flow?** It supplies the graph viewport, ports, connection events and minimap. Custom nodes show capacity pressure and failure state.
3. **Why Zustand and TanStack Query together?** Zustand holds editable snapshots and history. Query manages remote catalogs, scenarios and historical records.
4. **How are UI responsibilities divided?** Tailwind and CSS define layout and theme. Lucide identifies components. Recharts displays time buckets. A shadcn/ui table presents comparisons.
5. **How do you reject malformed designs?** Zod checks imported JSON shape. Pydantic independently enforces types, counts, IDs, references and numeric bounds.
6. **Why FastAPI?** It integrates Pydantic contracts with OpenAPI and supports streamed responses. CPU work still needs explicit scheduling.
7. **Why NetworkX?** Descendants, DAG checks, longest paths and removal experiments are standard graph operations. Domain-specific rules supply the interpretation.
8. **How is a single point of failure detected?** Remove a candidate and compare reachable terminal sets from each client. Consider direct fan-out, logical replication and database promotion.
9. **Can a redundant component still fail?** Yes. A shared zone can take down multiple instances and standby promotion may be disabled.
10. **Why two simulators?** Fluid buckets give quick deterministic capacity estimates. SimPy captures queue contention and completion distributions for bounded workloads.
11. **What is the database capacity formula?** Take the tightest of nominal RPS, pool throughput and workload-adjusted read and write limits. Multiply by the instance count.
12. **How are cache hits calculated?** Multiply served traffic by read fraction and hit probability. At 1,000 reads/s with 90% hits the origin sees approximately 100/s.
13. **How does a queue grow?** Stored work increases by admitted messages minus drained messages until storage fills. Background processing does not block foreground completion.
14. **How is fan-out different from routing?** A route selects a destination by weight. Each mandatory fan-out receives a full copy and can fail the request.
15. **How are repeated runs compared?** Reuse the graph workload and seed for both designs. Small event workloads also check two additional paired seeds.
16. **Why expose in-flight counts?** A request still waiting at the horizon has neither succeeded nor failed. Counting it as dropped distorts error rates.
17. **Why LangGraph?** Explicit transitions enforce the order of measurement, retrieval and verification. A conditional edge stops when no target is eligible.
18. **Why MCP?** The client exercises typed tool discovery and invocation over a real private protocol transport. Keeping it in process avoids another network service.
19. **Who grants tool access?** The API resolves the session and binds a graph and owner into the server closure. Prior-run retrieval checks the owner again.
20. **Can a model issue arbitrary tool calls?** The workflow contains the permitted calls. Provider output only selects a candidate and a supporting note.
21. **How do you reduce hallucination?** Check both IDs against actual results and build numerical statements from measured outputs. Invalid responses trigger deterministic selection.
22. **How does retrieval work?** Markdown headings define chunks. PostgreSQL ranks full-text matches and optionally embeddings. Reciprocal rank fusion combines rank positions.
23. **How is a patch verified?** Validate its graph digest, edit a copy, revalidate, simulate and compare new findings. The UI asks for approval.
24. **What is the primary demo trade-off?** Four modeled database instances remove a capacity constraint. Promotion is still missing and extra instances cost resources.
25. **Why PostgreSQL and SQLAlchemy?** Relational keys enforce ownership and versions while JSON stores variable reports. Alembic records the schema. SQLite keeps local setup simple.
26. **How does the system handle concurrent users?** Opaque cookies scope records. PostgreSQL locks a parent during version allocation. Redis supplies atomic shared counters. A semaphore bounds simultaneous main simulation and review work per process.
27. **How do you control model cost?** Require configured limits and Redis, reserve a conservative token amount, then reconcile reported usage. Embeddings and the optional judge require separate controls.
28. **How were evaluations constructed?** Parameterized templates, expected capacities, malformed inputs, tool contracts, retrieval titles, scaling choices and rubric phrases produce 100 fixtures. Exact outcomes are persisted.
29. **What does evaluation miss?** Deterministic passes do not establish provider quality, semantic recall on unfamiliar questions or interview fairness. The optional judge is a separate experiment.
30. **What would you scale first?** Isolate simulation workers, enforce distributed admission and storage quotas, add cancellation and move large timelines out of the ordinary dashboard response. Measure queue delay before increasing worker count.
