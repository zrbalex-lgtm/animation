// Backend connection (Supabase). The publishable key is meant to be public: every write goes
// through the server function, which checks the logged-in user, the rules and the ratings.
// Leave SUPABASE_URL empty to run Chess Center in offline mode (bots and puzzles only).
export const SUPABASE_URL = 'https://opufwbpkuofxhfmlqhqq.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_9GUcLyV1elRRfrxb29n2sg_vYtdTr3L';
export const FUNCTION_NAME = 'chess-center';
// Accounts use a username + password; internally each gets this placeholder email
export const emailFor = (username) => `cc.${username.toLowerCase()}@example.com`;
