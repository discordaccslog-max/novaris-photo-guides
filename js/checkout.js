/*
  Novaris Photo Guides — step-by-step checkout (vanilla JavaScript, no dependencies).

  Steps: 1 Details, 2 Billing and shipping, 3 Review, 4 Card payment. Each step
  checks its own fields before moving on. Nothing is sent or stored: the
  details live only in this page, and the card fields are not connected to a
  payment processor yet, so no card is charged.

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

  function byId(id) { return document.getElementById(id); }
  function sectionFor(n) { return steps[n - 1]; }
  function fieldsIn(section) {
    return Array.prototype.slice.call(section.querySelectorAll("input:not([type=checkbox]):not([type=radio]), select"))
      .filter(function (el) { return !el.disabled; });
  }
  function value(id) {
    var el = byId(id);
    return el ? el.value.trim() : "";
  }
  function selectedText(id) {
    var el = byId(id);
    return el && el.selectedIndex > 0 ? el.options[el.selectedIndex].text : "";
  }
  function digits(text) { return text.replace(/\D/g, ""); }

  /* ---------- Field errors ---------- */

  var MISSING = {
    "card-name": "Enter the name on your card.",
    "card-number": "Enter your card number.",
    "card-expiry": "Enter the expiry date as MM / YY.",
    "card-cvc": "Enter the security code from your card."
  };
  function labelText(el) {
    var label = form.querySelector("label[for='" + el.id + "']");
    return label ? label.firstChild.textContent.trim() : el.id;
  }
  function message(el) {
    if (el.validity.valueMissing) {
      if (MISSING[el.id]) return MISSING[el.id];
      return el.tagName === "SELECT" ? "Choose your " + labelText(el).toLowerCase() + "." : "Enter your " + labelText(el).toLowerCase() + ".";
    }
    if (el.validity.customError) return el.validationMessage;
    if (el.validity.typeMismatch && el.type === "email") return "Enter a valid email address, like name@example.com.";
    return "Check this field.";
  }
  function setError(el, text) {
    var id = el.id + "-error";
    var note = byId(id);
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
    if (section === sectionFor(4)) checkCard();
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

  /* ---------- Shipping address ---------- */

  var shipSame = byId("ship-same");
  var shipFields = form.querySelector("[data-ship-fields]");
  function syncShipping() {
    if (!shipSame || !shipFields) return;
    shipFields.hidden = shipSame.checked;
    fieldsInAll(shipFields).forEach(function (el) {
      el.disabled = shipSame.checked;
      if (shipSame.checked) setError(el, "");
    });
  }
  function fieldsInAll(section) { return Array.prototype.slice.call(section.querySelectorAll("input, select")); }
  if (shipSame) shipSame.addEventListener("change", syncShipping);

  /* ---------- Card fields ---------- */

  var cardNumber = byId("card-number");
  var cardExpiry = byId("card-expiry");
  var cardCvc = byId("card-cvc");
  var cardLogos = form.querySelector(".pay-method .card-logos");

  function brand(num) {
    if (/^4/.test(num)) return "visa";
    if (/^(5[1-5]|2(22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720))/.test(num)) return "mastercard";
    if (/^3[47]/.test(num)) return "amex";
    if (/^(6011|65|64[4-9]|622)/.test(num)) return "discover";
    return "";
  }
  function luhn(num) {
    var sum = 0;
    for (var i = num.length - 1, dbl = false; i >= 0; i--, dbl = !dbl) {
      var d = Number(num[i]);
      if (dbl) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  }
  function checkCard() {
    if (!cardNumber) return;
    var num = digits(cardNumber.value);
    var b = brand(num);
    var numberError = "";
    if (num && !b) numberError = "We accept Visa, Mastercard, American Express, and Discover.";
    else if (num && (num.length !== (b === "amex" ? 15 : 16) && !(b === "visa" && (num.length === 13 || num.length === 19)) || !luhn(num))) numberError = "Check your card number.";
    cardNumber.setCustomValidity(numberError);

    var expiryError = "";
    var m = cardExpiry.value.match(/^\s*(\d{2})\s*\/\s*(\d{2})\s*$/);
    if (cardExpiry.value.trim()) {
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) {
        expiryError = "Enter the expiry date as MM / YY.";
      } else {
        var now = new Date();
        var year = 2000 + Number(m[2]);
        var month = Number(m[1]);
        if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) expiryError = "This card has expired.";
      }
    }
    cardExpiry.setCustomValidity(expiryError);

    var need = b === "amex" ? 4 : 3;
    var cvc = digits(cardCvc.value);
    cardCvc.setCustomValidity(cvc && cvc.length !== need ? "Enter the " + need + "-digit security code." : "");
  }
  function formatNumber() {
    var num = digits(cardNumber.value).slice(0, 19);
    var groups = brand(num) === "amex" ? [4, 6, 5] : [4, 4, 4, 4, 3];
    var out = [];
    for (var i = 0, at = 0; i < groups.length && at < num.length; at += groups[i], i++) out.push(num.slice(at, at + groups[i]));
    cardNumber.value = out.join(" ");
    if (cardLogos) {
      var b = brand(num);
      if (b) cardLogos.setAttribute("data-brand", b);
      else cardLogos.removeAttribute("data-brand");
    }
  }
  function formatExpiry(event) {
    var d = digits(cardExpiry.value).slice(0, 4);
    if (d.length === 1 && Number(d) > 1) d = "0" + d;
    var deleting = event && event.inputType && event.inputType.indexOf("delete") === 0;
    cardExpiry.value = d.length > 2 || (d.length === 2 && !deleting) ? d.slice(0, 2) + " / " + d.slice(2) : d;
  }
  if (cardNumber) {
    cardNumber.addEventListener("input", formatNumber);
    cardExpiry.addEventListener("input", formatExpiry);
    cardCvc.addEventListener("input", function () { cardCvc.value = digits(cardCvc.value).slice(0, 4); });
  }

  form.addEventListener("input", function (event) {
    var el = event.target;
    if (el.getAttribute("aria-invalid") !== "true") return;
    if (el.closest("[data-card-fields]")) checkCard();
    if (el.checkValidity()) setError(el, "");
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
    var same = !shipSame || shipSame.checked;
    var billing = {
      country: value("country"),
      countryName: selectedText("country"),
      address1: value("address-1"),
      address2: value("address-2"),
      city: value("city"),
      region: value("region"),
      postcode: value("postcode")
    };
    var shipping = same ? null : {
      name: value("ship-name"),
      country: value("ship-country"),
      countryName: selectedText("ship-country"),
      address1: value("ship-address-1"),
      address2: value("ship-address-2"),
      city: value("ship-city"),
      region: value("ship-region"),
      postcode: value("ship-postcode")
    };
    var d = {
      email: value("email"),
      firstName: value("first-name"),
      lastName: value("last-name"),
      phone: value("phone"),
      company: value("company"),
      shippingSameAsBilling: same,
      shipping: shipping
    };
    Object.keys(billing).forEach(function (k) { d[k] = billing[k]; });
    return d;
  }
  function addressLines(a) {
    return [a.address1, a.address2, [a.city, a.region, a.postcode].filter(Boolean).join(", "), a.countryName];
  }
  function total() { return cart ? cart.formatPrice(cart.subtotal()) : ""; }
  function renderReview() {
    var d = details();
    lines(form.querySelector("[data-review='details']"), [d.firstName + " " + d.lastName, d.email, d.phone]);
    lines(form.querySelector("[data-review='billing']"), [d.company].concat(addressLines(d)));
    lines(form.querySelector("[data-review='shipping']"), d.shipping ? [d.shipping.name].concat(addressLines(d.shipping)) : ["Same as billing address"]);
    var t = form.querySelector("[data-review-total]");
    if (t && cart) t.textContent = total() + " USD";
    var pay = form.querySelector("[data-pay]");
    if (pay && cart) pay.textContent = "Pay " + total();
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
    if (n >= 3) renderReview();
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

  /* Pay: checks the card, then explains that nothing was charged.
     Replace this with the payment processor's call when it's connected. */
  function pay() {
    var status = form.querySelector("[data-pay-status]");
    status.textContent = "";
    if (!validate(sectionFor(4))) return;
    status.textContent = "Your card was not charged. Card payments aren't connected yet, so no order was placed. Your cart is still saved.";
  }

  form.addEventListener("click", function (event) {
    var t = event.target.closest("button");
    if (!t || !form.contains(t)) return;
    if (t.hasAttribute("data-next")) goTo(current + 1);
    else if (t.hasAttribute("data-back")) show(current - 1, true);
    else if (t.hasAttribute("data-go")) show(Number(t.getAttribute("data-go")), true);
    else if (t.hasAttribute("data-pay")) pay();
  });
  links.forEach(function (link) {
    link.addEventListener("click", function () { goTo(Number(link.getAttribute("data-step-link"))); });
  });

  /* Enter in a text field continues to the next step (or pays); the form never submits. */
  form.addEventListener("submit", function (event) { event.preventDefault(); });
  form.addEventListener("keydown", function (event) {
    var el = event.target;
    if (event.key !== "Enter" || el.tagName !== "INPUT" || el.type === "checkbox" || el.type === "radio") return;
    event.preventDefault();
    var next = sectionFor(current).querySelector("[data-next], [data-pay]");
    if (next) next.click();
  });

  window.NOVARIS_CHECKOUT = {
    details: details,
    step: function () { return current; }
  };

  syncShipping();
  show(1, false);
})();
