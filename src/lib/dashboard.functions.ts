import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { detectAndPersistPublicOrigin } from "@/server/detect-origin.server";

export const getDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // Detectar e persistir URL pública no primeiro acesso ao dashboard via domínio publicado.
    await detectAndPersistPublicOrigin(supabase, userId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Taxa de sucesso considera só os últimos 30 dias, para refletir a situação atual
    // (os contadores das automações somam o histórico inteiro, com falhas já corrigidas).
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: automations }, { count: todayCount }, { count: sent30 }, { count: failed30 }] =
      await Promise.all([
        supabase
          .from("automations")
          .select("is_active,total_sent,total_failed")
          .eq("user_id", userId),
        supabase
          .from("automation_logs")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("status", "sent")
          .gte("created_at", today.toISOString()),
        supabase
          .from("automation_logs")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("status", "sent")
          .gte("created_at", since),
        supabase
          .from("automation_logs")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("status", "failed")
          .gte("created_at", since),
      ]);

    const all = automations ?? [];
    const totalSent = all.reduce((s, a) => s + (a.total_sent ?? 0), 0);
    const attempts30 = (sent30 ?? 0) + (failed30 ?? 0);
    const successRate = attempts30 === 0 ? null : ((sent30 ?? 0) / attempts30) * 100;
    const activeAutomations = all.filter((a) => a.is_active).length;

    return {
      total_sent: totalSent,
      success_rate: successRate,
      active_automations: activeAutomations,
      replies_today: todayCount ?? 0,
    };
  });
