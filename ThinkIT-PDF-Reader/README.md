# Think@IT PDF Edit

Offline-first Windows PDF application.

## Current implementation
- Electron desktop shell and offline PDF.js rendering
- PDF navigation, zoom, rotation and bookmarks
- Text search using PDF.js
- Highlight annotations and PDF saving
- Document metadata editing and clearing
- Apache PDFBox 3.0.8 engine module is included in the source tree; the Windows build is being prepared to package it.

**Editing limitation:** the current “Edit text” UI covers the selected area and places replacement text visually. It does not reliably rewrite arbitrary original PDF text objects or reflow paragraphs. Do not market it as equivalent to a full word processor or Acrobat's native text editing.

## Build
Requires Node.js 22, JDK 17+ and Maven 3.9+ on the build machine.
`npm install`, `mvn -f pdf-engine/pom.xml package`, then `npm run dist:win`.

## Licensing
Think@IT's original application code is proprietary. Apache PDFBox is a separate component licensed under Apache License 2.0; its licence and notices must accompany distribution. All other bundled dependencies and the Java runtime require a release-specific licence audit. See `THIRD_PARTY_NOTICES.md` and `THIRD_PARTY_DEPENDENCIES.txt`.

This project is not declared ready for commercial release until the dependency audit, packaged-runtime checks and PDF regression tests pass.
