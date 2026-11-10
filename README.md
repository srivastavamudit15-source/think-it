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
- Reference manager with structured source records, in-text citations and APA 7 / Harvard author-date reference lists
- Heading 1–3 based table of contents, numbered table/figure/chart captions and generated lists
- Repeating document headers and footers, with automatic Word page numbering on export
- Font dropdown populated from fonts installed on the Windows computer
- Automatic local recovery copy (no startup restore prompt)

## Build the Windows installer

The GitHub Actions workflow builds the installer on a Windows runner. It bundles the Electron runtime, so the person installing the finished application does not need Node.js.

1. Open the Actions tab in this repository.
2. Select Build Think@IT Spreadsheet for Windows.
3. Select Run workflow on the main branch, or use the automatic run triggered by a source change.
4. When the run succeeds, open it and download the artifact named Think-IT-Spreadsheet-Windows-Installer.
5. Extract the downloaded artifact ZIP. It contains Think-IT-Spreadsheet-Setup-1.0.0.exe.

## Important scope note

This is a first version, not a full Microsoft Word replacement. Complex DOCX layouts, tracked changes, interoperable comments, different headers/footers per section or first page, and advanced pagination still require further development and testing. The generated contents and caption lists become Word fields in exported DOCX files and should be updated in Word if headings or pagination change. The Harvard option uses a general author-date convention; institutions may require their own variant.
