({ helpers, url, $ }) => {
        // Extract existing metadata to use as Algolia facets
        const tags = [];
        $('meta[property="article:tag"]').each((_, el) => {
          const content = $(el).attr("content");
          if (content) tags.push(content.trim());
        });

        // Fallback/addition: parse the keywords meta tag
        const keywords = $('meta[name="keywords"]').attr("content");
        if (keywords) {
          keywords.split(",").forEach((k) => {
            const kw = k.trim();
            if (kw && !tags.includes(kw)) tags.push(kw);
          });
        }

        // Build breadcrumb from the open sidebar details chain.
        // Grab this BEFORE we remove #side-nav from the DOM.
        const sidebarParts = [];
        $("#side-nav nav details[open]").each((_, el) => {
          const $summary = $(el).children("summary").first();
          const text =
            $summary.find("a").first().text().trim() ||
            $summary.find("span").first().text().trim() ||
            $summary.text().trim();
          if (text) sidebarParts.push(text);
        });

        const urlFallback = () => {
          const path = new URL(url).pathname
            .replace(/^\/docs\/?/, "")
            .replace(/\/$/, "");
          const segments = path.split("/").slice(0, -1);
          const labels = {
            apis: "APIs",
            api: "API",
            sdks: "SDKs",
            sdk: "SDK",
            oauth: "OAuth",
            openid: "OpenID",
            jwt: "JWT",
            saml: "SAML",
            "saml-v2": "SAML v2",
            cors: "CORS",
            mfa: "MFA",
            sso: "SSO",
          };
          return segments.map((s) => {
            if (labels[s]) return labels[s];
            return s
              .split("-")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ");
          });
        };

        const parts = sidebarParts.length > 0 ? sidebarParts : urlFallback();
        const breadcrumb = parts.join(" › ");

        // Strip UI elements, hidden LLM text, massive code blocks, and related links.
        // Note: We use figure.code-figure and pre instead of bare 'code' to preserve inline code snippets.
        $(
          "#search-modal, .DocSearch-Modal, .DocSearch-Container, " +
            "#main-header, #side-nav, #main-footer, " +
            "[data-toc-aside], [data-toc-inline], " +
            ".article-actions-menu, .sr-only, [data-action-btn], " +
            ".hidden, [data-mdonly], " +
            ".ccb-wrapper, figure.code-figure, pre, " +
            ".glossary-tooltip, " +
            "div.not-prose.mt-10, " +
            // the "#" link next to each API field name
            ".api-field-anchor",
        ).remove();

        // Strip structural IDs so DocSearch doesn't create weird structural anchors (e.g., #layout-outer)
        $("#layout-outer, main, article").removeAttr("id");

        // Readers paste endpoint paths into search. Turn each endpoint row
        // (method badge, path, and Try it button) into a heading such as
        // "GET /api/user/{userId}", so the endpoint gets its own record that
        // links to the row.
        $('article div[data-toc-type="api"]').each((_, el) => {
          const $el = $(el);
          const method = $el.attr("data-toc-method");
          const uri = $el.attr("data-toc-text");
          if (!method || !uri) return;
          const $heading = $("<h6></h6>")
            .addClass("api-endpoint")
            .attr("id", $el.attr("id"))
            .text(method + " " + uri);
          $el.replaceWith($heading);
        });
        
        // Many API pages document the same field (user.email appears on a
        // dozen pages). When matches tie, pageRank decides the order, so rank
        // the pages most readers want first: core resources, then the create,
        // retrieve, and update operations.
        const apiPath = new URL(url).pathname.replace(/^\/docs\/apis\/?/, "");
        const [resource = "", operation = ""] = apiPath.split("/");
        const resourceRank = {
          users: 10, login: 9, registrations: 8, jwt: 8, applications: 7,
          tenants: 6, oauth: 6, "two-factor": 5, passwordless: 5,
        }[resource] || 0;
        const verb = operation.split("-")[0];
        const operationRank = { create: 5, retrieve: 4, update: 3, search: 2 }[verb] || 0;

        // Extract records
        const records = helpers.docsearch({
          recordProps: {
            lvl0: {
              selectors: "[data-docsearch-noop]",
              defaultValue: "API Reference",
            },
            pageRank: 10 + resourceRank + operationRank,
            lvl1: ["header h1", "article h1", "main h1", "h1", "head > title"],
            lvl2: ["article h2", "main h2", "h2"],
            lvl3: ["article h3", "main h3", "h3"],
            lvl4: ["article h4", "main h4", "h4"],
            // Each API field name is a heading of its own, so every field gets
            // its own record, titled with the field name (user.passwordChangeRequired).
            lvl5: ["article .api-field-name", "article .api-endpoint", "article h5", "main h5", "h5"],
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
            ? v
                .replace(/\s*\|\s*FusionAuth(?:\s+Docs)?\s*$/, "")
                // headings come back HTML-escaped: GET /api/user?a={a}&amp;b={b}
                .replace(/&amp;/g, "&")
                .trim()
            : v;

        return records.map((r) => {
          const h = r.hierarchy || {};
          const shifted = {
            lvl0: h.lvl0 || "Documentation",
            lvl1: breadcrumb || h.lvl0 || "Documentation",
            lvl2: stripSuffix(h.lvl1) || null,
            lvl3: stripSuffix(h.lvl2) || null,
            lvl4: stripSuffix(h.lvl3) || null,
            lvl5: stripSuffix(h.lvl4) || null,
            lvl6: stripSuffix(h.lvl5) || null,
          };
          let newType = r.type;
          const m =
            typeof newType === "string" && newType.match(/^lvl([1-6])$/);
          if (m) newType = "lvl" + Math.min(parseInt(m[1], 10) + 1, 6);

          return { ...r, type: newType, hierarchy: shifted, tags };
        });
      }
