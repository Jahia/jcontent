---
lenses:
  package-boundaries:
    paths: ["packages/**", "src/javascript/**", "package.json"]
---

# Review rules of jContent

## package-boundaries

The section "Packages" of `AGENTS.md`, at the root of the repository, states the rule. Report:

- an import of `src/` from a file under `packages/`: the `~/` alias, or a relative path that leaves `packages/<name>/`;
- an import into a package that skips its `exports` map, such as `gql/src/…` or `../../packages/gql/…`;
- an import of a package that the `package.json` of the importer does not declare as `workspace:*`;
- a new import between packages that closes a cycle.
