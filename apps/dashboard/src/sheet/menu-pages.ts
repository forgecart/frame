import type { PageFile, PageMenu } from "../page/page-file.ts";

/** A made-up page that has a row in the menu and is never opened. */
const pageOf = (
  address: string,
  menu: Omit<PageMenu, "section"> & { section?: string },
): PageFile => ({
  address,
  title: menu.label,
  menu: { section: "", ...menu },
  load: () => Promise.reject(new Error("No page is opened here.")),
});

const GOODS = "/dashboard/goods";

/** Made-up pages for the menu: nine rows in its first section, two below one of them, and one row in a section of its own. */
export const menuPages: readonly PageFile[] = [
  pageOf("/dashboard", { label: "Home", icon: "lucide--house", place: 1 }),
  pageOf(GOODS, { label: "Goods", icon: "lucide--package", place: 2 }),
  pageOf("/dashboard/cups", {
    label: "Cups",
    icon: "lucide--cup-soda",
    place: 1,
    below: GOODS,
  }),
  pageOf("/dashboard/bowls", {
    label: "Bowls",
    icon: "lucide--soup",
    place: 2,
    below: GOODS,
  }),
  pageOf("/dashboard/visits", {
    label: "Visits",
    icon: "lucide--chart-line",
    place: 3,
  }),
  pageOf("/dashboard/letters", {
    label: "Letters",
    icon: "lucide--mail",
    place: 4,
  }),
  pageOf("/dashboard/pictures", {
    label: "Pictures",
    icon: "lucide--image",
    place: 5,
  }),
  pageOf("/dashboard/colours", {
    label: "Colours",
    icon: "lucide--palette",
    place: 6,
  }),
  pageOf("/dashboard/words", {
    label: "Words",
    icon: "lucide--type",
    place: 7,
  }),
  pageOf("/dashboard/lists", {
    label: "Lists",
    icon: "lucide--list",
    place: 8,
  }),
  pageOf("/dashboard/notes", {
    label: "Notes",
    icon: "lucide--notebook",
    place: 9,
  }),
  pageOf("/dashboard/parts", {
    section: "Building",
    label: "Parts",
    icon: "lucide--hammer",
    place: 10,
  }),
];
