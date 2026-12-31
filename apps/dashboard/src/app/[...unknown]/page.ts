import { redirect } from "next/navigation";

/** An address that nobody knows leads to the dashboard. */
export default function Page(): never {
  redirect("/dashboard");
}
