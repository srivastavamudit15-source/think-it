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
      const physicalHeight = PAGE_HEIGHTS[this.pageSize];
      const pageHeight = this.orientation === 'landscape'
        ? (this.pageSize === 'A4' ? 794 : 816)
        : physicalHeight;
      const header = document.getElementById('headerPreview');
      const footer = document.getElementById('footerPreview');
      const bandHeight = (header?.getBoundingClientRect().height || 46) +
        (footer?.getBoundingClientRect().height || 46);
      const flowPageHeight = Math.max(300, pageHeight - bandHeight);
      const usableHeight = Math.max(240, flowPageHeight - paddingTop - paddingBottom);

      // Remove the previous calculated gaps before measuring natural block sizes.
      const blocks = Array.from(this.editor.children).filter(node =>
        node.nodeType === Node.ELEMENT_NODE && !node.classList.contains('thinkit-page-break')
      );
      blocks.forEach(block => {
        block.classList.add('thinkit-page-flow-block');
        block.style.removeProperty('--thinkit-page-flow-gap');
      });

      const metrics = blocks.map(block => {
        const rect = block.getBoundingClientRect();
        const blockStyle = getComputedStyle(block);
        return {
          block,
          height: rect.height / (this.zoom || 1),
          marginTop: parseFloat(blockStyle.marginTop) || 0,
          marginBottom: parseFloat(blockStyle.marginBottom) || 0
        };
      });

      // Lay out complete paragraphs and other page-sized blocks against the
      // writable rectangle. Oversized paragraphs/tables are allowed to flow.
      let flowY = 0;
      metrics.forEach(item => {
        flowY += item.marginTop;
        const pageIndex = Math.floor((paddingTop + flowY) / flowPageHeight);
        const pageStart = pageIndex * flowPageHeight;
        const writableBottom = pageStart + flowPageHeight - paddingBottom;
        const remaining = writableBottom - (pageStart + paddingTop + (flowY - pageIndex * flowPageHeight));
        const canMoveWhole = item.height > 0 && item.height <= usableHeight;
        if (canMoveWhole && item.height > remaining + 1) {
          const gap = Math.max(0, flowPageHeight - ((paddingTop + flowY) % flowPageHeight) + paddingTop);
          item.block.style.setProperty('--thinkit-page-flow-gap', gap + 'px');
          flowY += gap;
        }
        flowY += item.height + item.marginBottom;
      });
      this.flowContentHeight = flowY;

      const forcedBreaks = this.editor.querySelectorAll(
        '[style*="break-before:page"], [style*="page-break-before:always"], .thinkit-page-break'
      ).length;
      const documentHeight = paddingTop + flowY + paddingBottom;
      const naturalPages = Math.max(1, Math.ceil(documentHeight / flowPageHeight));
      const pageCount = Math.max(naturalPages, forcedBreaks + 1);
      let currentPage = 1;
      const selection = window.getSelection();
      if (selection?.rangeCount && this.editor.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0).cloneRange();
        range.collapse(true);
        const caret = range.getBoundingClientRect();
        const editorRect = this.editor.getBoundingClientRect();
        if (caret.height || caret.top) {
          const y = Math.max(0, (caret.top - editorRect.top) / (this.zoom || 1));
          currentPage = Math.min(pageCount, Math.max(1, Math.floor(y / flowPageHeight) + 1));
        }
      }
      const contentHeight = this.editor.scrollHeight;
      const result = { pageCount, currentPage, pageHeight, usableHeight, contentHeight };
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
