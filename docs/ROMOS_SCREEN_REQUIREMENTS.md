# RomOS – Screen-wise Requirements

## 1. Dashboard

- Show only 3 primary financial statistics:
  - Total Money.
  - Credit Card Liabilities (total outstanding credit card dues).
  - Money You Owe (personal debts excluding credit card liabilities).
- Remove Coming Up section if unnecessary.
- Remove Recent Activities.
- Remove Security section.
- Add compact Quick Actions:
  - Backup.
  - Enable/Disable Offline Mode.
  - Change Master Password.
  - Stay Unlocked preference.
- Show upcoming salary reminder when configured.
- Display expected salary amount, salary date and linked bank account.
- Provide "Mark as Received" action.
- On marking salary as received, allow confirmation of PF contribution.
- Credit the selected bank account and update PF records.
- Keep the dashboard minimal and avoid unnecessary visual clutter.

## 2. Documents

- Show missing information directly on document cards.
- Clearly identify missing fields without requiring users to open documents.
- Add option to pin urgent documents.
- Allow a maximum of 5 pinned documents.
- Always show pinned documents at the top.
- Remove Share Document from the sidebar.
- Keep document-sharing functionality inside the Documents section only.
- Add a document scanner similar to OKEN for scanning and adding documents.
- Add Image to PDF functionality.
- Allow users to select and unselect images before generating a PDF.
- Provide an option to save the generated PDF against the original document.
- Allow the generated PDF to be shared.
- Keep generated PDFs organized with their related documents.

## 3. Bills & Dates

- Integrate the existing Money Owed functionality from the Money section.
- Display pending amounts and relevant due dates.
- Avoid duplicate records.
- Introduce Salary Management.
- Allow salary configuration:
  - Salary amount.
  - Expected salary date.
  - Linked bank account.
  - Optional PF contribution.
  - Reminder preferences.
- Show salary reminders on the dashboard.
- Provide "Mark as Received" action.
- On salary confirmation:
  - Credit the selected bank account.
  - Record PF contribution.
  - Update total money.
  - Update PF balance.
  - Maintain transaction history.
- Avoid double-counting PF.
- Add recharge options under bill dues.
- Allow setting a recharge expiry/reminder date.
- Provide a "Remind me until" or "Remind me on" date option to track recharge validity and expiry.
- Support reminders for relevant recurring bills and payments.

## 4. Vehicle

- Display all vehicle-related documents at the top for quick access.
- Include Driving Licence (DL).
- Make important documents accessible without unnecessary navigation.
- Keep document information organized by vehicle.

## 5. Money

- Completely reorganize the Money section to make it simple and understandable.
- Organize categories into:
  - Bank Accounts.
  - Credit Cards.
  - Debit Cards.
  - Wallets.
  - PF & Investments.
  - Money Owed.
- Give users the ability to customize the order of categories.
- Implement drag-and-drop reordering.
- Save preferred ordering across sessions.
- Provide an option to restore the default order.
- Add PF as a dedicated asset/account category.
- Maintain:
  - Total PF balance.
  - Employee contributions.
  - Employer contributions (if entered).
  - Contribution history.
  - Manual balance adjustments.
- Avoid double-counting PF.
- Maintain a consistent financial transaction system for salary, PF contributions, personal lending, repayments and bank transfers.
- Ensure accurate total money calculations.
- Maintain proper separation between assets and liabilities.

### Money – SMS Payment/Bank Sync

- Fix unnecessary or unexpected sync issues.
- Improve the efficiency and reliability of payment synchronization from SMS.
- Avoid duplicate transactions.
- Ensure the system processes only relevant new SMS records.
- Improve synchronization logic so it does not repeatedly process already handled messages.
- Maintain accurate bank balances and transaction history.

## 6. Bank Accounts

- Use actual bank logos instead of generic initials.
- Support popular banks such as AU Small Finance Bank, ICICI, HDFC, SBI, Axis, Kotak, etc.
- Make bank identification possible at a single glance.
- Maintain consistent logo sizes and positioning.
- On tapping a bank card, reveal account information using the existing flip-card interaction.
- Keep the interaction consistent with Credit and Debit Cards.
- Avoid hiding important information inside multiple accordions.
- Organize account information into:
  - Account Overview.
  - Account Information.
  - Custom Fields.
  - Additional Details.
- Display relevant information in a clean, organized and readable layout.
- Ensure bank balances are clearly associated with the correct bank account.

## 7. Debit Cards

