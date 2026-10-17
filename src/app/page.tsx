import { redirect } from "next/navigation";
import { getOptionalMember } from "@/lib/session";

export default async function Home() {
  const member = await getOptionalMember();
  redirect(member ? "/recipes" : "/login");
}
