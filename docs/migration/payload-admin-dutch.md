# Nederlandse Payload Admin

Payload Admin uses Payload's bundled Dutch (`nl`) locale for supported built-in
navigation, authentication, editing, upload, rich-text, validation, and error
messages. The application adds Dutch collection/global names, field labels,
select labels, editorial descriptions, role labels, and custom validation
messages. Field names, collection slugs, relationship targets, and enum values
remain stable for the API, database, imports, and existing records.

## Explicit exceptions

- Text entered by editors (titles, article and report content, notes, names,
  addresses, and similar values) is content, not interface copy; existing and
  newly entered values are not automatically translated.
- Source identifiers, database/API field names, route slugs, enum values,
  filenames, and third-party file metadata remain unchanged by design.
- Browser- and operating-system-owned controls (for example the native date
  picker and file chooser) follow the user's browser/OS language and cannot be
  translated by Payload configuration.
- Deployment and storage configuration errors (for example invalid S3
  environment settings) are operator diagnostics, not editor-facing Admin UI.
- An upstream Payload or third-party message without a Dutch translation is
  outside the app's supported translation surface. Payload's bundled locale is
  the source for built-in copy; this exception is not a claim that arbitrary
  dependency or browser text is translated.

The Dutch locale is the only supported Admin language in this installation, so
Payload falls back to Dutch rather than switching to English. Sidebar grouping
and reorganization remain in #280; this issue only localizes the existing
navigation labels.
