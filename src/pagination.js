/* Dynamic pagination metrics for the continuous document model.
 * The document remains one editable source; page count is derived from rendered
 * layout, never from a configured maximum or a stored page count.
 */
(() => {
  const PAGE_HEIGHTS = {
    A4: 1122,       // 794 × 1122 CSS px at 96 dpi
    Letter: 1056,   // 816 × 1056 CSS px at 96 dpi
    Legal: 1344
  };

  class DocumentPagination {
    constructor(editor, onChange) {
      this.editor = editor;
      this.onChange = onChange || (() => {});
      this.pageSize = 'A4';
      this.orientation = 'portrait';
      this.marginTop = 38;
      this.marginBottom = 40;
      this.zoom = 1;
      this.last = null;
      this.frame = 0;
      this.observer = new ResizeObserver(() => this.schedule());
      this.observer.observe(editor);
      this.mutationObserver = new MutationObserver(records => {
        // Pagination's own spacer styles must not recursively schedule layout passes.
        if (records.length && records.every(record =>
          record.target?.classList?.contains('thinkit-page-flow-block') &&
          (record.attributeName === 'style' || record.attributeName === 'class')
        )) return;
        this.schedule();
      });
      this.mutationObserver.observe(editor, {
        subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['style', 'class', 'colspan', 'rowspan']
      });
      editor.addEventListener('input', () => this.schedule());
      editor.addEventListener('keyup', () => this.schedule());
      editor.addEventListener('paste', () => this.schedule());
      window.addEventListener('resize', () => this.schedule());
      document.fonts?.ready?.then(() => this.schedule());
      this.schedule();
    }

    setLayout(options = {}) {
      if (options.pageSize && PAGE_HEIGHTS[options.pageSize]) this.pageSize = options.pageSize;
      if (options.orientation === 'portrait' || options.orientation === 'landscape') this.orientation = options.orientation;
      if (Number.isFinite(options.marginTop)) this.marginTop = options.marginTop;
      if (Number.isFinite(options.marginBottom)) this.marginBottom = options.marginBottom;
      if (Number.isFinite(options.zoom)) this.zoom = options.zoom;
      this.schedule();
    }

    schedule() {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.measure();
      });
    }

    measure() {
      const style = getComputedStyle(this.editor);
      const paddingTop = parseFloat(style.paddingTop) || this.marginTop;
      const paddingBottom = parseFloat(style.paddingBottom) || this.marginBottom;
      const pageHeight = this.orientation === 'landscape'
        ? (this.pageSize === 'A4' ? 794 : this.pageSize === 'Letter' ? 816 : 1344)
        : PAGE_HEIGHTS[this.pageSize];
      const headerHeight = document.getElementById('headerPreview')?.getBoundingClientRect().height || 0;
      const footerHeight = document.getElementById('footerPreview')?.getBoundingClientRect().height || 0;
      const writingHeight = Math.max(240, pageHeight - paddingTop - paddingBottom - headerHeight - footerHeight);

      // Clear only our own layout spacers before taking fresh measurements.
      const blocks = Array.from(this.editor.children).filter(node =>
        node.nodeType === Node.ELEMENT_NODE && !node.classList.contains('thinkit-page-break')
      );
      blocks.forEach(block => {
        block.classList.add('thinkit-page-flow-block');
        block.style.setProperty('--thinkit-page-flow-gap', '0px');
      });

      const items = blocks.map(block => {
        const rect = block.getBoundingClientRect();
        const cs = getComputedStyle(block);
        return {
          block,
          height: rect.height / (this.zoom || 1),
          marginTop: parseFloat(cs.marginTop) || 0,
          marginBottom: parseFloat(cs.marginBottom) || 0
        };
      });

      // Keep normal paragraphs, headings, list items and tables inside the
      // printable writing rectangle. Use a non-editable pseudo spacer rather
      // than changing paragraph margins, so repeated passes cannot accumulate
      // formatting changes in the user's document.
      let flowY = paddingTop;
      for (const item of items) {
        flowY += item.marginTop;
        const pageIndex = Math.floor(flowY / pageHeight);
        const pageTop = pageIndex * pageHeight;
        const writableBottom = pageTop + pageHeight - paddingBottom - footerHeight;
        const remaining = writableBottom - flowY;
        if (item.height > 0 && item.height <= writingHeight && item.height > remaining + 1) {
          const nextPageTop = (pageIndex + 1) * pageHeight + paddingTop + headerHeight;
          const gap = Math.max(0, nextPageTop - flowY);
          item.block.style.setProperty('--thinkit-page-flow-gap', gap + 'px');
          flowY += gap;
        }
        flowY += item.height + item.marginBottom;
      }
      this.flowContentHeight = flowY;
      const forcedBreaks = this.editor.querySelectorAll(
        '[style*="break-before:page"],[style*="page-break-before:always"],.thinkit-page-break'
      ).length;
      const pageCount = Math.max(1, Math.ceil((flowY + paddingBottom + footerHeight) / pageHeight), forcedBreaks + 1);
      let currentPage = 1;
      const selection = window.getSelection();
      if (selection?.rangeCount && this.editor.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0).cloneRange();
        range.collapse(true);
        const caret = range.getBoundingClientRect();
        const editorRect = this.editor.getBoundingClientRect();
        if (caret.height || caret.top) {
          const y = Math.max(0, (caret.top - editorRect.top) / (this.zoom || 1));
          currentPage = Math.min(pageCount, Math.max(1, Math.floor(y / pageHeight) + 1));
        }
      }
      const result = { pageCount, currentPage, pageHeight, usableHeight: writingHeight, contentHeight: this.editor.scrollHeight };
      if (!this.last || Object.keys(result).some(key => result[key] !== this.last[key])) {
        this.last = result;
        this.onChange(result);
      }
      return result;
    }

    destroy() {
      this.observer.disconnect();
      this.mutationObserver.disconnect();
      if (this.frame) cancelAnimationFrame(this.frame);
    }
  }

  window.thinkitPagination = {
    create(editor, onChange) { return new DocumentPagination(editor, onChange); },
    pageHeights: { ...PAGE_HEIGHTS }
  };
})();
