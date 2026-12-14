-- Personal debts (money you owe and money owed to you) are stored as encrypted vault items in "debts".
-- Safe to run again, but only while this is the newest migration that lists the collections.

alter table public.vault_items
  drop constraint if exists vault_items_collection_check,
  add constraint vault_items_collection_check check (collection in (
    'documents', 'vehicles', 'bankAccounts', 'debitCards', 'creditCards', 'credentials',
    'contacts', 'notes', 'holdings', 'reminders', 'transactions', 'debts', 'shares', 'profile', 'preferences'
  ));
