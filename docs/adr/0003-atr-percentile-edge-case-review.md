# ADR 0003: Review of the ATR-percentile regime-classifier edge case

## Status
Reviewed, no production code change made.

## Context
While writing tests for `classify_regime` (Phase 3), a deterministic linear price ramp (constant $/day move) was initially used as a "steady uptrend" fixture. It was consistently misclassified as `high_volatility` instead of `trending_up`.

## Finding
The cause is mathematical, not a bug in the classification logic: a constant daily price move produces a constant true range from day 1 onward, and Wilder's EWM smoothing of a constant input only ever approaches that constant asymptotically — it never reaches it in finite steps. The result is a true range series that is technically still monotonically increasing (by a vanishingly small amount) for dozens of bars. `scipy.stats.percentileofscore` is rank-based, so it ranks the most recent point as the extreme of its trailing window regardless of how small that residual drift is — a 0.0001% drift ranks exactly the same as a 50% drift.

This degenerate property requires a perfectly deterministic, constant-step input to manifest. Real daily OHLC data does not have this property: true range fluctuates bar-to-bar for reasons that have nothing to do with trend direction (intraday news, weekend liquidity, order flow noise), so the "latest point is mechanically the window's rank-extreme" condition does not arise in practice. This was confirmed by replacing the deterministic-ramp test fixtures with seeded random walks (`api/tests/test_regime.py`), which immediately classified correctly without any change to `app/analytics/regime.py`.

As a second check, the Phase 3 live verification against real BTC data (`high_volatility`, confidence 0.92) was re-examined empirically: querying the trailing 60 real daily high-low ranges directly from the live database (2026-12-09) gives a minimum range of $636, a maximum of $11,018, a mean of $2,931, and a standard deviation of $1,852 (coefficient of variation ≈ 0.63) — substantial day-to-day variation, nothing resembling the smooth monotonic sequence the edge case requires. That result stands as a genuine volatility reading, not an artifact.

## Decision
No change to `classify_regime` or `detect_pivots`. The issue was in test fixture design, not the production heuristic. Documented here so the reasoning isn't lost, and so nobody "fixes" the classifier in response to a synthetic-only failure mode in the future.

## Residual risk
A newly-onboarded asset with fewer than `vol_lookback` days of real history could theoretically see a similar (much weaker) effect while its ATR EWM is still warming up from a cold start. BTC-USD and ETH-USD both have 721 days of history, far more than the 60-day `vol_lookback`, so this does not apply to either asset currently tracked. If a third asset were added with materially less history, this is worth re-checking.
