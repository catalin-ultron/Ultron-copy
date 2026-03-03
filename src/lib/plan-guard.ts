// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function canExecuteAgentWork(
  userId: string,
  supabase: any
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
