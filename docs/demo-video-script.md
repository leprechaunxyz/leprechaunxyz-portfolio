# ExitMap demo video script

Target length: 2:30–2:50. Keep the screen recording under three minutes. Record the deployed Onyx / Test17 realm, not a local mockup.

## Before recording

- Replace the namespace placeholder in the deployment guide and deploy to Onyx.
- Use a public Onyx address with a real Launchpad deposit or governance delegation. Do not fabricate activity or use a private key in the video.
- Keep the browser address bar visible long enough to establish that this is a live Gno.land testnet realm.
- Make sure the report header says Onyx / Test17 and the address is a public address you have permission to show.
- If no testnet address with positions is available, record the honest empty-state and explain the limitation. Do not imply that an empty report is a full wallet scan.

## Shot list and voiceover

### 0:00–0:20 — Problem

**Screen:** Title card, then the deployed ExitMap realm.

**Voiceover:**  
“When Social Login support ends, moving liquid tokens is only one part of the job. GnoSwap Launchpad deposits and governance withdrawals have their own maturity dates, original-owner restrictions and lockups. ExitMap turns those rules into a read-only exit plan.”

### 0:20–0:40 — Address input

**Screen:** Show the Onyx / Test17 network label and the native GnoWeb address form. Paste the public demo address and submit.

**Voiceover:**  
“ExitMap needs only a public Gno address. It never asks for a wallet connection, seed phrase or private key, and it never submits a transaction.”

### 0:40–1:20 — Readiness result

**Screen:** Show the Exit readiness status at the top, then the Launchpad summary and first deposit records.

**Voiceover:**  
“The result starts with a clear decision. Launchpad deposits are checked against their recorded depositor, their principal, tier and maturity are shown, and maturities are compared with the announced sunset window. The scan is paginated, so the report makes its coverage explicit instead of claiming a partial scan is complete.”

### 1:20–1:55 — Governance exit plan

**Screen:** Open Governance. Show the live undelegation lockup, conservative latest date, delegation amounts and withdrawal records.

**Voiceover:**  
“Governance timing is read from the deployed Gov Staker contract. ExitMap calculates a conservative planning date from the live lockup, then distinguishes locked withdrawals from amounts collectable now. If a contract read fails or a record cap is reached, the result is marked incomplete rather than presented as a clean bill of health.”

### 1:55–2:20 — LP handoff

**Screen:** Show the LP handoff section and the chain-specific gsdash link. On Onyx, show the address-namespaced community dashboard.

**Voiceover:**  
“ExitMap does not clone the existing LP dashboard. It links to the chain-specific gsdash deployment and explains the exit checkpoint: the NFT returns to the original owner, while checkpoint rewards remain payable to that original address. The dashboard is experimental and unaudited, so it is a secondary reference.”

### 2:20–2:45 — Support packet and safety

**Screen:** Scroll to the copyable support packet and show the repository README.

**Voiceover:**  
“Finally, the report produces a support-ready summary based on public chain state. ExitMap does not recover accounts or bypass contract rules. It helps users understand what they need to move, what they need to wait for and what they need to ask GnoSwap support.”

## Final frame

Show:
- Live Onyx realm URL.
- Public GitHub repository.
- “Read-only. No keys. No transactions.”

Do not show private keys, seed phrases, wallet passwords, or any address without permission.
