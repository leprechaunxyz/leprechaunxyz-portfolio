# SafeExit — hackathon submission draft

## One-line description

SafeExit is a read-only GnoSwap migration planner that shows which Launchpad deposits, governance withdrawals and rewards may remain tied to an account's original address as Social Login approaches its 31 December 2026 sunset.

## Problem

GnoSwap and Adena announced that Social Login support will end on 31 December 2026. A generic token-balance screen does not tell a user whether their Launchpad principal is still locked, when a governance undelegation becomes collectable, or whether an LP exit checkpoint still pays rewards to the original address.

## Solution

SafeExit accepts a public Gno address and reads live Onyx GnoSwap contract state. It returns a structured report of Launchpad deposits, tier maturities, governance lockup and withdrawal state, GNS/xGNS balances, and a conservative action timeline. It explains when the user must preserve access to the original address instead of assuming assets can be transferred.

## Why Gno

The product is implemented as a Gno realm and composes directly with GnoSwap's Launchpad, governance staker, GNS and xGNS realms. The core data is read from Gno proxy contracts, not reconstructed from a centralized database. The realm renders the report on Gno.land.

## Safety

SafeExit is strictly read-only. It never asks for a seed phrase, private key, email, social-login credential, or wallet connection. It cannot unlock, withdraw, or transfer funds and does not claim that locked positions can be moved to another address.

## Current implementation checklist

- Gno realm source and unit tests: in progress.
- Pinned Onyx dependency workspace and CI: in progress.
- Live Onyx validation with empty and non-empty addresses: not yet verified.
- Onyx deployment and public Render route: not yet done.
- Static entry page: source created; Pages deployment pending.
- Demo video and final DoraHacks submission: not yet done.

Do not submit this draft until all mandatory deployment and testing gates have passed.