- Follow the same design language as Bank Accounts.
- Show account/card information first.
- Organize linked bank information clearly.
- Display card details in a structured layout.
- Use the same card interaction and visual language as Bank Accounts.
- Avoid unnecessary accordions.
- Make custom fields easily accessible.

## 8. Credit Cards

- Add compact quick filter tabs:
  - All.
  - Visa.
  - Mastercard.
  - RuPay.
  - Amex.
  - Other supported networks.
- Follow the same design system as Bank Accounts and Debit Cards.
- Show important account/card information first.
- Make credit limit, outstanding balance, available limit and utilization easy to understand.
- Maintain consistent flip-card interactions.
- Clearly show which card has outstanding dues.
- Display the due amount against the corresponding credit card.
- Display the last payment due date for each card.
- Make card-wise outstanding amounts and due dates accessible at a glance.

## 9. Email & Mobile

- Avoid duplicate password storage.
- When an email or mobile account is associated with an existing entry in Passwords, automatically display the corresponding saved password.
- Do not create duplicate password records.
- Provide a "View in Passwords" shortcut.
- Clicking it should navigate directly to the relevant password entry.
- Allow users to access complete password information in the Passwords section.
- Both modules should reference the same underlying password record.

## 10. Passwords

- Replace generic first-letter account icons with actual brand/service logos.
- Use a maintained icon/logo package or a curated local logo asset library.
- Cover popular services, including:
  - Instagram.
  - Google.
  - Facebook.
  - WhatsApp.
  - Amazon.
  - LinkedIn.
  - GitHub.
  - Netflix.
  - Microsoft.
  - Apple.
  - YouTube.
  - Twitter/X.
  - Banking applications.
  - Shopping platforms.
  - Government portals.
  - Developer tools.
  - Entertainment platforms.
  - Other commonly used services.
- Use locally bundled assets wherever possible so logos remain available offline.
- Fix the password visibility eye button.
- The eye button currently behaves inconsistently.
- Sometimes it does not work correctly and sometimes moves down when clicked.
- Fix its positioning and interaction.
- Ensure the password visibility toggle works consistently across all password forms.

## 11. Settings

### Profile
- Add profile picture upload.
- Allow users to change or remove their profile picture.
- Keep existing profile information.

### Security
- Move Privacy-related settings into Security.
- Keep all security-related controls together:
  - Master Password.
  - App Lock.
  - Biometric Authentication.
  - Auto-lock.
  - Stay Unlocked.
  - Other security-related preferences.

### Data & Offline
- Combine related settings into one understandable section:
  - Data Backup.
  - Restore Backup.
  - Offline Mode.
  - Encrypted Offline Storage.
  - Backup Status.

### Cleanup
- Remove Privacy as a separate settings section.
- Remove Add Sample Data option.
- Simplify the entire Settings section.

### Lock Behaviour
- Fix the issue where the application asks for the Master Password twice or displays two separate lock prompts.
- There should be only one consistent application lock mechanism.
- Stay Unlocked should remain active according to the user's selected settings.
- The lock should only behave according to the configured security preferences.
- Avoid unnecessary repeated authentication prompts while maintaining security.

## 12. About

### Database Migrations
- Make all available database migrations visible in the About section.
- Display migrations that are pending and need to be applied.
- Provide an option to apply a migration by clicking it.
- After successful application, reflect its updated status.
- If there are no pending migrations, display "No migrations available".
- Clearly indicate migration status.
- Handle migration failures safely.
- Maintain a migration history so users can understand which migrations have been applied.
- Do not apply migrations silently or unexpectedly.

### Error Logs
- Add an error log section.
- Show error logs only.
- Do not clutter this section with ordinary application activity or informational logs.
- Store useful error information that can help identify and fix issues later.
- Avoid logging passwords, financial secrets or other sensitive information.
- Provide appropriate log management and clearing functionality.

## 13. Android Widgets

Add Android home-screen widgets.

### Bank Account Widget
- Display bank account balance.
- Clearly identify which bank account the displayed balance belongs to.
- Support selecting which account should appear in the widget.
- Allow multiple account widgets where supported.

### Credit Card Widget
- Display which credit card has outstanding dues.
- Show the outstanding amount.
- Show the payment due date / last payment date.
- Clearly identify the corresponding credit card.
- Allow selecting which credit card should appear in the widget.

- Widgets should use the latest available local data.
- Respect the application's security and privacy settings.
- Avoid exposing sensitive financial information on the home screen without user control.
- Ensure widget functionality works within Android platform limitations.

## 14. Application Updates / OTA

