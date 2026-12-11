# Architecture

## Browser checker

```mermaid
flowchart TD
    U[Developer enters package path] --> B[Browser-side readiness checker]
    B --> R1[Onyx RPC 1 / Mainnet RPC]
    B --> R2[Onyx RPC 2]
    R1 --> Q[Aggregate chain evidence]
    R2 --> Q
    Q --> S[Status, package metadata, qfuncs, optional tx, qrender and qeval]
    S --> O{All release conditions pass?}
    O -->|Yes| READY[Ready]
    O -->|No, some evidence| PARTIAL[Partial]
    O -->|No package evidence| BLOCKED[Blocked]
    B -->|RPC unavailable| F[Pages Function gnoweb-only fallback]
    F --> G[Gno web package page]
    G -->|Page renders| PARTIAL
    G -->|Not found / unavailable| BLOCKED
```

The browser queries RPC directly from the visitor's network. The fallback is deliberately advisory: it cannot mark a package ready because a rendered page does not establish the latest package metadata, node sync, transaction execution, or cross-RPC agreement.

## CI release gate

```mermaid
flowchart TD
    D[Package deployment step] --> A[GitHub Action]
    A --> P[Poll configured Gno RPC endpoints]
    P --> M[qpkgmeta_json + qfuncs + optional qeval]
    M --> H[Check sync, height drift, optional tx]
    H --> C{Latest submission live and all checks pass?}
    C -->|No| W[Wait and retry until timeout]
    W --> P
    C -->|Yes| PASS[ready=true; emit report and job summary]
    W -->|Timeout| FAIL[Fail workflow with last observed state]
```

The composite action is read-only. It does not submit `addpkg`, sign transactions, or require a wallet.
