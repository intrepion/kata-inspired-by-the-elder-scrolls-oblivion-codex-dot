# Authored application coverage

Use Node 24 or newer and the isolated pinned npm lock:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit
node tools/coverage/run.mjs
```

An optional new output filename collects detailed counters. The report includes
all nine authored runtime modules and runs both original domain suites plus
actual classic and action controller scenarios. The fixtures record Canvas2D
and audio API calls, use in-memory saves, and substitute only the stylesheet
imports. They do not render in a browser or play audio on a device.
The runner reports coverage without changing production, existing CI or thresholds.
