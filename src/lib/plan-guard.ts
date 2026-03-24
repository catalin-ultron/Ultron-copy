import { SupabaseClient } from "@supabase/supabase-js";

export async function canExecuteAgentWork(
  userId: string,
  supabase: SupabaseClient
): Promise<{ allowed: boolean; reason?: string }> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, credit_balance")
    .eq("id", userId)
    .single();

  if (profile?.plan === "free") {
    return { allowed: false, reason: "free_plan" };
  }

  // Max users with zero credits should not trigger work that costs money
  const balance = parseFloat(String(profile?.credit_balance ?? 0));
  if (balance <= 0) {
    return { allowed: false, reason: "no_credits" };
  }

  return { allowed: true };
}
