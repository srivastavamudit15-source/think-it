# Think@IT PDF Edit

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


## Licence and source availability

Think@IT PDF Edit is distributed under the GNU Affero General Public License, version 3 or (at your option) any later version (AGPL-3.0-or-later). See [LICENSE](LICENSE).

The PDF engine is the official MuPDF.js package, version 1.28.6, also licensed under AGPL-3.0-or-later. Its JavaScript wrapper and WebAssembly engine are covered by that licence. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The Windows build workflow publishes a source-code archive alongside the Windows executables. The archive contains the corresponding application source, package manifest, lockfile when present, build scripts, and licence notices. Recipients should retain the licence and notices when redistributing the application.

## Editing model and limitations

MuPDF.js provides structured text extraction, document-wide text search, annotations, permanent redaction, and PDF saving. The current public high-level API does not promise arbitrary replacement of every native PDF text object with automatic paragraph reflow. Text replacement is therefore being implemented as a verified remove-and-replace workflow: permanently redact the selected original text, then insert replacement text at the chosen location. Complex layouts, embedded/custom fonts, scanned pages, outlined text, and text inside images may require additional handling or OCR.
