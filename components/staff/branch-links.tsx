import Link from "next/link";

export function BranchLinks({ href, branches, selected }: {
  href: string;
  branches: readonly { id: string; name: string }[];
  selected: string;
}) {
  return <nav className="staff-branches" aria-label="Sucursal">
    {branches.map((branch) => <Link className="text-link" key={branch.id}
      aria-current={selected === branch.id ? "page" : undefined}
      href={{ pathname: href, query: { branchId: branch.id } }}>{branch.name}</Link>)}
  </nav>;
}
