import { redirect } from "next/navigation";

/** The dashboard begins at the page to sign in. */
export default function Page(): never {
  redirect("/login");
}
