# SafeExit Gno realm

This directory contains the primary Gno-native application component. It reads the GnoSwap Launchpad and governance proxy realms and renders a public-address migration report. It does not expose write methods.

## Configure the module path

The checked-in gnomod.toml uses the syntactically valid placeholder namespace g1youraddress. Before deploying, replace it with the team's own public Gno address:

    gno mod init gno.land/r/<your-g1-address>/safeexit

Run this command from the realm directory. Update the realmPath constant in safeexit.gno and REALM_BASE in web/index.html to the same deployed path. Never provide a private key or seed phrase to this project.

## Format and test

    gno fmt ./...
    gno lint ./...
    gno test ./...

The CI workflow additionally runs the pinned Onyx-export compatibility script.

## Deploy to Onyx

Use the owner's local gnokey signer. The command below is a template; substitute the public address and local key name.

    PKGPATH="gno.land/r/<your-g1-address>/safeexit"
    gnokey maketx addpkg \
      -pkgpath "$PKGPATH" \
      -pkgdir . \
      -chainid onyx-1 \
      -remote https://rpc.onyx.testnets.gno.land:443 \
      <your-local-key-name>

After inclusion, verify the package metadata and Render output. The web entry page routes to the realm's account report.

## Safety boundary

SafeExit accepts only public addresses and uses read-only cross-realm getters. It does not call Undelegate, CollectUndelegatedGns, UnStakeToken, CollectReward or token-transfer methods.
