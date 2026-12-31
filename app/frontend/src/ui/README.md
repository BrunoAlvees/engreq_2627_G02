# Base visual (UI)

Look and feel of the TP1 mockups ([docs/tp1/srs/mockups](../../../../docs/tp1/srs/mockups/README.md)),
as reusable pieces. Live example: `/ui` (`npm run dev:frontend`, then http://localhost:5173/ui).

**From the mockups:** colours, fonts, sidebar per role, page layout, buttons, tables, badges, Portuguese text.
**Not from the mockups:** fields and content. Those come from the TP2 domain model and the acceptance
criteria of each US. The mockups were drawn for the TP1 requirements, before the professor's corrections:
if a mockup and the domain model disagree, the domain model wins and the extra goes to the backlog.

| Piece | Use |
|---|---|
| `Modal` | A form or detail that takes the place of the page's content (title, optional hint, back button, Escape); no window over the page (30/12) |
| `AppShell` | Page with the sidebar of a role (`producer`, `manager`, `coproducer`, `admin`); menu items in `NAV`. The sidebar stays the height of the window, starts collapsed to its icons and opens with its button (choice kept in the browser, 09/12); on a phone it is the bar at the top |
| `PageHeader` | Eyebrow (e.g. "Área do produtor"), title and action buttons |
| `Button` | `primary`, `secondary`, `link` |
| `Card`, `Table`, `Badge`, `Tabs` | Blocks of content, lists, statuses (`success`, `warning`, `neutral`), filters |
| `TextField`, `SelectField`, `Notice` | Forms with labels and error messages; info and error notices |
| `formatMoney`, `formatDate` | Money in cents → "32,00 €"; ISO date → dd/mm/yyyy (NFR-14) |

Colours and fonts are CSS variables in `src/index.css` (`--green-700`, `--cream-50`, `--font-title`...):
use them instead of new values.

## Which mockup for each US

| US | Screen | Mockup (look only) |
|---|---|---|
| US1 Catalogue | Producer: catalogue and baskets | D05 |
| US2 Subscription period | Management: periods and delivery dates | D14 (cycles), D07 (calendar) |
| US3 Producer offer | Producer: offer for the period | D06, D05 |
| US4 Subscription | Co-producer: subscribe | D10 / M06 |
| US5 Amounts and balances | Management: accounts and payments | D08, D12 |
| US6 Delivery | Producer: register delivery | M10, D06 |
| US7 KPIs | Management: indicators | D16 |
