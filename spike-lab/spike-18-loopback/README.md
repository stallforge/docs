<!-- UNTESTED DRAFT -->
# spike-18-loopback

## Hypothesis

The SDK can be async-only and serializable, so a core-plugin-style contract suite passes unchanged when every call, result and error is forced through a structured-clone round trip that rejects functions and non-plain objects.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s18.suite_pass_ratio_loopback`
- `s18.non_plain_rejection_ratio`
- `s18.direct_vs_loopback_result_differences`
- `s18.suite_cases_total` (validity)
- `s18.rejection_cases_total` (validity)
- `s18.callback_apis_redesigned` (informational)

## Method

1. `core-stand-in/` is a catalog-like plugin ("notes"). `suite.mjs` holds 18 cases written once against an abstract sdk: own-table insert, get, list with a filter, update, delete, scope injection (the plugin never passes a tenant and still reads only its own rows), settings, number series, event emit and subscribe, a job registered by handler name, a logger call, error propagation as plain `{code, message}`, a conflict, and a pagination cursor round trip.
2. Two transports implement the same async interface (`../lib-sdk/`). `direct` passes values untouched. `loopback` checks every argument with `assertPlain`, copies it with `structuredClone`, calls the host, checks and copies the result, and turns thrown errors into plain `{code, message, details}` objects.
3. `run.mjs` runs the suite over both transports and compares each case with deep equality, then makes 16 adversarial calls (one per rejected kind) and counts how many the loopback transport rejects.
4. `s18.callback_apis_redesigned` is the number of SDK methods that took a callback and became handler-name registrations.
5. The verdict notes list every place the plain-data rule forced an SDK change, one line each.

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 18
node --test "lib-sdk/*.test.mjs" "spike-18-loopback/*.test.mjs"
node spike-18-loopback/run.mjs
node tools/write-verdict.mjs --spike 18
```

## Fallback

SDK areas that cannot pass plain data get a handle or chunked protocol in the SDK v0 plan.