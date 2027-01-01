import { redirect } from "next/navigation";

/** The first address of the dashboard leads to its first page. */
export default function Page(): never {
  redirect("/dashboard");
}
