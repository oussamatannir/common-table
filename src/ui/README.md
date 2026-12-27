# Interface

## Add to a screen
Each screen is one file in `screens/<seat>/` with a default export and no props. They are already listed in `screens.ts`, so fill in the file and nothing else needs to change. Put its styles in a CSS file next to it and import it.

```tsx
const { data, error } = useAction('stock', {});        // data.ts: refetches after any change
const receive = useWrite('receiveDelivery');           // receive.run(args) rejects with { code, message }
if (!data) return error ? <Empty title="Stock cannot be shown">{error.message}</Empty> : <Skeleton />;
```

- The role and person come from the seat (`useActor`). The demo day and people come from `useSession`.
- Every run shows up in "Behind this screen" by itself. Pass `{ silent: true }` to leave one out.
- Links and navigation: `href('kitchen', 'stock')` and `go(...)` from `router.ts`. A screen with a `detail` view in `screens.ts` shows it when the route has a parameter.
- Dates, kcal and weights: `format.ts`.

## Kit (`kit/index.ts`)
`Button` (`press` is the yolk: one per screen), `Plate`, `Notice`, `Dialog`, `Drawer`, `Field`, `NumberField`, `Segmented`, `Sparkline`, `WeightChart`, `SqlView`, `Table`, `Empty`, `Skeleton`, icons.

- `Plate` with no `size` fills its parent, which needs `container-type: size` and a width and height.
- `Notice` stays mounted and changes its text, so screen readers hear it.
- Use the tokens in `theme.css`. No text under 12px. Refusal is the hatched border or the barred plate, never red.
- A page that scrolls normally: `<div className="page">`.

## Without the database
`npm run dev`, then open `/?fake`. `fake-db.ts` covers the session, clients and the week screen.
