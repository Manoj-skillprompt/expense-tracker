/**
 * Single source of display copy. SQLite stores language-agnostic keys
 * (e.g. `cat_food`, `acc_cash`); the UI resolves them here. To add Nepali UI
 * copy, add an `ne` dictionary and switch `currentLocale` — no DB migration.
 */

export type Locale = 'en';

const en = {
  // Accounts
  acc_cash: 'Cash',
  acc_bank: 'Bank',
  acc_wallet: 'Wallet',

  // Categories — expense
  cat_food: 'Food',
  cat_shopping: 'Shopping',
  cat_transport: 'Transport',
  cat_bills: 'Bills',
  cat_entertainment: 'Fun',
  cat_health: 'Health',
  cat_home: 'Home',
  cat_groceries: 'Groceries',
  cat_other: 'Other',
  // Categories — income
  cat_salary: 'Salary',
  cat_freelance: 'Freelance',
  cat_business: 'Business',
  cat_gift: 'Gift',
  cat_interest: 'Interest',
  cat_refund: 'Refund',
  cat_rent_in: 'Rent in',
  cat_more: 'More',

  // Navigation
  tab_home: 'Home',
  tab_activity: 'Activity',
  tab_insights: 'Insights',
  tab_budgets: 'Budgets',
  a11y_voice_fab: 'Add by voice',
  a11y_close: 'Close',
  a11y_back: 'Back',
  a11y_notifications: 'Notifications',

  // Welcome
  welcome_title_1: 'Track your money by just ',
  welcome_title_2: 'talking.',
  welcome_sub: 'Say what you spent or earned. We sort it, add it up and show you where your money goes.',
  welcome_start: 'Get started',
  welcome_login_1: 'I already have an account · ',
  welcome_login_2: 'Log in',

  // Home
  greet_morning: 'Good morning,',
  greet_afternoon: 'Good afternoon,',
  greet_evening: 'Good evening,',
  default_name: 'Friend',
  balance_total: 'Total balance',
  income: 'Income',
  expense: 'Expense',
  banner_title: 'Just say it',
  banner_sub: '“Spent 450 on momo” — we’ll log it',
  qa_expense: 'Expense',
  qa_income: 'Income',
  qa_budget: 'Budget',
  qa_scan: 'Scan',
  soon: 'Soon',
  recent: 'Recent',
  see_all: 'See all',
  empty_home: 'No entries yet — tap the mic and say “Spent 200 on tea”.',
  voice_badge: 'Voice',

  // Notifications sheet (bell)
  notif_title: 'Notifications',
  notif_empty: 'You’re all caught up.',
  notif_backup_never: 'You haven’t backed up yet',
  notif_backup_old: 'Last backup',
  notif_backup_action: 'Back up',
  notif_later: 'Later',
  notif_budget_over: 'over budget',
  notif_budget_near: 'used',

  // Voice
  voice_listening: 'Listening…',
  voice_paused: 'Tap the mic to talk',
  voice_try: 'Try saying',
  voice_try_examples: '“Got salary 1,20,000” · “Paid electricity bill 1,800 yesterday” · “Movie with friends 900”',
  voice_type_instead: 'Type instead',
  voice_start_over: 'Start over',
  voice_stop: 'Stop and review',
  voice_lang_en: 'English',
  voice_lang_ne: 'नेपाली',
  voice_typed_status: 'Type it the way you’d say it',
  voice_typed_placeholder: 'Type what you’d say, e.g. “Spent 450 on momo”',
  voice_unavailable_title: 'Voice needs the full app',
  voice_unavailable_body: 'Expo Go can’t use the microphone for speech. Type the sentence instead — it works the same way.',
  voice_permission_title: 'Microphone is off',
  voice_permission_body: 'Allow microphone and speech access to log by voice, or type instead.',
  voice_open_settings: 'Open settings',
  voice_error: 'Could not recognise speech',
  voice_pre_title: 'Talk to log',
  voice_pre_body: 'We use your microphone only while this screen is open, to turn your words into an entry.',
  voice_pre_ok: 'Allow microphone',

  // Confirm / edit
  review_title: 'Review entry',
  edit_title: 'Edit entry',
  you_said: 'You said',
  conf_high: 'Understood with high confidence',
  conf_check: 'Please check the details',
  row_category: 'Category',
  row_note: 'Note',
  row_date: 'Date',
  row_paid_with: 'Paid with',
  row_received_in: 'Received in',
  row_nature: 'Spending type',
  row_ledger: 'Ledger',
  no_note: 'Add a note',
  redo: 'Redo',
  save_expense: 'Save expense',
  save_income: 'Save income',
  save_changes: 'Save changes',
  delete: 'Delete',
  delete_confirm: 'Delete this entry?',
  deleted: 'Deleted',
  saved: 'Saved',
  saved_learned: 'Saved — I’ll remember that',
  undo: 'Undo',
  need_amount: 'Enter an amount first',
  amount: 'Amount',

  // Add
  add_note: 'Add note',
  today: 'Today',
  yesterday: 'Yesterday',

  // Pickers
  pick_category: 'Choose category',
  pick_account: 'Paid with',
  pick_date: 'Choose date',
  pick_note: 'Note',
  pick_amount: 'Amount',
  pick_ledger: 'Ledger',
  pick_month: 'Choose period',
  done: 'Done',

  // Activity
  activity_title: 'Activity',
  search_placeholder: 'Search “momo”, “bill”, “salary”…',
  search_label: 'Search transactions',
  filter_all: 'All',
  filter_expense: 'Expense',
  filter_income: 'Income',
  filter_voice: 'Voice',
  spent: 'Spent',
  earned: 'Earned',
  activity_empty: 'Nothing here yet.',
  ledger_all: 'All ledgers',

  // Insights
  insights_title: 'Insights',
  share_report: 'Share report',
  period_week: 'Week',
  period_month: 'Month',
  period_year: 'Year',
  this_week: 'This week',
  insights_empty: 'No spending in this period yet.',
  nature_title: 'Must · Need · Want',
  nature_sub: 'How avoidable your spending was',

  // Spending nature
  nature_must: 'Must',
  nature_need: 'Need',
  nature_want: 'Want',

  // Budgets
  budgets_title: 'Budgets',
  budget_new: 'New',
  budget_used: 'used',
  budget_left: 'left',
  budget_days_to_go: 'days to go',
  budget_day_to_go: 'day to go',
  by_category: 'By category',
  budgets_count_one: 'budget',
  budgets_count_many: 'budgets',
  budget_overall: 'Overall',
  budget_empty_title: 'No budgets yet',
  budget_empty_body: 'Set a monthly limit for a category and we’ll warn you at 90% and 100%.',
  budget_limit: 'Monthly limit',
  budget_save: 'Save budget',
  budget_remove: 'Remove budget',
  budget_saved: 'Budget saved',
  budget_removed: 'Budget removed',
  budget_alert_near_title: 'Almost at your budget',
  budget_alert_over_title: 'Over budget',

  // Profile
  profile_title: 'Profile',
  profile_edit: 'Edit profile',
  profile_name: 'Your name',
  profile_local: 'Data stays on this phone',
  stat_entries: 'Entries',
  stat_voice: 'By voice',
  stat_streak: 'Streak',
  sec_preferences: 'Preferences',
  sec_money: 'Money & calendar',
  sec_data: 'Data',
  pref_currency: 'Currency',
  pref_voice_lang: 'Voice language',
  pref_quick_save: 'Quick save',
  pref_quick_save_sub: 'Skip review when voice is sure',
  pref_reminder: 'Daily reminder',
  pref_reminder_sub: 'Every day at 8:00 PM',
  pref_dark: 'Dark mode',
  theme_system: 'System',
  theme_light: 'Off',
  theme_dark: 'On',
  pref_calendar: 'Calendar',
  cal_bs: 'Bikram Sambat (B.S.)',
  cal_ad: 'Gregorian (A.D.)',
  pref_cycle: 'Budget cycle',
  pref_cycle_pick: 'Cycle starts on day',
  pref_ledgers: 'Ledgers',
  data_categories: 'Categories',
  data_export: 'Export to Excel (CSV)',
  data_backup: 'Backup & restore',
  log_out: 'Log out',
  log_out_confirm: 'Log out? Your entries stay on this phone.',
  currency_only: 'Only NPR is supported for now',
  reminder_title: 'Log today’s spending',
  reminder_body: 'Takes 3 seconds — just say it.',
  notif_permission: 'Allow notifications in Settings to get reminders',

  // Ledgers
  ledger_new: 'New ledger name',
  ledger_add: 'Add',
  ledger_default: 'Default',
  ledger_saved: 'Ledger saved',

  // Categories screen
  categories_title: 'Categories',
  categories_hint: 'Tap Must / Need / Want to change the default for new entries.',
  cat_expense_section: 'Expense',
  cat_income_section: 'Income',

  // Backup
  backup_title: 'Backup & restore',
  backup_file: 'Back up to a file',
  backup_file_sub: 'Save it anywhere — phone, Google Drive, WhatsApp, laptop',
  backup_file_confirm: 'Did you save the backup file?',
  backup_file_confirm_sub: 'We only count it as your latest backup if it was saved or sent somewhere.',
  backup_file_yes: 'Yes, saved',
  backup_file_no: 'No',
  restore_file: 'Restore from a file',
  restore_file_sub: 'Merge into your data or replace it',
  export_csv: 'Export CSV (Excel)',
  export_csv_sub: 'Every entry, ready for a spreadsheet',
  last_backup: 'Last backup',
  export_empty: 'No transactions to export',
  export_unavailable: 'Sharing is not available on this device',
  restore_title: 'Restore this backup?',
  restore_merge: 'Merge (recommended)',
  restore_replace: 'Replace all',
  restore_replace_confirm: 'Delete ALL current data and replace it with this backup?',
  restore_done: 'Backup restored',
  restore_invalid: 'Not a valid backup file',
  drive_title: 'Google Drive',
  drive_hint: 'Backs up automatically once a day to a private app folder in your Google Drive. Only this app can see it; the last 7 days are kept.',
  drive_connect: 'Connect Google Drive',
  drive_connected: 'Connected as',
  drive_auto: 'Automatic daily backup',
  drive_now: 'Back up now',
  drive_restore: 'Restore from Drive',
  drive_disconnect: 'Disconnect',
  drive_disconnect_confirm: 'Disconnect Google Drive? Backups already in Drive are kept.',
  drive_done: 'Backed up to Google Drive',
  drive_none: 'No backups in Google Drive yet',
  drive_unavailable: 'Google Drive backup is not set up in this build of the app.',
  drive_pick: 'Choose a backup',

  // Generic
  cancel: 'Cancel',
  ok: 'OK',
  save: 'Save',
} as const;

export type LabelKey = keyof typeof en;

const dictionaries: Record<Locale, Record<LabelKey, string>> = { en };

let currentLocale: Locale = 'en';

export function setLocale(locale: Locale) {
  currentLocale = locale;
}

/** Translate a known key. */
export function t(key: LabelKey): string {
  return dictionaries[currentLocale][key] ?? key;
}

/**
 * Resolve a key stored in the DB (category/account). Falls back to the
 * user-entered `name` for custom rows that have no translation.
 */
export function labelFor(key: string, fallbackName?: string | null): string {
  const dict = dictionaries[currentLocale] as Record<string, string>;
  return dict[key] ?? fallbackName ?? key;
}

/** "Must" / "Need" / "Want". */
export function natureLabel(nature: 'must' | 'need' | 'want'): string {
  return t(`nature_${nature}`);
}

/** B.S. month names (index 0 = Baisakh). */
export const BS_MONTHS: readonly string[] = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Asoj',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

export const AD_MONTHS: readonly string[] = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const AD_MONTHS_LONG: readonly string[] = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const WEEKDAYS_SHORT: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG: readonly string[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
