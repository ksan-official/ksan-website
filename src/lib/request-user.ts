import { createServerSupabaseClient } from "@/lib/supabase";

// The signed-in member who sent a request to an API route, read from its
// "Authorization: Bearer <access token>" header; null when there is no valid session.
export async function requestUser(request: Request) {
  const accessToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!accessToken) return null;
  const { data, error } = await createServerSupabaseClient(accessToken).auth.getUser(accessToken);
  return error ? null : data.user;
}
