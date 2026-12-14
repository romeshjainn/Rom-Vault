# RomOS testing plan

Status: stages 1-4 passed on 2026-12-14, except the unticked line. Results: [FINAL_REPORT.md](FINAL_REPORT.md). Stages 5 and 6 are yours.
Stages 1-4 use sample data only. Any bug found is fixed, gets a test, and its stage is rerun.

## 1. Automated (Claude)
- [x] Fix the 5 lint errors, then typecheck and lint clean
- [x] Full test suite passes
- [x] Production build passes

## 2. Money and data safety (Claude) - most important
- [x] Salary: bank credited once, PF updated once, next month set; receiving twice does nothing; Undo restores all
- [x] Total Money: PF counted once; cards, debts and "owed to me" never added
- [x] Money Owed: part payment, settle, Undo; old entries move over without duplicates
- [x] SMS: no double count with unsynced phone edits; same SMS twice = one transaction
- [x] Old backup restores; new backup restores with debts, PF and photo
- [x] A device on the old version still gets Money Owed entries after it updates

## 3. Security review (Claude)
- [x] Lock: one prompt per lock; Stay Unlocked and auto-lock follow settings; new recovery key flow
- [x] Widgets: no amounts unless allowed; data deleted on sign-out and wipe
- [x] APK installer: refuses a wrong checksum, signing key or older version
- [x] Error log holds no passwords, numbers or amounts; migration status is owner-only

## 4. Screens (Claude, in a browser)
Each at 375 / 768 / 1280, light and dark: no cut-off text, sideways scroll or console errors.
- [x] Dashboard, Money, Bills & Dates
- [x] Bank, debit and credit cards (flip, filters)
- [x] Documents (pins, missing info, scanner, image to PDF), Vehicles
- [x] Passwords (eye button, logos), Email & Mobile
- [x] Settings (all 6 sections, old links), About
- [ ] Main screens open offline (covered by service worker tests only, not tried in a browser; check on your phone)

## 5. Going live (you, with Claude guiding)
1. [ ] Export a backup and check that it opens
2. [ ] Check the database has migration history, **then** run `npx supabase@latest db push --remote` (2 new migrations)
3. [ ] Deploy, then open the updated app on every device
4. [ ] About > Migrations: apply "Money Owed"
5. [ ] Build the signed APK on GitHub ([RELEASING_ANDROID.md](RELEASING_ANDROID.md)) and install it by hand this once

## 6. On your phone (you, about 15 minutes)
- [ ] Open, lock, reopen: fingerprint asked **once**
- [ ] Stay Unlocked survives a restart
- [ ] SMS sync: balances match your bank
- [ ] Mark a salary as received, check the bank and PF balances, then Undo
- [ ] Scan a paper, save it as a PDF, open and share it
- [ ] Add both widgets; amounts stay hidden until allowed; sign out clears them
- [ ] Salary, recharge and bill reminders arrive
- [ ] Profile picture shows on a second device

## Done when
Stages 1-4 pass with no open money, security or data-loss bug, and you have ticked stage 6.
Not blocking: 54 logos still show a monogram until their SVGs are added.
