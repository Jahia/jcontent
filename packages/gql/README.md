# gql

This package provides the typed `graphql` function of jContent, built with [gql.tada](https://gql-tada.0no.co/) from the root `schema.graphql`. Import `graphql`, `readFragment` and the `FragmentOf`, `ResultOf` and `VariablesOf` types from `gql`. The `graphql` of `gql.tada` itself has no schema in this repository.

`yarn build` generates the schema introspection in `src/graphql-live.d.ts` of this package and the turbo cache in `src/javascript/.graphql-cache.d.ts` of the root, then builds `dist/`. Git ignores all three.

## Why a named schema

The gql.tada plugin entry in the root `tsconfig.json` names the schema `jahia`. With a name, gql.tada writes `graphql-live.d.ts` without the global `declare module 'gql.tada' { interface setupSchema … }` augmentation ([source](https://github.com/0no-co/gql.tada/blob/1d8dd3464fb42eff2173aae8ec6eb90a42639182/packages/internal/src/introspection/output.ts#L78-L86)). That is why `src/index.ts` calls `initGraphQLTada()` itself.

The augmentation would inflate the published types. `yarn build:types` bundles `types/raw/shared/index.d.ts` into `types/bundled/index.d.ts` with tsdown. The bundler keeps a global augmentation, and with it the whole introspection of the schema. Measured on eaff6179: 81 kB with the name, 325 kB without it. With the name, the bundle carries only the result types of the documents that `shared` exports.
