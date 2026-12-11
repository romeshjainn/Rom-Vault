-- Balance change history (manual, edit and SMS) is stored as encrypted vault items in "transactions".

alter table public.vault_items
  drop constraint vault_items_collection_check,
  add constraint vault_items_collection_check check (collection in (
    'documents', 'vehicles', 'bankAccounts', 'debitCards', 'creditCards', 'credentials',
    'contacts', 'notes', 'holdings', 'reminders', 'transactions', 'shares', 'profile', 'preferences'
  ));
