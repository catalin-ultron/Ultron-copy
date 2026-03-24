-- Atomic credit operations to prevent race conditions.
-- These RPCs run inside a single SQL statement, so concurrent calls
-- can never read a stale balance and overwrite each other.

-- ── Decrement credits (chat usage) ────────────────────────────────────────
-- Returns the new balance.  Clamps at zero so balance can never go negative.
CREATE OR REPLACE FUNCTION public.decrement_credits(
  p_user_id UUID,
  p_amount  NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
VOLATILE
SECURITY DEFINER
AS $$
  UPDATE profiles
     SET credit_balance = GREATEST(credit_balance - p_amount, 0)
   WHERE id = p_user_id
  RETURNING credit_balance;
$$;

-- ── Increment credits (purchases / welcome credits) ───────────────────────
-- Returns the new balance.
CREATE OR REPLACE FUNCTION public.increment_credits(
  p_user_id UUID,
  p_amount  NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
VOLATILE
SECURITY DEFINER
AS $$
  UPDATE profiles
     SET credit_balance = credit_balance + p_amount
   WHERE id = p_user_id
  RETURNING credit_balance;
$$;
