# codaki-ui

Codaki's [shadcn registry](https://ui.shadcn.com/docs/registry): the UI standard every system Codaki builds starts from.
Each client system keeps the client's brand. What Codaki adds is one token contract, one sign-in frame and the quiet
**Powered by Codaki** signature from the Codaki brand book.

## Items

| Item | Type | What it adds |
| --- | --- | --- |
| `codaki-theme` | theme | The status tokens `success`, `warning`, `info` (each with `-foreground`) beside the shadcn base tokens, with neutral defaults that pass WCAG AA. A client overrides the values, never the names. |
| `powered-by-codaki` | component | `<PoweredByCodaki tone="ink" \| "white" />`: the outlined wordmark, 120px wide by default (100 at the least), with its clear space. |
| `sign-in-layout` | component | `<SignInLayout brand={…} title="…">`: the client's brand panel next to the form column, with the signature at its foot. |
| `codaki-ui-check` | file | `scripts/codaki-ui-check.ts`: every contract pair reaches 4.5:1 and a screen renders the signature. Run in verify-work. |

## Use in a project

`components.json`:

```json
"registries": {
  "@codaki": "https://codaki26.github.io/codaki-ui/r/{name}.json"
}
```

```sh
pnpm dlx shadcn add @codaki/codaki-theme @codaki/sign-in-layout @codaki/codaki-ui-check
node scripts/codaki-ui-check.ts
```

The code is copied into the project and belongs to it. An update reaches a project only when someone runs
`shadcn add --overwrite` there on purpose.

## The token contract

The shadcn base tokens (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`,
`destructive`, `border`, `input`, `ring`, each with `-foreground` where it has one) plus `success`, `warning` and
`info`. Values live in `:root` (and `.dark` when the system has a dark theme) and reach Tailwind through
`@theme inline`. A client's own brand colour (a navy panel, a gold highlight) stays outside the contract, in the
system's own CSS.

## Develop

```sh
pnpm install
pnpm check        # typecheck + shadcn build into docs/r
```

GitHub Pages serves `docs/` from `main`, so a commit of the built `docs/r` is the release. The signature paths in
`powered-by-codaki.tsx` come from `brand/codaki/assets/powered-by/black-on-white/powered-by-transparent.svg`
with the fill set to `currentColor`; regenerate them if the brand asset changes.
