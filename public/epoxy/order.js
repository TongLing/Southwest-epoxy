// Order pages (create/edit, search, list, show): live order card, Save as Image, and order API calls.
(() => {
  const ASSET = "/epoxy/";
  const PAGE = { new: "create", edit: "create", search: "search", index: "list", show: "show" }[document.body.dataset.page];
  const DEFAULT_HOUSE = ASSET + "house-elevation.webp";
  const GEO_KEY = document.querySelector('meta[name="geoapify-key"]')?.content || "";

  // Stock colors in /epoxy/colors. Code and name come from the file name, e.g. F9202_CARBON_1.4.avif -> F9202 / CARBON.
  const COLOR_PATHS = [
    "colors/flake/F9202_CARBON_1.4.avif",
    "colors/flake/F9309_BASALT_1.4.avif",
    "colors/flake/FB-257_TALON_1.4.avif",
    "colors/flake/FB-310-orbit.avif",
    "colors/flake/FB-411_DOMINO_1.4.avif",
    "colors/flake/FB-421-shoreline.avif",
    "colors/flake/FB-504_SAFARI_1.4.avif",
    "colors/flake/FB-517-outback.avif",
    "colors/flake/FB-715_NIGHTFALL_1.4.avif",
    "colors/flake/FB-807_TIDALWAVE_1.4.avif",
    "colors/flake/FB-908-stargazer.avif",
    "colors/flake/FB-915-raven.avif",
    "colors/metallic/silver_pearl.webp",
    "colors/flake/tbd.jpeg",
    "colors/concrete-grinding.jpeg",
  ];
  const COLORS = COLOR_PATHS.map(rel => {
    const base = rel.split("/").pop().replace(/\.[^.]+$/, "").replace(/_1\.4$/, "");
    const parts = base.split(/_|-(?=[a-z])/i);
    let code = "", name = "";
    if (base === "tbd") { name = "TBD"; }
    else if (/^F/i.test(base)) { code = parts[0]; name = parts.slice(1).join(" "); }
    else { name = base.replace(/[_-]/g, " "); }
    return { path: ASSET + rel, code: code.toUpperCase(), name: name.toUpperCase() };
  });
  const TBD_INDEX = COLORS.findIndex(c => c.name === "TBD");
  // Background and text color of the status pill in the saved image; keep in step with .pill in order.css.
  const STATUS_COLORS = {
    "pending": ["#e4e4e7", "#333"],
    "estimate sent": ["#dbeafe", "#1e40af"],
    "confirmed": ["#ede9fe", "#5b21b6"],
    "invoiced": ["#fef3c7", "#92400e"],
    "paid complete": ["#dcfce7", "#166534"],
  };
  const statusOf = d => d.project_status || "pending";

  const $ = s => document.querySelector(s);
  const enc = encodeURIComponent;

  function esc(s) { return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function formatDate(s) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
    if (!m) return s;
    const d = new Date(+m[3], m[1] - 1, +m[2]);
    if (d.getMonth() !== m[1] - 1) return s;
    return s + " " + d.toLocaleDateString("en-US", { weekday: "long" });
  }
  function formatTime(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
    if (!m || +m[1] > 23 || +m[2] > 59) return s;
    const h = +m[1];
    return `${(h % 12) || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
  }

  const ph = (v, name) => v ? esc(v) : `<span class="ph">[${name}]</span>`;
  const whenParts = d => [d.scheduled_date ? formatDate(d.scheduled_date) : "", d.scheduled_time ? formatTime(d.scheduled_time) : ""];
  const formatTotal = v => v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const noteText = d => String(d.text_note ?? "").replace(/\r\n?/g, "\n").trim();
  // Estimate total and note box; empty when neither is filled in.
  function extraHTML(d) {
    const total = formatTotal(d.estimate_total), note = noteText(d);
    if (!total && !note) return "";
    return `<div class="box extra">${total ? `<div class="total">Estimate Total: ${esc(total)}</div>` : ""}${note ? `<div class="note">${esc(note)}</div>` : ""}</div>`;
  }

  function cardHTML(d) {
    const c = COLORS[d.epoxy_color_index] || COLORS[TBD_INDEX];
    const [wd, wt] = whenParts(d);
    const extra = extraHTML(d);
    return `<div class="card${extra ? " has-extra" : ""}">
      <div class="head"><h1>Southwest Epoxy</h1>
        <div class="meta"><span class="pill ${esc(statusOf(d).replace(/ /g, "-"))}">${esc(statusOf(d))}</span><div class="num">#${ph(d.order_number, "order_number")}</div></div></div>
      <div class="sub">Field Work Order &amp; Site Confirmation</div>
      <div class="info">
        <div class="box">${ph(d.customer_name, "customer_name")}<br>${ph(d.customer_phone, "customer_phone")}
          <hr>${ph(wd, "scheduled_date")}, ${ph(wt, "scheduled_time")}</div>
        <div class="box">${ph(d.address, "address")}
          <hr>${esc(d.garage_size)}<br>${d.square_foot ? esc(d.square_foot) + " Sq. ft<br>" : ""}Floor Grinding: ${d.require_sanding ? "YES" : "NO"}</div>
      </div>
      ${extra}
      <div class="photo${d.photos_house ? "" : " gray"}" style="background-image:url('${d.photos_house || DEFAULT_HOUSE}')"></div>
      <div class="color">
        <div class="img" style="background-image:url('${c.path}')"></div>
        <div class="bar">
          <div><div class="name">${esc(d.epoxy_color_name)}</div><div class="code">${esc(d.epoxy_color_code)}</div></div>
        </div>
      </div>
    </div>`;
  }

  // High-resolution image export (canvas, 1200px wide; 2x pixel ratio => 2400px)
  const loadImg = src => new Promise((res, rej) => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => rej(new Error("image load failed: " + src));
    im.src = src;
  });
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function cover(ctx, im, x, y, w, h) {
    const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s;
    ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
  }
  // Draws lines of [{t, ph}] segments with wrapping; returns y after last line.
  function textBlock(ctx, segs, x, y, maxW, lh) {
    let line = [], w = 0;
    const flush = () => { let cx = x; for (const g of line) { ctx.fillStyle = g.ph ? "#b00020" : "#111"; ctx.fillText(g.t, cx, y); cx += ctx.measureText(g.t).width; } y += lh; line = []; w = 0; };
    for (const sg of segs) {
      if (sg.br) { flush(); continue; }
      for (const word of sg.t.split(/(?<= )/)) {
        const ww = ctx.measureText(word).width;
        if (w + ww > maxW && line.length) flush();
        line.push({ t: word, ph: sg.ph }); w += ww;
      }
    }
    flush();
    return y;
  }
  // Wraps text to maxW, keeping line breaks and splitting over-long words; ends with "…" if it exceeds maxLines.
  function wrapLines(ctx, text, maxW, maxLines) {
    const lines = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/(?<= )/)) {
        if (line && ctx.measureText(line + word.trimEnd()).width > maxW) { lines.push(line); line = ""; }
        for (const ch of word) {
          if (line && ch !== " " && ctx.measureText(line + ch).width > maxW) { lines.push(line); line = ""; }
          line += ch;
        }
      }
      lines.push(line);
    }
    if (lines.length <= maxLines) return lines;
    let last = lines[maxLines - 1].trimEnd();
    while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    return [...lines.slice(0, maxLines - 1), last + "…"];
  }
  async function renderImage(d) {
    const W = 1200, P = 50, G = 30, SCALE = 2;
    const c = COLORS[d.epoxy_color_index] || COLORS[TBD_INDEX];
    const [house, flake] = await Promise.all([loadImg(d.photos_house || DEFAULT_HOUSE), loadImg(c.path)]);
    const total = formatTotal(d.estimate_total), note = noteText(d), hasExtra = !!(total || note);
    const CI_H = hasExtra ? 200 : 280, BAR = 150, boxH = 390;
    const H = 1600; // 3:4 = letter minus 0.5in margins (7.5 x 10 in)
    const cv = document.createElement("canvas");
    cv.width = W * SCALE; cv.height = H * SCALE;
    const ctx = cv.getContext("2d");
    ctx.scale(SCALE, SCALE);
    const F = "'Helvetica Neue', Arial, sans-serif", HF = "Impact, 'Arial Narrow Bold', sans-serif";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 6; ctx.strokeStyle = "#111"; rr(ctx, 6, 6, W - 12, H - 12, 44); ctx.stroke();
    ctx.textBaseline = "alphabetic";
    ctx.font = `900 110px ${HF}`; ctx.fillStyle = "#111"; ctx.fillText("SOUTHWEST EPOXY", P, 150);
    ctx.font = `800 44px ${F}`;
    const numT = d.order_number ? "#" + d.order_number : "#[order_number]";
    ctx.fillStyle = d.order_number ? "#111" : "#b00020"; ctx.textAlign = "right"; ctx.fillText(numT, W - P, 215); ctx.textAlign = "left";
    // Status pill, right-aligned above the order number.
    const status = statusOf(d), [pillBg, pillFg] = STATUS_COLORS[status] || STATUS_COLORS.pending;
    const pillText = status.replace(/\b\w/g, ch => ch.toUpperCase());
    ctx.font = `700 30px ${F}`;
    const pillW = ctx.measureText(pillText).width + 44;
    ctx.fillStyle = pillBg; rr(ctx, W - P - pillW, 114, pillW, 52, 26); ctx.fill();
    ctx.fillStyle = pillFg; ctx.fillText(pillText, W - P - pillW + 22, 151);
    ctx.font = `700 40px ${F}`; ctx.fillStyle = "#444"; ctx.fillText("Field Work Order & Site Confirmation", P, 215);

    const bw = (W - 2 * P - G) / 2, by = 260;
    [P, P + bw + G].forEach(x => { ctx.fillStyle = "#fafafa"; rr(ctx, x, by, bw, boxH, 24); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = "#111"; rr(ctx, x, by, bw, boxH, 24); ctx.stroke(); });
    const [wd, wt] = whenParts(d), seg = (v, n) => ({ t: v ? String(v) : `[${n}]`, ph: !v });
    const rule = (x, y) => { ctx.fillStyle = "#d0d0d4"; ctx.fillRect(x + 28, y, bw - 56, 8); };
    ctx.font = `700 46px ${F}`;
    textBlock(ctx, [seg(d.customer_name, "customer_name"), { br: 1 }, seg(d.customer_phone, "customer_phone")], P + 30, by + 70, bw - 60, 64);
    rule(P, by + 175);
    textBlock(ctx, [{ t: (wd || "[scheduled_date]") + ", ", ph: !wd }, seg(wt, "scheduled_time")], P + 30, by + 245, bw - 60, 58);
    const x2 = P + bw + G;
    ctx.font = `700 40px ${F}`;
    textBlock(ctx, [seg(d.address, "address")], x2 + 30, by + 60, bw - 60, 50);
    rule(x2, by + 175);
    ctx.font = `700 42px ${F}`;
    textBlock(ctx, [{ t: d.garage_size }, { br: 1 }, ...(d.square_foot ? [{ t: d.square_foot + " Sq. ft" }, { br: 1 }] : []), { t: "Floor Grinding: " + (d.require_sanding ? "YES" : "NO") }], x2 + 30, by + 235, bw - 60, 56);

    let y = by + boxH + 40;
    // The house photo takes whatever height the estimate/note box and color block leave.
    let PH_H = 400;
    if (hasExtra) {
      const NOTE_LH = 40;
      ctx.font = `700 32px ${F}`;
      const lines = note ? wrapLines(ctx, note, W - 2 * P - 60, 4) : [];
      const eh = 40 + (total ? 50 : 0) + lines.length * NOTE_LH;
      ctx.fillStyle = "#fafafa"; rr(ctx, P, y, W - 2 * P, eh, 24); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = "#111"; ctx.stroke();
      ctx.fillStyle = "#111";
      let ty = y + 20;
      if (total) { ctx.font = `800 40px ${F}`; ctx.fillText("Estimate Total: " + total, P + 30, ty + 38); ty += 50; }
      ctx.font = `700 32px ${F}`;
      lines.forEach((line, i) => ctx.fillText(line, P + 30, ty + 30 + i * NOTE_LH));
      y += eh + 30;
      PH_H = 1550 - y - 30 - CI_H - BAR;
    }
    ctx.fillStyle = "#ddd"; ctx.fillRect(P, y, W - 2 * P, PH_H);
    if (house) { if (!d.photos_house) ctx.filter = "grayscale(1)"; cover(ctx, house, P, y, W - 2 * P, PH_H); ctx.filter = "none"; }
    y += PH_H + 30;
    ctx.save(); rr(ctx, P, y, W - 2 * P, CI_H + BAR, 18); ctx.clip();
    ctx.fillStyle = "#000"; ctx.fillRect(P, y, W - 2 * P, CI_H + BAR);
    if (flake) cover(ctx, flake, P, y, W - 2 * P, CI_H);
    ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = `900 80px ${HF}`; ctx.fillText(d.epoxy_color_name, P + 40, y + CI_H + 85);
    ctx.font = `700 40px ${F}`; ctx.fillText(d.epoxy_color_code || "", P + 40, y + CI_H + 130);
    return cv;
  }
  async function saveImage(d) {
    try {
      const cv = await renderImage(d);
      const blob = await new Promise(r => cv.toBlob(r, "image/png"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (d.order_number ? d.order_number : "order") + ".png";
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { alert("Could not create image: " + e.message); }
  }

  async function api(path, opts) {
    const r = await fetch(path, opts);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    return r.json();
  }

  // Order data embedded by the server for the edit and show pages.
  const embeddedOrder = () => {
    const el = document.getElementById("order-data");
    return el ? JSON.parse(el.textContent) : null;
  };

  function initCreate(initial) {
    const form = $("#form");
    const sel = form.epoxy_color_name;
    let housePhoto = "";       // data URL for a new upload, or the saved photo URL

    // Color selector + swatches
    COLORS.forEach((c, i) => sel.add(new Option(c.name + (c.code ? " (" + c.code + ")" : ""), i, i === TBD_INDEX, i === TBD_INDEX)));
    COLORS.forEach((c, i) => {
      const im = document.createElement("img");
      im.src = c.path; im.title = c.name; im.onclick = () => { sel.value = i; update(); };
      im.dataset.i = i; $("#swatches").append(im);
      im.onmouseenter = () => {
        const r = im.getBoundingClientRect(), z = $("#zoom");
        z.style.backgroundImage = `url('${c.path}')`;
        z.style.left = Math.min(r.right + 10, innerWidth - 330) + "px";
        z.style.top = Math.max(10, Math.min(r.top + r.height / 2 - 160, innerHeight - 330)) + "px";
        z.classList.add("show");
      };
      im.onmouseleave = () => $("#zoom").classList.remove("show");
    });

    function getData() {
      const c = COLORS[form.epoxy_color_name.value] || COLORS[TBD_INDEX];
      return {
        order_number: form.order_number.value,
        customer_name: form.customer_name.value,
        customer_phone: form.customer_phone.value,
        scheduled_date: form.scheduled_date.value,
        scheduled_time: form.scheduled_time.value,
        address: form.address.value,
        garage_size: form.garage_size.value,
        square_foot: form.square_foot.value,
        require_sanding: form.require_sanding.checked,
        photos_house: housePhoto,
        epoxy_color_index: +form.epoxy_color_name.value,
        epoxy_color_name: c.name,
        epoxy_color_code: form.epoxy_color_code.value,
        epoxy_color_status: c.name === "TBD" ? "tbd" : "confirmed",
        estimate_total: form.estimate_total.value,
        text_note: form.text_note.value,
        project_status: form.project_status.value,
      };
    }

    function update() {
      const c = COLORS[sel.value];
      form.epoxy_color_code.value = c.code;
      document.querySelectorAll("#swatches img").forEach(i => i.classList.toggle("sel", i.dataset.i === sel.value));
      $("#preview").innerHTML = cardHTML(getData());
    }

    function fillForm(d) {
      for (const k of ["order_number", "customer_name", "customer_phone", "scheduled_date", "scheduled_time", "address", "garage_size", "square_foot", "estimate_total", "text_note"])
        form[k].value = d[k] ?? "";
      if (form.scheduled_date._flatpickr) form.scheduled_date._flatpickr.setDate(d.scheduled_date || null, false);
      form.require_sanding.checked = !!d.require_sanding;
      sel.value = d.epoxy_color_index ?? TBD_INDEX;
      housePhoto = d.photos_house || "";
    }

    // Auto-format inputs
    form.scheduled_date.addEventListener("input", e => {
      let v = e.target.value.replace(/[^\d]/g, "").slice(0, 8);
      if (v.length > 4) v = v.slice(0, 2) + "/" + v.slice(2, 4) + "/" + v.slice(4);
      else if (v.length > 2) v = v.slice(0, 2) + "/" + v.slice(2);
      e.target.value = v;
    });

    // Date picker (opens on the current month)
    if (window.flatpickr) flatpickr(form.scheduled_date, { dateFormat: "m/d/Y", allowInput: true, disableMobile: true });

    // Address autocomplete (Geoapify, US only, biased toward Texas). Enabled when GEOAPIFY_API_KEY is set.
    if (GEO_KEY) {
      const acList = $("#acList");
      let acTimer, acSeq = 0;
      const acHide = () => { acList.classList.add("hidden"); acList.innerHTML = ""; };
      form.address.addEventListener("input", () => {
        clearTimeout(acTimer);
        const q = form.address.value.trim();
        if (q.length < 3) return acHide();
        acTimer = setTimeout(async () => {
          const seq = ++acSeq;
          try {
            const url = "https://api.geoapify.com/v1/geocode/autocomplete?text=" + enc(q) +
              "&filter=countrycode:us&bias=proximity:-95.37,29.76&limit=6&format=json&apiKey=" + GEO_KEY;
            const res = await (await fetch(url, { method: "GET" })).json();
            if (seq !== acSeq) return;
            const items = (res.results || []).map(r => {
              const street = r.address_line1 || r.formatted;
              const tail = [r.city || r.town || r.village || r.county, [r.state_code, r.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
              return [street, tail].filter(Boolean).join(", ");
            });
            acList.innerHTML = "";
            items.forEach(t => {
              const d = document.createElement("div");
              d.textContent = t;
              d.onmousedown = e => { e.preventDefault(); form.address.value = t; acHide(); update(); };
              acList.append(d);
            });
            acList.classList.toggle("hidden", !items.length);
          } catch (e) { acHide(); }
        }, 250);
      });
      form.address.addEventListener("blur", () => setTimeout(acHide, 150));
    }

    // Resize uploaded photo before storing
    form.photos_house.addEventListener("change", e => {
      const f = e.target.files[0];
      if (!f) { housePhoto = ""; return update(); }
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1200 / img.width), cv = document.createElement("canvas");
        cv.width = img.width * s; cv.height = img.height * s;
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        housePhoto = cv.toDataURL("image/jpeg", 0.8);
        URL.revokeObjectURL(url); update();
      };
      img.src = url;
    });

    form.addEventListener("input", update);
    form.addEventListener("change", update);

    $("#save").onclick = async () => {
      const d = getData();
      const missing = [["order_number", "Order number"], ["customer_name", "Customer name"], ["customer_phone", "Customer phone"], ["address", "Address"], ["garage_size", "Garage size"]]
        .filter(([k]) => !String(d[k] ?? "").trim()).map(([, l]) => l);
      if (missing.length) return alert("Required: " + missing.join(", "));
      d.epoxy_color_path = (COLORS[d.epoxy_color_index] || COLORS[TBD_INDEX]).path.replace(ASSET, "");
      if (housePhoto.startsWith("data:")) d.photos_house_data = housePhoto;
      else if (!housePhoto) d.photos_house_data = "";
      delete d.photos_house;
      try {
        const saved = await api("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
        housePhoto = saved.photos_house;
        update();
        alert("Saved order #" + d.order_number);
      } catch (e) { alert("Save failed: " + e.message); }
    };
    $("#img").onclick = () => saveImage(getData());

    if (initial) fillForm(initial);
    else form.order_number.value = form.dataset.nextOrderNumber;
    update();
  }

  function initSearch() {
    const input = $("#sInput"), box = $("#sRes");
    let timer;
    input.focus();
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const q = input.value.trim();
        if (q.length < 2) return box.classList.add("hidden");
        let hits = [];
        try { hits = await api("/api/orders?q=" + enc(q)); } catch (e) { /* server unavailable */ }
        box.innerHTML = "";
        if (!hits.length) box.innerHTML = "<div>No matching orders</div>";
        hits.forEach(o => {
          const a = document.createElement("a");
          a.href = `/orders/${enc(o.order_number)}`;
          a.innerHTML = `${esc(o.address)}<small>${["#" + o.order_number, o.customer_name, o.customer_phone].filter(Boolean).map(esc).join(" · ")}</small>`;
          box.append(a);
        });
        box.classList.remove("hidden");
      }, 150);
    });
  }

  function initList() {
    document.querySelectorAll("[data-save-image]").forEach(btn => btn.addEventListener("click", async () => {
      try { await saveImage(await api(`/api/orders/${enc(btn.dataset.saveImage)}`)); }
      catch (e) { alert("Order not found: " + btn.dataset.saveImage); }
    }));
    document.querySelectorAll("[data-delete]").forEach(btn => btn.addEventListener("click", async () => {
      const n = btn.dataset.delete;
      if (!confirm("Delete order #" + n + "?")) return;
      try { await api(`/api/orders/${enc(n)}`, { method: "DELETE" }); location.reload(); }
      catch (e) { alert("Delete failed: " + e.message); }
    }));
  }

  function initShow(d) {
    $("#viewCard").innerHTML = cardHTML(d);
    $("#ovImg").onclick = () => saveImage(d);
    const status = $("#project_status");
    status.onchange = () => status.form.requestSubmit();
  }

  // Formats up to 10 digits as (xxx)-xxx-xxxx, dropping a leading country code 1.
  function formatPhone(value) {
    let d = String(value ?? "").replace(/\D/g, "");
    if (d.length > 10 && d[0] === "1") d = d.slice(1);
    d = d.slice(0, 10);
    if (d.length > 6) return `(${d.slice(0, 3)})-${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length > 3) return `(${d.slice(0, 3)})-${d.slice(3)}`;
    return d ? "(" + d : "";
  }

  // "Register for job" buttons and their pop-up, on the list and show pages.
  function initRegistration() {
    const dialog = $("#registerDialog");
    if (!dialog) return;
    const form = $("#registerForm"), fields = $("#registerFields"), notes = $("#registerNotes"), error = $("#registerError");
    const submit = form.querySelector("[type=submit]");
    let number, changed;

    const phone = form.assign_to_phone_number;
    phone.addEventListener("input", () => {
      // Keep the cursor after the same digit when the punctuation shifts.
      let digits = phone.value.slice(0, phone.selectionStart).replace(/\D/g, "").length, pos = 0;
      phone.value = formatPhone(phone.value);
      while (pos < phone.value.length && digits > 0) if (/\d/.test(phone.value[pos++])) digits--;
      phone.setSelectionRange(pos, pos);
    });

    function showCrew(order) {
      notes.innerHTML = order.assign_to_name
        .map((name, i) => `<div>${esc(name)} ${esc(formatPhone(order.assign_to_phone_number[i]))} has been registered for the job</div>`).join("");
      const full = order.assign_to_name.length >= +dialog.dataset.crewSize;
      fields.hidden = submit.hidden = full;
    }

    document.querySelectorAll("[data-register]").forEach(btn => btn.addEventListener("click", async () => {
      number = btn.dataset.register;
      changed = false;
      form.reset();
      error.textContent = "";
      try {
        showCrew(await api(`/api/orders/${enc(number)}`));
        dialog.showModal();
      } catch (e) { alert("Could not load the order: " + e.message); }
    }));

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const body = JSON.stringify(Object.fromEntries(new FormData(form)));
      error.textContent = "";
      submit.disabled = true;
      try {
        showCrew(await api(`/api/orders/${enc(number)}/registrations`, { method: "POST", headers: { "Content-Type": "application/json" }, body }));
        changed = true;
        form.reset();
      } catch (err) { error.textContent = err.message; }
      submit.disabled = false;
    });

    $("#registerClose").onclick = () => dialog.close();
    // Reload so the buttons and registered names reflect the new registration.
    dialog.addEventListener("close", () => { if (changed) location.reload(); });
  }

  initRegistration();
  const initial = embeddedOrder();
  if (PAGE === "create") initCreate(initial);
  else if (PAGE === "search") initSearch();
  else if (PAGE === "list") initList();
  else if (PAGE === "show") initShow(initial);
})();
