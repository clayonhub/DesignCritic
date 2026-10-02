import os, time, math
from threading import Lock
from collections import Counter
from redis import Redis
from connections import redis_url

redis = Redis.from_url(redis_url, decode_responses=True) if redis_url else None
local = Counter()
lock = Lock()


def allow(key, limit, period):
    k = f"{period}:{int(time.time()) // period}:{key}"
    if redis:
        return (
            redis.eval(
                "local n=redis.call('incr',KEYS[1]);if n==1 then redis.call('expire',KEYS[1],ARGV[1]) end;return n",
                1,
                k,
                period,
            )
            <= limit
        )
    with lock:
        if len(local) > 20000:
            local.clear()
        local[k] += 1
        return local[k] <= limit


def reserve(owner, auth):
    if not redis:
        return None
    price = float(os.getenv("MAX_USD_PER_MILLION", "0"))
    if price <= 0:
        return None
    cap = min(
        int(os.getenv("DAILY_TOKENS", "0")),
        math.floor(float(os.getenv("DAILY_USD", "0")) * 1000000 / price),
    )
    if not allow("live:" + owner, 20 if auth else 5, 86400):
        return None
    k = "tokens:" + str(int(time.time()) // 86400)
    if not redis.eval(
        "local n=redis.call('incrby',KEYS[1],16384);redis.call('expire',KEYS[1],86400);if n>tonumber(ARGV[1]) then redis.call('decrby',KEYS[1],16384);return 0 end;return 1",
        1,
        k,
        cap,
    ):
        return None
    return lambda actual: redis.incrby(k, actual - 16384)
