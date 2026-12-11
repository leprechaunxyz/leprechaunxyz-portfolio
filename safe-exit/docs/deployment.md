# SafeExit deployment guide

## 1. Set the namespace

The checked-in module path is a placeholder. From the SafeExit repository root, replace it with the team's public Onyx address:

    cd r/g1youraddress/safeexit
    gno mod init gno.land/r/<your-g1-address>/safeexit

Update the realmPath constant in safeexit.gno and the REALM_BASE constant in web/index.html to the same package path. The deployer address is public information; no private key is needed to prepare the build.

## 2. Run the pinned verification

From the safe-exit directory:

    make fmt
    make lint
    make test

The CI workflow assembles a local Gno workspace from the pinned Onyx tx-exports commit and runs the formatter, linter and Gno tests against those dependency sources.

## 3. Fund the deployer

Use the official Onyx faucet with the public address. Keep the signing key in the owner's local keybase. Never paste the seed phrase or private key into SafeExit, GitHub, Notion or Discord.

## 4. Deploy the realm

From the package directory, use the local key name:

    PKGPATH="gno.land/r/<your-g1-address>/safeexit"
    gnokey maketx addpkg \
      -pkgpath "$PKGPATH" \
      -pkgdir . \
      -chainid onyx-1 \
      -remote https://rpc.onyx.testnets.gno.land:443 \
      <your-local-key-name>

Wait for inclusion, then query package metadata and open the Render route:

    https://gno.land/r/<your-g1-address>/safeexit/

## 5. Publish the entry page

Configure Cloudflare Pages to publish the safe-exit/web directory as a static site. Before deployment, confirm the REALM_BASE constant points to the deployed Onyx realm path. The entry page collects only a public address and redirects to the realm's account report.

## 6. Verify both routes

- Empty address route: the realm home page renders the safety and scope explanation.
- Public account route: the summary page shows live GNS/xGNS balances, the current governance lockup, and links to paginated Launchpad and governance reports.
- Deposit report: the latest 25-ID page resolves and filters deposits by recorded owner.
- Governance report: the user-specific delegation tree and withdrawal records resolve.
- The report is not marked complete if a source query fails; check the visible coverage warnings.

A source commit or a successful static Pages deployment is not proof that the Gno realm is live. Record the actual Onyx package path, addpkg transaction hash, package status and Render URL in the canonical Notion log.
