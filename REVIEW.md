---
lenses:
  package-boundaries:
    paths: ["packages/**", "src/javascript/**"]
---

# Review rules of jContent

## package-boundaries

[AGENTS.md](AGENTS.md#packages-packages) states the rule. Report:

- an import of `src/` from a file under `packages/`: the `~/` alias, or a relative path that leaves `packages/<name>/`;
- an import into a package that skips its `exports` map, such as `gql/src/…` or `../../packages/gql/…`;
- a new import between packages that closes a cycle.
