# Deployment guide

ExitMap is a Gno Render realm. The project has two source variants because GnoSwap's Gov Staker proxy API differs between Test13 and mainnet.

- Root package: Test13 hackathon demo. Uses Test13's delegatee-address and GetDelegation getters.
- mainnet/: production mainnet package. Uses mainnet's read-only delegation trees.

Do not deploy one variant to the other network.

## 1. Configure the namespace

Use an address-based namespace to avoid name registration. Replace the module line in both gnomod.toml files with the public address namespace that will sign the addpkg transaction:

    module = "gno.land/r/<your-g1-address>/exitmap"
    gno = "0.9"

The package path passed to gnokey must match the module path exactly.

Never put a private key, seed phrase, key export, or wallet password in this repository or in ChatGPT. The key name below is only a local gnokey keybase label.

## 2. Install the pinned Gno CLI and test both variants

The Test13 and mainnet Gov Staker packages expose different APIs. The check script fetches the pinned Gno toolchain and the pinned chain exports, then lints and tests each source variant against the correct network package snapshot:

    make check

The script uses Gno CLI v1.8.0 and tx-exports commit 1455bd0cbea4b6c0da65365b0a61c50e12be6953. It does not need a wallet or signer.

## 3. Deploy the hackathon demo to Test13

Test13 is the current stable Gno.land testnet and is the recommended hackathon deployment target. Its chain ID is test-13.

RPC: https://rpc.test13.testnets.gno.land:443  
GnoWeb: https://test13.testnets.gno.land

Run the command from the repository root, using the Test13 source variant:

    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid test-13       -remote "https://rpc.test13.testnets.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation output and current gas requirements. If the simulation is valid, repeat the command without the -simulate only flag to broadcast.

Verify the realm render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.test13.testnets.gno.land:443"

Verify package metadata:

    gnokey query vm/qpkgmeta_json       -data "gno.land/r/<your-g1-address>/exitmap"       -remote "https://rpc.test13.testnets.gno.land:443"

Open the deployed realm at:

    https://test13.testnets.gno.land/r/<your-g1-address>/exitmap

## 4. Deploy the production mainnet variant

Mainnet uses chain ID gnoland1. The mainnet source variant is in the mainnet/ directory and must be deployed from that directory.

RPC: https://rpc.gno.land:443  
GnoWeb: https://gno.land

    cd mainnet
    gnokey maketx addpkg       -pkgpath "gno.land/r/<your-g1-address>/exitmap"       -pkgdir "."       -gas-wanted 10000000       -gas-fee 10000ugnot       -chainid gnoland1       -remote "https://rpc.gno.land:443"       -simulate only       YOUR_LOCAL_KEY_NAME

Review the simulation, then repeat without -simulate only to broadcast. Mainnet has no faucet; the deployer must already have the required GNOT for transaction fees and storage deposit. Do not proceed if the simulation shows an unexpected storage cost.

Verify the mainnet render:

    gnokey query vm/qrender       -data "gno.land/r/<your-g1-address>/exitmap:"       -remote "https://rpc.gno.land:443"

Open the deployed realm at:

    https://gno.land/r/<your-g1-address>/exitmap

## 5. After deployment

Record the Test13 and mainnet realm URLs separately. The report header identifies its chain. Test13 is test data and must never be presented as a user's mainnet position report.

Verify one address with known positions and one address with no positions on each deployment. Never publish a real user's public address in the demo without their permission.
