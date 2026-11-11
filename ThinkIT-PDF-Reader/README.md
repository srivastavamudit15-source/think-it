# Think@IT PDF Reader

Offline-first Windows PDF viewer and annotation application.

## Features in this first build
- Local PDF opening and rendering with bundled PDF.js
- Page navigation, zoom, fit width and rotation
- PDF outline/bookmark sidebar
- Rectangular colour highlights (yellow, green, blue, pink, purple and orange)
- Embed highlights into a saved PDF
- View and edit common document information fields
- Clear standard PDF Info metadata
- No runtime internet access or external PDF application required

## Build
Requires Node.js 22 on the build machine only:
`npm install`
`npm run dist:win`

The Windows build produces a portable executable and an installer. Runtime dependencies are packaged with Electron and PDF.js.

## Notes
This is an initial feature set, not a claim of complete Adobe Acrobat feature parity. Metadata removal clears standard PDF document information fields; it does not guarantee removal of every possible embedded XMP packet, digital signature, attachment, form value, or other document-level data. Saving changes may invalidate existing digital signatures.
