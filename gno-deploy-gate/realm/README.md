# Deploy Gate probe realm

This is the Gno-native reference realm shipped with Deploy Gate. It gives builders and judges a real Gno package to deploy and verify, rather than relying only on a JavaScript mock.

## What it exposes

- `Health()`: read-only string result, expected to be `ok`.
- `Version()`: read-only version string, currently `0.1.0`.
- `Render(path)`: gnoweb page for a human-readable smoke check.

The browser checker and GitHub Action can call `Health()` or `Version()` through `vm/qeval`. These are read-only queries and do not sign or submit transactions.

## Set your deployer namespace

The checked-in `gnomod.toml` uses `gno.land/r/demo/deploygate_probe` as a local/test placeholder. Before deploying, initialize the module with your own address-based namespace:

```sh
gno mod init gno.land/r/<your-g1-address>/deploygate_probe
```

Run this command from this directory. It writes the correct `gnomod.toml` for your namespace. Do not deploy to the placeholder `demo` namespace.

## Format and test

Install the official Gno toolchain, then run:

```sh
gno fmt ./...
gno lint ./...
gno test ./...
```

## Deploy to Onyx

Use your own local `gnokey` key and funded Onyx testnet account. Never paste a mnemonic or private key into Deploy Gate, GitHub, Notion, Discord, or this repository.

```sh
PKGPATH="gno.land/r/<your-g1-address>/deploygate_probe"
gnokey maketx addpkg \
  -pkgpath "$PKGPATH" \
  -pkgdir . \
  -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 \
  <your-local-key-name>
```

After the transaction is included, use Deploy Gate with:

- Package path: your `$PKGPATH`
- Network: Onyx Testnet
- Read-only function check: `$PKGPATH.Health()`

The expected result is `Health()` returning `ok` on each configured RPC endpoint. The realm's Render page is optional; Deploy Gate does not require every realm to implement Render.

## Scope

This realm is a deterministic reference probe and demo fixture. It is not an access-control system, an oracle, or proof that arbitrary application business logic is secure.
