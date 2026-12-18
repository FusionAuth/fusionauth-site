({ helpers, $ }) => {
        const tags = [];
        $('meta[property="article:tag"]').each((_, el) => {
          const content = $(el).attr("content");
          if (content) tags.push(content.trim());
        });

        // Use the exact same cleanup string as docs for consistency
        $(
          "#search-modal, .DocSearch-Modal, .DocSearch-Container, " +
            "#main-header, #side-nav, #main-footer, " +
            "[data-toc-aside], [data-toc-inline], " +
            ".article-actions-menu, .sr-only, [data-action-btn], " +
            ".hidden, [data-mdonly], " +
            ".ccb-wrapper, figure.code-figure, pre, " +
            "div.not-prose.mt-10",
        ).remove();

        $("#layout-outer, main, article").removeAttr("id");

        const records = helpers.docsearch({
          recordProps: {
            lvl0: {
              selectors: "[data-docsearch-noop]",
              defaultValue: "Articles",
            },
            pageRank: 5,
            lvl1: ["header h1", "article h1", "main h1", "h1", "head > title"],
            lvl2: ["article h2", "main h2", "h2"],
            lvl3: ["article h3", "main h3", "h3"],
            lvl4: ["article h4", "main h4", "h4"],
            lvl5: ["article h5", "main h5", "h5"],
            lvl6: ["article h6", "main h6", "h6"],
            content: [
              "article p, article li, article td, article dd, article blockquote",
            ],
          },
          aggregateContent: true,
          recordVersion: "v3",
        });
        const stripSuffix = (v) =>
          typeof v === "string"
            ? v.replace(/\s*\|\s*FusionAuth(?:\s+Docs)?\s*$/, "").trim()
            : v;
        return records.map((r) => {
          const h = r.hierarchy || {};
          return {
            ...r,
            tags,
            hierarchy: {
              lvl0: h.lvl0,
              lvl1: stripSuffix(h.lvl1),
              lvl2: stripSuffix(h.lvl2),
              lvl3: stripSuffix(h.lvl3),
              lvl4: stripSuffix(h.lvl4),
              lvl5: stripSuffix(h.lvl5),
              lvl6: stripSuffix(h.lvl6),
            },
          };
        });
      }
