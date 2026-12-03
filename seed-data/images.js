/* XIX BASE — image map. Every picture on the site is looked up here by key.
   Photos are hot-linked from Unsplash (free licence; credit is shown in the footer).
   To swap a photo: replace the id below with another Unsplash photo id, or put a full URL / local path.
   If a photo ever fails to load, a generated black/orange placeholder is shown instead. */
(function () {
  var U = function (id) { return "https://images.unsplash.com/photo-" + id; };
  var PHOTOS = {
    hero: U("1555066931-4365d14bab8c"),                 // laptop with code
    about: U("1531973576160-7125cd663d86"),             // people collaborating in open office
    team: U("1560264280-88b68371db39"),                 // open office
    office: U("1542744173-8e7e53415bb0"),               // team at laptops
    collab: U("1758691736872-61a1f75fe2d5"),            // sticky notes on glass wall
    whiteboard: U("1532622785990-d2c36a76f5a6"),        // two people at whiteboard
    code: U("1461749280684-dccba630e2f6"),              // monitor with code
    servers: U("1506399558188-acca6f8cbf41"),           // server racks
    sketch: U("1600132806608-231446b2e7af"),            // hand-drawn wireframe, orange pen
    "software-development": U("1515879218367-8466d910aaa4"),
    "web-development": U("1607706189992-eae578626c86"),
    "mobile-app-development": U("1633250391894-397930e3f5f2"),
    "software-management": U("1534972195531-d756b9bfa9f2"),
    cybersecurity: U("1614064641938-3bbee52942c7"),
    design: U("1603975711481-18b7aaca4caa"),
    "data-analytics": U("1551288049-bebda4e38f71"),
    "cloud-services": U("1564457461758-8ff96e439e83"),
    "it-consulting": U("1532622785990-d2c36a76f5a6"),
    "bug-bounty": U("1614064548237-096f735f344f"),
    "projects": U("1531973576160-7125cd663d86")
  };

  // Generated fallback art (black / orange)
  function art(seed, label) {
    var s = 0; for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
    function r() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    var shapes = "";
    for (var k = 0; k < 9; k++) {
      var x = Math.round(r() * 800), y = Math.round(r() * 600), w = 60 + Math.round(r() * 220), h = 20 + Math.round(r() * 120);
      shapes += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="' + (k % 3 === 0 ? "#F47A20" : "#26262a") + '" opacity=".85"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1b1e"/><stop offset="1" stop-color="#0b0b0c"/></linearGradient><radialGradient id="o"><stop offset="0" stop-color="#F47A20" stop-opacity=".75"/><stop offset="1" stop-color="#F47A20" stop-opacity="0"/></radialGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="' + (150 + Math.round(r() * 500)) + '" cy="' + (120 + Math.round(r() * 360)) + '" r="260" fill="url(#o)"/>' + shapes + '<text x="32" y="568" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#fff" fill-opacity=".55" letter-spacing="3">' + (label || "XIX BASE").toUpperCase() + '</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  window.artFor = function (k) { return art(k, "XIX BASE"); };
  window.imgFor = function (k, w) {
    var u = PHOTOS[k] || k;
    if (!PHOTOS[k] && !/^https?:\/\//.test(k)) return window.artFor(k);
    var m = /photo-([0-9a-z-]+)/.exec(u);
    if (m && window.LOCAL_IMAGES && window.LOCAL_IMAGES[m[1]]) return window.LOCAL_IMAGES[m[1]]; // downloaded by `npm run fetch-images`
    if (u.indexOf("images.unsplash.com") > -1 && u.indexOf("?") < 0) return u + "?auto=format&fit=crop&w=" + (w || 1200) + "&q=75";
    return u;
  };
})();
