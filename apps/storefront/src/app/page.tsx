import { NAME } from "@frame/ui/name.ts";

export default function Page() {
  return (
    <section className="hero overflow-hidden rounded-box border border-base-300 bg-base-100">
      <div className="hero-content w-full max-w-none flex-col gap-10 p-8 lg:flex-row lg:items-center lg:p-12">
        <div className="max-w-xl lg:flex-1">
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            {NAME}
          </h1>
        </div>
      </div>
    </section>
  );
}
