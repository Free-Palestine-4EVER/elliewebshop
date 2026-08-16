"use client";

import { useRouter, useSearchParams } from "next/navigation";

/* The sort control.
 *
 * It writes the choice into the URL instead of re-sorting an array in memory, which is what the
 * old build did. Three things fall out of that for free: the sorted view is shareable and
 * bookmarkable, the back button steps through it, and the sorting itself happens on the server
 * beside the filtering rather than after the whole catalog has been shipped to the browser.
 * The markup is the same <select> store.css already styles.
 */
export default function SortSelect({
  value,
  labels,
}: {
  value: string;
  labels: { new: string; pa: string; pd: string; nm: string };
}) {
  const router = useRouter();
  const params = useSearchParams();

  return (
    <select
      id="sort"
      value={value}
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value === "new") next.delete("sort");
        else next.set("sort", e.target.value);
        const qs = next.toString();
        router.push(qs ? `/shop?${qs}` : "/shop");
      }}
    >
      <option value="new">{labels.new}</option>
      <option value="pa">{labels.pa}</option>
      <option value="pd">{labels.pd}</option>
      <option value="nm">{labels.nm}</option>
    </select>
  );
}
