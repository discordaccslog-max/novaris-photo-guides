/*
  Novaris Photo Guides — step-by-step checkout (vanilla JavaScript, no dependencies).

  Steps: 1 Details, 2 Billing, 3 Review, 4 Payment. Each step checks its own
  fields before moving on. Nothing is sent or stored: the details live only in
  this page until the payment processor is connected.

  window.NOVARIS_CHECKOUT.details() returns the entered details for the
  payment integration; the order itself comes from window.NOVARIS_CART.
*/
(function () {
  "use strict";

  var form = document.querySelector("[data-checkout-form]");
  if (!form) return;
  var cart = window.NOVARIS_CART;
  var main = form.closest(".checkout-main") || form;
  var steps = Array.prototype.slice.call(form.querySelectorAll("[data-step]"));
  var links = Array.prototype.slice.call(document.querySelectorAll("[data-step-link]"));
  var current = 1;
  var reached = 1;

  function sectionFor(n) { return steps[n - 1]; }
  function fieldsIn(section) {
    return Array.prototype.slice.call(section.querySelectorAll("input, select"));
  }
  function value(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : "";
  }

  /* ---------- Field errors ---------- */

  function labelText(el) {
    var label = form.querySelector("label[for='" + el.id + "']");
    return label ? label.firstChild.textContent.trim() : el.name;
  }
  function message(el) {
    if (el.validity.valueMissing) {
      return el.tagName === "SELECT" ? "Choose your " + labelText(el).toLowerCase() + "." : "Enter your " + labelText(el).toLowerCase() + ".";
    }
    if (el.validity.typeMismatch && el.type === "email") return "Enter a valid email address, like name@example.com.";
    return "Check this field.";
  }
  function setError(el, text) {
    var id = el.id + "-error";
    var note = document.getElementById(id);
    if (text) {
      if (!note) {
        note = document.createElement("p");
        note.className = "field-error";
        note.id = id;
        el.parentNode.appendChild(note);
      }
      note.textContent = text;
      el.setAttribute("aria-invalid", "true");
      el.setAttribute("aria-describedby", id);
    } else {
      if (note) note.remove();
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
    }
  }
  function validate(section) {
    var firstBad = null;
    fieldsIn(section).forEach(function (el) {
      if (el.checkValidity()) {
        setError(el, "");
      } else {
        setError(el, message(el));
        if (!firstBad) firstBad = el;
      }
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }
  form.addEventListener("input", function (event) {
    var el = event.target;
    if (el.getAttribute("aria-invalid") === "true" && el.checkValidity()) setError(el, "");
  });

  /* ---------- Review ---------- */

  function lines(target, list) {
    target.textContent = "";
    list.filter(Boolean).forEach(function (text, i) {
      if (i) target.appendChild(document.createElement("br"));
      target.appendChild(document.createTextNode(text));
    });
  }
  function details() {
    var country = document.getElementById("country");
    return {
      email: value("email"),
      firstName: value("first-name"),
      lastName: value("last-name"),
      phone: value("phone"),
      company: value("company"),
      country: country ? country.value : "",
      countryName: country && country.selectedIndex > 0 ? country.options[country.selectedIndex].text : "",
      address1: value("address-1"),
      address2: value("address-2"),
      city: value("city"),
      region: value("region"),
      postcode: value("postcode")
    };
  }
  function renderReview() {
    var d = details();
    lines(form.querySelector("[data-review='details']"), [d.firstName + " " + d.lastName, d.email, d.phone]);
    lines(form.querySelector("[data-review='billing']"), [
      d.company, d.address1, d.address2,
      [d.city, d.region, d.postcode].filter(Boolean).join(", "),
      d.countryName
    ]);
    var total = form.querySelector("[data-review-total]");
    if (total && cart) total.textContent = cart.formatPrice(cart.subtotal()) + " USD";
  }
  if (cart) cart.onChange(function () { if (current >= 3) renderReview(); });

  /* ---------- Steps ---------- */

  function show(n, focus) {
    current = n;
    reached = Math.max(reached, n);
    steps.forEach(function (s, i) { s.hidden = i + 1 !== n; });
    links.forEach(function (link) {
      var k = Number(link.getAttribute("data-step-link"));
      link.disabled = k > reached || k === n;
      link.classList.toggle("is-done", k < n || (k <= reached && k !== n));
      if (k === n) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    });
    if (n === 3) renderReview();
    if (focus) {
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      main.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      var heading = sectionFor(n).querySelector("h2");
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  /* Moving forward checks every step on the way. */
  function goTo(n) {
    for (var k = 1; k < n && k <= 2; k++) {
      if (!validate(sectionFor(k))) {
        show(k, false);
        validate(sectionFor(k)); // again, now visible, to focus the first problem
        return;
      }
    }
    show(n, true);
  }

  form.addEventListener("click", function (event) {
    var t = event.target.closest("button");
    if (!t || !form.contains(t)) return;
    if (t.hasAttribute("data-next")) goTo(current + 1);
    else if (t.hasAttribute("data-back")) show(current - 1, true);
    else if (t.hasAttribute("data-go")) show(Number(t.getAttribute("data-go")), true);
  });
  links.forEach(function (link) {
    link.addEventListener("click", function () { goTo(Number(link.getAttribute("data-step-link"))); });
  });

  /* Enter in a field continues to the next step; the form never submits. */
  form.addEventListener("submit", function (event) { event.preventDefault(); });
  form.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || event.target.tagName !== "INPUT") return;
    event.preventDefault();
    var next = sectionFor(current).querySelector("[data-next]");
    if (next) next.click();
  });

  window.NOVARIS_CHECKOUT = {
    details: details,
    step: function () { return current; }
  };

  show(1, false);
})();
