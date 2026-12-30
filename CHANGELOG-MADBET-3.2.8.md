# MadBet 3.2.8

- Refined premium maintenance state for games awaiting updates.
- Added Malagasy phone number field during registration; the number is sent as Auth user metadata and enrolled through the existing `madbet_update_my_phone` RPC after sign-in. The existing phone lock and reserved-number rules remain authoritative.
- Replaced the cash request sequence with SMS-first gating: the deposit/withdrawal RPC is not called until the user returns from the SMS composer and confirms sending. For withdrawals, no request is created and no wallet reservation/debit is made before that confirmation.
- Added premium green accents and horizontally swipeable game rails to Découvrir catalogue categories.
- Kept the existing 18+ confirmation checkbox; added MadBet help contact to the Auth page footer with copyright and version.

## Important limitation
A web app cannot independently verify that an SMS was actually sent by the carrier or messaging app. The flow therefore requires the user to return and attest that the SMS was sent; the server-side cash request is created only after that confirmation. A carrier/provider delivery receipt integration would be required for cryptographic proof of delivery.

## Deployment
No new SQL migration is included. The existing 3.2.6 account-deletion/phone-lock migration must already be applied because registration saves the number through `madbet_update_my_phone`.
