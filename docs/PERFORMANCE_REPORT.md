# PERFORMANCE_REPORT.md

Measured, not guessed. **Real-device numbers are still missing** — the rows below are from headless Chrome with a *software* GPU (SwiftShader), which is far slower than any phone, so frame times there are meaningless. Draw calls and triangles are real.

## 2026-11-29 · build 0.1 · phone viewport 390×844 @3× · 10:00 game time
| Preset | Scene | Draw calls | Triangles (incl. shadow pass) | Pixel ratio |
|---|---|---|---|---|
| Low | Crash camp / jungle / beach | 91 / 93 / 87 | 530k / 502k / 553k | 0.77 |
| Medium | camp / jungle / beach | 131 / 140 / 142 | 734k / 866k / 849k | 1.35 |
| High | camp / jungle / beach | 152 / 148 / 162 | 889k / 1.01M / 994k | 1.80 |
| Ultra | camp / jungle / beach | 106 / 120 / 141 | 673k / 999k / 857k | 3.0 |

- Load to playable (local server): 1.7 s. JS heap after load: 51 MB. Bundle: 690 KB (≈190 KB gzipped), no other downloads.
- Draw calls are within budget. **Triangles are over the MEDIUM budget (600k)** — main contributors: lite trees in all visible 256 m cells, the 51k-triangle ocean grid and the far-island mesh. Fix planned: far-tree impostors + ocean LOD ring (backlog #2).
- Before the near-pool LOD rework the same High scenes were 1.9–3.7M triangles; the rework cut that by ~70%.

## Still to measure (real devices)
FPS and frame-time stability on: mid-range Android (e.g. Pixel 6a / Galaxy A54), recent iPhone, older iPhone (XR/11), and desktop. Memory on iOS Safari.
