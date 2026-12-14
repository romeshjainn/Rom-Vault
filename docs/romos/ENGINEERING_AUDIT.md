# RomOS post-implementation engineering audit (user's brief, 2026-12-14)

An engineering task, not a UI redesign. Runs together with `TESTING_PLAN.md`.

1. **Database and migrations:** audit schemas, models, relationships, local storage. Safe, versioned migrations. Preserve user data, encryption, offline. Upgrades without reinstall or reset. Test migrations on existing and fresh installs.
2. **GitHub Actions, Android CI/CD** (GitHub-hosted runners). On every push to `main`: install, lint, typecheck, tests; build the production web app; sync Capacitor; detect whether native changes need a new build; signed APK/AAB when required; publish compatible web changes through OTA. Also manual builds and release triggers. Dependency caching, reproducible installs, GitHub Secrets for signing.
3. **OTA:** audit and improve, don't replace. Automatic checks and notifications; download and install in the app; integrity and compatibility validation; boot confirmation and automatic rollback; recovery from failed updates; version and channel tracking; Production and Preview channels if practical. Web changes use OTA; native plugins, permissions, Gradle and Android code need a new APK/AAB. No unnecessary paid services.
4. **Cleanup:** remove genuinely unused files, dependencies, dead code; consolidate duplicates; folders, naming, imports; obsolete configs and scripts; bundle size, startup, re-renders. Verify dynamic imports, routes, native integrations, migrations and runtime references before deleting. Don't restructure working architecture.
5. **Testing:** TypeScript, ESLint, production builds; migrations and data preservation; encryption, backup/restore; OTA install and rollback; financial calculations; offline; fresh installs and existing-user upgrades. Fix what is found.
6. **Docs:** architecture and folders; database and migrations; OTA; GitHub Actions and Android builds; secrets and environment variables; deployment and troubleshooting.
7. **Final report:** database changes; cleanup and dependencies; CI/CD and Android builds; OTA and rollback; required GitHub configuration and secrets; tests run and results; manual steps and known issues.

Rules: audit before modifying; understand before replacing; preserve data, encryption, offline and features; avoid needless dependencies and paid infrastructure; never claim something works without testing it; document anything needing the user's permission or manual configuration.

End goal: a clean, maintainable, offline-first Android app where pushing to GitHub builds releases and delivers compatible OTA updates without repeated APK installs.
