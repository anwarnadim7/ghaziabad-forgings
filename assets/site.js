/* Ghaziabad Forgings concept — navigation, catalogue filter, RFQ, contact.
   BACKEND INTEGRATION POINT: submitEnquiry() currently composes an email via
   mailto:. Replace its body with a POST to the enquiry API (server-side
   validation, spam protection, storage, reference number, notifications)
   when the backend is available. Never show a fake success state. */
(function () {
  "use strict";
  var ENQUIRY_EMAIL = "gfpl@ghaziabadforgings.in";

  /* header shadow + mobile drawer */
  var header = document.querySelector(".site-header");
  if (header) {
    addEventListener("scroll", function () {
      header.classList.toggle("scrolled", scrollY > 8);
    }, { passive: true });
  }
  var menuBtn = document.querySelector(".menu-btn");
  var drawer = document.getElementById("drawer");
  if (menuBtn && drawer) {
    menuBtn.addEventListener("click", function () {
      var open = drawer.hidden;
      drawer.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drawer.hidden) {
        drawer.hidden = true;
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.focus();
      }
    });
  }

  /* catalogue search + filter */
  var grid = document.getElementById("catalogue-grid");
  if (grid) {
    var cards = Array.prototype.slice.call(grid.children);
    var search = document.getElementById("cat-search");
    var count = document.getElementById("result-count");
    var empty = document.getElementById("empty-state");
    var activeFilter = "all";
    function applyFilter() {
      var q = (search.value || "").trim().toLowerCase();
      var terms = q ? q.split(/\s+/) : [];
      var shown = 0;
      cards.forEach(function (card) {
        var okCat = activeFilter === "all" || card.dataset.cat === activeFilter;
        var hay = card.dataset.search || "";
        var okQ = terms.every(function (t) { return hay.indexOf(t) !== -1; });
        var show = okCat && okQ;
        card.hidden = !show;
        if (show) shown++;
      });
      count.textContent = "Showing " + shown + " of " + cards.length + " categories";
      empty.hidden = shown !== 0;
    }
    search.addEventListener("input", applyFilter);
    document.querySelectorAll("[data-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll("[data-filter]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        activeFilter = btn.dataset.filter;
        applyFilter();
      });
    });
    var clear = document.getElementById("clear-filters");
    if (clear) clear.addEventListener("click", function () {
      search.value = "";
      document.querySelector('[data-filter="all"]').click();
    });
    applyFilter();
  }

  function fieldValue(form, name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }
  function composeEmail(subject, lines) {
    var body = lines.join("\n");
    location.href = "mailto:" + ENQUIRY_EMAIL + "?subject=" +
      encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  /* multi-step RFQ */
  var rfq = document.getElementById("rfq-form");
  if (rfq) {
    var steps = Array.prototype.slice.call(rfq.querySelectorAll(".rfq-step"));
    var indicators = Array.prototype.slice.call(
      document.querySelectorAll("#rfq-steps li"));
    var back = document.getElementById("rfq-back");
    var next = document.getElementById("rfq-next");
    var submit = document.getElementById("rfq-submit");
    var error = document.getElementById("rfq-error");
    var current = 0;

    /* preselection from category/product deep links */
    var params = new URLSearchParams(location.search);
    var catSel = document.getElementById("rfq-category");
    var prodSel = document.getElementById("rfq-product");
    function syncProducts() {
      var cat = catSel.value;
      Array.prototype.forEach.call(prodSel.options, function (opt) {
        if (!opt.dataset.cat) return;
        opt.hidden = cat !== "" && cat !== "other" && opt.dataset.cat !== cat;
      });
      if (prodSel.selectedOptions[0] && prodSel.selectedOptions[0].hidden) {
        prodSel.value = "";
      }
    }
    if (params.get("category")) catSel.value = params.get("category");
    syncProducts();
    if (params.get("product")) prodSel.value = params.get("product");
    catSel.addEventListener("change", syncProducts);

    function validateStep(i) {
      var required = steps[i].querySelectorAll("[required]");
      for (var k = 0; k < required.length; k++) {
        var el = required[k];
        var v = String(el.value || "").trim();
        if (!v) return "Please complete: " +
          el.closest("label").textContent.replace("*", "").trim();
        if (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
          return "Please enter a valid business email address.";
        }
        if (el.type === "number" && !(Number(v) > 0)) {
          return "Quantity must be greater than zero.";
        }
      }
      return "";
    }
    function show(i) {
      current = i;
      steps.forEach(function (s, k) { s.hidden = k !== i; });
      indicators.forEach(function (li, k) {
        li.classList.toggle("active", k === i);
        li.classList.toggle("done", k < i);
      });
      back.hidden = i === 0;
      next.hidden = i === steps.length - 1;
      submit.hidden = i !== steps.length - 1;
      error.hidden = true;
      if (i === steps.length - 1) renderSummary();
      steps[i].querySelector("input,select,textarea,button") &&
        steps[i].scrollIntoView({ block: "start" });
    }
    var GROUPS = [
      ["Customer information", [["full_name", "Full name"], ["company", "Company"],
        ["email", "Business email"], ["phone", "Phone"], ["country", "Country"],
        ["state", "State"], ["city", "City"], ["business_type", "Business type"]]],
      ["Product requirement", [["category_label", "Product category"],
        ["product", "Product name / type"], ["material_grade", "Material grade"],
        ["standard", "Applicable standard"], ["quantity", "Quantity"],
        ["unit", "Unit"], ["required_weight", "Required weight"],
        ["delivery", "Delivery requirement"]]],
      ["Technical specifications", [["od", "Outer diameter"], ["id", "Inner diameter"],
        ["length", "Length"], ["width", "Width"], ["thickness", "Thickness"],
        ["tolerances", "Tolerances"], ["heat_treatment", "Heat treatment"],
        ["machining", "Machining requirements"], ["surface_finish", "Surface finish"],
        ["instructions", "Special instructions"]]]
    ];
    function collect() {
      var data = {};
      GROUPS.forEach(function (g) {
        g[1].forEach(function (pair) { data[pair[0]] = fieldValue(rfq, pair[0]); });
      });
      data.category_label = catSel.selectedOptions[0]
        ? catSel.selectedOptions[0].textContent : "";
      return data;
    }
    function renderSummary() {
      var data = collect();
      var htmlOut = "";
      GROUPS.forEach(function (g) {
        htmlOut += "<h3>" + g[0] + "</h3><dl>";
        g[1].forEach(function (pair) {
          htmlOut += "<dt>" + pair[1] + "</dt><dd>" +
            (data[pair[0]] ? escapeHtml(data[pair[0]]) : "—") + "</dd>";
        });
        htmlOut += "</dl>";
      });
      document.getElementById("rfq-summary").innerHTML = htmlOut;
    }
    function escapeHtml(s) {
      return s.replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    next.addEventListener("click", function () {
      var problem = validateStep(current);
      if (problem) { error.textContent = problem; error.hidden = false; return; }
      show(Math.min(current + 1, steps.length - 1));
    });
    back.addEventListener("click", function () { show(Math.max(current - 1, 0)); });
    rfq.addEventListener("submit", function (e) {
      e.preventDefault();
      if (fieldValue(rfq, "website")) return; /* honeypot */
      for (var i = 0; i < steps.length - 1; i++) {
        var problem = validateStep(i);
        if (problem) { show(i); error.textContent = problem; error.hidden = false; return; }
      }
      submitEnquiry(collect());
    });
    function submitEnquiry(data) {
      /* BACKEND INTEGRATION POINT — see file header. */
      var lines = ["Technical RFQ — Ghaziabad Forgings website", ""];
      GROUPS.forEach(function (g) {
        lines.push(g[0].toUpperCase());
        g[1].forEach(function (pair) {
          if (data[pair[0]]) lines.push(pair[1] + ": " + data[pair[0]]);
        });
        lines.push("");
      });
      lines.push("Drawings/specifications attached by sender where applicable.");
      composeEmail("Technical RFQ — " + (data.product || data.category_label) +
        " — " + data.company, lines);
    }
    show(0);
  }

  /* contact form */
  var contact = document.getElementById("contact-form");
  if (contact) {
    contact.addEventListener("submit", function (e) {
      e.preventDefault();
      if (fieldValue(contact, "website")) return;
      var error = document.getElementById("contact-error");
      var name = fieldValue(contact, "full_name");
      var email = fieldValue(contact, "email");
      var message = fieldValue(contact, "message");
      if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        error.textContent = "Please complete your name, a valid email and a message.";
        error.hidden = false;
        return;
      }
      error.hidden = true;
      composeEmail("General enquiry — " + name, [
        "Name: " + name,
        "Company: " + fieldValue(contact, "company"),
        "Email: " + email,
        "Phone: " + fieldValue(contact, "phone"),
        "", message
      ]);
    });
  }
})();
