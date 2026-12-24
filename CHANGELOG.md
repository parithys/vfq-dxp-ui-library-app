# Changelog

All notable changes to `@vfq-it-stack/dxp-ui` are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed
- `DateTimeInput`: the calendar panel is now "Select date" beside "Select time" (Hour, Min and AM/PM columns), a legend, and a summary line with Cancel and Apply. What is chosen is written to the field only by Apply. The stored value is still `YYYY-MM-DD HH:mm` (24-hour) and a time can still be typed as HH:mm.
- `DateTimeInput`: the panel is wider and more spacious (36rem), the time columns fill the height of the calendar beside them and scroll inside it, and the summary line reads in teal (`--date-summary-fg`, `#008090`; lighter in dark mode) without a border. The time is mandatory: Apply stays disabled until a date and a time are both chosen.

## [0.1.5] - 2026-12-23

### Added
- `DateTimeInput`: one field for a date and a time, replacing a date field with a separate time select. Typed as DD/MM/YYYY HH:mm or picked from the calendar, whose panel carries a 24-hour time list (`minuteStep`, default 15). The stored value is `YYYY-MM-DD HH:mm`, or `''` until both parts are valid. It takes the `DateInput` range props (`min`, `max`, `isDateDisabled`, `hideOutOfRange`, `clearable`).

## [0.1.4] - 2026-12-01

### Added
- `THUMBS_UP` icon (actions), for an Interested / like control, and `QR_CODE` (objects), for a QR scan control.
- `DateInput` `hideOutOfRange`: leaves days outside `min` / `max` out of the calendar (blank cells; the month arrows stop at the range) instead of showing them switched off.
- `WizardStep.addonsTray` accepts `'plan'`, for a home plan's add-ons.

### Changed
- `CustomerViewButton` no longer shows the "Visible to customer" tag while sharing (the `tag-warm` class is removed); the button reads "Showing to customer" and the container outline marks the shared content.

## [0.1.3] - 2026-11-26

### Added
- Components moved in from the application: `PageHeader`, `KeyInformationPanel`, `OrderConfirmationScreen`, `CheckoutSummaryTables`, `StarStat`, `OsmEmbed`, `ScanFailureNotice`, `FileImagePreview`, `RemoveDocumentDialog`, `SignatureCapture`, `CommentsField`, `ErrorBoundary`, `EntityMissing`, `CameraCaptureButton`, `DocumentCaptureActions`, `DocumentFileMeta`, and the guided-flow shell (`WizardTitleBand`, `WizardStepPanel`, `WizardStepHeader`, `WizardFooter`, `WizardDialogs`, `CustomerViewButton`, `CustomerMirrorPanel`, `StepSummarySection`, `SummaryFieldRow`, `StandaloneStepPage`).
- Helpers: `formatMoney` / `formatMoneyAny` / `formatMoneyLoose` and the date, size and amount formatters; `documentFileStore`, `documentScan`, `documentUploadRules` (`uploadRules`, `uploadFileProblem`), `pdfFromImages`, `pdfPageCount`, `printDocument`, `values`, `stepSummary`, `wizardNavigation`, the `WizardStep` type, and the `useStepFocus` / `useDocumentScan` hooks.
- Semantic classes (the `eligibility-alert` family, `title-band`, `split-wide`, `focus-ring`, `page-bleed` ...) and tokens (`--title-band-bg`, `--alert-*`, `--size-step-header-*`, `--summary-milestone` ...).
- `npm run dev:app`: rebuild and copy into an application for live editing.
- Classes `customer-view-btn`, `footer-bar-pad` and `map-fill` (used by `CustomerViewButton`, `WizardFooter` and `OsmEmbed` but previously defined only in the application), and the tokens `--customer-view-bg`, `--customer-view-bg-hover`, `--customer-view-fg`, `--info-banner-border` and `--priority` (light and dark).

### Changed
- `formatMoney(currency, amount, { nbsp })` really uses a non-breaking space when asked (the application's former `formatQar` ignored the option).
- `EntityMissing` draws its link through `LinkProvider`; `ErrorBoundary` takes `homeHref`; `WizardStepHeader` takes `hasCustomerView`; `CustomerMirrorPanel` takes `summaryLabel` and `reserveCornerHeight`; `DocumentCaptureActions` takes `scanner`.

## [0.1.0] - 2026-11-21

### Added
- First release: the design system extracted from the Vodafone Qatar DXP application.
- `components/ui` (shadcn/ui base components), `components/primitives` (field composites and UI primitives), icons, utilities and hooks, exported from one entry (ESM + CJS + types).
- Design tokens (`tokens.css`), the Tailwind v4 preset (`preset.css`), the semantic component classes (`components.css`), the Tooltip pack and a compiled `styles.css`.
- `LinkProvider` / `useLink`: the router-agnostic link used by `DataTable`.
- `cardParts` (`CARD_SELECTED`, `CARD_IDLE`, `CARD_HIGHLIGHT`, `SelectedTick`, `SelectedCardTexture`), split out of the application's offer-card pieces.

### Changed (relative to the application's former in-app components)
- The shadcn `Input`, `Tabs` and `Textarea` controls are exported as `BaseInput`, `BaseTabs` and `BaseTextarea`; `Input`, `Tabs` and `Textarea` are the field composites.
