# Scaling
Horizontal scaling adds parallel instances. Vertical scaling raises a single resource ceiling. Check shared storage saturation before adding compute.
# Load balancing
Weighted routes suit unequal targets. Round robin assumes similar service times. Least connections reacts to long requests.
# Cache
Cache-aside reads fetch misses from the origin. Write-through updates both tiers. Measure freshness and the cacheable read fraction.
# Database indexing
Indexes reduce scans at the expense of write amplification and storage. Inspect query plans.
# Replication
Replicas can absorb reads. Failover requires promotion and fencing. Stale reads are possible with asynchronous replication.
# Sharding
Partition by a stable key. Hot keys and cross-shard joins constrain scale.
# CAP
During a partition, requiring linearizable reads may force rejecting requests on isolated nodes.
# Consistency
Read-your-writes can require session affinity or a version token.
# Message queues
Kafka retains partitioned logs for replay. RabbitMQ supports broker routing and consumer acknowledgements. Check ordering, retention and delivery needs.
# Events
Event-driven consumers should tolerate duplicate delivery and evolving payloads.
# Rate limiting
Token buckets permit short bursts while bounding sustained admission.
# Circuit breakers
Open a circuit after sustained dependency errors and probe recovery with limited traffic.
# Retry
Use bounded retries with jitter and deadlines. Nested retries can multiply demand.
# Idempotency
Persist operation keys and outcomes atomically to deduplicate effects.
# CDN
Cache public immutable objects near readers. Separate private responses by authorization context.
# Connection pooling
Limit aggregate database connections across replicas. Queued callers need deadlines.
# Microservices
Separate independently owned capabilities. Each synchronous boundary adds latency and failure modes.
# Observability
Correlate traces, metrics and logs. Track error rate and tail latency separately.
# Availability
Distribute instances across failure domains. Exercise failover with realistic traffic and verify recovery.
# Eventual consistency
Expose lag and resolve write conflicts when replicas converge.
# API gateway
Centralize authentication, routing and admission policies. Maintain redundant gateway capacity.
# Distributed transactions
A saga needs compensating actions. An outbox couples local state and event publication.
# Backpressure
Bound outstanding work and slow producers when consumers fall behind.
# Queueing
Backlog grows at arrival rate minus drain rate while the queue is nonempty and below capacity.
# Latency
Throughput counts completions per unit time. Queue waiting and service time both contribute to response latency.
