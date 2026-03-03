import { SupabaseClient } from "@supabase/supabase-js";

export async function canExecuteAgentWork(
  userId: string,
  supabase: SupabaseClient
): Promise<{ allowed: boolean; reason?: string }> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", userId)
    .single();

  if (profile?.plan === "free") {
    return { allowed: false, reason: "free_plan" };
  }
  return { allowed: true };
}
