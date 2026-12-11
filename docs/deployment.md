# Deployment guide

ExitMap is a Gno Render realm. The same source supports two separate deployments because the GnoSwap proxy packages exist on both Onyx and mainnet.

## 1. Configure the namespace

Use an address-based namespace to avoid name registration. Replace the module line in gnomod.toml with the public address namespace that will sign the addpkg transaction:

    module = "gno.land/r/<your-g1-address>/exitmap"
    gno = "0.9"

The package path passed to gnokey must match the module path exactly.

Never put a private key, seed phrase, key export, or wallet password in this repository or in ChatGPT. The key name below is only a local gnokey keybase label.

## 2. Run local checks

Use the pinned Gno CLI version from the workflow:

    go install github.com/gnolang/gno/gnovm/cmd/gno@v1.8.0
    gno fmt -w .
    gno lint ./...
    gno test ./...

## 3. Deploy the hackathon demo to Onyx

Onyx is the current Gno testnet and is the recommended first deployment target. Use testnet funds from the official faucet.

    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid onyx-1       -remote "https://rpc.onyx.testnets.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation output and current gas requirements. If the simulation is valid, repeat the command without the -simulate only flag to broadcast.

Verify the realm render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.onyx.testnets.gno.land:443"

Verify the package metadata:

    gnokey query vm/qpkgmeta_json       -data "gno.land/r/<your-g1-address>/exitmap"       -remote "https://rpc.onyx.testnets.gno.land:443"

## 4. Production deployment to mainnet

The mainnet instance is required to inspect real mainnet GnoSwap user positions. Do not mistake an Onyx report for a mainnet report.

After the Onyx demo has passed the runbook, deploy the same package path to mainnet:

    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid gnoland-1       -remote "https://rpc.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation, then repeat without -simulate only to broadcast. Mainnet has no faucet; the deployer must already have the required GNOT for transaction fees and storage deposit. Do not proceed if the simulation shows an unexpected storage cost.

Verify the mainnet render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.gno.land:443"

The realm reads runtime.ChainID() and labels mainnet as gnoland-1 and Onyx as onyx-1. It refuses unknown networks.

## 5. After deployment

Record both realm URLs separately:

- Onyx demo: https://on.onyx.testnets.gno.land/r/<your-g1-address>/exitmap
- Mainnet: https://gno.land/r/<your-g1-address>/exitmap

Use the exact URLs returned by the network after deployment. Verify one address with known positions and one address with no positions. Never publish a real user's public address in the demo without their permission.
