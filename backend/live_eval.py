"""Optional paid judge. Run manually with the DeepEval extra."""

import asyncio, os
from evaluate import design
from review import Request, review
from storage import Base, engine, identify
from limits import reserve


async def judge():
    from deepeval.metrics import FaithfulnessMetric
    from deepeval.test_case import LLMTestCase

    Base.metadata.create_all(engine)
    owner = identify(None)[0]
    req = Request(graph=design(), question="Which component is the bottleneck?")
    r = await review(
        owner, req, lambda name: asyncio.sleep(0), lambda: reserve(owner, False)
    )
    if not r["mode"].startswith("Live"):
        raise RuntimeError("Configure the live selector and budget first")
    case = LLMTestCase(
        input=req.question,
        actual_output=r["summary"],
        retrieval_context=[
            str(r["metrics"]),
            str(r["usage"]),
            str(req.graph),
            *[d["body"] for d in r["sources"]],
        ],
    )
    metric = FaithfulnessMetric(model=os.environ["JUDGE_MODEL"])
    await metric.a_measure(case)
    print("Live selector, deterministic summary, judge faithfulness", metric.score)


if __name__ == "__main__":
    asyncio.run(judge())
