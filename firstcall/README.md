# FirstCall

**Your first Gno.land transaction. No guesswork.**

FirstCall is a guided first-run experience for Gno.land. It helps a newcomer connect Adena, confirm the current Onyx testnet, request test GNOT from the official Faucet Hub, verify that funds arrived, and complete one real on-chain call.

It does not replace Gno Playground, Faucet Hub, or the official documentation. It connects those pieces into one verified journey.

## The flow

1. **Connect Adena** — request an explicit connection and read the public account address and wallet chain ID.
2. **Verify Onyx** — confirm the wallet and RPC are on `onyx-1`.
3. **Get test GNOT** — open the official Faucet Hub and check the public bank balance after the request.
4. **Make the first call** — explicitly approve one `Ping()` call to the FirstCall realm. The realm records the caller's public address once; it does not transfer tokens or grant permissions.
5. **Verify completion** — read `HasCalled(address)` from the realm and show the transaction hash and public realm URL.

## Safety

- No seed phrase, private key, or wallet backup is ever requested.
- The app reads only public chain data through a same-origin Pages Function.
- The RPC proxy allowlists only `status`, `tx`, and read-only queries for the account balance and FirstCall state.
- Faucet requests remain on the official Faucet Hub, including its captcha and rate limits. FirstCall does not automate or bypass them.
- The only transaction is a user-approved `Ping()` call to the fixed FirstCall realm. Adena displays the transaction before approval.
- The realm stores the caller's public address on-chain. Users are told before signing.
- RPC errors are shown as “could not verify,” not as proof that a step failed.

## Networks and services

- Onyx chain ID: `onyx-1`
- RPC: `https://rpc.onyx.testnets.gno.land:443`
- Official Faucet Hub: `https://faucet.gno.land/`
- Onyx faucet health endpoint: `https://faucet.onyx.testnets.gno.land/health`
- Official Playground: `https://play.gno.land/`

## Local development

This is a Cloudflare Pages app with Pages Functions. From this directory:

```sh
npx wrangler pages dev .
```

The app's live chain checks use `/api/rpc` and `/api/faucet-health`. A plain static file server will render the interface but will not provide the Pages Functions.

## Gno realm

The realm source is under `r/g1youraddress/firstcall`. Its namespace is a placeholder until the deployer's public Gno address is supplied and the package is published to Onyx. The realm's state is intentionally small:

- `Ping()` records a caller's first interaction once.
- `HasCalled(address)` is a read-only per-address check.
- `TotalFirstCalls()` returns the number of distinct first callers.
- `Render()` exposes a public realm page.

## Why this exists

Gno's UX research identifies setup friction and testnet funding as points where builders can drop off ([#5459](https://github.com/gnolang/gno/issues/5459)). A later onboarding audit describes the need for a working demo within two hours and gaps in starter templates/full-stack examples ([#6280](https://github.com/gnolang/gno/issues/6280)). The current quickstart still asks a new builder to choose a network, request test funds, separately verify the balance, then deploy and call ([official guide](https://docs.gno.land/builders/getting-started/)).

FirstCall makes that journey observable and sequential. It is not an editor, a competing faucet, or a general-purpose network status dashboard.

## Hackathon

Built for the Gnome Tavern Hackathon. Final submission requirements include a deployed Gno realm/package on Onyx, a public repository, README, demo video, and short description.
