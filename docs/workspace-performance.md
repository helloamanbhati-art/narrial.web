# Workspace load and Instagram reply measurements

Local measurements on 2026-12-30 with Node 22.23.3. The production build uses Vite's gzip report. The queue timing uses mocked delivery and inquiry functions.

| Measurement | Before | After | Change kept |
| --- | ---: | ---: | --- |
| Initial JavaScript, gzip | 192.59 kB | 123.67 kB | Load marketing animations and editors on demand |
| Initial CSS, gzip | 52.71 kB | 44.41 kB | Defer editor styles and load the font stylesheet separately |
| Initial summary requests on Home | 2 | 1 | Share the result with the sidebar and Stats |
| Unused Instagram profile reads on a connected Home | 1 | 0 | Remove the background request whose result could never render |
| Serial query stages after summary authorization | 3 | 1 | Start totals, automations and readiness queries together |
| Daily model usage queries per verified price question | 1 | 0 | Check usage only when a model call is needed |
| Idle DM runner pickup in a local comparison | 1,488 ms | 2 ms | Notify the embedded runner after the webhook batch commits |

The timing comparison injected work about 10 ms into the 1,500 ms idle poll interval, close to the longest polling wait. It measures time to the next queue check. Actual delivery also depends on database latency, backlog, any requested delay, model calls and Instagram. Separate worker processes still poll independently.

Run `npm run build:frontend` to check entry sizes. The DM runner test checks pickup by the next event loop turn. The sales acceptance tests exercise signature checks, duplicate events, verified answers, workspace isolation and delivery with a local database and simulated provider.
