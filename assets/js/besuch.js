// Meldet Besuche an Studio (studio.florianleitner.com, Bereich "Statistiken").
// Ohne Cookies und ohne Kennung. Wer dort angemeldet ist, wird nicht gezählt:
// Dafür muss die Anmeldung mitgeschickt werden (credentials).
(() => {
  const live = location.hostname === "florianleitner.com" || location.hostname === "www.florianleitner.com";
  if (!live || navigator.globalPrivacyControl) return;

  function send(body) {
    fetch("https://studio.florianleitner.com/api/besuch", {
      method: "POST",
      body: JSON.stringify(body),
      credentials: "include",
      keepalive: true,
    }).catch(() => {
      /* Studio nicht erreichbar: dann fehlt dieser Besuch */
    });
  }

  function sendPage() {
    // Nur die Website davor, nicht die genaue Adresse
    const from = document.referrer.match(/^[a-z-]+:\/\/[^/?#]+/);
    send({ art: "seite", pfad: location.pathname, von: from ? from[0] : "" });
  }

  if (document.prerendering) document.addEventListener("prerenderingchange", sendPage, { once: true });
  else sendPage();

  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href^="mailto:"], .hero__copy-btn')) return send({ art: "kontakt" });

    const work = e.target.closest(".portfolio__item-btn");
    const number = work && work.querySelector("img").src.match(/portfolio-(\d+)\./);
    if (number) send({ art: "arbeit", nr: Number(number[1]) });
  });
})();
