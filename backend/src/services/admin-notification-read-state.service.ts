import { supabase } from "../config/supabase";

export async function getAdminNotificationReadThrough(adminUserId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("admin_notification_read_states")
    .select("read_through")
    .eq("admin_user_id", adminUserId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load notification read state: ${error.message}`);
  return data?.read_through ?? null;
}

export async function markAdminNotificationsRead(adminUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc("mark_admin_notifications_read", {
    p_admin_user_id: adminUserId,
  });
  if (error) throw new Error(`Failed to mark notifications as read: ${error.message}`);
  if (typeof data !== "string") throw new Error("Failed to mark notifications as read.");
  return data;
}