- Add an option inside the application to fetch the latest available build.
- Allow the application to check for and fetch the latest compatible build without requiring a new push to the main branch each time.
- Reflect available updates inside the application.
- Show the available build/version information.
- Provide an option to fetch or install the update.
- Avoid requiring manual APK downloads and installations for compatible OTA updates.
- Maintain compatibility checks between the native Android shell and the OTA bundle.
- If a new native Android build is required, provide the appropriate update notification and installation workflow.
- Preserve existing OTA update and rollback functionality.

## 15. Global UI/UX Improvements

Apply improvements across the entire application.

- Clear and predictable navigation.
- Consistent typography hierarchy.
- Consistent card dimensions and spacing.
- Clean forms with logically grouped fields.
- Fewer unnecessary accordions.
- Contextual actions instead of clutter.
- Meaningful and recognizable icons.
- Helpful and minimal empty states.
- Consistent mobile experience.
- Smooth and consistent interactions.
- Maintain a premium, modern, minimal and understandable interface.

## 16. Shared Design System

Establish one consistent design language for:

- Bank Accounts.
- Credit Cards.
- Debit Cards.
- Wallets.
- Investment Accounts.
- Documents.
- Passwords.

Maintain consistent:

- Card dimensions.
- Border radius.
- Spacing.
- Typography.
- Flip animation.
- Information hierarchy.
- Action placement.

Create reusable components wherever possible rather than independently redesigning each module.

## 17. Shared Architecture & Data Integrity

### Unified Account Detail Template
- Create a reusable account-detail layout for Bank Accounts, Credit Cards and Debit Cards.
- Use configurable fields for each account type.
- Maintain consistent design and behaviour.

### Unified Financial Transaction System
- Salary, PF contributions, personal lending, repayments and bank transfers should use a consistent transaction system.
- Prevent duplicate transactions.
- Prevent incorrect balance calculations.
- Maintain proper transaction history.
- Ensure accurate total money calculations.
- Correctly separate assets and liabilities.

### General Development Requirements
- Do not break existing functionality.
- Do not create duplicate financial records.
- Maintain existing encryption and local data-storage architecture.
- All new features should work offline wherever applicable.
- Avoid unnecessary dependencies.
- Reuse existing components and services.
- Maintain backward compatibility with existing user data.
- Test financial calculations thoroughly.
- Preserve existing OTA functionality.
- Preserve existing data structures unless migrations are necessary.
- Do not replace working functionality merely to achieve visual changes.

## 18. Additional Global Requirements

- Audit the entire application for unnecessary complexity and inconsistencies.
- Improve usability and information accessibility across all screens.
- Keep related information connected rather than creating duplicate records.
- Maintain offline-first functionality.
- Preserve data integrity and security.
- Ensure the application remains maintainable as new modules are introduced.

## 19. Implementation Priorities

### Phase 1 – Core Experience
- Dashboard redesign.
- Money section restructuring.
- Bank Accounts redesign.
- Credit Cards redesign.
- Debit Cards redesign.
- Shared financial card design system.

### Phase 2 – Financial Improvements
- Salary Management.
- PF Tracking.
- Bills & Dates integration.
- Money Owed integration.
- Financial transaction consistency.
- SMS payment synchronization improvements.
- Recharge reminders.

### Phase 3 – Digital Vault Improvements
- Document pinning.
- Missing document information.
- Document scanner.
- Image to PDF.
- Email & Mobile password integration.
- Password brand logos.
- Password visibility button fix.
- Vehicle document accessibility.

### Phase 4 – Settings & Application Management
- Settings simplification.
- Profile picture.
- Security restructuring.
- Backup and Offline settings.
- Lock behaviour correction.
- About section migrations.
- Error logs.

### Phase 5 – Platform Improvements
- Android home-screen widgets.
- Bank balance widget.
- Credit card dues widget.
- In-app latest build fetching.
- OTA update improvements.
- Global UX audit.

## 20. Final Development Instructions

Before implementation:

1. Audit the existing application architecture.
2. Map existing functionality against these requirements.
3. Identify reusable components.
4. Identify components that need redesign.
5. Identify existing features requiring integration.
6. Identify potential data duplication issues.
7. Identify required database/schema changes.
8. Identify dependencies between modules.
9. Identify existing bugs and sync issues.

Implement changes phase by phase.

Do not blindly modify hundreds of components. Prioritize clean architecture, reusable components, consistent design, data integrity, and preserving existing functionality.

The final application should feel like a premium, minimal, modern, offline-first personal digital vault with a genuinely simple and intuitive user experience.