# Deployment guide

ExitMap is a single Gno Render realm source that supports the current Onyx / Test17 testnet and Gno.land mainnet. The pinned 11 December 2026 GnoSwap exports expose compatible Launchpad, Gov Staker and LP-staker APIs on both networks.

## 1. Configure the namespace

Use an address-based namespace to avoid name registration. Replace the module line in gnomod.toml with the public address namespace that will sign the addpkg transaction:

    module = "gno.land/r/<your-g1-address>/exitmap"
    gno = "0.9"

The package path passed to gnokey must match the module path exactly.

Never put a private key, seed phrase, key export, or wallet password in this repository or in ChatGPT. The key name below is only a local gnokey keybase label.

## 2. Install the pinned Gno CLI and test both networks

The check script fetches the pinned Gno toolchain and the pinned chain exports, then lints and tests the same source against Onyx and mainnet:

    make check

The script uses Gno CLI v1.8.0 and tx-exports commit 6082a8408c45aed9a62c97fb599b778bb96b722f. It does not need a wallet or signer.

## 3. Deploy the hackathon demo to Onyx / Test17

Onyx / Test17 is the current Gno.land testnet and is the recommended hackathon deployment target. Its chain ID is onyx-1. The current network matrix is maintained in the [Gno repository](https://github.com/gnolang/gno/blob/master/docs/resources/gnoland-networks.md).

RPC: https://rpc.onyx.testnets.gno.land:443  
GnoWeb: https://onyx.testnets.gno.land

Run from the repository root:

    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid onyx-1       -remote "https://rpc.onyx.testnets.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation output and current gas requirements. If the simulation is valid, repeat the command without the -simulate only flag to broadcast.

Verify the realm render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.onyx.testnets.gno.land:443"

Verify package metadata:

    gnokey query vm/qpkgmeta_json       -data "gno.land/r/<your-g1-address>/exitmap"       -remote "https://rpc.onyx.testnets.gno.land:443"

Open the deployed realm at:

    https://onyx.testnets.gno.land/r/<your-g1-address>/exitmap

## 4. Deploy the production mainnet instance

Mainnet uses chain ID gnoland-1. Deploy the same source and package path to mainnet only after the Onyx demo passes the runbook.

RPC: https://rpc.gno.land:443  
GnoWeb: https://gno.land

    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid gnoland-1       -remote "https://rpc.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation, then repeat without -simulate only to broadcast. Mainnet has no faucet; the deployer must already have the required GNOT for transaction fees and storage deposit. Do not proceed if the simulation shows an unexpected storage cost.

Verify the mainnet render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.gno.land:443"

Open the deployed realm at:

    https://gno.land/r/<your-g1-address>/exitmap

## 5. After deployment

Record the Onyx and mainnet realm URLs separately. The report header identifies its chain. Onyx is test data and must never be presented as a user's mainnet position report.

Verify one address with known positions and one address with no positions on each deployment. Never publish a real user's public address in the demo without their permission.
