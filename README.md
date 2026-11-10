# Think@IT Spreadsheet

Think@IT Spreadsheet is a Windows desktop word processor built with Electron.

## Features in this first version

- Ribbon-style Home, Insert, Layout, Review and View tabs
- Rich text formatting, fonts, colours, highlighting, alignment and lists
- Headings and quote styles
- Insert tables, pictures, hyperlinks, page breaks, headers, footers and date/time
- Open DOCX, HTML and TXT files
- Save as DOCX or HTML
- Export to PDF, print, find/replace, word count and spellcheck
- Zoom, focus mode, navigation search and page setup controls
- Built-in spelling support for British English (en-GB) and US English (en-US), with right-click suggestions where dictionaries are available
- Basic local Grammar & Style review for common patterns and regional spelling differences
- Automatic local recovery copy (no startup restore prompt)

## Build the Windows installer

The GitHub Actions workflow builds the installer on a Windows runner. It bundles the Electron runtime, so the person installing the finished application does not need Node.js.

1. Open the Actions tab in this repository.
2. Select Build Think@IT Spreadsheet for Windows.
3. Select Run workflow on the main branch, or use the automatic run triggered by a source change.
4. When the run succeeds, open it and download the artifact named Think-IT-Spreadsheet-Windows-Installer.
5. Extract the downloaded artifact ZIP. It contains Think-IT-Spreadsheet-Setup-1.0.0.exe.

## Important scope note

This is a first version, not a full Microsoft Word replacement. Complex DOCX layouts and perfect round-trip formatting, tracked changes, interoperable comments, section-specific headers/footers, automatic table of contents and advanced pagination require further development and testing.
